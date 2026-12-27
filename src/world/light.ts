import { pow } from '../detmath';

/**
 * The one light of the game: how bright a place's sun is drawn, from the sunlight that reaches it
 * (W/m², an arena's `sunlight`). An eye settles on whatever light it has, so ten million times
 * less sunlight looks a few times dimmer, never black: a power of the sunlight, set at Earth's.
 * Every place keeps to it within LIGHT_BAND, tournament and story alike (`src/world/mood.test.ts`).
 */
const EARTH_SUNLIGHT = 1361;
const EARTH_SUN = 3.4;
const ADAPTED = 0.06;
export const sunIn = (sunlight: number) => EARTH_SUN * pow(sunlight / EARTH_SUNLIGHT, ADAPTED);

/** How far a place's sun may be set from sunIn, down and up (its own mood, a bright or a dull ground). */
export const LIGHT_BAND = [0.8, 1.3] as const;
/** The most color a place keeps (its grade's saturation), the farthest its tint may lie from none, and the most color lifted into its shadows. */
export const MOST_SATURATION = 0.95;
export const MOST_TINT = 0.1;
export const MOST_LIFT = 0.002;
/** The most light a place's sky throws into its shadows, a share of its sun (both as set, before the ground's own rule). */
export const MOST_FILL = 0.25;
