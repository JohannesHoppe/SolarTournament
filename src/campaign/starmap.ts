import { msg, t } from '../i18n/i18n';
import type { ArenaId } from '../world/arenas';
import { bars, type Campaign, type Mission, MISSIONS, nextMission, sideTrips } from './campaign';
import { doneJobs, placeOf } from './boardrows';
import { HUNT_PLACES, type HuntPlace } from './finds';
import { AU_KM, atPolar, MOONS, polar, positionOf } from './orrery';
import { empty, openWants, waysTo } from './wants';

/**
 * The star map (drawn by view/starmap, shown by view/board): where the campaign's places lie, which
 * of them the Host has reached, the way the story has taken and the one it takes next, and what
 * waits at a place. The sun stands in the middle and everything at its true distance and in its
 * true direction in the year of the story (campaign/orrery); only the worlds themselves are drawn
 * larger than they are. Only what he has reached has a name; everything else is a faint point, so
 * the map gives nothing of the story away.
 */

/** How far the map is turned against the ecliptic's longitudes (degrees): so that the empty third of the sky lies under what the Host needs, at the foot on the left. */
export const TURN = 145;

/** The planets the story's moons circle: what the map is known by. */
export type PlanetId = 'mercury' | 'venus' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';

/** A place of the campaign on the map. */
export interface MapPlace {
  /** Where it lies: a point about the sun (AU, ecliptic), or a moon's distance from its planet (km) and its direction on the map (degrees, up is 90). The moons go round in days, so where on its circle one stands is ours to choose; its distance is the true one. */
  at: readonly [x: number, y: number] | { planet: PlanetId; km: number; angle: number };
  /** The planet itself is the place (Mercury, Venus): drawn as one. */
  planet?: PlanetId;
  /** How large its world is drawn (map units, 1200 across). */
  radius: number;
  /** The world it lies on, under its name; none where the name says it. */
  world?: string;
  /** The world's tone, for the small bodies drawn from a seed. */
  tone: string;
}
/** How far out in Saturn's rings the arena drifts (km): in the broad, bright ring. */
const IN_THE_RINGS = 107_000;
export const MAP_PLACES: Record<HuntPlace, MapPlace> = {
  mercury: { at: positionOf('mercury'), planet: 'mercury', radius: 9, world: msg('Mercury'), tone: '#9d9186' },
  venus: { at: positionOf('venus'), planet: 'venus', radius: 13, world: 'Venus', tone: '#e2c188' },
  ballroom: { at: { planet: 'earth', km: MOONS.moon, angle: 28 }, radius: 11, world: msg('The Moon'), tone: '#b9b9ba' },
  phobos: { at: { planet: 'mars', km: MOONS.phobos, angle: 24 }, radius: 9, world: 'Phobos', tone: '#8d7f74' },
  boneyard: { at: positionOf('psyche'), radius: 11, world: 'Psyche', tone: '#b9a489' },
  rheasilvia: { at: positionOf('vesta'), radius: 11, world: 'Vesta', tone: '#a8a39b' },
  occator: { at: positionOf('ceres'), radius: 13, world: 'Ceres', tone: '#8f959c' },
  // on the lane from the Belt to Mars
  wall: { at: atPolar(226, 1.95), radius: 6, tone: '#7d8694' },
  io: { at: { planet: 'jupiter', km: MOONS.io, angle: 152 }, radius: 10, world: 'Io', tone: '#d8c25c' },
  europa: { at: { planet: 'jupiter', km: MOONS.europa, angle: 62 }, radius: 10, world: 'Europa', tone: '#d9d2c4' },
  ganymede: { at: { planet: 'jupiter', km: MOONS.ganymede, angle: 338 }, radius: 13, world: 'Ganymede', tone: '#a19a90' },
  callisto: { at: { planet: 'jupiter', km: MOONS.callisto, angle: 128 }, radius: 12, world: 'Callisto', tone: '#8b7a68' },
  enceladus: { at: { planet: 'saturn', km: MOONS.enceladus, angle: 74 }, radius: 8, world: 'Enceladus', tone: '#e8f0f5' },
  rings: { at: { planet: 'saturn', km: IN_THE_RINGS, angle: 344 }, radius: 5, tone: '#d9c49a' },
  titan: { at: { planet: 'saturn', km: MOONS.titan, angle: 146 }, radius: 13, world: 'Titan', tone: '#d99a45' },
  iapetus: { at: { planet: 'saturn', km: MOONS.iapetus, angle: 20 }, radius: 10, world: 'Iapetus', tone: '#a89a8a' },
  miranda: { at: { planet: 'uranus', km: MOONS.miranda, angle: 34 }, radius: 10, world: 'Miranda', tone: '#b7bcc0' },
  triton: { at: { planet: 'neptune', km: MOONS.triton, angle: 30 }, radius: 11, world: 'Triton', tone: '#d6c3bb' },
  // at the edge of the planets' realm, a few AU past Neptune
  derelict: { at: atPolar(166, 35), radius: 6, tone: '#8f8a80' },
  pluto: { at: positionOf('pluto'), radius: 10, world: 'Pluto', tone: '#cbb294' },
  haumea: { at: positionOf('haumea'), radius: 10, world: 'Haumea', tone: '#dfe3e6' },
  eris: { at: positionOf('eris'), radius: 10, world: 'Eris', tone: '#e6e6e4' },
  // the game's own worlds, their distances the story's (docs/campaign/STORY.md, "The worlds")
  lantern: { at: atPolar(350, 200), radius: 11, world: 'Lantern', tone: '#5b5148' },
  granary: { at: atPolar(322, 350), radius: 10, world: 'Granary', tone: '#bcd3e0' },
  hole: { at: atPolar(296, 500), radius: 9, tone: '#0a0a0f' },
};

