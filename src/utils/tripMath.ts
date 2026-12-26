import {
  DistanceUnit,
  RoadTrip,
  RoadTripStop,
  RouteLegSummary,
  RouteSummary,
} from '../types/trip';

/**
 * Earthy, high-contrast cartographic palette for day-coded map pins & itinerary markers.
 * Always paired with explicit "Day N" / stop index labels (never hue-only signaling).
 */
export const DAY_COLORS = [
  '#1B4D3E', // Day 1: Pine Forest
  '#B45309', // Day 2: Amber Ochre
  '#1D4ED8', // Day 3: Coastal Cobalt
  '#9A3412', // Day 4: Canyon Rust
  '#4338CA', // Day 5: Alpine Indigo
  '#0F766E', // Day 6: Deep Teal
];

export const PLACE_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days per Maps ToS

export function getDayColor(dayIndex: number): string {
  const safeIndex = Math.max(0, dayIndex);
  return DAY_COLORS[safeIndex % DAY_COLORS.length];
}

export function isPlaceCacheFresh(
  fetchedAt: number,
  now: number = Date.now()
): boolean {
  if (!Number.isFinite(fetchedAt) || fetchedAt <= 0) return false;
  return now - fetchedAt < PLACE_CACHE_MAX_AGE_MS;
}

export function formatDistance(meters: number, unit: DistanceUnit): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  if (unit === 'mi') {
    const miles = meters / 1609.344;
    return miles < 10 ? `${miles.toFixed(1)} mi` : `${Math.round(miles)} mi`;
  }
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

export function formatDuration(millis: number): string {
  if (!Number.isFinite(millis) || millis < 0) return '—';
  const totalMinutes = Math.round(millis / 60000);
  if (totalMinutes < 1) return '< 1 min';
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

export function formatDwellMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return 'Pass through';
  if (minutes >= 720) return 'Overnight';
  if (minutes < 60) return `${minutes} min stop`;
  const hours = minutes / 60;
  return Number.isInteger(hours) ? `${hours}h stop` : `${hours.toFixed(1)}h stop`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Computes a deterministic string key representing the ordered route endpoints.
 */
export function computeStopsRouteKey(stops: RoadTripStop[]): string {
  if (stops.length < 2) return '';
  return stops
    .map(s => `${s.id}:${s.location.lat.toFixed(5)},${s.location.lng.toFixed(5)}`)
    .join('|');
}

/**
 * Reorders a stop array by moving item from fromIndex to toIndex.
 * Does not mutate input array.
 */
export function reorderStops<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    fromIndex >= items.length ||
    toIndex < 0 ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items.slice();
  }
  const next = items.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Moves a stop up (-1) or down (+1) in the ordered list, automatically
 * inheriting the adjacent stop's dayId if it crosses a day boundary.
 */
export function moveStopByDelta(
  stops: RoadTripStop[],
  stopId: string,
  delta: -1 | 1
): RoadTripStop[] {
  const fromIndex = stops.findIndex(s => s.id === stopId);
  if (fromIndex === -1) return stops;
  const toIndex = fromIndex + delta;
  if (toIndex < 0 || toIndex >= stops.length) return stops;

  const targetDayId = stops[toIndex].dayId;
  const reordered = reorderStops(stops, fromIndex, toIndex);
  return reordered.map((s, idx) =>
    idx === toIndex ? { ...s, dayId: targetDayId } : s
  );
}

/**
 * Moves a stop to a target day, optionally inserting before a specific stopId.
 * Keeps stops grouped neatly in day order so route legs follow day progression.
 */
