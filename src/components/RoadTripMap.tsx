import React, { useEffect, useRef } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Maximize2, Navigation2, Trash2, FileText, Loader2 } from 'lucide-react';
import {
  DistanceUnit,
  MapLayerType,
  RoadTrip,
  RoadTripStop,
  RouteLegSummary,
  RouteSummary,
  StarterTemplate,
  STOP_CATEGORY_LABELS,
} from '../types/trip';
import {
  computeStopsRouteKey,
  formatDistance,
  formatDuration,
  formatDwellMinutes,
  getDayColor,
  getLegBetweenStops,
  isQuotaOrAuthError,
} from '../utils/tripMath';
import { PlaceSearchInput, ResolvedPlaceSelection } from './PlaceSearchInput';

const DEFAULT_CENTER = { lat: 37.35, lng: -122.15 };
const DEFAULT_ZOOM = 7;

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

interface RoadTripMapProps {
  trip: RoadTrip | null;
  routeSummary: RouteSummary | null;
  selectedStopId: string | null;
  unit: DistanceUnit;
  mapLayer: MapLayerType;
  fitSignal: number;
  optimizeRequestSignal: number;
  pendingStarter: StarterTemplate | null;
  isResolvingStarter: boolean;
  routeLoading: boolean;
  routeError: string | null;
  onSelectStop: (stopId: string | null) => void;
  onMapLayerChange: (layer: MapLayerType) => void;
  onFitRoute: () => void;
  onRouteComputed: (summary: RouteSummary | null) => void;
  onRouteLoadingChange: (loading: boolean) => void;
  onRouteErrorChange: (error: string | null) => void;
  onOptimizedOrder: (indices: number[]) => void;
  onQuickAddPlace: (place: ResolvedPlaceSelection) => void;
  onEditStopNote: (stopId: string) => void;
  onRemoveStop: (stopId: string) => void;
  onStarterResolved: (
    template: StarterTemplate,
    dayIds: string[],
    resolvedStops: RoadTripStop[]
  ) => void;
  onStarterFailed: (message: string) => void;
}

/**
 * Computes multi-stop routes with Google Maps Routes API (`Route.computeRoutes`),
 * renders native polylines in `useRef`, and reports per-leg drive summaries.
 */