const onMap = (place: ArenaId | null): place is HuntPlace => place !== null && (HUNT_PLACES as readonly ArenaId[]).includes(place);

/** The story's next job's place, where the map glows; null once the story is flown to its end. */
export function nextPlace(campaign: Campaign): HuntPlace | null {
  const next = nextMission(campaign);
  const place = next && placeOf(next, campaign.step);
  return onMap(place) ? place : null;
}

/** How far a place lies from the sun (AU); a moon a hair behind its planet, by its own distance from it. */
export function sunDistance(place: HuntPlace): number {
  const { at } = MAP_PLACES[place];
  return 'planet' in at ? polar(positionOf(at.planet)).distance + at.km / AU_KM : polar(at).distance;
}

/** The places whose names the Host knows, in the map's order from the sun: where a job was flown, where one waits, and the story's next. */
export function knownPlaces(campaign: Campaign): HuntPlace[] {
  const next = nextPlace(campaign);
  const known = new Set<ArenaId | null>([next, ...[...doneJobs(campaign), ...sideTrips(campaign), ...bars(campaign)].map((mission) => placeOf(mission))]);
  return (Object.keys(MAP_PLACES) as HuntPlace[]).filter((place) => known.has(place)).sort((a, b) => sunDistance(a) - sunDistance(b));
}

/** A stretch of the way: flown, or the one the story takes next. */
export interface Leg {
  from: HuntPlace;
  to: HuntPlace;
  next: boolean;
}
/** The way the story has taken from place to place, each stretch once whichever way it was flown, and the one it takes next. */
export function route(campaign: Campaign): Leg[] {
  const legs: Leg[] = [];
  let at: HuntPlace | null = null;
  const go = (to: ArenaId | null, next: boolean) => {
    if (!onMap(to) || to === at) return;
    const from = at;
    at = to;
    if (!from) return;
    const flown = legs.findIndex((leg) => (leg.from === from && leg.to === to) || (leg.from === to && leg.to === from));
    if (flown >= 0 && !next) return;
    if (flown >= 0) legs.splice(flown, 1);
    legs.push({ from, to, next });
  };
  for (const mission of MISSIONS) if (!mission.side && !mission.pit && campaign.done.includes(mission.id)) go(placeOf(mission), false);
  go(nextPlace(campaign), true);
  return legs;
}

/** What waits at a place: the people to go and see, the jobs not flown yet, those to fly again, and whether it can be flown freely. */
export interface PlaceHolds {
  visits: Mission[];
  jobs: Mission[];
  again: Mission[];
  free: boolean;
}
export function holds(place: HuntPlace, campaign: Campaign, reached: boolean): PlaceHolds {
  const here = (mission: Mission) => placeOf(mission) === place;
  const trips = sideTrips(campaign).filter(here);
  // an errand is somebody's, met in person: it stands with the people
  return { visits: [...bars(campaign).filter(here), ...trips.filter((mission) => mission.errand)], jobs: trips.filter((mission) => !mission.errand), again: doneJobs(campaign).filter(here), free: reached };
}

/** The small sign at a place on the map, or at several that stand as one: where an empty need of the Host's is met, and how many jobs wait; empty where nothing does. */
export function signAt(places: HuntPlace | readonly HuntPlace[], campaign: Campaign): string {
  const here = typeof places === 'string' ? [places] : places;
  const missions = [...bars(campaign), ...sideTrips(campaign)];
  const ways = openWants(campaign)
    .filter((want) => empty(campaign.wants, want))
    .flatMap((want) => waysTo(want, campaign))
    .filter((way) => missions.some((mission) => mission.id === way.to && here.some((place) => placeOf(mission) === place)));
  const waiting = here.reduce((sum, place) => {
    const { visits, jobs } = holds(place, campaign, false);
    return sum + jobs.length + visits.filter((mission) => mission.errand && !ways.some((way) => way.to === mission.id)).length;
  }, 0);
  return [...ways.map((way) => t(way.label)), ...(waiting ? [waiting === 1 ? t('1 job') : t('{n} jobs', { n: waiting })] : [])].join(' · ');
}