export function moveStopToDayAndPosition(
  stops: RoadTripStop[],
  dayIdsInOrder: string[],
  draggedStopId: string,
  targetDayId: string,
  insertBeforeStopId?: string | null
): RoadTripStop[] {
  const dragged = stops.find(s => s.id === draggedStopId);
  if (!dragged) return stops;
  if (insertBeforeStopId === draggedStopId) return stops;

  const remaining = stops.filter(s => s.id !== draggedStopId);
  const updatedDragged: RoadTripStop = { ...dragged, dayId: targetDayId };

  // Group remaining stops by dayId in declared day order
  const buckets: Record<string, RoadTripStop[]> = {};
  for (const dId of dayIdsInOrder) {
    buckets[dId] = [];
  }
  for (const stop of remaining) {
    if (!buckets[stop.dayId]) buckets[stop.dayId] = [];
    buckets[stop.dayId].push(stop);
  }
  if (!buckets[targetDayId]) buckets[targetDayId] = [];

  const targetList = buckets[targetDayId];
  if (insertBeforeStopId) {
    const insertIdx = targetList.findIndex(s => s.id === insertBeforeStopId);
    if (insertIdx >= 0) {
      targetList.splice(insertIdx, 0, updatedDragged);
    } else {
      targetList.push(updatedDragged);
    }
  } else {
    targetList.push(updatedDragged);
  }

  const result: RoadTripStop[] = [];
  const emittedDays: Record<string, boolean> = {};
  for (const dId of dayIdsInOrder) {
    if (buckets[dId]) {
      result.push(...buckets[dId]);
      emittedDays[dId] = true;
    }
  }
  for (const dId of Object.keys(buckets)) {
    if (!emittedDays[dId]) {
      result.push(...buckets[dId]);
    }
  }
  return result;
}

/**
 * Reorders stops according to Google Routes API optimizeIntermediateWaypointIndices,
 * keeping origin (index 0) and destination (last index) fixed.
 */
export function applyOptimizedIntermediateOrder(
  stops: RoadTripStop[],
  optimizedIndices: number[]
): RoadTripStop[] {
  if (stops.length < 3) return stops;
  const intermediates = stops.slice(1, -1);
  if (optimizedIndices.length !== intermediates.length) return stops;
  const uniqueCheck = new Set(optimizedIndices);
  if (uniqueCheck.size !== intermediates.length) return stops;

  const reorderedIntermediates = optimizedIndices.map((idx, pos) => {
    const stop = intermediates[idx];
    // Preserve day slot assignments along the itinerary order
    return { ...stop, dayId: intermediates[pos].dayId };
  });

  return [stops[0], ...reorderedIntermediates, stops[stops.length - 1]];
}

/**
 * Ensures stops remain ordered consistently with trip.days order.
 */
export function sortStopsByDayOrder(
  stops: RoadTripStop[],
  dayIdsInOrder: string[]
): RoadTripStop[] {
  const rank: Record<string, number> = {};
  dayIdsInOrder.forEach((id, idx) => {
    rank[id] = idx;
  });
  return stops
    .map((stop, originalIdx) => ({ stop, originalIdx }))
    .sort((a, b) => {
      const ra = rank[a.stop.dayId] ?? Number.MAX_SAFE_INTEGER;
      const rb = rank[b.stop.dayId] ?? Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return a.originalIdx - b.originalIdx;
    })
    .map(entry => entry.stop);
}

/**
 * Finds the RouteLegSummary between two consecutive stops if available.
 */
export function getLegBetweenStops(
  routeSummary: RouteSummary | null,
  fromStopId: string,
  toStopId: string
): RouteLegSummary | null {
  if (!routeSummary) return null;
  return (
    routeSummary.legs.find(
      leg => leg.fromStopId === fromStopId && leg.toStopId === toStopId
    ) ?? null
  );
}

export interface DaySubtotal {
  dayId: string;
  stopCount: number;
  distanceMeters: number;
  durationMillis: number;
  dwellMinutes: number;
}

/**
 * Computes per-day driving distance, driving duration, and stop dwell subtotals.
 * A leg departing from stop A toward stop B is counted under stop A's day if both
 * are on the same day, or under stop B's day when traveling between days.
 */
