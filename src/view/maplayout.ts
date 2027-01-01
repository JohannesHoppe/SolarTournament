import { MAP_PLACES, type MapPlace, type PlanetId, TURN } from '../campaign/starmap';
import { AU_KM, positionOf } from '../campaign/orrery';
import { HUNT_PLACES, type HuntPlace } from '../campaign/finds';
import { cos, exp, hypot, log, sin } from '../detmath';
import { msg } from '../i18n/i18n';

/**
 * The star map's geometry: a camera over the solar system, from the whole of it down to one
 * planet's moons, where every world lands on screen, which places melt into their planet (or the
 * planets into the sun) when they are too close together to tell apart, and where their names find
 * room. Distances are true at every zoom; only the worlds are drawn at least as large as they need
 * to be seen. Numbers in and out, no page: view/starmap draws it, view/board puts the buttons on it.
 */

/** Where the camera looks (AU, the map's axes, y up) and how many AU reach from its middle to the edge of the frame. */
export interface Camera {
  x: number;
  y: number;
  span: number;
}
/** The free part of the screen the map is laid out for: its middle, half its smaller side less the names' room, and the size of a map unit (px). */
export interface Frame {
  cx: number;
  cy: number;
  reach: number;
  unit: number;
  width: number;
  height: number;
}

/** A planet as the map draws it. */
export interface Planet {
  id: PlanetId;
  name: string;
  /** Its true radius (km), and how large it is drawn at least (map units) from afar and among its moons. */
  km: number;
  far: number;
  near: number;
  /** Its real map (public/assets/planets), else its colors from pole to pole. */
  map?: string;
  tones?: readonly string[];
  /** Its ring: how many of its radii it reaches, how flat it is seen, how far it leans (degrees), how broad (of its radius) and its tone. */
  ring?: { reach: number; flat: number; lean: number; broad: number; tone: string };
}
export const PLANETS: readonly Planet[] = [
  { id: 'mercury', name: msg('Mercury'), km: 2_440, far: 9, near: 9, tones: ['#b3a89c', '#9d9186', '#80756b'] },
  { id: 'venus', name: 'Venus', km: 6_052, far: 13, near: 13, tones: ['#f0dcb0', '#e2c188', '#c79f62'] },
  { id: 'earth', name: msg('Earth'), km: 6_371, far: 14, near: 34, map: 'earth-day-1k.jpg' },
  { id: 'mars', name: 'Mars', km: 3_390, far: 12, near: 40, map: 'mars-1k.jpg' },
  { id: 'jupiter', name: 'Jupiter', km: 69_911, far: 20, near: 42, map: 'giant-1k.jpg' },
  { id: 'saturn', name: 'Saturn', km: 58_232, far: 17, near: 22, map: 'saturn-1k.jpg', ring: { reach: 2.05, flat: 0.3, lean: 16, broad: 0.42, tone: '#d9c49a' } },
  { id: 'uranus', name: 'Uranus', km: 25_362, far: 15, near: 38, tones: ['#c9eef0', '#9fdbe0', '#7fc2cc'], ring: { reach: 1.75, flat: 0.24, lean: 98, broad: 0.05, tone: '#9fb8c4' } },
  { id: 'neptune', name: msg('Neptune'), km: 24_622, far: 15, near: 34, tones: ['#7fa8e8', '#3f6fd0', '#2a4fa8'] },
];

/** The sun, drawn this large at every zoom (map units). */
export const SUN_RADIUS = 20;

/** The three sights of the whole: out to the Belt, out past Pluto, out to the farthest place there is (AU). */
export const LEVELS = [
  { id: 'inner', name: msg('Inner planets'), span: 3.35 },
  { id: 'outer', name: msg('Outer planets'), span: 50 },
  { id: 'edge', name: msg('Beyond Pluto'), span: 530 },
] as const;
/** How far a planet's moons are looked at from (km from the planet to the frame's edge). */
const MOON_SPANS: Partial<Record<PlanetId, number>> = { earth: 520_000, mars: 13_500, jupiter: 2_150_000, saturn: 1_420_000, uranus: 185_000, neptune: 490_000 };
/** Iapetus lies three times as far out as Titan: seen from farther off. */
const IAPETUS_SPAN = 4_300_000;
/** The closest and the farthest the camera goes (AU). */
export const NEAREST = 8e-5;
export const FARTHEST = 700;

