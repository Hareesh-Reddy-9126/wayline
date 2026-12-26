import { DistanceUnit, RoadTrip } from '../types/trip';

const STORAGE_KEY_TRIPS = 'wayline.trips.v1';
const STORAGE_KEY_ACTIVE_TRIP = 'wayline.activeTripId.v1';
const STORAGE_KEY_UNIT = 'wayline.unit.v1';
const STORAGE_KEY_BOOTSTRAPPED = 'wayline.bootstrapped.v1';

export interface PersistedState {
  trips: RoadTrip[];
  activeTripId: string | null;
  unit: DistanceUnit;
  hasBootstrapped: boolean;
}

export function loadPersistedState(): PersistedState {
  try {
    const rawTrips = window.localStorage.getItem(STORAGE_KEY_TRIPS);
    const parsedTrips = rawTrips ? (JSON.parse(rawTrips) as unknown) : [];
    const trips = Array.isArray(parsedTrips)
      ? parsedTrips.filter(isValidTrip)
      : [];

    const activeTripId = window.localStorage.getItem(STORAGE_KEY_ACTIVE_TRIP);
    const rawUnit = window.localStorage.getItem(STORAGE_KEY_UNIT);
    const unit: DistanceUnit = rawUnit === 'km' ? 'km' : 'mi';
    const hasBootstrapped =
      window.localStorage.getItem(STORAGE_KEY_BOOTSTRAPPED) === 'true';

    return {
      trips,
      activeTripId:
        activeTripId && trips.some(t => t.id === activeTripId)
          ? activeTripId
          : (trips[0]?.id ?? null),
      unit,
      hasBootstrapped,
    };
  } catch {
    return {
      trips: [],
      activeTripId: null,
      unit: 'mi',
      hasBootstrapped: false,
    };
  }
}

export function saveTrips(trips: RoadTrip[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_TRIPS, JSON.stringify(trips));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function saveActiveTripId(tripId: string | null): void {
  try {
    if (tripId) {
      window.localStorage.setItem(STORAGE_KEY_ACTIVE_TRIP, tripId);
    } else {
      window.localStorage.removeItem(STORAGE_KEY_ACTIVE_TRIP);
    }
  } catch {
    // Ignore storage quota errors silently
  }
}

export function saveDistanceUnit(unit: DistanceUnit): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_UNIT, unit);
  } catch {
    // Ignore storage quota errors silently
  }
}

export function markBootstrapped(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_BOOTSTRAPPED, 'true');
  } catch {
    // Ignore storage quota errors silently
  }
}

function isValidTrip(value: unknown): value is RoadTrip {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.title === 'string' &&
    Array.isArray(v.days) &&
    Array.isArray(v.stops)
  );
}
