import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, MapPin } from 'lucide-react';
import {
  DistanceUnit,
  DWELL_OPTIONS,
  RoadTrip,
  RoadTripStop,
  RouteSummary,
  STOP_CATEGORY_LABELS,
  StopCategory,
} from '../types/trip';
import {
  buildItineraryMarkdown,
  computeDaySubtotals,
  formatDistance,
  formatDuration,
  getDayColor,
} from '../utils/tripMath';

interface ScenicNotesPanelProps {
  trip: RoadTrip | null;
  routeSummary: RouteSummary | null;
  unit: DistanceUnit;
  focusedStopId: string | null;
  onClearFocusedStop: () => void;
  onUpdateDay: (dayId: string, patch: { title?: string; summary?: string }) => void;
  onUpdateStop: (
    stopId: string,
    patch: Partial<Pick<RoadTripStop, 'scenicNote' | 'category' | 'dwellMinutes' | 'bestTime' | 'dayId'>>
  ) => void;
  onSelectStopOnMap: (stopId: string) => void;
}

export function ScenicNotesPanel({
  trip,
  routeSummary,
  unit,
  focusedStopId,
  onClearFocusedStop,
  onUpdateDay,
  onUpdateStop,
  onSelectStopOnMap,
}: ScenicNotesPanelProps) {
  const [copied, setCopied] = useState(false);
  const noteRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    if (!focusedStopId) return;
    const target = noteRefs.current[focusedStopId];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.focus();
      onClearFocusedStop();
    }
  }, [focusedStopId, onClearFocusedStop]);

  if (!trip) {
    return (
      <div className="p-6 text-sm text-[#667085]">
        Select or create a trip to write day-by-day scenic notes.
      </div>
    );
  }

  const subtotals = computeDaySubtotals(trip, routeSummary);

  const handleCopyMarkdown = async () => {
    const md = buildItineraryMarkdown(trip, routeSummary, unit);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard permissions are blocked
    }
  };

  let stopCounter = 0;

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-5 pb-4 border-b border-[#E4E7EC] bg-white flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#101828]">
            Scenic stop notes
          </h2>
          <p className="mt-0.5 text-xs text-[#667085]">
            Record pullouts, golden-hour timing, trailheads, and overnight notes for each day.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyMarkdown()}
          className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#344054] bg-white border border-[#D0D5DD] hover:border-[#1B4D3E] hover:text-[#1B4D3E] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#1B4D3E]" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              Copy notes
            </>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto wayline-scroll px-5 py-5 space-y-8">
        {trip.days.map((day, dayIndex) => {
          const dayStops = trip.stops.filter(s => s.dayId === day.id);
          const dayColor = getDayColor(dayIndex);
          const sub = subtotals[day.id];

          return (
            <section key={day.id} className="space-y-4">
              {/* Day Overview Editor */}
              <div className="pb-3 border-b border-[#E4E7EC]">
                <div className="flex items-center gap-2 text-xs text-[#667085]">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: dayColor }}
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-[#344054]">Day {dayIndex + 1}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {dayStops.length} {dayStops.length === 1 ? 'stop' : 'stops'}
                  </span>
                  {sub && sub.distanceMeters > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDistance(sub.distanceMeters, unit)} ·{' '}
                        {formatDuration(sub.durationMillis)}
                      </span>
                    </>
                  )}
                </div>

                <label htmlFor={`notes-day-title-${day.id}`} className="sr-only">
                  Day {dayIndex + 1} title
                </label>
                <input
                  id={`notes-day-title-${day.id}`}
                  type="text"
                  value={day.title}
                  onChange={e => onUpdateDay(day.id, { title: e.target.value })}
                  placeholder={`Day ${dayIndex + 1} heading`}
                  className="mt-1.5 w-full font-display text-base font-semibold text-[#101828] bg-transparent border border-transparent hover:border-[#E4E7EC] focus:border-[#1B4D3E] rounded px-1 -mx-1 py-0.5"
                />

                <label htmlFor={`notes-day-summary-${day.id}`} className="sr-only">
                  Day {dayIndex + 1} scenic overview
                </label>
                <textarea
                  id={`notes-day-summary-${day.id}`}
                  rows={2}
                  value={day.summary}
                  onChange={e => onUpdateDay(day.id, { summary: e.target.value })}
                  placeholder="Write a brief overview for this day’s stretch of road…"
                  className="mt-1 w-full text-xs text-[#475467] leading-relaxed bg-[#F8F9FA] border border-[#E4E7EC] focus:border-[#1B4D3E] rounded-lg px-3 py-2 resize-none"
                />
              </div>

              {/* Per-stop note cards */}
              {dayStops.length === 0 ? (
                <p className="text-xs text-[#667085] italic">
                  No stops assigned to Day {dayIndex + 1}.
                </p>
              ) : (
                <div className="space-y-4">
                  {dayStops.map(stop => {
                    stopCounter += 1;
                    const displayIdx = stopCounter;
                    return (
                      <article
                        key={stop.id}
                        className="p-3.5 rounded-lg border border-[#E4E7EC] bg-white space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex items-start gap-2.5">
                            <span
                              className="w-5 h-5 mt-0.5 rounded-full flex items-center justify-center font-mono tabular-nums text-[10px] font-semibold text-white shrink-0"
                              style={{ backgroundColor: dayColor }}
                              aria-hidden="true"
                            >
                              {displayIdx}
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-[#101828] truncate">
                                {stop.name}
                              </h3>
                              {stop.formattedAddress && (
                                <p className="text-[11px] text-[#667085] truncate">
                                  {stop.formattedAddress}
                                </p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectStopOnMap(stop.id)}
                            aria-label={`Focus '${stop.name}' on map`}
                            className="p-1.5 text-[#667085] hover:text-[#1B4D3E] hover:bg-[#F2F4F7] rounded shrink-0"
                          >
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        {/* Metadata selectors */}
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label
                              htmlFor={`cat-${stop.id}`}
                              className="block text-[11px] font-medium text-[#667085] mb-1"
                            >
                              Stop type
                            </label>
                            <select
                              id={`cat-${stop.id}`}
                              value={stop.category}
                              onChange={e =>
                                onUpdateStop(stop.id, {
                                  category: e.target.value as StopCategory,
                                })
                              }
                              className="w-full h-8 px-2 text-xs text-[#101828] bg-white border border-[#D0D5DD] rounded-md"
                            >
                              {(Object.keys(STOP_CATEGORY_LABELS) as StopCategory[]).map(
                                cat => (
                                  <option key={cat} value={cat}>
                                    {STOP_CATEGORY_LABELS[cat]}
                                  </option>
                                )
                              )}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`dwell-${stop.id}`}
                              className="block text-[11px] font-medium text-[#667085] mb-1"
                            >
                              Time spent
                            </label>
                            <select
                              id={`dwell-${stop.id}`}
                              value={stop.dwellMinutes}
                              onChange={e =>
                                onUpdateStop(stop.id, {
                                  dwellMinutes: Number(e.target.value),
                                })
                              }
                              className="w-full h-8 px-2 text-xs text-[#101828] bg-white border border-[#D0D5DD] rounded-md"
                            >
                              {DWELL_OPTIONS.map(opt => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`day-${stop.id}`}
                              className="block text-[11px] font-medium text-[#667085] mb-1"
                            >
                              Day
                            </label>
                            <select
                              id={`day-${stop.id}`}
                              value={stop.dayId}
                              onChange={e =>
                                onUpdateStop(stop.id, { dayId: e.target.value })
                              }
                              className="w-full h-8 px-2 text-xs text-[#101828] bg-white border border-[#D0D5DD] rounded-md"
                            >
                              {trip.days.map((d, idx) => (
                                <option key={d.id} value={d.id}>
                                  Day {idx + 1}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`besttime-${stop.id}`}
                            className="block text-[11px] font-medium text-[#667085] mb-1"
                          >
                            Best lighting / timing
                          </label>
                          <input
                            id={`besttime-${stop.id}`}
                            type="text"
                            value={stop.bestTime}
                            onChange={e =>
                              onUpdateStop(stop.id, { bestTime: e.target.value })
                            }
                            placeholder="e.g. Golden hour, Early morning"
                            className="w-full h-8 px-2.5 text-xs text-[#101828] bg-white border border-[#D0D5DD] rounded-md"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`note-${stop.id}`}
                            className="block text-[11px] font-medium text-[#667085] mb-1"
                          >
                            Scenic note
                          </label>
                          <textarea
                            ref={el => {
                              noteRefs.current[stop.id] = el;
                            }}
                            id={`note-${stop.id}`}
                            rows={3}
                            value={stop.scenicNote}
                            onChange={e =>
                              onUpdateStop(stop.id, { scenicNote: e.target.value })
                            }
                            placeholder="Jot down viewpoints, parking tips, short hikes, or coffee spots…"
                            className="w-full px-2.5 py-2 text-xs text-[#101828] leading-relaxed bg-white border border-[#D0D5DD] rounded-md resize-y"
                          />
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