function RouteController({
  stops,
  fitSignal,
  optimizeRequestSignal,
  onRouteComputed,
  onRouteLoadingChange,
  onRouteErrorChange,
  onOptimizedOrder,
}: {
  stops: RoadTripStop[];
  fitSignal: number;
  optimizeRequestSignal: number;
  onRouteComputed: (summary: RouteSummary | null) => void;
  onRouteLoadingChange: (loading: boolean) => void;
  onRouteErrorChange: (error: string | null) => void;
  onOptimizedOrder: (indices: number[]) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const coreLib = useMapsLibrary('core');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const lastHandledOptimizeRef = useRef<number>(0);
  const lastHandledFitRef = useRef<number>(0);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const stopsRef = useRef(stops);
  const lastViewportRef = useRef<google.maps.LatLngBounds | null>(null);

  const onRouteComputedRef = useRef(onRouteComputed);
  const onRouteLoadingRef = useRef(onRouteLoadingChange);
  const onRouteErrorRef = useRef(onRouteErrorChange);
  const onOptimizedOrderRef = useRef(onOptimizedOrder);

  useEffect(() => {
    stopsRef.current = stops;
    onRouteComputedRef.current = onRouteComputed;
    onRouteLoadingRef.current = onRouteLoadingChange;
    onRouteErrorRef.current = onRouteErrorChange;
    onOptimizedOrderRef.current = onOptimizedOrder;
  });

  const routeKey = computeStopsRouteKey(stops);
  const wantsOptimize =
    optimizeRequestSignal > 0 &&
    optimizeRequestSignal !== lastHandledOptimizeRef.current;

  // Handle manual "Fit route" button clicks and single-stop framing
  useEffect(() => {
    if (!map || !coreLib || fitSignal === lastHandledFitRef.current) return;
    lastHandledFitRef.current = fitSignal;

    const currentStops = stopsRef.current;
    if (currentStops.length === 0) return;

    if (currentStops.length === 1) {
      map.panTo(currentStops[0].location);
      map.setZoom(11);
      return;
    }

    if (lastViewportRef.current) {
      map.fitBounds(lastViewportRef.current, { top: 72, right: 48, bottom: 48, left: 48 });
      return;
    }

    const bounds = new coreLib.LatLngBounds();
    currentStops.forEach(s => bounds.extend(s.location));
    map.fitBounds(bounds, { top: 72, right: 48, bottom: 48, left: 48 });
  }, [map, coreLib, fitSignal]);

  // Compute route whenever ordered stop coordinates change or Optimize is triggered
  useEffect(() => {
    if (stopsRef.current.length < 2 || !routeKey) {
      polylinesRef.current.forEach(p => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      lastViewportRef.current = null;
      inFlightRef.current = null;
      onRouteComputedRef.current(null);
      onRouteLoadingRef.current(false);
      onRouteErrorRef.current(null);

      if (map && stopsRef.current.length === 1) {
        map.panTo(stopsRef.current[0].location);
        map.setZoom(11);
      }
      return;
    }

    if (!routesLib || !map) {
      return;
    }

    const isOptimizeRun =
      optimizeRequestSignal > 0 &&
      optimizeRequestSignal !== lastHandledOptimizeRef.current;
    const requestKey = isOptimizeRun
      ? `${routeKey}::opt:${optimizeRequestSignal}`
      : routeKey;

    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach(p => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onRouteLoadingRef.current(false);
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach(p => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const currentStops = stopsRef.current;
      const origin = currentStops[0].location;
      const destination = currentStops[currentStops.length - 1].location;
      const intermediates = currentStops.slice(1, -1).map(s => ({
        location: s.location,
      }));

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin,
        destination,
        ...(intermediates.length > 0 ? { intermediates } : {}),
        travelMode: 'DRIVING',
        ...(isOptimizeRun && intermediates.length >= 2
          ? { optimizeWaypointOrder: true }
          : {}),
        fields: [
          'path',
          'distanceMeters',
          'durationMillis',
          'viewport',
          'legs',
          'optimizedIntermediateWaypointIndices',
        ],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteErrorRef.current(null);
    onRouteLoadingRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isOptimizeRun) {
          lastHandledOptimizeRef.current = optimizeRequestSignal;
        }
        onRouteLoadingRef.current(false);

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onRouteComputedRef.current(null);
          onRouteErrorRef.current('No driving route found between these stops.');
          return;
        }

        // If optimization returned a new intermediate order, notify parent
        const optIndices = primaryRoute.optimizedIntermediateWaypointIndices;
        if (
          isOptimizeRun &&
          Array.isArray(optIndices) &&
          optIndices.length > 0
        ) {
          onOptimizedOrderRef.current(optIndices);
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#1B4D3E',
            strokeOpacity: 0.88,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          lastViewportRef.current = primaryRoute.viewport;
          map.fitBounds(primaryRoute.viewport, {
            top: 72,
            right: 48,
            bottom: 48,
            left: 48,
          });
        }

        const currentStops = stopsRef.current;
        const apiLegs = primaryRoute.legs ?? [];
        const legs: RouteLegSummary[] = [];
        for (let i = 0; i < currentStops.length - 1; i++) {
          const leg = apiLegs[i];
          if (leg) {
            legs.push({
              fromStopId: currentStops[i].id,
              toStopId: currentStops[i + 1].id,
              distanceMeters: leg.distanceMeters ?? 0,
              durationMillis: leg.durationMillis ?? 0,
              localizedDistance: leg.localizedValues?.distance ?? undefined,
              localizedDuration: leg.localizedValues?.duration ?? undefined,
            });
          }
        }

        onRouteComputedRef.current({
          totalDistanceMeters: primaryRoute.distanceMeters ?? 0,
          totalDurationMillis: primaryRoute.durationMillis ?? 0,
          legs,
          optimizedOrder: optIndices ?? undefined,
          computedForKey: routeKey,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isOptimizeRun) {
          lastHandledOptimizeRef.current = optimizeRequestSignal;
        }
        onRouteLoadingRef.current(false);
        onRouteComputedRef.current(null);

        if (isQuotaOrAuthError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          onRouteErrorRef.current('Route quota reached. Wait or update your Google Maps key.');
        } else {
          onRouteErrorRef.current(
            'Unable to calculate the driving route right now.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, routeKey, wantsOptimize, optimizeRequestSignal]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach(p => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

/**
 * Resolves curated starter template query strings live via Places API (New)
 * Place.searchByText so no coordinates or addresses are ever hardcoded.
 */
function StarterResolver({
  template,
  onResolved,
  onFailed,
}: {
  template: StarterTemplate | null;
  onResolved: (
    template: StarterTemplate,
    dayIds: string[],
    stops: RoadTripStop[]
  ) => void;
  onFailed: (message: string) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const inFlightTemplateIdRef = useRef<string | null>(null);
  const onResolvedRef = useRef(onResolved);
  const onFailedRef = useRef(onFailed);

  useEffect(() => {
    onResolvedRef.current = onResolved;
    onFailedRef.current = onFailed;
  });

  useEffect(() => {
    if (!template || !placesLib) return;
    if (inFlightTemplateIdRef.current === template.id) return;

    let cancelled = false;
    inFlightTemplateIdRef.current = template.id;

    const resolveAll = async () => {
      try {
        const now = Date.now();
        const dayIds = template.dayTitles.map(
          (_, idx) => `day-${template.id}-${idx}-${now.toString(36)}`
        );

        const settled = await Promise.all(
          template.stops.map(async (seed, idx) => {
            const { places } = await placesLib.Place.searchByText({
              textQuery: seed.query,
              fields: ['id', 'displayName', 'formattedAddress', 'location'],
              maxResultCount: 1,
            });
            const found = places?.[0];
            if (!found?.location) return null;
            const lat =
              typeof found.location.lat === 'function'
                ? found.location.lat()
                : (found.location.lat as unknown as number);
            const lng =
              typeof found.location.lng === 'function'
                ? found.location.lng()
                : (found.location.lng as unknown as number);

            return {
              id: `stop-${now.toString(36)}-${idx}`,
              dayId: dayIds[seed.dayIndex] ?? dayIds[0],
              placeId: found.id || '',
              name: found.displayName || seed.query.split(',')[0],
              formattedAddress: found.formattedAddress || '',
              location: { lat, lng },
              fetchedAt: now,
              category: seed.category,
              dwellMinutes: seed.dwellMinutes,
              scenicNote: seed.scenicNote,
              bestTime: seed.bestTime,
            } satisfies RoadTripStop;
          })
        );

        if (cancelled) return;
        const resolved = settled.filter((s): s is RoadTripStop => s !== null);
        if (resolved.length === 0) {
          onFailedRef.current('Could not load starter stops from Google Maps.');
          return;
        }
        onResolvedRef.current(template, dayIds, resolved);
      } catch (err: unknown) {
        if (cancelled) return;
        if (isQuotaOrAuthError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          onFailedRef.current('Google Maps quota reached while loading starter stops.');
        } else {
          onFailedRef.current('Unable to resolve starter stops right now.');
        }
      } finally {
        inFlightTemplateIdRef.current = null;
      }
    };

    void resolveAll();

    return () => {
      cancelled = true;
    };
  }, [template, placesLib]);

  return null;
}

/**
 * Pans smoothly to a selected stop when clicked from the itinerary list.
 */
function SelectionPanner({
  stops,
  selectedStopId,
}: {
  stops: RoadTripStop[];
  selectedStopId: string | null;
}) {
  const map = useMap();
  const prevSelectedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!map || !selectedStopId || selectedStopId === prevSelectedRef.current) {
      prevSelectedRef.current = selectedStopId;
      return;
    }
    prevSelectedRef.current = selectedStopId;
    const stop = stops.find(s => s.id === selectedStopId);
    if (stop) {
      map.panTo(stop.location);
      const currentZoom = map.getZoom();
      if (currentZoom !== undefined && currentZoom < 9) {
        map.setZoom(9);
      }
    }
  }, [map, stops, selectedStopId]);

  return null;
}

interface StopMarkerProps {
  stop: RoadTripStop;
  index: number;
  dayIndex: number;
  dayColor: string;
  isSelected: boolean;
  incomingLeg: RouteLegSummary | null;
  unit: DistanceUnit;
  onSelect: () => void;
  onCloseInfo: () => void;
  onEditNote: () => void;
  onRemove: () => void;
}

/**
 * Renders a numbered day-colored AdvancedMarker with its own stable
 * useAdvancedMarkerRef() anchor so React never loops on ref updates.
 */
function StopMarker({
  stop,
  index,
  dayIndex,
  dayColor,
  isSelected,
  incomingLeg,
  unit,
  onSelect,
  onCloseInfo,
  onEditNote,
  onRemove,
}: StopMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={stop.location}
        title={`Stop ${index + 1}: ${stop.name} (Day ${dayIndex + 1})`}
        zIndex={isSelected ? 200 : 100 - index}
        onClick={onSelect}
      >
        <div
          className={`flex items-center justify-center rounded-full font-mono text-xs font-semibold text-white border-2 border-white shadow-md transition-transform duration-150 cursor-pointer ${
            isSelected
              ? 'w-9 h-9 scale-110 ring-2 ring-[#101828]/30'
              : 'w-7 h-7 hover:scale-110'
          }`}
          style={{ backgroundColor: dayColor }}
        >
          {index + 1}
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          onCloseClick={onCloseInfo}
          pixelOffset={[0, -6]}
        >
          <div className="max-w-[260px] p-1 font-sans text-[#101828]">
            <div className="text-[11px] font-medium text-[#475467] flex items-center gap-1.5 mb-0.5">
              <span>Day {dayIndex + 1}</span>
              <span aria-hidden="true">·</span>
              <span>Stop {index + 1}</span>
              <span aria-hidden="true">·</span>
              <span>{STOP_CATEGORY_LABELS[stop.category]}</span>
            </div>
            <div className="text-sm font-semibold leading-snug text-[#101828]">
              {stop.name}
            </div>
            {stop.formattedAddress && (
              <p className="text-xs text-[#667085] mt-1 leading-snug">
                {stop.formattedAddress}
              </p>
            )}
            {incomingLeg && (
              <div className="mt-2 pt-2 border-t border-[#EAECF0] text-xs font-mono tabular-nums text-[#1B4D3E] flex items-center gap-1.5">
                <Navigation2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>
                  {formatDuration(incomingLeg.durationMillis)} ·{' '}
                  {formatDistance(incomingLeg.distanceMeters, unit)} from Stop {index}
                </span>
              </div>
            )}
            {stop.scenicNote.trim() && (
              <p className="mt-2 text-xs text-[#344054] leading-relaxed line-clamp-3">
                {stop.scenicNote}
              </p>
            )}
            <div className="mt-2 pt-2 border-t border-[#EAECF0] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#667085]">
                {formatDwellMinutes(stop.dwellMinutes)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onEditNote}
                  className="inline-flex items-center gap-1 font-medium text-[#1B4D3E] hover:underline"
                >
                  <FileText className="w-3 h-3" aria-hidden="true" />
                  Note
                </button>
                <button
                  type="button"
                  onClick={onRemove}
                  className="inline-flex items-center gap-1 font-medium text-[#B42318] hover:underline"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  Remove
                </button>
              </div>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function RoadTripMap({
  trip,
  routeSummary,
  selectedStopId,
  unit,
  mapLayer,
  fitSignal,
  optimizeRequestSignal,
  pendingStarter,
  isResolvingStarter,
  routeLoading,
  routeError,
  onSelectStop,
  onMapLayerChange,
  onFitRoute,
  onRouteComputed,
  onRouteLoadingChange,
  onRouteErrorChange,
  onOptimizedOrder,
  onQuickAddPlace,
  onEditStopNote,
  onRemoveStop,
  onStarterResolved,
  onStarterFailed,
}: RoadTripMapProps) {
  const stops = trip?.stops ?? [];
  const days = trip?.days ?? [];

  const dayIndexById: Record<string, number> = {};
  days.forEach((d, idx) => {
    dayIndexById[d.id] = idx;
  });

  return (
    <div className="relative w-full h-full min-h-[360px] bg-[#E8EEF0]">
      <GoogleMap
        defaultCenter={DEFAULT_CENTER}
        defaultZoom={DEFAULT_ZOOM}
        mapId="DEMO_MAP_ID"
        mapTypeId={mapLayer}
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="w-full h-full"
        onClick={() => onSelectStop(null)}
      >
        <RouteController
          stops={stops}
          fitSignal={fitSignal}
          optimizeRequestSignal={optimizeRequestSignal}
          onRouteComputed={onRouteComputed}
          onRouteLoadingChange={onRouteLoadingChange}
          onRouteErrorChange={onRouteErrorChange}
          onOptimizedOrder={onOptimizedOrder}
        />

        <StarterResolver
          template={pendingStarter}
          onResolved={onStarterResolved}
          onFailed={onStarterFailed}
        />

        <SelectionPanner stops={stops} selectedStopId={selectedStopId} />

        {stops.map((stop, idx) => {
          const dayIdx = dayIndexById[stop.dayId] ?? 0;
          const pinColor = getDayColor(dayIdx);
          const prevStop = idx > 0 ? stops[idx - 1] : null;
          const leg = prevStop
            ? getLegBetweenStops(routeSummary, prevStop.id, stop.id)
            : null;
          return (
            <StopMarker
              key={stop.id}
              stop={stop}
              index={idx}
              dayIndex={dayIdx}
              dayColor={pinColor}
              isSelected={stop.id === selectedStopId}
              incomingLeg={leg}
              unit={unit}
              onSelect={() => onSelectStop(stop.id)}
              onCloseInfo={() => onSelectStop(null)}
              onEditNote={() => onEditStopNote(stop.id)}
              onRemove={() => onRemoveStop(stop.id)}
            />
          );
        })}
      </GoogleMap>

      {/* Top Floating Search & Layer Controls */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div className="pointer-events-auto w-full sm:max-w-[320px]">
          <PlaceSearchInput
            variant="floating"
            placeholder="Quick-add a stop on the map…"
            ariaLabel="Search Google Maps to quick-add a stop"
            onSelect={onQuickAddPlace}
          />
        </div>

        <div className="pointer-events-auto flex items-center gap-2 self-end sm:self-auto">
          <div
            role="group"
            aria-label="Map layer"
            className="flex items-center p-1 bg-white/95 backdrop-blur-sm border border-[#D0D5DD] rounded-lg shadow-sm"
          >
            {(['roadmap', 'terrain', 'hybrid'] as MapLayerType[]).map(layer => {
              const labels: Record<MapLayerType, string> = {
                roadmap: 'Map',
                terrain: 'Terrain',
                hybrid: 'Satellite',
              };
              const active = mapLayer === layer;
              return (
                <button
                  key={layer}
                  type="button"
                  onClick={() => onMapLayerChange(layer)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1B4D3E] text-white'
                      : 'text-[#475467] hover:text-[#101828]'
                  }`}
                >
                  {labels[layer]}
                </button>
              );
            })}
          </div>

          {stops.length > 0 && (
            <button
              type="button"
              onClick={onFitRoute}
              aria-label="Fit full route in view"
              className="h-9 px-3 inline-flex items-center gap-1.5 bg-white/95 backdrop-blur-sm border border-[#D0D5DD] rounded-lg shadow-sm text-xs font-medium text-[#344054] hover:text-[#101828] hover:bg-white transition-colors whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              Fit route
            </button>
          )}
        </div>
      </div>

      {/* Transient Loading / Error Callouts (compact, unobtrusive) */}
      {(isResolvingStarter || routeLoading || routeError) && (
        <div className="pointer-events-none absolute bottom-4 left-4 right-4 z-20 flex justify-start">
          {isResolvingStarter && (
            <div className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 bg-white/95 backdrop-blur-sm border border-[#D0D5DD] rounded-lg shadow-sm text-xs text-[#344054]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B4D3E]" aria-hidden="true" />
              Resolving scenic stops from Google Maps…
            </div>
          )}
          {!isResolvingStarter && routeLoading && (
            <div className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 bg-white/95 backdrop-blur-sm border border-[#D0D5DD] rounded-lg shadow-sm text-xs text-[#344054]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B4D3E]" aria-hidden="true" />
              Calculating driving route…
            </div>
          )}
          {!isResolvingStarter && !routeLoading && routeError && (
            <div
              role="alert"
              className="pointer-events-auto px-3.5 py-2 bg-white/95 backdrop-blur-sm border border-[#FECDCA] rounded-lg shadow-sm text-xs text-[#B42318]"
            >
              {routeError}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
