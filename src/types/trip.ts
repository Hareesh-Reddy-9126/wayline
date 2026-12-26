export type StopCategory =
  | 'overlook'
  | 'coastal'
  | 'park'
  | 'historic'
  | 'dining'
  | 'overnight'
  | 'city';

export type DistanceUnit = 'mi' | 'km';

export type ActiveTab = 'itinerary' | 'notes' | 'trips';

export type MobilePane = 'planner' | 'map';

export type MapLayerType = 'roadmap' | 'terrain' | 'hybrid';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface RoadTripStop {
  id: string;
  dayId: string;
  /** Google Place ID (allowed to persist long-term per Maps ToS). */
  placeId: string;
  /** Resolved live from Google Maps Places API; cached up to 30 days with fetchedAt. */
  name: string;
  formattedAddress: string;
  location: LatLngPoint;
  fetchedAt: number;
  category: StopCategory;
  dwellMinutes: number;
  scenicNote: string;
  bestTime: string;
}

export interface TripDay {
  id: string;
  title: string;
  summary: string;
}

export interface RouteLegSummary {
  fromStopId: string;
  toStopId: string;
  distanceMeters: number;
  durationMillis: number;
  localizedDistance?: string;
  localizedDuration?: string;
}

export interface RouteSummary {
  totalDistanceMeters: number;
  totalDurationMillis: number;
  legs: RouteLegSummary[];
  optimizedOrder?: number[];
  computedForKey: string;
}

export interface RoadTrip {
  id: string;
  title: string;
  subtitle: string;
  days: TripDay[];
  stops: RoadTripStop[];
  createdAt: number;
  updatedAt: number;
}

export interface StarterStopSeed {
  query: string;
  dayIndex: number;
  category: StopCategory;
  dwellMinutes: number;
  bestTime: string;
  scenicNote: string;
}

export interface StarterTemplate {
  id: string;
  title: string;
  region: string;
  subtitle: string;
  dayTitles: Array<{ title: string; summary: string }>;
  stops: StarterStopSeed[];
}

export const STOP_CATEGORY_LABELS: Record<StopCategory, string> = {
  overlook: 'Overlook',
  coastal: 'Coastal',
  park: 'Park & Trail',
  historic: 'Historic',
  dining: 'Coffee & Food',
  overnight: 'Overnight',
  city: 'Town Center',
};

export const DWELL_OPTIONS = [
  { value: 0, label: 'Pass through' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 hour' },
  { value: 90, label: '1.5 hours' },
  { value: 120, label: '2 hours' },
  { value: 180, label: '3 hours' },
  { value: 240, label: 'Half day' },
  { value: 720, label: 'Overnight' },
];
