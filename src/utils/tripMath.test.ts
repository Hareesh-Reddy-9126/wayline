import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOptimizedIntermediateOrder,
  buildItineraryMarkdown,
  computeDaySubtotals,
  formatDistance,
  formatDuration,
  formatDwellMinutes,
  isPlaceCacheFresh,
  isQuotaOrAuthError,
  moveStopByDelta,
  moveStopToDayAndPosition,
  PLACE_CACHE_MAX_AGE_MS,
  reorderStops,
} from './tripMath';
import { RoadTrip, RoadTripStop, RouteSummary } from '../types/trip';

function makeStop(overrides: Partial<RoadTripStop> & { id: string; dayId: string }): RoadTripStop {
  return {
    placeId: `pid-${overrides.id}`,
    name: `Stop ${overrides.id}`,
    formattedAddress: `Address ${overrides.id}`,
    location: { lat: 37.0, lng: -122.0 },
    fetchedAt: 1000,
    category: 'overlook',
    dwellMinutes: 60,
    scenicNote: '',
    bestTime: '',
    ...overrides,
  };
}

test('formatDistance handles miles and kilometers', () => {
  assert.equal(formatDistance(1609.344, 'mi'), '1.0 mi');
  assert.equal(formatDistance(16093.44, 'mi'), '10 mi');
  assert.equal(formatDistance(48280.32, 'mi'), '30 mi');
  assert.equal(formatDistance(4500, 'km'), '4.5 km');
  assert.equal(formatDistance(24600, 'km'), '25 km');
  assert.equal(formatDistance(-10, 'mi'), '—');
});

test('formatDuration handles short, exact hour, and mixed durations', () => {
  assert.equal(formatDuration(20000), '< 1 min');
  assert.equal(formatDuration(42 * 60000), '42 min');
  assert.equal(formatDuration(120 * 60000), '2h');
  assert.equal(formatDuration(65 * 60000), '1h 05m');
});

test('formatDwellMinutes renders human-readable stop durations', () => {
  assert.equal(formatDwellMinutes(0), 'Pass through');
  assert.equal(formatDwellMinutes(45), '45 min stop');
  assert.equal(formatDwellMinutes(60), '1h stop');
  assert.equal(formatDwellMinutes(90), '1.5h stop');
  assert.equal(formatDwellMinutes(720), 'Overnight');
});