const [COS, SIN] = [cos((TURN * Math.PI) / 180), sin((TURN * Math.PI) / 180)];
/** A point about the sun, turned into the map (see TURN). */
export const turned = ([x, y]: readonly [number, number]): [number, number] => [x * COS - y * SIN, x * SIN + y * COS];
export const planetAt = (id: PlanetId) => turned(positionOf(id));
/** Where a place lies on the map (AU). */
export function placeAt(place: HuntPlace): [number, number] {
  const { at } = MAP_PLACES[place];
  if (!('planet' in at)) return turned(at);
  const [x, y] = planetAt(at.planet);
  const [r, angle] = [at.km / AU_KM, (at.angle * Math.PI) / 180];
  return [x + cos(angle) * r, y + sin(angle) * r];
}
/** The planet a place circles, if it does. */
export function homeOf(place: HuntPlace): PlanetId | null {
  const at: MapPlace['at'] = MAP_PLACES[place].at;
  return 'planet' in at ? at.planet : null;
}

/** Pixels an AU. */
export const scaleOf = (camera: Camera, frame: Frame) => frame.reach / camera.span;
export function onScreen([x, y]: readonly [number, number], camera: Camera, frame: Frame): [number, number] {
  const scale = scaleOf(camera, frame);
  return [frame.cx + (x - camera.x) * scale, frame.cy - (y - camera.y) * scale];
}

/** How large a planet is drawn (px): its true size once that is seen, before that growing gently from its size afar to its size among its moons. */
export function planetRadius(planet: Planet, camera: Camera, frame: Frame): number {
  const among = MOON_SPANS[planet.id];
  const outer = LEVELS[1].span;
  const near = among ? Math.min(1, Math.max(0, log(outer / camera.span) / log(outer / (among / AU_KM)))) : 0;
  // the last stretch only, so the planets keep their size over the inner and the outer sight
  const grown = (planet.far + (planet.near - planet.far) * near * near * near) * frame.unit;
  // among its moons never so large that the innermost of them would touch it (on a small screen)
  const innermost = Math.min(...HUNT_PLACES.map((place) => MAP_PLACES[place].at).map((at) => ('planet' in at && at.planet === planet.id && at.km > planet.km * 2 ? at.km : Infinity)));
  const room = Math.min(grown, ((innermost / AU_KM) * scaleOf(camera, frame) * 0.6) / (planet.ring?.reach ?? 1));
  const close = Math.max(0, near * 10 - 9);
  return Math.max(among ? grown + (room - grown) * close : grown, (planet.km / AU_KM) * scaleOf(camera, frame));
}

/** The room (map units) a world needs from its planet's rim, or a planet from the sun's, to stand as one of its own. */
const APART = 16;

export interface Spot {
  /** Its place, planet or group: what its button is known by. */
  id: string;
  x: number;
  y: number;
  radius: number;
}
export interface PlaceSpot extends Spot {
  place: HuntPlace;
}
export interface PlanetSpot extends Spot {
  id: PlanetId;
  planet: Planet;
  /** The places that melt into it at this zoom. */
  holds: HuntPlace[];
}
export interface Sight {
  sun: Spot & { holds: HuntPlace[]; planets: PlanetId[] };
  planets: PlanetSpot[];
  places: PlaceSpot[];
}

/** Which worlds stand on their own at this zoom, and which have melted into their planet or into the sun. */
export function sight(camera: Camera, frame: Frame): Sight {
  const [sx, sy] = onScreen([0, 0], camera, frame);
  // drawn smaller the farther the whole is, so it never outshines Jupiter beside it
  const far = Math.min(1, Math.max(0, log(camera.span / LEVELS[0].span) / log(LEVELS[1].span / LEVELS[0].span)));
  const sun: Sight['sun'] = { id: 'sun', x: sx, y: sy, radius: SUN_RADIUS * (1 - 0.45 * far) * frame.unit, holds: [], planets: [] };
  const apart = APART * frame.unit;
  // from beyond Pluto the whole known system is one name: what crowds about the sun there has melted into it
  const crowd = 32 * Math.min(1, Math.max(0, log(camera.span / LEVELS[1].span) / log(LEVELS[2].span / LEVELS[1].span))) * frame.unit;
  const clear = (x: number, y: number, radius: number) => hypot(x - sx, y - sy) > sun.radius + radius * 0.5 + apart * 0.6 + crowd;
  const planets: PlanetSpot[] = [];
  for (const planet of PLANETS) {
    const [x, y] = onScreen(planetAt(planet.id), camera, frame);
    const radius = planetRadius(planet, camera, frame);
    if (clear(x, y, radius)) planets.push({ id: planet.id, planet, x, y, radius, holds: [] });
    else sun.planets.push(planet.id);
  }
  const places: PlaceSpot[] = [];
  for (const place of HUNT_PLACES) {
    const { planet: itself, radius: size } = MAP_PLACES[place];
    const home = homeOf(place) ?? itself;
    const planet = planets.find((one) => one.id === home);
    if (home && !planet) {
      sun.holds.push(place);
      continue;
    }
    let [x, y] = onScreen(placeAt(place), camera, frame);
    let radius = size * frame.unit;
    if (planet && itself) radius = planet.radius;
    else if (planet) {
      let out = hypot(x - planet.x, y - planet.y);
      // the arena in the rings stands on the ring as it is drawn, once the moon beside it stands apart
      const ring = place === 'rings' ? planet.planet.ring : undefined;
      if (ring) {
        out = (MAP_PLACES.enceladus.at as { km: number }).km / AU_KM * scaleOf(camera, frame);
        const lean = (ring.lean * Math.PI) / 180;
        const reach = planet.radius * (ring.reach - ring.broad / 2);
        [x, y] = [planet.x + cos(lean) * reach, planet.y + sin(lean) * reach];
      }
      if (out < planet.radius * (planet.planet.ring?.reach ?? 1) + apart) {
        planet.holds.push(place);
        continue;
      }
    } else if (!clear(x, y, radius)) {
      sun.holds.push(place);
      continue;
    }
    places.push({ id: place, place, x, y, radius });
  }
  return { sun, planets, places };
}

