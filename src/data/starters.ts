import { StarterTemplate } from '../types/trip';

/**
 * Curated road-trip starter templates.
 * Strictly NO hardcoded coordinates, addresses, ratings, or hours here —
 * every stop is resolved live through Google Maps Places API (Place.searchByText)
 * when loaded.
 */
export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'pacific-coast-classic',
    title: 'Pacific Coast & Big Sur',
    region: 'California Coast',
    subtitle: 'Two days down Highway 1 with ocean overlooks, redwoods, and cliffside bridges.',
    dayTitles: [
      {
        title: 'San Francisco to Santa Cruz',
        summary: 'Coastal bluff pullouts, sea cliffs, and redwood shade before dinner by the pier.',
      },
      {
        title: 'Monterey Bay to Big Sur',
        summary: 'Morning fog clearing over Cypress coves, ending at the iconic coastal bridge.',
      },
    ],
    stops: [
      {
        query: 'Golden Gate Bridge Welcome Center, San Francisco, CA',
        dayIndex: 0,
        category: 'overlook',
        dwellMinutes: 45,
        bestTime: 'Early morning',
        scenicNote: 'Start before commuter traffic builds; east boardwalk offers crisp morning light across the span.',
      },
      {
        query: 'Half Moon Bay State Beach, Half Moon Bay, CA',
        dayIndex: 0,
        category: 'coastal',
        dwellMinutes: 60,
        bestTime: 'Mid-morning',
        scenicNote: 'Stretch your legs on the Coastal Trail bluff path and grab coffee in town off Main Street.',
      },
      {
        query: 'Natural Bridges State Beach, Santa Cruz, CA',
        dayIndex: 0,
        category: 'overnight',
        dwellMinutes: 120,
        bestTime: 'Golden hour',
        scenicNote: 'Watch pelicans skim the sea arch at sunset; stay near West Cliff Drive for an easy morning departure.',
      },
      {
        query: 'Bixby Creek Bridge, Big Sur, CA',
        dayIndex: 1,
        category: 'overlook',
        dwellMinutes: 45,
        bestTime: 'Late morning',
        scenicNote: 'Pull into the north dirt turnout safely off Highway 1 for the classic canyon-and-coastline frame.',
      },
    ],
  },
  {
    id: 'southwest-red-rocks',
    title: 'Utah Red Rock Loop',
    region: 'Colorado Plateau',
    subtitle: 'Desert mesas, sandstone canyons, and scenic switchbacks across southern Utah.',
    dayTitles: [
      {
        title: 'Zion Canyon Entry',
        summary: 'Follow the Virgin River into towering Navajo sandstone walls.',
      },
      {
        title: 'Bryce Rim & High Plateau',
        summary: 'Climb past pine forest to wide amphitheater hoodoo views.',
      },
    ],
    stops: [
      {
        query: 'Springdale, UT',
        dayIndex: 0,
        category: 'city',
        dwellMinutes: 60,
        bestTime: 'Morning',
        scenicNote: 'Refuel and stock water before entering the canyon corridor; scenic main street frames the cliffs.',
      },
      {
        query: 'Canyon Overlook Trail, Zion National Park, UT',
        dayIndex: 0,
        category: 'overlook',
        dwellMinutes: 90,
        bestTime: 'Midday',
        scenicNote: 'Short rocky ridge trail just east of the tunnel rewarding you with sweeping Pine Creek switchback views.',
      },
      {
        query: 'Sunrise Point, Bryce Canyon National Park, UT',
        dayIndex: 1,
        category: 'park',
        dwellMinutes: 90,
        bestTime: 'Sunrise',
        scenicNote: 'Bring a warm layer at elevation; early oblique light makes the limestone spires glow deep amber.',
      },
      {
        query: 'Red Canyon Visitor Center, Panguitch, UT',
        dayIndex: 1,
        category: 'historic',
        dwellMinutes: 45,
        bestTime: 'Afternoon',
        scenicNote: 'Crimson hoodoos flank Scenic Byway 12 right at the road edge—easy photo pullouts before heading west.',
      },
    ],
  },
  {
    id: 'blue-ridge-skyline',
    title: 'Blue Ridge & Skyline Drive',
    region: 'Appalachian Highlands',
    subtitle: 'Rolling ridge-line overlooks, mountain towns, and crisp valley vistas.',
    dayTitles: [
      {
        title: 'Shenandoah Ridgeway',
        summary: 'Unhurried crest cruising with westward overlooks toward the Shenandoah Valley.',
      },
      {
        title: 'Charlottesville to Asheville',
        summary: 'Historic ridge towns opening onto sweeping Pisgah horizons.',
      },
    ],
    stops: [
      {
        query: 'Front Royal, VA',
        dayIndex: 0,
        category: 'city',
        dwellMinutes: 45,
        bestTime: 'Morning',
        scenicNote: 'Northern gateway to Skyline Drive—top off fuel since services thin out along the crest.',
      },
      {
        query: 'Skyland, Shenandoah National Park, VA',
        dayIndex: 0,
        category: 'overnight',
        dwellMinutes: 120,
        bestTime: 'Sunset',
        scenicNote: 'Highest elevation lodge point on the drive with wide west-facing stone terrace views.',
      },
      {
        query: 'Linn Cove Viaduct, Newland, NC',
        dayIndex: 1,
        category: 'overlook',
        dwellMinutes: 60,
        bestTime: 'Late morning',
        scenicNote: 'Walk the short gravel path underneath the curved concrete bridge clinging to Grandfather Mountain.',
      },
      {
        query: 'Craggy Gardens Visitor Center, Barnardsville, NC',
        dayIndex: 1,
        category: 'park',
        dwellMinutes: 90,
        bestTime: 'Afternoon',
        scenicNote: 'High-elevation ridge loop with 360-degree mountain layers; watch for shifting afternoon clouds.',
      },
    ],
  },
];
