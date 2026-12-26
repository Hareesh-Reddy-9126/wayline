import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { List, Map as MapIcon, Plus } from 'lucide-react';
import {
  ActiveTab,
  DistanceUnit,
  MapLayerType,
  MobilePane,
  RoadTrip,
  RoadTripStop,
  RouteSummary,
  StarterTemplate,
  StopCategory,
} from './types/trip';
import { STARTER_TEMPLATES } from './data/starters';
import {
  applyOptimizedIntermediateOrder,
  generateId,
  moveStopByDelta,
  moveStopToDayAndPosition,
  sortStopsByDayOrder,
} from './utils/tripMath';
import {
  loadPersistedState,
  markBootstrapped,
  saveActiveTripId,
  saveDistanceUnit,
  saveTrips,
} from './utils/storage';
import { RoadTripMap } from './components/RoadTripMap';
import { ItineraryPanel } from './components/ItineraryPanel';
import { ScenicNotesPanel } from './components/ScenicNotesPanel';
import { TripsPanel } from './components/TripsPanel';
import { AddStopModal } from './components/AddStopModal';
import { ResolvedPlaceSelection } from './components/PlaceSearchInput';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

export default function App() {
  const [initialState] = useState(() => loadPersistedState());
  const [trips, setTrips] = useState<RoadTrip[]>(initialState.trips);
  const [activeTripId, setActiveTripId] = useState<string | null>(
    initialState.activeTripId
  );
  const [unit, setUnit] = useState<DistanceUnit>(initialState.unit);
  const [activeTab, setActiveTab] = useState<ActiveTab>('itinerary');
  const [mobilePane, setMobilePane] = useState<MobilePane>('planner');
  const [mapLayer, setMapLayer] = useState<MapLayerType>('roadmap');
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [focusedNoteStopId, setFocusedNoteStopId] = useState<string | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [optimizeRequestSignal, setOptimizeRequestSignal] = useState(0);

  const [addStopOpen, setAddStopOpen] = useState(false);
  const [addStopDayId, setAddStopDayId] = useState<string | null>(null);

  const [pendingStarter, setPendingStarter] = useState<StarterTemplate | null>(
    () => {
      if (!MAPS_API_KEY) return null;
      if (initialState.trips.length === 0 && !initialState.hasBootstrapped) {
        return STARTER_TEMPLATES[0];
      }
      return null;
    }
  );
  const [starterError, setStarterError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const activeTrip = trips.find(t => t.id === activeTripId) ?? trips[0] ?? null;

  // Listen for Tier 1 & Tier 2 Maps quota exhaustion events
  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Persist trips, active trip selection, and unit preference
  useEffect(() => {
    saveTrips(trips);
  }, [trips]);

  useEffect(() => {
    saveActiveTripId(activeTripId);
  }, [activeTripId]);

  useEffect(() => {
    saveDistanceUnit(unit);
  }, [unit]);

  // Clear stale route summary when switching trips
  useEffect(() => {
    setRouteSummary(null);
    setRouteError(null);
    setSelectedStopId(null);
  }, [activeTripId]);

  const updateActiveTrip = useCallback(
    (updater: (trip: RoadTrip) => RoadTrip) => {
      setTrips(prev => {
        const targetId = activeTripId ?? prev[0]?.id;
        if (!targetId) return prev;
        return prev.map(t =>
          t.id === targetId ? { ...updater(t), updatedAt: Date.now() } : t
        );
      });
    },
    [activeTripId]
  );

  const handleLoadStarter = useCallback((template: StarterTemplate) => {
    setStarterError(null);
    setPendingStarter(template);
  }, []);

  const handleStarterResolved = useCallback(
    (
      template: StarterTemplate,
      dayIds: string[],
      resolvedStops: RoadTripStop[]
    ) => {
      const now = Date.now();
      const newTrip: RoadTrip = {
        id: generateId('trip'),
        title: template.title,
        subtitle: template.subtitle,
        days: template.dayTitles.map((d, idx) => ({
          id: dayIds[idx] ?? generateId('day'),
          title: d.title,
          summary: d.summary,
        })),
        stops: resolvedStops,
        createdAt: now,
        updatedAt: now,
      };
      markBootstrapped();
      setTrips(prev => [newTrip, ...prev]);
      setActiveTripId(newTrip.id);
      setActiveTab('itinerary');
      setPendingStarter(null);
      setStarterError(null);
    },
    []
  );

  const handleStarterFailed = useCallback((message: string) => {
    markBootstrapped();
    setPendingStarter(null);
    setStarterError(message);
  }, []);

  const handleCreateBlankTrip = useCallback((title: string) => {
    const now = Date.now();
    const firstDayId = generateId('day');
    const newTrip: RoadTrip = {
      id: generateId('trip'),
      title,
      subtitle: '',
      days: [{ id: firstDayId, title: 'Departure', summary: '' }],
      stops: [],
      createdAt: now,
      updatedAt: now,
    };
    markBootstrapped();
    setTrips(prev => [newTrip, ...prev]);
    setActiveTripId(newTrip.id);
    setActiveTab('itinerary');
  }, []);

  const handleDeleteTrip = useCallback(
    (tripId: string) => {
      markBootstrapped();
      setTrips(prev => {
        const next = prev.filter(t => t.id !== tripId);
        if (activeTripId === tripId) {
          setActiveTripId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeTripId]
  );

  const ensureActiveTripForQuickAdd = useCallback(
    (place: ResolvedPlaceSelection, options?: {
      dayId?: string;
      category?: StopCategory;
      dwellMinutes?: number;
      bestTime?: string;
      scenicNote?: string;
    }) => {
      const now = Date.now();
      const targetDayId = options?.dayId;

      if (!activeTrip) {
        const newDayId = generateId('day');
        const newStop: RoadTripStop = {
          id: generateId('stop'),
          dayId: newDayId,
          placeId: place.placeId,
          name: place.name,
          formattedAddress: place.formattedAddress,
          location: place.location,
          fetchedAt: now,
          category: options?.category ?? 'overlook',
          dwellMinutes: options?.dwellMinutes ?? 60,
          bestTime: options?.bestTime ?? '',
          scenicNote: options?.scenicNote ?? '',
        };
        const newTrip: RoadTrip = {
          id: generateId('trip'),
          title: 'New Road Trip',
          subtitle: '',
          days: [{ id: newDayId, title: 'Day 1 Route', summary: '' }],
          stops: [newStop],
          createdAt: now,
          updatedAt: now,
        };
        markBootstrapped();
        setTrips([newTrip]);
        setActiveTripId(newTrip.id);
        setSelectedStopId(newStop.id);
        setActiveTab('itinerary');
        return;
      }

      const resolvedDayId =
        targetDayId && activeTrip.days.some(d => d.id === targetDayId)
          ? targetDayId
          : activeTrip.days[activeTrip.days.length - 1]?.id ?? activeTrip.days[0].id;

      const newStop: RoadTripStop = {
        id: generateId('stop'),
        dayId: resolvedDayId,
        placeId: place.placeId,
        name: place.name,
        formattedAddress: place.formattedAddress,
        location: place.location,
        fetchedAt: now,
        category: options?.category ?? 'overlook',
        dwellMinutes: options?.dwellMinutes ?? 60,
        bestTime: options?.bestTime ?? '',
        scenicNote: options?.scenicNote ?? '',
      };

      updateActiveTrip(t => ({
        ...t,
        stops: sortStopsByDayOrder(
          [...t.stops, newStop],
          t.days.map(d => d.id)
        ),
      }));
      setSelectedStopId(newStop.id);
      setActiveTab('itinerary');
    },
    [activeTrip, updateActiveTrip]
  );

  const handleAddDay = useCallback(() => {
    if (!activeTrip) return;
    const nextNum = activeTrip.days.length + 1;
    updateActiveTrip(t => ({
      ...t,
      days: [
        ...t.days,
        { id: generateId('day'), title: `Day ${nextNum} Stretch`, summary: '' },
      ],
    }));
  }, [activeTrip, updateActiveTrip]);

  const handleRemoveDay = useCallback(
    (dayId: string) => {
      updateActiveTrip(t => {
        if (t.days.length <= 1) return t;
        const remainingDays = t.days.filter(d => d.id !== dayId);
        const fallbackDayId = remainingDays[0].id;
        return {
          ...t,
          days: remainingDays,
          stops: sortStopsByDayOrder(
            t.stops.map(s => (s.dayId === dayId ? { ...s, dayId: fallbackDayId } : s)),
            remainingDays.map(d => d.id)
          ),
        };
      });
    },
    [updateActiveTrip]
  );

  const handleMoveStopDelta = useCallback(
    (stopId: string, delta: -1 | 1) => {
      updateActiveTrip(t => ({
        ...t,
        stops: moveStopByDelta(t.stops, stopId, delta),
      }));
    },
    [updateActiveTrip]
  );

  const handleDropStop = useCallback(
    (
      draggedStopId: string,
      targetDayId: string,
      insertBeforeStopId?: string | null
    ) => {
      updateActiveTrip(t => ({
        ...t,
        stops: moveStopToDayAndPosition(
          t.stops,
          t.days.map(d => d.id),
          draggedStopId,
          targetDayId,
          insertBeforeStopId
        ),
      }));
    },
    [updateActiveTrip]
  );

  const handleRemoveStop = useCallback(
    (stopId: string) => {
      updateActiveTrip(t => ({
        ...t,
        stops: t.stops.filter(s => s.id !== stopId),
      }));
      setSelectedStopId(prev => (prev === stopId ? null : prev));
    },
    [updateActiveTrip]
  );

  const handleOptimizedOrder = useCallback(
    (indices: number[]) => {
      updateActiveTrip(t => ({
        ...t,
        stops: applyOptimizedIntermediateOrder(t.stops, indices),
      }));
    },
    [updateActiveTrip]
  );

  const handleUpdateStop = useCallback(
    (
      stopId: string,
      patch: Partial<
        Pick<
          RoadTripStop,
          'scenicNote' | 'category' | 'dwellMinutes' | 'bestTime' | 'dayId'
        >
      >
    ) => {
      updateActiveTrip(t => {
        const updatedStops = t.stops.map(s =>
          s.id === stopId ? { ...s, ...patch } : s
        );
        return {
          ...t,
          stops: patch.dayId
            ? sortStopsByDayOrder(
                updatedStops,
                t.days.map(d => d.id)
              )
            : updatedStops,
        };
      });
    },
    [updateActiveTrip]
  );

  const handleEditStopNote = useCallback((stopId: string) => {
    setSelectedStopId(stopId);
    setFocusedNoteStopId(stopId);
    setActiveTab('notes');
    setMobilePane('planner');
  }, []);

  const handleOpenAddStop = useCallback(
    (dayId?: string) => {
      if (!activeTrip) {
        handleCreateBlankTrip('New Road Trip');
        setAddStopDayId(null);
      } else {
        setAddStopDayId(dayId ?? activeTrip.days[0]?.id ?? null);
      }
      setAddStopOpen(true);
    },
    [activeTrip, handleCreateBlankTrip]
  );

  const hasApiKey = MAPS_API_KEY.trim().length > 0;

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[#F8F9FA] text-[#101828]">
      {/* Auto-provisioned demo key quota banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Bar Contract: 3 zones separated by responsive gap */}
      <header className="h-14 px-3.5 sm:px-5 bg-white border-b border-[#E4E7EC] flex items-center justify-between gap-3 sm:gap-8 shrink-0 z-30">
        {/* Zone 1: Single text wordmark */}
        <a
          href="#top"
          onClick={e => {
            e.preventDefault();
            setActiveTab('itinerary');
          }}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-[#101828] whitespace-nowrap shrink-0"
        >
          Wayline
        </a>

        {/* Zone 2: Clean single-line text navigation tabs */}
        <nav aria-label="Workspace views" className="flex items-center gap-3 sm:gap-6 h-full min-w-0">
          {(
            [
              { id: 'itinerary', label: 'Itinerary', mobileLabel: 'Route' },
              { id: 'notes', label: 'Scenic Notes', mobileLabel: 'Notes' },
              { id: 'trips', label: 'Trips', mobileLabel: 'Trips' },
            ] as Array<{ id: ActiveTab; label: string; mobileLabel: string }>
          ).map(item => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                aria-label={item.label}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobilePane('planner');
                }}
                className={`relative h-full px-0.5 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-[#1B4D3E]'
                    : 'text-[#475467] hover:text-[#101828]'
                }`}
              >
                <span className="sm:hidden">{item.mobileLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#1B4D3E]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={!hasApiKey}
            onClick={() => handleOpenAddStop()}
            className="h-9 px-2.5 sm:px-3.5 inline-flex items-center gap-1 sm:gap-1.5 text-xs font-medium text-white bg-[#1B4D3E] hover:bg-[#153D31] rounded-lg transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Add Stop</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      {!hasApiKey ? (
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E4E7EC] rounded-xl p-6 text-center">
            <h1 className="font-display text-xl font-semibold text-[#101828]">
              Google Maps API key needed
            </h1>
            <p className="mt-2 text-sm text-[#475467] leading-relaxed">
              Configure <code className="font-mono text-xs bg-[#F2F4F7] px-1.5 py-0.5 rounded">VITE_GOOGLE_MAPS_API_KEY</code> to enable the interactive map, place search, and driving route summaries.
            </p>
          </div>
        </main>
      ) : (
        <APIProvider apiKey={MAPS_API_KEY} libraries={['places', 'routes', 'marker']}>
          <main className="flex-1 min-h-0 flex flex-col lg:flex-row relative">
            {/* Mobile Planner / Map Switcher */}
            <div className="lg:hidden px-4 py-2 bg-white border-b border-[#E4E7EC] flex items-center gap-1 shrink-0">
              <div className="flex w-full p-1 bg-[#F2F4F7] rounded-lg">
                <button
                  type="button"
                  onClick={() => setMobilePane('planner')}
                  className={`flex-1 h-8 inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mobilePane === 'planner'
                      ? 'bg-white text-[#101828] shadow-sm'
                      : 'text-[#475467]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                  Planner
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePane('map')}
                  className={`flex-1 h-8 inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mobilePane === 'map'
                      ? 'bg-white text-[#101828] shadow-sm'
                      : 'text-[#475467]'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  Map
                </button>
              </div>
            </div>

            {/* Left Workspace Panel */}
            <aside
              className={`w-full lg:w-[440px] lg:shrink-0 h-full min-h-0 bg-[#F8F9FA] border-r border-[#E4E7EC] flex flex-col ${
                mobilePane === 'planner' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {activeTab === 'itinerary' && (
                <ItineraryPanel
                  trip={activeTrip}
                  routeSummary={routeSummary}
                  selectedStopId={selectedStopId}
                  unit={unit}
                  routeLoading={routeLoading}
                  isResolvingStarter={Boolean(pendingStarter)}
                  starterError={starterError}
                  starters={STARTER_TEMPLATES}
                  onUnitChange={setUnit}
                  onUpdateTripTitle={title => updateActiveTrip(t => ({ ...t, title }))}
                  onUpdateDayTitle={(dayId, title) =>
                    updateActiveTrip(t => ({
                      ...t,
                      days: t.days.map(d => (d.id === dayId ? { ...d, title } : d)),
                    }))
                  }
                  onAddDay={handleAddDay}
                  onRemoveDay={handleRemoveDay}
                  onSelectStop={stopId => {
                    setSelectedStopId(stopId);
                    setMobilePane('map');
                  }}
                  onEditStopNote={handleEditStopNote}
                  onMoveStopDelta={handleMoveStopDelta}
                  onDropStop={handleDropStop}
                  onRemoveStop={handleRemoveStop}
                  onOptimizeOrder={() => setOptimizeRequestSignal(s => s + 1)}
                  onOpenAddStop={handleOpenAddStop}
                  onLoadStarter={handleLoadStarter}
                />
              )}

              {activeTab === 'notes' && (
                <ScenicNotesPanel
                  trip={activeTrip}
                  routeSummary={routeSummary}
                  unit={unit}
                  focusedStopId={focusedNoteStopId}
                  onClearFocusedStop={() => setFocusedNoteStopId(null)}
                  onUpdateDay={(dayId, patch) =>
                    updateActiveTrip(t => ({
                      ...t,
                      days: t.days.map(d => (d.id === dayId ? { ...d, ...patch } : d)),
                    }))
                  }
                  onUpdateStop={handleUpdateStop}
                  onSelectStopOnMap={stopId => {
                    setSelectedStopId(stopId);
                    setMobilePane('map');
                  }}
                />
              )}

              {activeTab === 'trips' && (
                <TripsPanel
                  trips={trips}
                  activeTripId={activeTrip?.id ?? null}
                  starters={STARTER_TEMPLATES}
                  isResolvingStarter={Boolean(pendingStarter)}
                  starterError={starterError}
                  onSelectTrip={id => {
                    setActiveTripId(id);
                    setActiveTab('itinerary');
                  }}
                  onCreateBlankTrip={handleCreateBlankTrip}
                  onDeleteTrip={handleDeleteTrip}
                  onLoadStarter={handleLoadStarter}
                />
              )}
            </aside>

            {/* Right Interactive Map Canvas */}
            <section
              aria-label="Interactive road trip map"
              className={`flex-1 min-w-0 min-h-0 h-full ${
                mobilePane === 'map' ? 'block' : 'hidden lg:block'
              }`}
            >
              <RoadTripMap
                trip={activeTrip}
                routeSummary={routeSummary}
                selectedStopId={selectedStopId}
                unit={unit}
                mapLayer={mapLayer}
                fitSignal={fitSignal}
                optimizeRequestSignal={optimizeRequestSignal}
                pendingStarter={pendingStarter}
                isResolvingStarter={Boolean(pendingStarter)}
                routeLoading={routeLoading}
                routeError={routeError}
                onSelectStop={setSelectedStopId}
                onMapLayerChange={setMapLayer}
                onFitRoute={() => setFitSignal(s => s + 1)}
                onRouteComputed={setRouteSummary}
                onRouteLoadingChange={setRouteLoading}
                onRouteErrorChange={setRouteError}
                onOptimizedOrder={handleOptimizedOrder}
                onQuickAddPlace={place => ensureActiveTripForQuickAdd(place)}
                onEditStopNote={handleEditStopNote}
                onRemoveStop={handleRemoveStop}
                onStarterResolved={handleStarterResolved}
                onStarterFailed={handleStarterFailed}
              />
            </section>
          </main>

          <AddStopModal
            open={addStopOpen}
            days={activeTrip?.days ?? []}
            initialDayId={addStopDayId}
            onClose={() => setAddStopOpen(false)}
            onAddStop={({ place, dayId, category, dwellMinutes, bestTime, scenicNote }) =>
              ensureActiveTripForQuickAdd(place, {
                dayId,
                category,
                dwellMinutes,
                bestTime,
                scenicNote,
              })
            }
          />
        </APIProvider>
      )}
    </div>
  );
}