/** Whether a spot lies in the free part of the screen. */
export const inFrame = ({ x, y }: Spot, frame: Frame) => Math.abs(x - frame.cx) < frame.width / 2 - 12 && Math.abs(y - frame.cy) < frame.height / 2 - 12;

/** The sight of the whole that shows a place, the closest one that does. */
export function levelOf(place: HuntPlace): Camera {
  const home = homeOf(place);
  const at = home ? planetAt(home) : placeAt(place);
  const out = hypot(at[0], at[1]);
  return { x: 0, y: 0, span: (LEVELS.find((level) => out < level.span) ?? LEVELS[2]).span };
}
/** The sight in which a place stands on its own: its planet with its moons, else the whole. */
export function cameraFor(place: HuntPlace): Camera {
  const home = homeOf(place);
  if (home) return moonsOf(home, place === 'iapetus' ? IAPETUS_SPAN : undefined);
  const level = levelOf(place);
  // beyond Pluto as close as its own distance allows
  return level.span === LEVELS[2].span ? { ...level, span: Math.min(level.span, 1.6 * hypot(...placeAt(place))) } : level;
}
/** A planet with its moons; one without any keeps the sight it has. */
export function moonsOf(id: PlanetId, km = MOON_SPANS[id] ?? 0): Camera {
  const [x, y] = planetAt(id);
  return { x, y, span: km / AU_KM };
}
/** What the map opens on: among a planet's moons where the way stays there, else the sight of the whole that holds both ends of the story's next stretch; where the frame is so small that the next place would melt into the sun, as close as both ends allow. */
export function opening(from: HuntPlace | null, next: HuntPlace | null, frame: Frame): Camera {
  if (!next) return { x: 0, y: 0, span: LEVELS[1].span };
  const home = homeOf(next);
  if (home && from && homeOf(from) === home) return cameraFor(next);
  const [a, b] = [levelOf(next), levelOf(from ?? next)];
  const whole = a.span > b.span ? a : b;
  if (spotOf(next, sight(whole, frame)).id !== 'sun') return whole;
  const out = [next, from ?? next].map((place) => hypot(...(homeOf(place) ? planetAt(homeOf(place)!) : placeAt(place))));
  return { ...whole, span: Math.min(whole.span, 1.3 * Math.max(...out)) };
}

/** A flight of the camera, by its share 0 to 1: the closer end stays the still point, so nothing swims past; between two far closeups it draws back in the middle to where both are seen. */
export function flight(from: Camera, to: Camera): (share: number) => Camera {
  const distance = hypot(to.x - from.x, to.y - from.y);
  if (distance > 6 * Math.max(from.span, to.span)) {
    const middle: Camera = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, span: distance };
    const [out, into] = [flight(from, middle), flight(middle, to)];
    return (share) => (share < 0.5 ? out(share * 2) : into(share * 2 - 1));
  }
  const near = from.span < to.span ? from : to;
  const far = near === from ? to : from;
  return (share) => {
    if (share <= 0) return from;
    if (share >= 1) return to;
    const span = from.span * exp(log(to.span / from.span) * share);
    // how far the still point stands from the frame's middle, in frames
    const off = near === from ? share : 1 - share;
    return { x: near.x + ((far.x - near.x) / far.span) * off * span, y: near.y + ((far.y - near.y) / far.span) * off * span, span };
  };
}