export function computeDaySubtotals(
  trip: RoadTrip,
  routeSummary: RouteSummary | null
): Record<string, DaySubtotal> {
  const result: Record<string, DaySubtotal> = {};
  for (const day of trip.days) {
    result[day.id] = {
      dayId: day.id,
      stopCount: 0,
      distanceMeters: 0,
      durationMillis: 0,
      dwellMinutes: 0,
    };
  }

  for (let i = 0; i < trip.stops.length; i++) {
    const stop = trip.stops[i];
    if (!result[stop.dayId]) {
      result[stop.dayId] = {
        dayId: stop.dayId,
        stopCount: 0,
        distanceMeters: 0,
        durationMillis: 0,
        dwellMinutes: 0,
      };
    }
    result[stop.dayId].stopCount += 1;
    result[stop.dayId].dwellMinutes += stop.dwellMinutes || 0;

    if (i > 0) {
      const prev = trip.stops[i - 1];
      const leg = getLegBetweenStops(routeSummary, prev.id, stop.id);
      if (leg) {
        // Assign incoming leg to the destination stop's day
        result[stop.dayId].distanceMeters += leg.distanceMeters;
        result[stop.dayId].durationMillis += leg.durationMillis;
      }
    }
  }

  return result;
}

export function buildItineraryMarkdown(
  trip: RoadTrip,
  routeSummary: RouteSummary | null,
  unit: DistanceUnit
): string {
  const lines: string[] = [];
  lines.push(`# ${trip.title}`);
  if (trip.subtitle.trim()) lines.push(trip.subtitle.trim());

  const stats: string[] = [`${trip.stops.length} stops`, `${trip.days.length} days`];
  if (routeSummary && routeSummary.totalDistanceMeters > 0) {
    stats.push(formatDistance(routeSummary.totalDistanceMeters, unit));
    stats.push(`${formatDuration(routeSummary.totalDurationMillis)} driving`);
  }
  lines.push(stats.join(' · '));
  lines.push('');

  const subtotals = computeDaySubtotals(trip, routeSummary);
  let globalIdx = 0;

  trip.days.forEach((day, dayIndex) => {
    const dayStops = trip.stops.filter(s => s.dayId === day.id);
    const sub = subtotals[day.id];
    const headerParts = [`Day ${dayIndex + 1}: ${day.title}`];
    if (sub && sub.distanceMeters > 0) {
      headerParts.push(
        `(${formatDistance(sub.distanceMeters, unit)} · ${formatDuration(sub.durationMillis)})`
      );
    }
    lines.push(`## ${headerParts.join(' ')}`);
    if (day.summary.trim()) lines.push(day.summary.trim());
    lines.push('');

    if (dayStops.length === 0) {
      lines.push('_No stops assigned yet._');
      lines.push('');
      return;
    }

    dayStops.forEach(stop => {
      globalIdx += 1;
      const prevStop = globalIdx > 1 ? trip.stops[globalIdx - 2] : null;
      const leg = prevStop ? getLegBetweenStops(routeSummary, prevStop.id, stop.id) : null;
      if (leg) {
        lines.push(
          `  ↓ Drive: ${formatDuration(leg.durationMillis)} · ${formatDistance(leg.distanceMeters, unit)}`
        );
      }
      const meta = [formatDwellMinutes(stop.dwellMinutes)];
      if (stop.bestTime.trim()) meta.push(`Best time: ${stop.bestTime.trim()}`);
      lines.push(`${globalIdx}. **${stop.name}** — ${meta.join(' · ')}`);
      if (stop.formattedAddress) lines.push(`   ${stop.formattedAddress}`);
      if (stop.scenicNote.trim()) lines.push(`   Note: ${stop.scenicNote.trim()}`);
      lines.push('');
    });
  });

  return lines.join('\n').trim();
}

/**
 * Checks whether an error returned by Google Maps Platform SDKs/REST
 * indicates quota exhaustion or billing/auth failure (for Demo Key handling).
 */
export function isQuotaOrAuthError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'object') {
    const rec = err as Record<string, unknown>;
    if (rec.status === 429 || rec.code === 429) return true;
    if (rec.status === 'RESOURCE_EXHAUSTED' || rec.status === 'OVER_QUERY_LIMIT') {
      return true;
    }
  }
  const msg =
    err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  );
}