test('reorderStops moves items immutably and handles bounds', () => {
  const input = ['a', 'b', 'c', 'd'];
  assert.deepEqual(reorderStops(input, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(reorderStops(input, 3, 1), ['a', 'd', 'b', 'c']);
  assert.deepEqual(reorderStops(input, 1, 1), ['a', 'b', 'c', 'd']);
  assert.deepEqual(reorderStops(input, -1, 2), ['a', 'b', 'c', 'd']);
  assert.deepEqual(input, ['a', 'b', 'c', 'd']);
});

test('moveStopByDelta crosses day boundaries cleanly', () => {
  const stops = [
    makeStop({ id: '1', dayId: 'd1' }),
    makeStop({ id: '2', dayId: 'd1' }),
    makeStop({ id: '3', dayId: 'd2' }),
  ];
  const movedDown = moveStopByDelta(stops, '2', 1);
  assert.deepEqual(
    movedDown.map(s => `${s.id}:${s.dayId}`),
    ['1:d1', '3:d2', '2:d2']
  );
  // Boundary no-op
  const atStart = moveStopByDelta(stops, '1', -1);
  assert.deepEqual(
    atStart.map(s => s.id),
    ['1', '2', '3']
  );
});

test('moveStopToDayAndPosition inserts before target stop and maintains day grouping', () => {
  const stops = [
    makeStop({ id: 'a', dayId: 'd1' }),
    makeStop({ id: 'b', dayId: 'd1' }),
    makeStop({ id: 'c', dayId: 'd2' }),
    makeStop({ id: 'd', dayId: 'd2' }),
  ];
  const moved = moveStopToDayAndPosition(stops, ['d1', 'd2'], 'd', 'd1', 'b');
  assert.deepEqual(
    moved.map(s => `${s.id}:${s.dayId}`),
    ['a:d1', 'd:d1', 'b:d1', 'c:d2']
  );

  const appended = moveStopToDayAndPosition(stops, ['d1', 'd2'], 'a', 'd2', null);
  assert.deepEqual(
    appended.map(s => `${s.id}:${s.dayId}`),
    ['b:d1', 'c:d2', 'd:d2', 'a:d2']
  );
});

test('applyOptimizedIntermediateOrder keeps origin and destination fixed', () => {
  const stops = [
    makeStop({ id: 'start', dayId: 'd1' }),
    makeStop({ id: 'm1', dayId: 'd1' }),
    makeStop({ id: 'm2', dayId: 'd2' }),
    makeStop({ id: 'm3', dayId: 'd2' }),
    makeStop({ id: 'end', dayId: 'd2' }),
  ];
  const opt = applyOptimizedIntermediateOrder(stops, [2, 0, 1]);
  assert.deepEqual(
    opt.map(s => `${s.id}:${s.dayId}`),
    ['start:d1', 'm3:d1', 'm1:d2', 'm2:d2', 'end:d2']
  );
});

test('computeDaySubtotals and buildItineraryMarkdown aggregate legs and notes', () => {
  const trip: RoadTrip = {
    id: 't1',
    title: 'Coast Loop',
    subtitle: 'Two easy days',
    days: [
      { id: 'd1', title: 'North Shore', summary: 'Cliff pullouts.' },
      { id: 'd2', title: 'South Bay', summary: 'Harbor lunch.' },
    ],
    stops: [
      makeStop({ id: 's1', dayId: 'd1', name: 'Harbor', dwellMinutes: 30, scenicNote: 'Foggy sunrise.' }),
      makeStop({ id: 's2', dayId: 'd1', name: 'Lighthouse', dwellMinutes: 60, scenicNote: 'Whale watching.' }),
      makeStop({ id: 's3', dayId: 'd2', name: 'Cove', dwellMinutes: 90, scenicNote: 'Calm tide pools.' }),
    ],
    createdAt: 1,
    updatedAt: 1,
  };

  const route: RouteSummary = {
    totalDistanceMeters: 80467.2, // 50 mi
    totalDurationMillis: 90 * 60000,
    computedForKey: 'k',
    legs: [
      { fromStopId: 's1', toStopId: 's2', distanceMeters: 32186.88, durationMillis: 40 * 60000 },
      { fromStopId: 's2', toStopId: 's3', distanceMeters: 48280.32, durationMillis: 50 * 60000 },
    ],
  };

  const subtotals = computeDaySubtotals(trip, route);
  assert.equal(subtotals.d1.stopCount, 2);
  assert.equal(subtotals.d1.dwellMinutes, 90);
  assert.equal(subtotals.d1.durationMillis, 40 * 60000);
  assert.equal(subtotals.d2.stopCount, 1);
  assert.equal(subtotals.d2.durationMillis, 50 * 60000);

  const md = buildItineraryMarkdown(trip, route, 'mi');
  assert.match(md, /# Coast Loop/);
  assert.match(md, /Day 1: North Shore/);
  assert.match(md, /40 min · 20 mi/);
  assert.match(md, /Whale watching\./);
  assert.match(md, /Day 2: South Bay/);
});

test('isPlaceCacheFresh enforces 30-day TTL', () => {
  const now = 1_700_000_000_000;
  assert.equal(isPlaceCacheFresh(now - 1000, now), true);
  assert.equal(isPlaceCacheFresh(now - PLACE_CACHE_MAX_AGE_MS - 1, now), false);
  assert.equal(isPlaceCacheFresh(0, now), false);
});

test('isQuotaOrAuthError detects 429 and RESOURCE_EXHAUSTED', () => {
  assert.equal(isQuotaOrAuthError({ status: 429 }), true);
  assert.equal(isQuotaOrAuthError({ status: 'RESOURCE_EXHAUSTED' }), true);
  assert.equal(isQuotaOrAuthError(new Error('OverQuotaMapError')), true);
  assert.equal(isQuotaOrAuthError(new Error('No results found')), false);
});
