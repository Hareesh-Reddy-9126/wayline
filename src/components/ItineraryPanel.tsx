import React, { useState } from 'react';
import {
  ArrowDown,
  CalendarPlus,
  Loader2,
  MapPinPlus,
  Navigation,
  Route as RouteIcon,
  Trash2,
} from 'lucide-react';
import {
  DistanceUnit,
  RoadTrip,
  RouteSummary,
  StarterTemplate,
} from '../types/trip';
import {
  computeDaySubtotals,
  formatDistance,
  formatDuration,
  getDayColor,
  getLegBetweenStops,
} from '../utils/tripMath';
import { StopCard } from './StopCard';

interface ItineraryPanelProps {
  trip: RoadTrip | null;
  routeSummary: RouteSummary | null;
  selectedStopId: string | null;
  unit: DistanceUnit;
  routeLoading: boolean;
  isResolvingStarter: boolean;
  starterError: string | null;
  starters: StarterTemplate[];
  onUnitChange: (unit: DistanceUnit) => void;
  onUpdateTripTitle: (title: string) => void;
  onUpdateDayTitle: (dayId: string, title: string) => void;
  onAddDay: () => void;
  onRemoveDay: (dayId: string) => void;
  onSelectStop: (stopId: string) => void;
  onEditStopNote: (stopId: string) => void;
  onMoveStopDelta: (stopId: string, delta: -1 | 1) => void;
  onDropStop: (
    draggedStopId: string,
    targetDayId: string,
    insertBeforeStopId?: string | null
  ) => void;
  onRemoveStop: (stopId: string) => void;
  onOptimizeOrder: () => void;
  onOpenAddStop: (dayId?: string) => void;
  onLoadStarter: (template: StarterTemplate) => void;
}