/** The camera zoomed by a factor (over 1 comes closer) about a point of the screen; a world under the point is taken by its middle, so it stays in sight all the way down to its moons. */
export function zoomed(camera: Camera, factor: number, x: number, y: number, frame: Frame): Camera {
  const span = Math.min(FARTHEST, Math.max(NEAREST, camera.span / factor));
  const { sun, planets, places } = sight(camera, frame);
  const under = [...planets, ...places, sun].find((spot) => hypot(spot.x - x, spot.y - y) < spot.radius + 14 * frame.unit);
  const [px, py] = under ? [under.x, under.y] : [x, y];
  const scale = scaleOf(camera, frame);
  const [wx, wy] = [camera.x + (px - frame.cx) / scale, camera.y - (py - frame.cy) / scale];
  const after = frame.reach / span;
  return held({ x: wx - (px - frame.cx) / after, y: wy + (py - frame.cy) / after, span });
}
/** The camera moved by so many pixels. */
export function moved(camera: Camera, dx: number, dy: number, frame: Frame): Camera {
  const scale = scaleOf(camera, frame);
  return held({ ...camera, x: camera.x - dx / scale, y: camera.y + dy / scale });
}
/** Never so far off that nothing is left in sight. */
function held(camera: Camera): Camera {
  const out = hypot(camera.x, camera.y);
  const most = LEVELS[2].span;
  return out <= most ? camera : { ...camera, x: (camera.x / out) * most, y: (camera.y / out) * most };
}

/** Where a name stands beside its world. */
export type Side = 'left' | 'right' | 'above' | 'below';
const SIDES: readonly Side[] = ['right', 'left', 'above', 'below'];
/** A name to set: its world, and the size of its lines together (px). */
export interface Name {
  spot: Spot;
  width: number;
  height: number;
  /** It may be left out where there is no room for it. */
  optional?: boolean;
}
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
/** How far a name stands off its world's rim beside it, and above or below it (px a map unit). */
export const OFF_SIDE = 13;
export const OFF_POLE = 10;
/** How far a name keeps from a world that is not its own (px a map unit), or it reads as that world's. */
const CLEAR = 12;

export function boxOf({ spot, width, height }: Name, side: Side, unit: number): Box {
  const across = spot.radius + OFF_SIDE * unit;
  const up = spot.radius + OFF_POLE * unit;
  const left = side === 'right' ? spot.x + across : side === 'left' ? spot.x - across - width : spot.x - width / 2;
  const top = side === 'below' ? spot.y + up : side === 'above' ? spot.y - up - height : spot.y - height / 2;
  return { left, top, right: left + width, bottom: top + height };
}

/** Sets the names one after the other, the most important first, each on the side where it covers least: no other name, no world, none of the page's panels (`taken`), nothing past the frame. Null for one left out. */
export function setNames(names: readonly Name[], worlds: readonly Spot[], taken: readonly Box[], frame: Frame): (Side | null)[] {
  const set: Box[] = [...taken];
  const edge: Box = { left: frame.cx - frame.width / 2, top: frame.cy - frame.height / 2, right: frame.cx + frame.width / 2, bottom: frame.cy + frame.height / 2 };
  return names.map((name) => {
    let best: { side: Side; cost: number; box: Box } | null = null;
    for (const side of SIDES) {
      const box = boxOf(name, side, frame.unit);
      let cost = name.width * name.height - overlap(box, edge);
      for (const other of set) cost += 2 * overlap(box, other);
      for (const world of worlds) {
        if (world.id === name.spot.id) continue;
        const out = world.radius + CLEAR * frame.unit;
        cost += 1.5 * overlap(box, { left: world.x - out, top: world.y - out, right: world.x + out, bottom: world.y + out });
      }
      if (!best || cost < best.cost - 1) best = { side, cost, box };
    }
    if (name.optional && best!.cost > 1) return null;
    set.push(best!.box);
    return best!.side;
  });
}

/** A stretch of the way: a gentle bow, always to the same side of the flight, from rim to rim (start, the bend's handle, end); null where both ends are one spot. */
export function bow(from: Spot, to: Spot): readonly [number, number, number, number, number, number] | null {
  const length = hypot(to.x - from.x, to.y - from.y);
  if (length < from.radius + to.radius + 16) return null;
  const mx = (from.x + to.x) / 2 + (to.y - from.y) * 0.16;
  const my = (from.y + to.y) / 2 - (to.x - from.x) * 0.16;
  const start = towards(from.x, from.y, mx, my, from.radius + 5);
  const end = towards(to.x, to.y, mx, my, to.radius + 9);
  return [start[0], start[1], mx, my, end[0], end[1]];
}
function towards(x: number, y: number, tx: number, ty: number, by: number): [number, number] {
  const length = hypot(tx - x, ty - y);
  return [x + ((tx - x) / length) * by, y + ((ty - y) / length) * by];
}

/** Where a place is to be found at this zoom: its own world, else the planet or the sun it has melted into. */
export function spotOf(place: HuntPlace, { sun, planets, places }: Sight): Spot {
  return places.find((spot) => spot.place === place) ?? planets.find((planet) => planet.holds.includes(place)) ?? sun;
}