export function ItineraryPanel({
  trip,
  routeSummary,
  selectedStopId,
  unit,
  routeLoading,
  isResolvingStarter,
  starterError,
  starters,
  onUnitChange,
  onUpdateTripTitle,
  onUpdateDayTitle,
  onAddDay,
  onRemoveDay,
  onSelectStop,
  onEditStopNote,
  onMoveStopDelta,
  onDropStop,
  onRemoveStop,
  onOptimizeOrder,
  onOpenAddStop,
  onLoadStarter,
}: ItineraryPanelProps) {
  const [draggedStopId, setDraggedStopId] = useState<string | null>(null);
  const [dropTargetStopId, setDropTargetStopId] = useState<string | null>(null);
  const [dropTargetDayId, setDropTargetDayId] = useState<string | null>(null);

  if (!trip) {
    if (isResolvingStarter) {
      return (
        <div className="p-5 space-y-4">
          <div className="space-y-2 pb-4 border-b border-[#E4E7EC]">
            <div className="h-6 w-48 bg-[#E4E7EC] rounded animate-pulse" />
            <div className="h-3.5 w-64 bg-[#EAECF0] rounded animate-pulse" />
          </div>
          <div className="flex items-center gap-2 text-xs text-[#475467]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1B4D3E]" aria-hidden="true" />
            Loading scenic route from Google Maps…
          </div>
          <div className="space-y-3">
            {[1, 2, 3, 4].map(n => (
              <div
                key={n}
                className="h-[88px] rounded-lg border border-[#E4E7EC] bg-white p-3 space-y-2 animate-pulse"
              >
                <div className="h-4 w-40 bg-[#EAECF0] rounded" />
                <div className="h-3 w-28 bg-[#F2F4F7] rounded" />
                <div className="h-3 w-full bg-[#F2F4F7] rounded" />
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="p-6 flex flex-col items-start justify-center h-full">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#101828]">
          Plan your next drive
        </h1>
        <p className="mt-2 text-sm text-[#475467] leading-relaxed">
          Start with a scenic starter route or search Google Maps to add your first stop.
        </p>
        <div className="mt-5 flex flex-col gap-2.5 w-full">
          {starters.map(starter => (
            <button
              key={starter.id}
              type="button"
              onClick={() => onLoadStarter(starter)}
              className="text-left p-3.5 rounded-lg border border-[#E4E7EC] bg-white hover:border-[#1B4D3E] transition-colors"
            >
              <div className="text-sm font-semibold text-[#101828]">{starter.title}</div>
              <div className="mt-0.5 text-xs text-[#667085]">
                {starter.region} · {starter.dayTitles.length} days · {starter.stops.length} stops
              </div>
            </button>
          ))}
        </div>
        {starterError && (
          <p role="alert" className="mt-3 text-xs text-[#B42318]">
            {starterError}
          </p>
        )}
      </div>
    );
  }

  const subtotals = computeDaySubtotals(trip, routeSummary);
  const canOptimize = trip.stops.length >= 4 && !routeLoading;

  const stopIndexMap: Record<string, number> = {};
  trip.stops.forEach((s, idx) => {
    stopIndexMap[s.id] = idx;
  });

  const handleDragEnd = () => {
    setDraggedStopId(null);
    setDropTargetStopId(null);
    setDropTargetDayId(null);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Trip Header & Summary */}
      <div className="px-5 pt-5 pb-4 border-b border-[#E4E7EC] bg-white">
        <label htmlFor="trip-title-input" className="sr-only">
          Trip title
        </label>
        <input
          id="trip-title-input"
          type="text"
          value={trip.title}
          onChange={e => onUpdateTripTitle(e.target.value)}
          placeholder="Untitled road trip"
          className="w-full font-display text-xl font-semibold tracking-tight text-[#101828] bg-transparent border border-transparent hover:border-[#E4E7EC] focus:border-[#1B4D3E] rounded-md px-1 -mx-1 py-0.5 transition-colors"
        />

        {/* Quiet unboxed summary metadata */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#475467]">
          <span className="tabular-nums">
            {trip.stops.length} {trip.stops.length === 1 ? 'stop' : 'stops'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {trip.days.length} {trip.days.length === 1 ? 'day' : 'days'}
          </span>
          {routeLoading ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#1B4D3E]">
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                Updating route
              </span>
            </>
          ) : routeSummary && routeSummary.totalDistanceMeters > 0 ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-medium text-[#101828]">
                {formatDistance(routeSummary.totalDistanceMeters, unit)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums font-medium text-[#1B4D3E]">
                {formatDuration(routeSummary.totalDurationMillis)} drive
              </span>
            </>
          ) : null}
        </div>

        {/* Workspace Controls */}
        <div className="mt-3.5 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Distance units"
              className="flex items-center p-0.5 bg-[#F2F4F7] rounded-md"
            >
              {(['mi', 'km'] as DistanceUnit[]).map(u => (
                <button
                  key={u}
                  type="button"
                  onClick={() => onUnitChange(u)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    unit === u
                      ? 'bg-white text-[#101828] shadow-sm'
                      : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onAddDay}
              className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#344054] bg-white border border-[#D0D5DD] hover:bg-[#F8F9FA] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Add day
            </button>
          </div>

          <button
            type="button"
            disabled={!canOptimize}
            onClick={onOptimizeOrder}
            title="Reorder intermediate stops for the shortest drive while keeping start and end fixed"
            className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#1B4D3E] bg-white border border-[#D0D5DD] hover:border-[#1B4D3E] rounded-md transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            <RouteIcon className="w-3.5 h-3.5" aria-hidden="true" />
            Optimize order
          </button>
        </div>
      </div>

      {/* Scrollable Day-by-Day Itinerary */}
      <div className="flex-1 overflow-y-auto wayline-scroll px-5 py-4 space-y-6">
        {starterError && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] text-xs text-[#B42318]"
          >
            {starterError}
          </div>
        )}

        {trip.stops.length === 0 && !isResolvingStarter ? (
          <div className="py-10 text-center border border-dashed border-[#D0D5DD] rounded-xl bg-white px-5">
            <p className="text-sm font-semibold text-[#101828]">No stops yet</p>
            <p className="mt-1 text-xs text-[#667085] leading-relaxed">
              Add stops from Google Maps to see drive-time legs and build your day-by-day scenic route.
            </p>
            <button
              type="button"
              onClick={() => onOpenAddStop(trip.days[0]?.id)}
              className="mt-4 h-9 px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-[#1B4D3E] hover:bg-[#153D31] rounded-lg transition-colors whitespace-nowrap"
            >
              <MapPinPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Add first stop
            </button>
          </div>
        ) : (
          trip.days.map((day, dayIndex) => {
            const dayStops = trip.stops.filter(s => s.dayId === day.id);
            const dayColor = getDayColor(dayIndex);
            const sub = subtotals[day.id];
            const isDayDropTarget = dropTargetDayId === day.id && !dropTargetStopId;

            return (
              <section
                key={day.id}
                aria-label={`Day ${dayIndex + 1}: ${day.title}`}
                onDragOver={e => {
                  e.preventDefault();
                  if (draggedStopId && !dropTargetStopId) {
                    setDropTargetDayId(day.id);
                  }
                }}
                onDragLeave={e => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropTargetDayId(null);
                  }
                }}
                onDrop={e => {
                  e.preventDefault();
                  const sid =
                    e.dataTransfer.getData('text/plain') || draggedStopId;
                  if (sid) {
                    onDropStop(sid, day.id, null);
                  }
                  handleDragEnd();
                }}
                className={`rounded-xl transition-colors ${
                  isDayDropTarget ? 'bg-[#1B4D3E]/5 ring-1 ring-[#1B4D3E]/30 p-2 -m-2' : ''
                }`}
              >
                {/* Day Header */}
                <div className="flex items-start justify-between gap-2 pb-2 mb-2.5 border-b border-[#E4E7EC]">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: dayColor }}
                        aria-hidden="true"
                      />
                      <span className="text-xs font-semibold text-[#475467] whitespace-nowrap shrink-0">
                        Day {dayIndex + 1}
                      </span>
                      {sub && sub.distanceMeters > 0 && (
                        <>
                          <span className="text-xs text-[#98A2B3]" aria-hidden="true">·</span>
                          <span className="text-xs font-mono tabular-nums text-[#667085] whitespace-nowrap truncate">
                            {formatDuration(sub.durationMillis)} ·{' '}
                            {formatDistance(sub.distanceMeters, unit)}
                          </span>
                        </>
                      )}
                    </div>
                    <label htmlFor={`day-title-${day.id}`} className="sr-only">
                      Day {dayIndex + 1} title
                    </label>
                    <input
                      id={`day-title-${day.id}`}
                      type="text"
                      value={day.title}
                      onChange={e => onUpdateDayTitle(day.id, e.target.value)}
                      placeholder={`Day ${dayIndex + 1} label`}
                      className="mt-1 w-full text-sm font-semibold text-[#101828] bg-transparent border border-transparent hover:border-[#E4E7EC] focus:border-[#1B4D3E] rounded px-1 -mx-1 py-0.5"
                    />
                  </div>

                  <div className="flex items-center gap-1 shrink-0 mt-0.5">
                    <button
                      type="button"
                      onClick={() => onOpenAddStop(day.id)}
                      aria-label={`Add stop to Day ${dayIndex + 1}`}
                      className="p-1.5 rounded text-[#475467] hover:text-[#1B4D3E] hover:bg-[#F2F4F7] transition-colors"
                    >
                      <MapPinPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    {trip.days.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemoveDay(day.id)}
                        aria-label={`Remove Day ${dayIndex + 1}`}
                        className="p-1.5 rounded text-[#667085] hover:text-[#B42318] hover:bg-[#FEF3F2] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Day Stops + Inline Drive-Time Leg Summaries */}
                {dayStops.length === 0 ? (
                  <div className="py-4 px-3 rounded-lg border border-dashed border-[#D0D5DD] text-xs text-[#667085] flex items-center justify-between gap-2">
                    <span>Drop a stop here or add a new destination.</span>
                    <button
                      type="button"
                      onClick={() => onOpenAddStop(day.id)}
                      className="font-medium text-[#1B4D3E] hover:underline whitespace-nowrap shrink-0"
                    >
                      + Add stop
                    </button>
                  </div>
                ) : (
                  <div className="space-y-0">
                    {dayStops.map(stop => {
                      const gIdx = stopIndexMap[stop.id] ?? 0;
                      const prevStop = gIdx > 0 ? trip.stops[gIdx - 1] : null;
                      const incomingLeg = prevStop
                        ? getLegBetweenStops(routeSummary, prevStop.id, stop.id)
                        : null;

                      return (
                        <div key={stop.id}>
                          {/* Drive-time leg connector */}
                          {prevStop && (
                            <div className="flex items-center gap-2 pl-[46px] py-2 text-xs text-[#475467]">
                              <ArrowDown
                                className="w-3 h-3 text-[#98A2B3] shrink-0"
                                aria-hidden="true"
                              />
                              {incomingLeg ? (
                                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-[11px] text-[#344054]">
                                  <Navigation
                                    className="w-3 h-3 text-[#1B4D3E] shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{formatDuration(incomingLeg.durationMillis)}</span>
                                  <span className="text-[#98A2B3]" aria-hidden="true">·</span>
                                  <span>{formatDistance(incomingLeg.distanceMeters, unit)}</span>
                                  {prevStop.dayId !== stop.dayId && (
                                    <>
                                      <span className="text-[#98A2B3]" aria-hidden="true">·</span>
                                      <span className="font-sans text-[#667085]">
                                        from Day {trip.days.findIndex(d => d.id === prevStop.dayId) + 1}
                                      </span>
                                    </>
                                  )}
                                </span>
                              ) : routeLoading ? (
                                <span className="text-[11px] text-[#667085]">
                                  Calculating leg…
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#98A2B3]">
                                  Drive leg pending
                                </span>
                              )}
                            </div>
                          )}

                          <StopCard
                            stop={stop}
                            globalIndex={gIdx}
                            totalStops={trip.stops.length}
                            dayColor={dayColor}
                            isSelected={selectedStopId === stop.id}
                            isDragging={draggedStopId === stop.id}
                            isDropTarget={dropTargetStopId === stop.id}
                            onSelect={() => onSelectStop(stop.id)}
                            onEditNote={() => onEditStopNote(stop.id)}
                            onMoveUp={() => onMoveStopDelta(stop.id, -1)}
                            onMoveDown={() => onMoveStopDelta(stop.id, 1)}
                            onRemove={() => onRemoveStop(stop.id)}
                            onDragStart={e => {
                              setDraggedStopId(stop.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', stop.id);
                            }}
                            onDragOver={e => {
                              e.preventDefault();
                              e.stopPropagation();
                              if (draggedStopId && draggedStopId !== stop.id) {
                                setDropTargetStopId(stop.id);
                                setDropTargetDayId(day.id);
                              }
                            }}
                            onDragLeave={() => {
                              setDropTargetStopId(prev =>
                                prev === stop.id ? null : prev
                              );
                            }}
                            onDrop={e => {
                              e.preventDefault();
                              e.stopPropagation();
                              const sid =
                                e.dataTransfer.getData('text/plain') || draggedStopId;
                              if (sid && sid !== stop.id) {
                                onDropStop(sid, day.id, stop.id);
                              }
                              handleDragEnd();
                            }}
                            onDragEnd={handleDragEnd}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })
        )}

        {trip.stops.length > 0 && (
          <p className="text-[11px] text-[#667085] pt-2 border-t border-[#EAECF0]">
            Drag any stop card (or use arrow buttons) to reorder stops and recalculate drive legs.
          </p>
        )}
      </div>
    </div>
  );
}
