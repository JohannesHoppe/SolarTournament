import * as THREE from 'three';
import { colliderBox } from '../assets';
import { Randomizer, textSeed } from '../random';
import { throwsShadows } from './shadows';
import { Surface, tangentDirections } from './surface';
import { boxContact, rayBox } from './boxes';
import { SHAPE_FILL } from './shapes';
import { weldFrost } from './worldship';
import { opticalDepth, SIGHT_DEPTH, type Air } from './air';
import type { FractureSet } from './fracture';
import type { Branch } from './crack';
import { massOf } from './bodies';
import type { JunkBuild } from './junk';
import { cbrt, cos, hypot, pow, sin } from '../detmath';
import { applyAxisAngle, setFromAxisAngle, slerp } from '../detthree';
import { hill, hillTide, inboundIn, kepler, type HillFrame } from './orbits';
import { pyramidOf, type Ceiling } from './ceiling';
import { Alike } from './alike';
import { drawnGround } from './groundlod';
import type { ScrapeGround } from './traces';
import { FIELD_RADIUS } from './size';

export { FIELD_RADIUS };
/** How fast a rock of the belt turns about its own axis (rad/s, a turn in about 2.6 minutes): slow, but the tip of a long rock sweeps. */
export const SPIN_RATE = 0.04;
/** The fragments of a piece that breaks into smaller copies of whole shapes (the junk of the Satellite Junkyard) are this much smaller than their parent; rock and ice split into pieces of themselves instead (see world/fracture). */
const FRAGMENT_SCALE = 0.55;
/** A rock breaks twice at most: rock, fragments, and their fragments, which are gone when they break. */
export const MAX_GENERATION = 2;
/**
 * The smallest pieces (MAX_GENERATION) crumble to dust this long after they broke off (s of
 * field time): rubble does not pile up over a round, so the field keeps track of few pieces,
 * while the fragments of a rock, the cover the field offers, stay. Decided by the field time
 * alone, so every browser loses the same piece at the same field time without a message.
 */
export const CRUMBLE_AFTER = 90;
/** How long a crumbled piece is still seen, shrinking into its dust (s): it collides with nothing any more. */
export const CRUMBLE_SECONDS = 2;
/**
 * Speed fragments fly apart with (units/s, 60 % to 140 % of it), on top of the parent's drift
 * and its spin: the energy a break puts into a rock is about the same whatever its size, so its
 * pieces part slower the heavier it was, by the inverse square root of its mass. A piece of
 * FRAGMENT_REFERENCE (20 m) flies apart at FRAGMENT_SPEED (7.5 m/s), a smaller one no faster, a
 * 30 m one at 4 m/s, a 100 m one at 0.7 m/s, the belt's largest (350 m) at 10 cm/s: a big rock
 * cracks and its pieces drift apart slowly, still cover where it stood. Siblings of one break
 * part through each other however slowly (see world/contacts), and they keep circling with
 * their rock's orbit together, so nothing needs them faster.
 */
const FRAGMENT_SPEED = 150;
const FRAGMENT_REFERENCE = 400;

/** How fast the pieces of a rock of `meanRadius` (units) fly apart (see FRAGMENT_SPEED). */
export function fragmentSpeed(meanRadius: number): number {
  const ratio = FRAGMENT_REFERENCE / Math.max(meanRadius, FRAGMENT_REFERENCE);
  return FRAGMENT_SPEED * ratio * Math.sqrt(ratio);
}
/** How fast a piece of a broken rock tumbles besides its parent's spin: up to this share of the layout's spin, about an axis of its own. */
const FRAGMENT_TUMBLE = 1;
/** Rocks farther than this many of their mean radii from the camera are drawn in less detail (about 5° of the view). */
const FAR_LEVEL = 12;
/**
 * Rocks farther than this many of their mean radii, and at least IMPOSTOR_MIN, are drawn as a
 * billboard (see view/impostor): small enough on screen that a flat, camera-facing sprite looks
 * the same as the shape it stands in for.
 */
const IMPOSTOR_LEVEL = 80;
/**
 * The nearest a field piece switches to its billboard (units, 7 km), however small it is (a
 * fragment of a fragment, a chunk of ice): farther than a fight reaches across the largest
 * arena, so the switch is never seen. Within it a small piece draws its far mesh (a few hundred
 * triangles; the Rings' 136 ice chunks are the most of them). The belt beyond the arena chooses
 * its billboards by itself (see world/belt).
 */
export const IMPOSTOR_MIN = 140000;

/** How far (units) from the camera a field piece of `meanRadius` draws as its billboard (see IMPOSTOR_LEVEL, IMPOSTOR_MIN). */
export function impostorDistance(meanRadius: number): number {
  return Math.max(meanRadius * IMPOSTOR_LEVEL, IMPOSTOR_MIN);
}

/**
 * A mining charge breaks a rock up to this mean radius at once (units, 80 m): a few hundred
 * kilograms of the Rockborn's blasting gel in a borehole crack a loose pile of rubble held
 * together by its own weak gravity. A bigger rock takes more of them, by its volume (see
 * AsteroidField.charge).
 */
export const CHARGE_CRACKS = 1600;
/** Hit points of a solid piece (the hulk of a wreck): beyond any number of shots in a round, and never counted down. */
const SOLID = 1000;
/**
 * How deep a piece set down on its ground sinks into it (see FieldLayout.rest): between the two shares
 * of SINK of its height, a different share for each, as boulders lie bedded in dust. Two
 * resting pieces never meet (see world/contacts), so a boulder in its ground's solid box stays put.
 */
const SINK = [0.12, 0.3] as const;
/** Spreads the shares of the pieces' sinking evenly (the golden ratio's fraction). */
const SINK_SPREAD = 0.618034;

/** The kinds of shapes a field is built from: rocks, ice, the debris of a station, the hull sections of a wreck. */
export type TemplateKind = 'rock' | 'ice' | 'debris' | 'hull' | 'rack';

/**
 * A ray's nearest hit (see AsteroidField.raycast): the rock (null for the well's body or an obstacle),
 * the distance along the ray, and the center of what it hit (of rock spanning a track, see
 * Placement.spanned, the part met); `part` when it met what stands on the piece (a rig, a buoy: see
 * attach), not the piece itself.
 */
export type RayHit = { asteroid: Asteroid | null; distance: number; center: THREE.Vector3; part?: boolean };

/**
 * The shapes of one kind: `near` is what is drawn up close, `far` (optional) replaces it afar,
 * `impostor` (optional) a billboard for the farthest LOD level; `box` shapes collide as their
 * collider box itself. `collision` (optional), parallel to `near`, is what a shape's surface is
 * measured from (see world/surface): the full-detail geometry, so collisions stay identical
 * however light `near` is drawn; without it, `near` itself is measured (a shape that is never
 * simplified for drawing, or a test field that does not care). `reliefs`: for a box shape, its top
 * as a ground of hills and hollows (see Relief), by the shape's index. `builds` gives for a shape
 * the function that builds its looks the first time the field places it: its `near` entry then only
 * stands in for it with what the field measures (its collider box), so a session never builds what
 * it never shows (the campaign's places).
 */
export type TemplateSet = { near: THREE.Object3D[]; far: THREE.Object3D[]; impostor?: THREE.Object3D[]; collision?: THREE.Object3D[]; box?: boolean; fracture?: FractureSet; reliefs?: readonly (Relief | null)[]; builds?: readonly ((() => THREE.Object3D) | null)[] };

/**
 * A massive body at the center of an arena or near it (a planet, a black hole): it pulls with
 * `surfaceGravity` (units/s²) at its `radius` (units), falling off with the square of the
 * distance, blocks beams and sight, and a ship that touches it is lost.
 */
export interface Well {
  position: THREE.Vector3;
  radius: number;
  surfaceGravity: number;
  /**
   * The radius (units) of the real body whose pull this is, where the game draws it smaller
   * (Jupiter, see world/arenas): the pull falls off with the square of the distance from that
   * body's center, its surface lying where the well's own does, so over the few kilometers of an
   * arena it barely changes, as near the real planet. Without, the well's own radius.
   */
  body?: number;
}

/** A well's pull (units/s²) at `distance` (units) from its center (see Well.body). */
export function wellPull(well: Well, distance: number): number {
  if (well.body === undefined) return (well.surfaceGravity * well.radius * well.radius) / (distance * distance);
  const reach = well.body + distance - well.radius;
  return (well.surfaceGravity * well.body * well.body) / (reach * reach);
}

/** The distance from a well's center (units) at which it pulls with `accel` (units/s²): where a drive of that thrust outpulls it. */
export function wellReach(well: Well, accel: number): number {
  const at = well.body ?? well.radius;
  return well.radius - at + at * Math.sqrt(well.surfaceGravity / accel);
}

/** Something besides rocks that stands in the field, blocks the line of sight and sets off a torpedo (the President's battleship). */
export interface Obstacle {
  /** How far along the ray from `origin` along the normalized `direction` it lies, within `max`; null when not. */
  ray(origin: THREE.Vector3, direction: THREE.Vector3, max: number): number | null;
  /** Its center, for whatever flies around it. */
  readonly position: THREE.Vector3;
  /** Whether a sphere touches it. */
  touches(center: THREE.Vector3, radius: number): boolean;
  /** Whether a point lies in a space open through it (a hangar of the battleship). */
  within(point: THREE.Vector3): boolean;
  /** Pushes a sphere out of it, if it touches: the outward normal (and `center` moved onto it), otherwise null. */
  push(center: THREE.Vector3, radius: number, normal: THREE.Vector3): THREE.Vector3 | null;
  /** How fast it moves (units/s), for what bounces off it. */
  readonly velocity: THREE.Vector3;
}

/** Where a generated piece lies (units, over the horizon plane as its layout says) and its scale over the template. */
export interface Spot {
  x: number;
  z: number;
  scale: number;
}

/** A piece placed by hand: a template of a kind at a position and turn, with the template's own size times `scale`. */
export interface Placement {
  kind: TemplateKind;
  type: number;
  scale: number;
  position: THREE.Vector3;
  orientation: THREE.Quaternion;
  /** Solid pieces never break and give no points. */
  solid: boolean;
  /** Pieces of one structure (the world ship, its halves held by the keel's girder; the junkyard's hub) share a weld: they move as one body, never against each other (see AsteroidField.welded). */
  weld?: number;
  /** A world's ground under a place (see world/vesta): ships fly over it, and a racing line keeps over it without bowing round it as round a rock. */
  ground?: boolean;
  /** A piece spanning a race's track overhead (an arch of ice across the Crack's rift, see world/crack): its racing line runs under it without bowing round it as round a rock. */
  spanned?: boolean;
}

/**
 * A race course's own shape (see formPoint in game/race): a circuit laid as a race track, or a
 * track over a world's ground from a start to a finish, its points along it, the indices among
 * them where its gates stand and where it splits into two ways (see world/crack).
 */
export type CourseForm = { form: 'circuit'; layout: CircuitName } | { form: 'track'; points: readonly THREE.Vector3[]; gates: readonly number[]; branches?: readonly Branch[] };
/** The circuits of game/race a course may be laid as. */
export type CircuitName = 'grand' | 'sweep';

/**
 * How a field is built. Everything follows from it and the seed, so every browser builds the
 * same field for the same layout; `key` names it in snapshots.
 */

export interface FieldLayout {
  key: string;
  seed: number;
  kind: TemplateKind;
  count: number;
  /** Scale over the template (the templates have mean radii of 40 to 55 m). */
  minScale: number;
  maxScale: number;
  /** Rocks lie within this distance of the center (units), but not closer than `inner`. */
  radius: number;
  inner: number;
  /** Half the thickness of a flat disk in the horizon plane (units); a ball when absent. */
  flat?: number;
  /** How far the flat disk lies above the horizon plane (units; below when negative): a field on a ground. */
  lift?: number;
  /**
   * Pieces in the open space above and below the disk, after the disk's: `count` of them, of a
   * scale from `minScale` to `maxScale`, from `from` to `to` (units) above or below the horizon
   * plane (either side by chance), within `radius` of the center's vertical axis.
   */
  open?: { count: number; minScale: number; maxScale: number; from: number; to: number; radius: number };
  /**
   * The rocks circle the center: about the vertical axis or each about an axis of its own
   * (crossing orbits), at `speed` (units/s) or, with a well, on the circular orbit its gravity
   * holds them on (Kepler), its plane through the well's center.
   */
  orbit?: { axis: 'vertical' | 'random'; speed?: number };
  /**
   * The field rides a circular orbit about a planet (the Satellite Junkyard's, 5,000 km over
   * Earth): its pieces move in the frame riding it (see world/orbits hill), the planet's pull
   * taken out but for its tide. The pieces laid out circle the field's center on bounded
   * relative orbits (no drift along the orbit; up and across they swing by up to `swing` times
   * their distance a radian of the orbit); a `crossing` share of them instead fly orbits that
   * cross the field at `speed` (units/s), each through where it was laid out at a field time
   * between `from` and `to` (s), in a direction of its own.
   */
  hill?: { frame: HillFrame; swing: number; crossing: number; speed: number; from: number; to: number };
  /** How fast each rock turns about itself (rad/s). */
  spin: number;
  /** Hits a rock withstands: 4 plus one per this many units of mean radius. */
  toughness: number;
  /** Pieces placed by hand (the hulk of a wreck). */
  placements?: Placement[];
  well?: Well;
  /** The shape of the race's course here (see formPoint in game/race); without one, the loop round the center. */
  course?: CourseForm;
  /** A place on a world's surface: the world's pull there, straight down along -y (units/s²), the same everywhere in the place. */
  fall?: number;
  /**
   * A ground the generated pieces lie on, its height (units) at (x, z): each piece set down on it,
   * bedded in it a share of its height from `sink[0]` to `sink[1]` (SINK where absent, see AsteroidField.rest).
   */
  rest?: { ground: (x: number, z: number) => number; sink?: readonly [number, number] };
  /** Where the generated pieces lie, and how large each is, in their order, for a place whose ground shows them (Ganymede's craters round what fell there): instead of by chance. */
  spots?: readonly Spot[];
  /** The air of a planet the arena dips into (see world/air): its haze hides, brakes and heats. */
  air?: Air;
  /** Columns of gas rising from the ground that shove whatever flies in them upwards (Triton's geysers, see Column). */
  columns?: readonly Column[];
}

/**
 * A column of gas rising from `at` on the ground to `height` over it (units), `radius` wide: it
 * pushes whatever flies in it straight up with `push` (units/s²) on its axis at its foot, less
 * towards its edge and its top; the same on every browser, as gravity is.
 */
export interface Column {
  at: THREE.Vector3;
  radius: number;
  height: number;
  push: number;
  /** How far the wind has bent the column aside at its top (units), by the square of the way up as its jet is drawn (see world/plumes). */
  lean: THREE.Vector3;
}
export interface Asteroid {
  id: string;
  object: THREE.Object3D;
  /** Its shape, that shape's number and its scale: kept here and never in the object's `userData`, which three.js serializes whole whenever the object is cloned. */
  template: Template;
  type: number;
  scale: number;
  /** Radius of the bounding sphere. */
  radius: number;
  /** Average of the three semi-axes, used for gravity and effects. */
  meanRadius: number;
  /** Laser hits the rock withstands before it breaks apart. */
  hitPoints: number;
  /** The field time of its last hit (-Infinity before the first), for the lead's sync of the field: a count with a hit that may still be on its way is left to it (see world/fieldsync). */
  lastHit: number;
  generation: number;
  kind: TemplateKind;
  /** Never breaks and gives no points (see SOLID). */
  solid: boolean;
  /** Collides as a box (the hull of a wreck): `semiAxes` are its half extents; otherwise as its measured surface, or without one as an ellipsoid. */
  box: boolean;
  /** A box whose top is a ground of hills and hollows (see Relief): it collides as that ground over the box's footprint. */
  relief: Relief | null;
  spinAxis: THREE.Vector3;
  spinRate: number;
  velocity: THREE.Vector3;
  /** The rock circles the field's center about this axis at this rate (rad/s); zero for a rock that only drifts. */
  orbitAxis: THREE.Vector3;
  orbitRate: number;
  /**
   * The strength of the well it circles on its own orbit (units³/s², see world/orbits kepler):
   * a piece of a field circling a well's center as its gravity holds it (FieldLayout.orbit
   * without a speed); once it drifts off its circle (a knock, a break) it flies the conic its
   * motion gives it, its drift taken in the frame its orbit turns. Zero for every other piece.
   */
  orbitMu: number;
  /** The frame riding a circular orbit it moves in (see FieldLayout.hill), or null. */
  hill: HillFrame | null;
  /** Field time (s) its present motion starts from (when it came into being, or the blow or knock that last set its motion), and its position and orientation then. */
  born: number;
  /** Field time (s) it broke off the piece it came from (0 for a piece of the layout); no motion changes it. */
  brokeOff: number;
  /** Field time (s) it crumbles to dust (see CRUMBLE_AFTER), from when it broke off, whatever moved it since; Infinity for a piece that lasts. */
  wornOut: number;
  /** Field time (s) it is gone: worn out, or swallowed by the well its conic falls into (see AsteroidField.fallsIn), whichever comes first. */
  crumbles: number;
  basePosition: THREE.Vector3;
  baseOrientation: THREE.Quaternion;
  /** Ellipsoid in the object's own coordinates. */
  center: THREE.Vector3;
  semiAxes: THREE.Vector3;
  /** A rock's measured surface around `center`, which its collisions and rays use; null for a piece that collides as its ellipsoid or box. */
  surface: Surface | null;
  /** World matrix inverse, refreshed every update. */
  inverse: THREE.Matrix4;
  /**
   * What last changed this piece's motion: the seed of the comet that shoved it (see shove),
   * RAMMED for the President's battleship (or a piece broken off one it rammed), or null for a
   * piece that moves as the field was laid out; KNOCKED for one another piece or a ring struck
   * (see world/contacts).
   */
  shovedBy: number | null;
  /** The structure it is welded into (see Placement.weld), or null for a piece on its own. */
  weld: number | null;
  /** A world's ground (see Placement.ground). */
  ground?: boolean;
  /** Spanning a track overhead (see Placement.spanned). */
  spanned?: boolean;
  /** What a piece of junk is built of and how far it is grown from its template (see world/junk): a hull punches through its sheets and strikes its core; null for every other piece. */
  junk: { build: JunkBuild; scale: number } | null;
  /** The field's revision when it last appeared or jumped (see AsteroidField.revision). */
  appeared: number;
  /**
   * A correction eased in (see world/fieldsync): from field time `from` on, the piece is drawn
   * and collides `offset` away from where its motion puts it and turned by `turn`, both fading
   * out over EASE_SECONDS; null for none. Where its motion puts it is what every browser shares.
   */
  ease: { offset: THREE.Vector3; turn: THREE.Quaternion; from: number } | null;
}

/** How long a correction of a piece's place by the lead's sync is eased in (s, see Asteroid.ease): a gentle glide, never a jump. */
export const EASE_SECONDS = 1;

/** A piece's fall into a well is looked for on this grid of field time (s, the contacts' step, see world/contacts). */
const SWALLOW_STEP = 0.1;
/** A periapsis farther ahead than this many of those steps (about 3,500 years) is never reached in any field: the halving in goneAt stays within 42 steps. */
const MAX_SWALLOW_STEPS = 1_099_511_627_776;
/**
 * A piece whose conic passes the hole's center within this many of its horizon's radii is
 * caught (see goneAt): a real hole takes whatever comes within twice its horizon's radius (its
 * marginally bound orbit; nothing passing closer swings out again), so a piece with too little
 * angular momentum falls in instead of slinging round the hole.
 */
const CAPTURE = 2;

/** How the layout placed a root of the field (see AsteroidField.rebuildFamily). */
interface Origin {
  kind: TemplateKind;
  type: number;
  template: Template;
  scale: number;
  position: THREE.Vector3;
  spinAxis: THREE.Vector3;
  spinRate: number;
  velocity: THREE.Vector3;
  orbitAxis: THREE.Vector3;
  orbitRate: number;
  solid: boolean;
  baseOrientation: THREE.Quaternion;
  weld: number | null;
}

/** The root a piece broke off from (its id up to the first dot: the layout's piece). */
export const rootOf = (id: string): string => {
  const dot = id.indexOf('.');
  return dot < 0 ? id : id.slice(0, dot);
};

/**
 * A rock as it travels over the network: where it stands follows from the seed, the field
 * time and when it broke off its parent, so only those travel.
 */
export type AsteroidState = {
  id: string;
  hp: number;
  /** field time the rock was born (s) */
  b: number;
};

/** The whole field for a player who joins a running tournament. */
export type FieldState = {
  /** the layout's key (see FieldLayout) */
  k: string;
  /** field time (s) */
  t: number;
  a: AsteroidState[];
  /** every rock broken so far and the field time it broke, so its fragments start where they did */
  x: { id: string; b: number }[];
  /** those of them gone to dust without pieces of their own (crumbled, or ground by a comet's head) */
  d?: string[];
  /** the pieces a comet or the battleship shoved and the pieces broken off them (see Asteroid.shovedBy), with their motion since */
  m?: ShovedState[];
};

/**
 * A field's snapshot cut into parts, each of whole families (a root and every piece it broke
 * into, see rootOf) and each listing no more than `bytes` of them as JSON (the first no more
 * than `first`, which leaves room for what its message carries besides), unless one family alone
 * is larger: a heavily broken field is far more than one message may carry (see net/session,
 * sendSync). Every part carries the layout's key and the field time; joined again (see
 * joinParts) they are the snapshot, its lists in another order.
 */
export function fieldParts(state: FieldState, bytes: number, first = bytes): FieldState[] {
  const families = new Map<string, { a: AsteroidState[]; x: FieldState['x']; d: string[]; m: ShovedState[] }>();
  const family = (id: string) => {
    const root = rootOf(id);
    return families.get(root) ?? families.set(root, { a: [], x: [], d: [], m: [] }).get(root)!;
  };
  for (const rock of state.a) family(rock.id).a.push(rock);
  for (const broken of state.x) family(broken.id).x.push(broken);
  for (const id of state.d ?? []) family(id).d.push(id);
  for (const moved of state.m ?? []) family(moved.id).m.push(moved);
  const parts: FieldState[] = [];
  let part: FieldState | null = null;
  let size = 0;
  for (const lists of families.values()) {
    const own = JSON.stringify(lists).length;
    if (!part || size + own > (parts.length === 1 ? first : bytes)) {
      part = { k: state.k, t: state.t, a: [], x: [], d: [], m: [] };
      parts.push(part);
      size = JSON.stringify(part).length;
    }
    part.a.push(...lists.a);
    part.x.push(...lists.x);
    part.d!.push(...lists.d);
    part.m!.push(...lists.m);
    size += own;
  }
  return parts.length ? parts : [{ ...state, a: [], x: [], d: [], m: [] }];
}

/** The snapshot whose parts these are (see fieldParts): the first's key and field time, every part's lists joined. */
export function joinParts(parts: readonly FieldState[]): FieldState {
  return { k: parts[0].k, t: parts[0].t, a: parts.flatMap((p) => p.a), x: parts.flatMap((p) => p.x), d: parts.flatMap((p) => p.d ?? []), m: parts.flatMap((p) => p.m ?? []) };
}

/** A piece's motion since a comet or the battleship shoved it: the field time of the blow, its position, drift, orientation and spin then (axis and rate), and who shoved it (the comet's seed, or RAMMED). */
export type ShovedState = { id: string; b: number; p: number[]; v: number[]; q: number[]; s: number[]; c: number };

/** The shover of a piece the President's battleship rammed (see Asteroid.shovedBy): never a comet's seed, which is a whole number from 0 up. */
export const RAMMED = -1;

/** The shover of a piece another piece of the field struck, or a ring (see world/contacts): never a comet's seed either. */
export const KNOCKED = -2;

/** Rounds each value to `digits` places, as a piece's motion travels (see blowState). */
const rounded = (values: number[], digits: number) => values.map((v) => +v.toFixed(digits));
const carried = new THREE.Vector3();
const easing = new THREE.Quaternion();

/**
 * A piece's motion after a blow at field time `time` (the battleship's ram, a contact), as it
 * goes into the field and to the other browsers: from `center` on, its center flying at
 * `velocity` (in the world) and turning at `spin` (axis times rate, rad/s; it keeps its own axis
 * when it stops), shoved by `by`. Its drift is what is left of that velocity once its orbit
 * carries it (see positionAt). Field time to the millisecond, place to 0.5 mm, drift to 0.05
 * mm/s, orientation and spin to a millionth: far finer than any browser tells pieces apart.
 */
export function blowState(piece: Asteroid, time: number, center: THREE.Vector3, velocity: THREE.Vector3, spin: THREE.Vector3, by: number): ShovedState {
  carried.copy(piece.orbitAxis).multiplyScalar(piece.orbitRate).cross(center);
  const rate = spin.length();
  const axis = rate > 1e-9 ? [spin.x / rate, spin.y / rate, spin.z / rate] : piece.spinAxis.toArray();
  return {
    id: piece.id,
    b: +time.toFixed(3),
    p: rounded(center.toArray(), 2),
    v: rounded([velocity.x - carried.x, velocity.y - carried.y, velocity.z - carried.z], 3),
    q: rounded(piece.object.quaternion.toArray(), 6),
    s: rounded([...axis, rate], 6),
    c: by,
  };
}

/**
 * A piece's motion as it has it (see ShovedState), for a snapshot and the lead's sync of the
 * field (see world/fieldsync): at full precision (some 340 bytes), so another browser's piece
 * plays on exactly as this one's, contact for contact.
 */
export function motionOf(a: Asteroid): ShovedState {
  return { id: a.id, b: a.born, p: a.basePosition.toArray(), v: a.velocity.toArray(), q: a.baseOrientation.toArray(), s: [...a.spinAxis.toArray(), a.spinRate], c: a.shovedBy ?? KNOCKED };
}

/**
 * The tumble a blow adds to a piece's spin (into `target`, rad/s as axis times rate): the moment
 * of the change `change` of its center's velocity, struck at `arm` from its center, over the
 * moment of inertia of a ball as large (2/5 m r²), at most `limit` more.
 */
export function blowSpin(piece: Asteroid, arm: THREE.Vector3, change: THREE.Vector3, limit: number, target: THREE.Vector3): THREE.Vector3 {
  const radius = piece.meanRadius;
  return target
    .crossVectors(arm, change)
    .divideScalar(0.4 * radius * radius)
    .clampLength(0, limit)
    .addScaledVector(piece.spinAxis, piece.spinRate);
}

/** Directions a rock's or an ellipsoid's outline is laid out in (see outline): evenly over the sphere, about 13° apart. */
const OUTLINE_POINTS = 256;
/** How far around each of those directions the farthest point is looked for (rad, 5°, in OUTLINE_PROBES directions): the corners of a broken piece stand out between them. */
const OUTLINE_REACH = 0.087;
const OUTLINE_PROBES = 6;
const outlineSide = new THREE.Vector3();
const outlineAcross = new THREE.Vector3();
const probed = new THREE.Vector3();

/** Turns `direction` (a unit vector) to where the surface reaches farthest close around it. */
function toCorner(surface: Surface, direction: THREE.Vector3) {
  tangentDirections(direction, outlineSide, outlineAcross);
  const from = direction.clone();
  let farthest = surface.radius(direction);
  for (let k = 0; k < OUTLINE_PROBES; k++) {
    const around = (k / OUTLINE_PROBES) * Math.PI * 2;
    probed.copy(from).addScaledVector(outlineSide, cos(around) * OUTLINE_REACH).addScaledVector(outlineAcross, sin(around) * OUTLINE_REACH).normalize();
    const reach = surface.radius(probed);
    if (reach <= farthest) continue;
    farthest = reach;
    direction.copy(probed);
  }
}

/** Each shape's outline, by its measured surface or its semi-axes. */
const outlines = new WeakMap<object, Float32Array>();

/**
 * A piece's outline: points on its surface in its object's own coordinates (xyz, a flat list),
 * OUTLINE_POINTS of them in directions spread evenly around its center (each turned to the corner
 * close by, see toCorner) for a measured surface or an ellipsoid, the eight corners of a box. What a body far larger than the piece is held
 * against (the President's battleship, see game/fleet); kept for each shape.
 */
export function outline(piece: Pick<Asteroid, 'surface' | 'semiAxes' | 'center' | 'box'>): Float32Array {
  const key = piece.surface ?? piece.semiAxes;
  let points = outlines.get(key);
  if (points) return points;
  const directions: THREE.Vector3[] = [];
  if (piece.box) for (let k = 0; k < 8; k++) directions.push(new THREE.Vector3(k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1).multiply(piece.semiAxes));
  else {
    for (let k = 0; k < OUTLINE_POINTS; k++) {
      // a spiral down the sphere, each turn by the golden angle
      const y = 1 - (2 * k + 1) / OUTLINE_POINTS;
      const around = k * Math.PI * (3 - Math.sqrt(5));
      const direction = new THREE.Vector3(cos(around) * Math.sqrt(1 - y * y), y, sin(around) * Math.sqrt(1 - y * y));
      if (piece.surface) toCorner(piece.surface, direction);
      directions.push(piece.surface ? direction.multiplyScalar(piece.surface.radius(direction)) : direction.multiply(piece.semiAxes));
    }
  }
  points = new Float32Array(directions.flatMap((d) => d.add(piece.center).toArray()));
  outlines.set(key, points);
  return points;
}

interface Template {
  object: THREE.Object3D;
  center: THREE.Vector3;
  semiAxes: THREE.Vector3;
  /** Template scale, the object's own size factor before field scaling. */
  scale: number;
  /** The same shape in less detail, or null. */
  far: THREE.Object3D | null;
  /** A billboard for the farthest LOD level, or null (see view/impostor). */
  impostor: THREE.Object3D | null;
  /** Collides as its box (see Asteroid.box). */
  box: boolean;
  /** Its box's top as a ground (see Asteroid.relief). */
  relief: Relief | null;
  /** The measured surface of a shape without a collider box (see Asteroid.surface). */
  surface: Surface | null;
  /** The mean of the semi-axes (template units, unscaled); a piece's from its share of the whole shape's volume. */
  mean: number;
  /** Where the object's origin lies in its whole shape's frame (template units): the shape's own origin for a whole shape, a piece's centroid for a piece (see world/fracture). */
  centroid: THREE.Vector3;
  /** Boxes of the shape that reach beyond its ellipsoid (a satellite's wing, see world/shapes), in its object's own frame; collide as what stands on a piece does (see AsteroidField.attach). */
  parts: Attachment[];
  /** What a piece of the Satellite Junkyard's junk is built of (see world/junk); null for every other shape. */
  junk: JunkBuild | null;
  /** Builds the shape's looks the first time it is placed, `object` standing in for them till then (see TemplateSet.builds); null once built or for a shape built at once. */
  build?: (() => THREE.Object3D) | null;
}

/** Builds a shape's looks where they are not built yet (see Template.build). */
function buildLooks(template: Template) {
  if (!template.build) return;
  template.object = template.build();
  template.build = null;
}

/** The path of a piece in its shape's fracture tree from its id (`12.2.0`: piece 0 of piece 2 of rock 12), [] for a whole rock. */
export const piecePath = (id: string): number[] => id.split('.').slice(1).map(Number);

const u = new THREE.Vector3();
const v = new THREE.Vector3();
const point = new THREE.Vector3();
const pull = new THREE.Vector3();
/** A ground's normal in its own frame (see groundBelow). */
const groundNormal = new THREE.Vector3();
const sight = new THREE.Vector3();
/** The rock of the last cast (see AsteroidField.cast), null for the well, an obstacle or nothing; and the center of what it hit. */
let castRock: Asteroid | null = null;
/** Whether castRock was met on what stands on it, and whether rayInto's last hit was (see RayHit.part). */
let castPart = false;
let rayPart: Attachment | null = null;
/** The middle of the part of a piece spanning a track that castRock was met on (see RayHit). */
const castMiddle = new THREE.Vector3();
let castCenter: THREE.Vector3 | null = null;

/** Whether a piece stands where its place set it for good, as the ring stations do (IMMOVABLE): a world's ground, and what the Boneyard stands on it (the racks, the depot's modules); a piece striking it bounces off and never knocks it loose, and a comet's head breaks up on it without moving it (see game/comet). */
export function anchored(piece: Asteroid): boolean {
  return !!piece.ground || piece.kind === 'rack';
}

/**
 * The field of an arena: few, huge rocks (or chunks of ice, or the debris of a station, or the
 * hull of a wreck) that take a lot of fire before they break apart and pull ships gently
 * towards them, and maybe a massive body (see Well). Layout and fragments come from seeded
 * randomness, so every client produces the same field and the same fragments for the same
 * rock id. Where a rock stands and how it is turned is computed from the field time, not
 * added up frame by frame, so browsers that share the field time see the same field whatever
 * their frame rate.
 */
export class AsteroidField {
  readonly group = new THREE.Group();
  readonly asteroids = new Map<string, Asteroid>();
  /** Field time (s): runs with the game; online, the lead browser's field time is shared. */
  clock = 0;
  /** Per welded structure: the first of its pieces and the pose it was laid out in, from which the structure's motion is read (see weldMotion). */
  private readonly weldHomes = new Map<number, { id: string; position: THREE.Vector3; quaternion: THREE.Quaternion }>();
  /**
   * The share of FAR_LEVEL at which rocks switch to less detail (see view/quality): a cheaper
   * picture draws the full relief only closer up. The switch to a billboard (IMPOSTOR_LEVEL)
   * stays fixed regardless, far enough out that it is never seen happening. Only the picture:
   * collisions use the full shapes.
   */
  private detail = 1;
  /** Rocks broken so far, with the field time each broke (for snapshot). */
  private readonly broken = new Map<string, number>();
  /** Per welded structure: the way its frost takes from where it is now back to where it was laid out, which place keeps (see world/worldship, weldFrost). */
  private readonly frosts = new Map<number, THREE.Matrix4>();
  /** Those of them gone to dust without pieces of their own (see crumble, pulverize). */
  private readonly dust = new Set<string>();
  /** Crumbled pieces still seen, shrinking into their dust (see CRUMBLE_SECONDS): a copy of each piece's picture, the piece gone from the field. */
  private readonly crumbling: { piece: Asteroid; shell: THREE.Object3D; scale: THREE.Vector3 }[] = [];
  /** The pieces the last crumble took (see crumble), reused. */
  private readonly crumbled: Asteroid[] = [];
  private readonly templates: Record<TemplateKind, Template[]>;
  /** The layout of the field as generated, from which restore rebuilds it. */
  layout: FieldLayout | null = null;
  /** The massive body of the arena, if it has one. */
  well: Well | null = null;
  /** The strength of the well the pieces circle on their own orbits (see Asteroid.orbitMu), 0 for none. */
  private orbitMu = 0;
  /** The frame riding a circular orbit the field moves in (see FieldLayout.hill), or null: its tide is in the field's gravity, its turn in what a moving body feels (see world/hover outside). */
  hill: HillFrame | null = null;
  /** The pull of the world a place lies on, straight down (units/s²; see FieldLayout.fall). */
  fall = 0;
  /** The pieces that are a world's ground (see Placement.ground), for the hover field (see groundBelow). */
  private readonly grounds: Asteroid[] = [];
  /** The columns that shove (see FieldLayout.columns). */
  columns: readonly Column[] = [];
  /** The air of the arena, if it dips into a planet's (see world/air). */
  air: Air | null = null;
  /** Something else in the field that blocks the line of sight and torpedoes, if a round has one. */
  obstacle: Obstacle | null = null;

  /**
   * Each set's `far` holds the same shapes in less detail, drawn for rocks beyond FAR_LEVEL;
   * `impostor`, a billboard drawn beyond IMPOSTOR_LEVEL. Collisions always use the full shapes
   * (`collision`, or `near` itself without one).
   */
  constructor(sets: Record<TemplateKind, TemplateSet>) {
    const templates = (set: TemplateSet) =>
      set.near.map((object, i): Template => {
        // the surface is measured from the full-detail shape when one is given, so collisions
        // stay identical however light the drawn mesh is; a box piece is its whole box, a rock
        // fills only part of it
        const reference = set.collision?.[i] ?? object;
        const box = colliderBox(reference);
        // rounded to whole units, so tiny floating point differences between browsers vanish
        const center = box.getCenter(new THREE.Vector3()).round();
        let collider = false;
        object.traverse((o) => (collider ||= !!o.userData.collider));
        return {
          object,
          center,
          semiAxes: box.getSize(new THREE.Vector3()).multiplyScalar(0.5 * (set.box ? 1 : SHAPE_FILL)).round(),
          scale: Math.max(object.scale.x, object.scale.y, object.scale.z),
          far: set.far[i] ?? null,
          impostor: set.impostor?.[i] ?? null,
          box: !!set.box,
          relief: set.reliefs?.[i] ?? null,
          // a shape without a computed collider is measured: a rock collides where it is seen
          surface: set.box || collider ? null : new Surface(reference, center),
          mean: 0,
          centroid: new THREE.Vector3(),
          parts: ((object.userData.parts ?? []) as { center: THREE.Vector3; half: THREE.Vector3 }[]).map((part) => attachment(new THREE.Matrix4().makeTranslation(part.center), part.half)),
          junk: (object.userData.junk as JunkBuild | undefined) ?? null,
          build: set.builds?.[i] ?? null,
        };
      });
    this.templates = { rock: templates(sets.rock), ice: templates(sets.ice), debris: templates(sets.debris), hull: templates(sets.hull), rack: templates(sets.rack) };
    for (const list of Object.values(this.templates)) for (const t of list) t.mean = (t.semiAxes.x + t.semiAxes.y + t.semiAxes.z) / 3;
    this.fractures = { rock: sets.rock.fracture, ice: sets.ice.fracture, debris: sets.debris.fracture, hull: sets.hull.fracture, rack: sets.rack.fracture };
  }

  /**
   * Builds what `layouts` place and nothing has placed yet (see TemplateSet.builds), a shape a
   * task, so the page answers in between: before an online tournament connects, since a pause of
   * CUT_OFF_MS (net/session) at the start of a round would cut this browser off from the others.
   */
  async prepare(layouts: readonly FieldLayout[]) {
    for (const template of new Set(layouts.flatMap(({ placements = [] }) => placements.map(({ kind, type }) => this.templates[kind][type])))) {
      if (!template.build) continue;
      await new Promise((next) => setTimeout(next));
      buildLooks(template);
    }
  }

  /** How each kind breaks along its shapes' fracture trees, if it does (see world/fracture). */
  private readonly fractures: Record<TemplateKind, FractureSet | undefined>;
  /** The templates of the pieces placed so far, by kind, shape and path. */
  private readonly pieces = new Map<string, Template>();

  /** The template of a piece of a shape (see world/fracture): its meshes, measured surface and mean radius from its share of the whole shape's volume. */
  private pieceTemplate(kind: TemplateKind, type: number, path: number[]): Template {
    const key = `${kind}:${type}:${path.join('.')}`;
    let template = this.pieces.get(key);
    if (template) return template;
    const whole = this.templates[kind][type];
    const piece = this.fractures[kind]!.piece(type, path);
    template = {
      object: piece.near,
      center: new THREE.Vector3(),
      semiAxes: piece.semiAxes,
      scale: whole.scale,
      far: piece.far,
      impostor: null,
      box: false,
      relief: null,
      surface: piece.surface,
      mean: whole.mean * cbrt(piece.share),
      centroid: piece.centroid,
      parts: [],
      junk: null,
    };
    this.pieces.set(key, template);
    return template;
  }

  generate(layout: FieldLayout) {
    // what stands on the pieces belongs to a layout (see attach)
    if (this.layout?.key !== layout.key) this.attachments.clear();
    this.layout = layout;
    this.well = layout.well ?? null;
    // a well at the field's center whose pull falls off as its own (see Well.body): the pieces fly about it as two bodies do
    const twoBodies = layout.well && layout.orbit && layout.orbit.speed === undefined && layout.well.body === undefined && layout.well.position.lengthSq() === 0;
    this.orbitMu = twoBodies ? layout.well!.surfaceGravity * layout.well!.radius * layout.well!.radius : 0;
    this.hill = layout.hill?.frame ?? null;
    this.fall = layout.fall ?? 0;
    this.columns = layout.columns ?? [];
    this.air = layout.air ?? null;
    this.clear();
    this.clock = 0;
    const r = new Randomizer(layout.seed);
    const direction = new THREE.Vector3();
    this.scatter(r, layout, 0, layout.count, layout.minScale, layout.maxScale, (position) => {
      if (layout.flat === undefined) {
        direction.set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
        const inner = layout.inner / layout.radius;
        position.copy(direction).multiplyScalar(layout.radius * cbrt(inner * inner * inner + (1 - inner * inner * inner) * r.nextFloat()));
      } else {
        // evenly over the disk's area
        const angle = r.range(0, Math.PI * 2);
        const distance = Math.sqrt(r.range(layout.inner * layout.inner, layout.radius * layout.radius));
        position.set(cos(angle) * distance, (layout.lift ?? 0) + r.range(-layout.flat, layout.flat), sin(angle) * distance);
      }
    });
    const open = layout.open;
    if (open) {
      // above or below the disk, evenly over the area within the open pieces' radius
      this.scatter(r, layout, layout.count, open.count, open.minScale, open.maxScale, (position) => {
        const angle = r.range(0, Math.PI * 2);
        const distance = Math.sqrt(r.nextFloat()) * open.radius;
        const height = r.range(open.from, open.to) * (r.nextFloat() < 0.5 ? -1 : 1);
        position.set(cos(angle) * distance, height, sin(angle) * distance);
      });
    }
    // the pieces of the shapes in the field are cut in the background, before any of them breaks
    const fracture = this.fractures[layout.kind];
    if (fracture) for (const type of new Set([...this.asteroids.values()].map((a) => a.type))) fracture.prefetch(type, []);
    for (const [i, piece] of (layout.placements ?? []).entries()) {
      const id = `h${i}`;
      this.add(id, piece.kind, piece.type, this.templates[piece.kind][piece.type], piece.scale, 0, 0, piece.position, new THREE.Vector3(0, 1, 0), new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0, piece.solid);
      const asteroid = this.asteroids.get(id)!;
      asteroid.baseOrientation.copy(piece.orientation).multiply(asteroid.object.quaternion);
      asteroid.weld = piece.weld ?? null;
      if (piece.spanned) asteroid.spanned = true;
      if (piece.ground) {
        asteroid.ground = true;
        this.grounds.push(asteroid);
      }
      // a welded body's frost and plating ride on it as it drifts (see world/worldship)
      if (asteroid.weld !== null) this.frosts.set(asteroid.weld, weldFrost(asteroid.object, asteroid.weld));
      this.place(asteroid);
      if (asteroid.weld !== null && !this.weldHomes.has(asteroid.weld)) this.weldHomes.set(asteroid.weld, { id, position: asteroid.object.position.clone(), quaternion: asteroid.object.quaternion.clone() });
    }
    this.standAlike();
    this.roots.length = 0;
    this.origins.clear();
    for (const a of this.asteroids.values()) {
      this.roots.push(a.id);
      this.origins.set(a.id, { ...a, position: a.basePosition.clone(), spinAxis: a.spinAxis.clone(), velocity: a.velocity.clone(), orbitAxis: a.orbitAxis.clone(), baseOrientation: a.baseOrientation.clone() });
    }
  }

  /** The instances of the pieces of a shape drawn together (see world/alike), of this layout. */
  private readonly alikes = new THREE.Group();

  /** Draws the placed pieces of every shape marked `userData.alike` (never moving, never breaking) as instances. */
  private standAlike() {
    const places = new Map<THREE.Object3D, THREE.Matrix4[]>();
    for (const { object, template } of this.asteroids.values()) {
      const shape = template.object;
      if (!shape.userData.alike) continue;
      const list = places.get(shape);
      if (list) list.push(object.matrixWorld.clone());
      else places.set(shape, [object.matrixWorld.clone()]);
    }
    for (const [shape, list] of places) this.alikes.add(new Alike(shape, list));
    if (places.size) this.group.add(this.alikes);
  }

  /** The pieces the layout placed, in order: each the root of the family of the pieces it breaks into (see world/fieldsync). */
  readonly roots: string[] = [];
  /** How each root was placed, to place it again (see revive). */
  private readonly origins = new Map<string, Origin>();

  /**
   * Bumped whenever a piece appears or jumps (a break's pieces, a sync's correction set at once):
   * each piece keeps the revision it last did so (Asteroid.appeared), so a cable it now lies
   * across knows it did not sweep through it (see game/cable).
   */
  revision = 0;

  /** A family of pieces (see roots) as this field has it: those standing, those broken with the field time each broke, and which of these went to dust (see crumble, pulverize). */
  familyOf(root: string): { alive: Asteroid[]; broken: [string, number][]; dust: string[] } {
    const alive = [...this.asteroids.values()].filter((a) => rootOf(a.id) === root);
    const broken = [...this.broken].filter(([id]) => rootOf(id) === root);
    return { alive, broken, dust: broken.flatMap(([id]) => (this.dust.has(id) ? [id] : [])) };
  }

  /**
   * Builds a family again from its root as the layout placed it, broken where `breaks` say (each
   * id and the field time it broke, parents first), those in `dust` gone to dust without pieces:
   * what another browser has of it (a solid piece never breaks, so it stays as it is). Its pieces are new, with the motion their breaks give them.
   */
  rebuildFamily(root: string, breaks: readonly (readonly [string, number])[], dust: readonly string[] = []) {
    const origin = this.origins.get(root);
    if (!origin || origin.solid) return;
    for (const a of this.familyOf(root).alive) {
      this.group.remove(a.object);
      this.asteroids.delete(a.id);
    }
    for (const [id] of this.familyOf(root).broken) {
      this.broken.delete(id);
      this.heard.delete(id);
      this.dust.delete(id);
    }
    const a = this.add(root, origin.kind, origin.type, origin.template, origin.scale, 0, 0, origin.position, origin.spinAxis.clone(), origin.velocity.clone(), origin.orbitAxis.clone(), origin.orbitRate, origin.solid, origin.spinRate);
    a.baseOrientation.copy(origin.baseOrientation);
    a.weld = origin.weld;
    this.place(a);
    const ordered = [...breaks].sort((x, y) => x[0].split('.').length - y[0].split('.').length);
    for (const [id, at] of ordered) this.destroy(id, at, !dust.includes(id));
  }

  /** The motion the layout gave a root, as a piece's motion travels (who shoved it aside: a root taking it is shoved by nobody again). */
  originOf(root: string): ShovedState | null {
    const origin = this.origins.get(root);
    if (!origin) return null;
    return { id: root, b: 0, p: origin.position.toArray(), v: origin.velocity.toArray(), q: origin.baseOrientation.toArray(), s: [...origin.spinAxis.toArray(), origin.spinRate], c: KNOCKED };
  }

  /**
   * Adds `count` pieces of the layout's kind, ids from `first` on, of a scale between `min` and
   * `max`, each where `place` puts it, with a few attempts to keep them apart; the sequence is
   * seeded, so it stays deterministic.
   */
  private scatter(r: Randomizer, layout: FieldLayout, first: number, count: number, min: number, max: number, place: (position: THREE.Vector3) => void) {
    const templates = this.templates[layout.kind];
    const position = new THREE.Vector3();
    for (let i = first; i < first + count; i++) {
      const type = r.nextInt() % templates.length;
      const spot = layout.spots?.[i];
      const scale = spot ? spot.scale : r.range(min, max);
      const spinAxis = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
      for (let attempt = 0; attempt < (spot ? 1 : 8); attempt++) {
        if (spot) position.set(spot.x, layout.lift ?? 0, spot.z);
        else place(position);
        const clear = this.boundingRadius(templates[type], scale) * 1.3;
        if (!this.overlap(position, clear) && !this.insideWell(position, clear)) break;
      }
      const orbitAxis = new THREE.Vector3(0, 1, 0);
      if (layout.orbit?.axis === 'random') {
        // an axis across the line to the center, so the rock circles at its distance
        orbitAxis.set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).cross(position).normalize();
      } else if (layout.orbit && layout.orbit.speed === undefined && this.well) {
        // a real orbit's plane runs through the body's center: the axis square to the line to
        // the center, as near the vertical as that leaves it, so a rock above the disk's middle
        // swings through it and below it, as far again, on its way round
        orbitAxis.copy(position).cross(u.set(0, 1, 0).cross(position)).normalize();
      }
      const orbitRate = layout.orbit ? this.orbitRate(position, layout.orbit.speed) : 0;
      const velocity = new THREE.Vector3();
      if (layout.hill) relativeOrbit(r, layout.hill, position, velocity);
      const piece = this.add(String(i), layout.kind, type, templates[type], scale, 0, 0, position, spinAxis, velocity, orbitAxis, orbitRate);
      if (layout.rest !== undefined) this.rest(piece, layout.rest, i);
    }
  }

  /**
   * Sets the `nth` piece down on its layout's ground (see FieldLayout.rest): moved straight up or
   * down until it is bedded in the ground a share of its height (the layout's, or SINK, measured
   * from the lowest to the highest point of its outline over the ground as it lies turned). Its scatter's spacing
   * was across the ground, so moving it up or down brings it into no other piece.
   */
  private rest(piece: Asteroid, { ground, sink: [least, most] = SINK }: NonNullable<FieldLayout['rest']>, nth: number) {
    const points = outline(piece);
    const { x, z } = piece.basePosition;
    const under = ground(x, z);
    // its lowest and highest point over the ground beneath them, wherever they lie across the piece
    let low = Infinity;
    let high = -Infinity;
    for (let k = 0; k < points.length; k += 3) {
      u.set(points[k], points[k + 1], points[k + 2]).multiply(piece.object.scale).applyQuaternion(piece.object.quaternion);
      const over = u.y - (ground(x + u.x, z + u.z) - under);
      low = Math.min(low, over);
      high = Math.max(high, over);
    }
    const share = (nth * SINK_SPREAD) % 1;
    const sink = (least + (most - least) * share) * (high - low);
    piece.basePosition.y = under - low - sink;
    this.place(piece);
  }

  /** How fast a rock at a place circles the center: at `speed` (units/s), or on the circular orbit the well's gravity holds it on (Kepler: its pull is the circle's v²/r). */
  private orbitRate(position: THREE.Vector3, speed?: number) {
    const distance = Math.max(position.length(), 1);
    if (speed !== undefined) return speed / distance;
    const well = this.well;
    return well ? Math.sqrt(wellPull(well, distance) / distance) : 0;
  }

  clear() {
    for (const asteroid of this.asteroids.values()) this.group.remove(asteroid.object);
    this.asteroids.clear();
    for (const alike of this.alikes.children) (alike as Alike).dispose();
    this.group.remove(this.alikes.clear());
    this.grounds.length = 0;
    this.drawn.clear();
    this.weldHomes.clear();
    this.broken.clear();
    this.frosts.clear();
    this.heard.clear();
    this.dust.clear();
    for (const { shell } of this.crumbling) this.group.remove(shell);
    this.crumbling.length = 0;
  }

  private boundingRadius(t: Template, scale: number) {
    // a box reaches out to its corners, a rock as far as its surface does
    return (t.center.length() + (t.surface ? t.surface.reach : t.box ? t.semiAxes.length() : Math.max(t.semiAxes.x, t.semiAxes.y, t.semiAxes.z))) * t.scale * scale;
  }

  private add(
    id: string,
    kind: TemplateKind,
    type: number,
    template: Template,
    scale: number,
    generation: number,
    born: number,
    position: THREE.Vector3,
    spinAxis: THREE.Vector3,
    velocity: THREE.Vector3,
    orbitAxis: THREE.Vector3,
    orbitRate: number,
    solid = false,
    spinRate = solid ? 0 : (this.layout?.spin ?? 0),
  ): Asteroid {
    buildLooks(template);
    const s = template.scale * scale;
    const meanRadius = template.mean * s;
    // a shape drawn as instances (see Alike) leaves the piece itself bare
    let object: THREE.Object3D = template.object.clone(!template.object.userData.alike);
    if (template.far) {
      // fewer triangles from afar (in the shadow pass as well), a billboard farther yet
      const lod = new THREE.LOD();
      lod.addLevel(object, 0);
      lod.addLevel(template.far.clone(true), meanRadius * FAR_LEVEL * this.detail);
      lod.userData.far = meanRadius * FAR_LEVEL;
      if (template.impostor) {
        // fixed, never scaled down by the "rocks" quality knob (see setDetail): a billboard
        // must never show up close, whatever the rung, or the switch would be seen
        const billboard = impostorDistance(meanRadius);
        lod.addLevel(template.impostor.clone(), billboard);
        lod.userData.impostor = billboard;
      }
      lod.scale.copy(template.object.scale);
      object.scale.set(1, 1, 1);
      lod.children[1].scale.set(1, 1, 1);
      if (lod.children[2]) lod.children[2].scale.set(1, 1, 1);
      object = lod;
    }
    object.scale.multiplyScalar(scale);
    throwsShadows(object);
    // a billboard is too thin and flat to cast or receive a believable shadow
    if (object instanceof THREE.LOD && object.children[2]) object.children[2].castShadow = object.children[2].receiveShadow = false;
    this.group.add(object);
    const asteroid: Asteroid = {
      id,
      object,
      template,
      type,
      scale,
      radius: this.boundingRadius(template, scale),
      meanRadius,
      hitPoints: solid ? SOLID : Math.round(4 + meanRadius / (this.layout?.toughness ?? 800)),
      lastHit: -Infinity,
      generation,
      kind,
      solid,
      spinAxis,
      spinRate,
      velocity,
      orbitAxis,
      orbitRate,
      orbitMu: orbitRate ? this.orbitMu : 0,
      hill: this.hill,
      born,
      brokeOff: born,
      wornOut: generation >= MAX_GENERATION ? born + CRUMBLE_AFTER : Infinity,
      crumbles: Infinity,
      basePosition: position.clone(),
      baseOrientation: object.quaternion.clone(),
      center: template.center,
      semiAxes: template.semiAxes,
      surface: template.surface,
      box: template.box,
      relief: template.relief,
      inverse: new THREE.Matrix4(),
      shovedBy: null,
      weld: null,
      junk: template.junk ? { build: template.junk, scale: s } : null,
      appeared: ++this.revision,
      ease: null,
    };
    asteroid.crumbles = this.goneAt(asteroid);
    // a ground's ceiling is built with the field, never in the middle of a round
    if (template.relief?.ceiling) pyramidOf(template.relief.ceiling, template.semiAxes);
    this.asteroids.set(id, asteroid);
    if (template.parts.length) this.attachments.set(id, template.parts);
    this.place(asteroid);
    asteroid.radius = this.reachOf(asteroid, asteroid.radius);
    return asteroid;
  }

  /** Puts a rock where the field time says (now, or `time`): drifted along its velocity, carried along its orbit, turned about its axis; and, `eased`, a correction eased in on top (see Asteroid.ease). */
  private place(a: Asteroid, time = this.clock, eased = true) {
    const age = time - a.born;
    positionAt(a, time, a.object.position);
    setFromAxisAngle(a.object.quaternion, a.spinAxis, a.spinRate * age).multiply(a.baseOrientation);
    const ease = eased ? a.ease : null;
    if (ease) {
      const left = Math.min(1, 1 - (time - ease.from) / EASE_SECONDS);
      if (left > 0) {
        a.object.position.addScaledVector(ease.offset, left);
        a.object.quaternion.premultiply(slerp(easing.identity(), ease.turn, left));
      } else a.ease = null;
    }
    // only the piece's own matrix: its collisions and rays read it and its parts' local matrices,
    // never what hangs under it in the world (LOD levels, junk parts, hull sections), whose world
    // matrices the renderer reckons before it draws. A piece standing where it stood when its
    // matrix was last reckoned (a world's ground, a rack, a slab: most pieces of a world) keeps it
    // and its inverse as they are: reckoned again from the same pose they would come out the same
    // to the bit
    if (!samePose(a)) {
      a.object.updateWorldMatrix(false, false);
      a.inverse.copy(a.object.matrixWorld).invert();
    }
    const frost = a.weld === null ? undefined : this.frosts.get(a.weld);
    if (frost && this.weldMotion(a.weld!, frost)) frost.invert();
  }

  /**
   * Puts a piece where it is at a field time, as every browser has it there (see world/contacts,
   * which meets pieces on a grid of field time, and game/comet): its collisions and rays then
   * answer for that time, until it is posed again or the field's clock moves. A correction this
   * browser eases in (see Asteroid.ease) is left out: what is decided there must come out alike
   * on every browser. `posed` puts it back as it is drawn.
   */
  pose(a: Asteroid, time: number) {
    this.place(a, time, false);
  }

  /** Puts a piece back where it is drawn now, after a pose (see pose): at the field's clock, a correction easing in included. */
  posed(a: Asteroid) {
    this.place(a);
  }

  /** Draws the full relief only within `share` of FAR_LEVEL (see detail); 0 draws every rock in less detail. */
  setDetail(share: number) {
    this.detail = share;
    for (const object of this.group.children) {
      if (!(object instanceof THREE.LOD)) continue;
      object.levels[1].distance = object.userData.far * share;
    }
  }

  update(dt: number) {
    this.setClock(this.clock + dt);
  }

  /** Moves the field to a field time, e.g. the lead browser's. */
  setClock(time: number) {
    this.clock = time;
    for (const asteroid of this.asteroids.values()) this.place(asteroid);
    // the crumbled pieces' pictures shrink into their dust, drifting on as the piece would
    for (let i = this.crumbling.length - 1; i >= 0; i--) {
      const { piece, shell, scale } = this.crumbling[i];
      const left = 1 - (time - piece.crumbles) / CRUMBLE_SECONDS;
      if (left <= 0 || left > 1) {
        this.group.remove(shell);
        this.crumbling.splice(i, 1);
        continue;
      }
      positionAt(piece, time, shell.position);
      setFromAxisAngle(shell.quaternion, piece.spinAxis, piece.spinRate * (time - piece.born)).multiply(piece.baseOrientation);
      shell.scale.copy(scale).multiplyScalar(left);
    }
  }

  /**
   * The smallest pieces whose time has come crumble to dust (see CRUMBLE_AFTER): gone from the
   * field at the field time they crumble, listed as broken then, without pieces. Called once the
   * frame's contacts were met (see world/contacts), which leave a piece out from that field time
   * on, so the steps of the grid before it still meet it, however the frames fall. Returns the
   * pieces it took (for their dust on screen; the list is reused).
   */
  crumble(): readonly Asteroid[] {
    const crumbled = this.crumbled;
    crumbled.length = 0;
    for (const a of this.asteroids.values()) if (a.crumbles <= this.clock) crumbled.push(a);
    for (const a of crumbled) {
      // its picture stays a moment, shrinking (see setClock); the piece itself is gone, so a
      // hook bitten into it and a cable lying on it let go
      const shell = a.object.clone();
      this.group.add(shell);
      this.crumbling.push({ piece: a, shell, scale: a.object.scale.clone() });
      this.destroy(a.id, a.crumbles, false);
    }
    return crumbled;
  }

  /**
   * A comet's head grinds a piece to dust at a field time, without pieces of its own (a fragment,
   * broken junk); solid pieces stand. Returns the piece when it went.
   */
  pulverize(id: string, at: number): Asteroid | undefined {
    return this.asteroids.get(id)?.solid ? undefined : this.destroy(id, at, false);
  }

  /**
   * A mining charge goes off on a rock at a field time (see game/charges): a rock up to
   * CHARGE_CRACKS (units) across its mean radius breaks at once; a bigger one takes more charges
   * by its volume, (meanRadius / CHARGE_CRACKS)³ of them, each wearing its strength (hitPoints)
   * down by that share. Returns the rock when it breaks apart (its pieces already in the field),
   * otherwise undefined. A solid piece (a hulk, a rack, a world's ground) never breaks.
   */
  charge(id: string, at = this.clock): Asteroid | undefined {
    const asteroid = this.asteroids.get(id);
    if (!asteroid || asteroid.ground) return undefined;
    return this.hit(id, at, this.chargeWear(asteroid));
  }

  /** How many mining charges a rock still takes to break (see charge), 0 for one none breaks. */
  chargesFor(asteroid: Asteroid): number {
    if (asteroid.solid || asteroid.ground) return 0;
    return Math.ceil(asteroid.hitPoints / this.chargeWear(asteroid));
  }

  /** What one charge wears off a rock's strength (see charge). */
  private chargeWear(asteroid: Asteroid): number {
    const strength = Math.round(4 + asteroid.meanRadius / (this.layout?.toughness ?? 800));
    return Math.max(1, Math.ceil(strength / Math.max(1, Math.ceil(pow(asteroid.meanRadius / CHARGE_CRACKS, 3)))));
  }

  /**
   * Wears `amount` off a rock's strength at a field time; returns the rock when it breaks apart
   * (its fragments already in the field), otherwise undefined. A solid piece never breaks.
   */
  hit(id: string, at = this.clock, amount = 1): Asteroid | undefined {
    const asteroid = this.asteroids.get(id);
    if (!asteroid || asteroid.solid) return undefined;
    asteroid.hitPoints -= amount;
    asteroid.lastHit = Math.max(asteroid.lastHit, at);
    return asteroid.hitPoints <= 0 ? this.destroy(id, at) : undefined;
  }

  /** The field time a rock broke, or undefined while it stands. */
  brokeAt(id: string): number | undefined {
    return this.broken.get(id);
  }

  /**
   * The field time from which this field has a rock's pieces (undefined while it stands): when
   * it broke, or later when it heard of the break later (another Host's, dated a round trip
   * back). Its pieces lie in each other from then on, as the rock a moment before.
   */
  splitSince(id: string): number | undefined {
    const at = this.broken.get(id);
    return at === undefined ? undefined : Math.max(at, this.heard.get(id) ?? at);
  }

  /** The field's clock when each rock broke here (see splitSince). */
  private readonly heard = new Map<string, number>();

  /** Where a rock is at a field time (see positionAt), for whatever must know it then, not now. */
  positionOf(asteroid: Asteroid, time: number, target: THREE.Vector3): THREE.Vector3 {
    return positionAt(asteroid, time, target);
  }

  /**
   * Breaks a rock at once at a field time, whatever its hits (a comet's head runs it down);
   * solid pieces stand. Returns the rock when it broke.
   */
  shatter(id: string, at: number): Asteroid | undefined {
    return this.asteroids.get(id)?.solid ? undefined : this.destroy(id, at);
  }

  /** The pieces welded into one structure with `piece` (see Placement.weld), itself among them; just itself when it stands on its own. */
  welded(piece: Asteroid): Asteroid[] {
    if (piece.weld === null) return [piece];
    return [...this.asteroids.values()].filter((a) => a.weld === piece.weld);
  }

  private static readonly homeMatrix = new THREE.Matrix4();
  private static readonly unit = new THREE.Vector3(1, 1, 1);

  /**
   * Writes into `out` the motion of the structure welded as `weld` since the layout: the matrix
   * that takes a point of the layout to where that point of the structure is now (its first
   * piece's pose against its pose laid out). False when the field has no such structure.
   */
  weldMotion(weld: number, out: THREE.Matrix4): boolean {
    const home = this.weldHomes.get(weld);
    const piece = home && this.asteroids.get(home.id);
    if (!home || !piece) return false;
    const { homeMatrix, unit } = AsteroidField;
    out.compose(piece.object.position, piece.object.quaternion, unit);
    out.multiply(homeMatrix.compose(home.position, home.quaternion, unit).invert());
    return true;
  }

  /** The mass of the body a piece belongs to (kg): its own, or its whole structure's when welded (see world/bodies, massOf). */
  bodyMass(piece: Asteroid): number {
    if (piece.weld === null) return massOf(piece);
    let mass = 0;
    for (const a of this.asteroids.values()) if (a.weld === piece.weld) mass += massOf(a);
    return mass;
  }

  /**
   * A comet (seeded `by`) shoves a piece at a field time: from where it stands then, it
   * drifts on with `kick` (units/s) added to its drift, keeps circling with its orbit, and turns
   * about `axis` at `rate` (rad/s) from its orientation then. A welded piece takes its whole
   * structure along with the same kick, without a turn: the pieces of a body turning about its
   * center would each need an orbit of their own. Returns the piece when it moved.
   */
  shove(id: string, at: number, kick: THREE.Vector3, axis: THREE.Vector3, rate: number, by: number): Asteroid | undefined {
    const struck = this.asteroids.get(id);
    if (!struck) return undefined;
    for (const a of this.welded(struck)) this.push(a, at, kick, struck.weld === null ? axis : a.spinAxis, struck.weld === null ? rate : a.spinRate, by);
    return struck;
  }

  /** One piece of a shove (see shove). */
  private push(a: Asteroid, at: number, kick: THREE.Vector3, axis: THREE.Vector3, rate: number, by: number) {
    const age = at - a.born;
    const drift = driftAt(a, at, new THREE.Vector3());
    positionAt(a, at, a.basePosition);
    a.baseOrientation.premultiply(setFromAxisAngle(new THREE.Quaternion(), a.spinAxis, a.spinRate * age));
    a.velocity.copy(drift).add(kick);
    a.spinAxis = axis.clone();
    a.spinRate = rate;
    a.born = at;
    a.shovedBy = by;
    a.crumbles = this.goneAt(a);
    this.place(a);
  }

  /**
   * The field time a piece is gone (see Asteroid.crumbles): worn out, or swallowed where its own
   * conic (see Asteroid.orbitMu) first reaches the well's body, found on the contacts' grid of
   * field time from its motion alone, so every browser takes it at the same field time; a conic
   * that passes it within CAPTURE of its radii is caught there, gone at its nearest pass; a conic
   * that passes farther out falls into nothing. Its work is bounded whatever the motion (one a
   * browser sent included): from where it is, its distance from the center only grows to its
   * apoapsis and falls to its next periapsis, so the grid's steps until it is halfway into the
   * body (found in closed form, see inboundIn) lie outside it and then inside, and the first one
   * inside is found by halving, a few dozen steps of its conic at most.
   */
  private goneAt(a: Asteroid): number {
    const well = this.well;
    if (!well || !ownConic(a)) return a.wornOut;
    // its nearest pass of the center: from its energy and angular momentum
    startVelocity.copy(a.orbitAxis).multiplyScalar(a.orbitRate).cross(a.basePosition).add(a.velocity);
    const r0 = a.basePosition.length();
    const energy = startVelocity.lengthSq() / 2 - a.orbitMu / r0;
    const h2 = flownVelocity.crossVectors(a.basePosition, startVelocity).lengthSq();
    const e = Math.sqrt(Math.max(0, 1 + (2 * energy * h2) / (a.orbitMu * a.orbitMu)));
    const periapsis = h2 / a.orbitMu / (1 + e);
    if (periapsis > CAPTURE * well.radius) return a.wornOut;
    if (periapsis > well.radius) {
      // caught short of the horizon: gone on the grid's first step at or past its nearest pass
      const steps = Math.ceil(inboundIn(a.orbitMu, a.basePosition, startVelocity, well.radius) / SWALLOW_STEP);
      if (!(steps < MAX_SWALLOW_STEPS)) return a.wornOut;
      return Math.min(a.wornOut, a.born + Math.max(1, steps) * SWALLOW_STEP);
    }
    // the step it is halfway in, a body's radius or its periapsis from the center (well short of
    // the center, where a conic with no angular momentum ends)
    const halfway = inboundIn(a.orbitMu, a.basePosition, startVelocity, well.radius / 2) / SWALLOW_STEP;
    if (!(halfway < MAX_SWALLOW_STEPS)) return a.wornOut;
    const inside = (step: number) => {
      conic(a, step * SWALLOW_STEP, flown, flownVelocity);
      return flown.lengthSq() < well.radius * well.radius;
    };
    // inside already, on its first step
    if (inside(1)) return Math.min(a.wornOut, a.born + SWALLOW_STEP);
    // inside at that step or the one after it, else it slips past between two steps
    let last = Math.max(1, Math.floor(halfway));
    if (!inside(last) && !inside(++last)) return a.wornOut;
    let first = 1;
    while (last - first > 1) {
      const mid = Math.floor((first + last) / 2);
      if (inside(mid)) last = mid;
      else first = mid;
    }
    return Math.min(a.wornOut, a.born + last * SWALLOW_STEP);
  }

  /**
   * A piece takes a motion another browser (or the lead's battleship here) decided: from where
   * `state` puts it at its field time, it drifts on, keeps circling with its orbit, and turns as
   * the state says (see ShovedState); one that stands for good stays, whoever says otherwise (see
   * anchored). Returns the piece when this field has it.
   */
  move(state: ShovedState): Asteroid | undefined {
    const a = this.asteroids.get(state.id);
    if (!a || anchored(a)) return undefined;
    a.born = state.b;
    a.basePosition.fromArray(state.p);
    a.velocity.fromArray(state.v);
    a.baseOrientation.fromArray(state.q).normalize();
    a.spinAxis = new THREE.Vector3().fromArray(state.s).normalize();
    a.spinRate = state.s[3];
    a.shovedBy = state.c;
    a.crumbles = this.goneAt(a);
    this.place(a);
    return a;
  }

  /**
   * Breaks a rock at a field time: the fragments start from where it stood then. A break dated
   * before the rock took its motion (a shooter's, heard after a knock or a ram) breaks it where
   * that motion starts: before it, the rock was elsewhere. Without `pieces` it goes to dust
   * instead (see crumble, pulverize). A solid piece never breaks, whoever says so: another
   * browser that names one gets nothing.
   */
  private destroy(id: string, time: number, pieces = true): Asteroid | undefined {
    const asteroid = this.asteroids.get(id);
    if (!asteroid || asteroid.solid || asteroid.ground) return undefined;
    const at = Math.max(time, asteroid.born);
    this.group.remove(asteroid.object);
    this.asteroids.delete(id);
    this.broken.set(id, at);
    this.heard.set(id, this.clock);
    if (!pieces) this.dust.add(id);

    if (!pieces || asteroid.generation >= MAX_GENERATION) return asteroid;
    if (this.fractures[asteroid.kind]) {
      this.split(asteroid, at);
      return asteroid;
    }
    const r = new Randomizer(textSeed(id));
    const count = 2 + (r.nextInt() % 2);
    const scale = asteroid.scale * FRAGMENT_SCALE;
    // the fragments fly apart from where the piece stood, and keep circling with its orbit
    const origin = positionAt(asteroid, at, new THREE.Vector3());
    const drift = driftAt(asteroid, at, new THREE.Vector3());
    const templates = this.templates[asteroid.kind];
    for (let i = 0; i < count; i++) {
      const direction = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
      const spinAxis = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
      const speed = fragmentSpeed(asteroid.meanRadius) * r.range(0.6, 1.4);
      const type = r.nextInt() % templates.length;
      // a fragment starts within the piece's own reach, so a ship close by (in its shadow, on
      // a hook) never finds itself inside a fragment of it
      const out = Math.min(asteroid.meanRadius * 0.6, Math.max(0, asteroid.radius - this.boundingRadius(templates[type], scale)));
      const position = origin.clone().addScaledVector(direction, out);
      const velocity = direction.multiplyScalar(speed).add(drift);
      // a piece broken off one that was shoved travels with its own motion in snapshots
      this.add(`${id}.${i}`, asteroid.kind, type, templates[type], scale, asteroid.generation + 1, at, position, spinAxis, velocity, asteroid.orbitAxis, asteroid.orbitRate).shovedBy = asteroid.shovedBy;
    }
    return asteroid;
  }

  /**
   * Splits a rock at a field time into the pieces of its shape's fracture tree (see
   * world/fracture): each starts exactly where it lay in the rock then, turned as the rock was,
   * with the rock's drift and the speed its spin gave that spot, plus a push straight away from
   * the rock's center and a tumble of its own; it keeps circling with the rock's orbit. A ship
   * outside the rock is outside every piece of it.
   */
  private split(rock: Asteroid, at: number) {
    const fracture = this.fractures[rock.kind]!;
    const { type, scale, template: parent } = rock;
    const path = piecePath(rock.id);
    const r = new Randomizer(textSeed(rock.id));
    const age = at - rock.born;
    const origin = positionAt(rock, at, new THREE.Vector3());
    const drift = driftAt(rock, at, new THREE.Vector3());
    const turn = setFromAxisAngle(new THREE.Quaternion(), rock.spinAxis, rock.spinRate * age).multiply(rock.baseOrientation);
    const spin = rock.spinAxis.clone().multiplyScalar(rock.spinRate);
    const tumble = (this.layout?.spin ?? SPIN_RATE) * FRAGMENT_TUMBLE;
    const s = parent.scale * scale;
    for (let i = 0; i < fracture.count(type, path); i++) {
      const own = [...path, i];
      const template = this.pieceTemplate(rock.kind, type, own);
      const arm = template.centroid.clone().sub(parent.centroid).multiplyScalar(s).applyQuaternion(turn);
      const away = arm.lengthSq() > 1 ? arm.clone().normalize() : new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
      const velocity = new THREE.Vector3().crossVectors(spin, arm).add(drift).addScaledVector(away, fragmentSpeed(rock.meanRadius) * r.range(0.6, 1.4));
      const turning = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).multiplyScalar(tumble).add(spin);
      const rate = turning.length();
      const axis = rate > 1e-9 ? turning.divideScalar(rate) : new THREE.Vector3(0, 1, 0);
      const piece = this.add(`${rock.id}.${i}`, rock.kind, type, template, scale, rock.generation + 1, at, origin.clone().add(arm), axis, velocity, rock.orbitAxis, rock.orbitRate, false, rate);
      piece.baseOrientation.copy(turn);
      piece.shovedBy = rock.shovedBy;
      this.place(piece);
      if (piece.generation < MAX_GENERATION) fracture.prefetch(type, own);
    }
  }

  /** The field time and every rock's hits and birth, for a player who joins a running tournament. */
  snapshot(): FieldState {
    return {
      k: this.layout?.key ?? '',
      t: +this.clock.toFixed(3),
      a: [...this.asteroids.values()].map((a) => ({ id: a.id, hp: a.hitPoints, b: +a.born.toFixed(3) })),
      x: [...this.broken].map(([id, at]) => ({ id, b: +at.toFixed(3) })),
      d: [...this.dust],
      m: [...this.asteroids.values()].flatMap((a) => (a.shovedBy === null ? [] : [motionOf(a)])),
    };
  }

  /**
   * Rebuilds the field from a snapshot, starting over from the generated field (this browser
   * may have broken rocks the snapshot still holds): breaks every broken rock at the field time
   * it broke, parents first (the fragments are deterministic), removes rocks that are gone,
   * takes over the hits, the motion of the pieces a comet or the battleship shoved (and of those
   * broken off them, which did not start where the generated field puts them), and the field time. A
   * fragment's birth is its parent's break time as well. A rock whose pieces are not cut yet (see
   * breaksAtOnce) is not cut here, which would hold the page for a moment a piece: its family
   * stays whole until the lead's sync of the field builds it (see world/fieldsync) once the
   * worker has cut them. Returns the roots of the families left so. A motion is taken only where
   * `take` allows it (a snapshot from another browser: within the bounds of the lead's sync of
   * the field, see world/fieldsync); a piece whose motion is not taken keeps the generated one.
   */
  restore(state: FieldState, layout: FieldLayout, take: (state: ShovedState) => boolean = () => true): Set<string> {
    this.generate(layout);
    const listed = new Map(state.a.map((s) => [s.id, s]));
    const breaks = new Map(state.x.map((s) => [s.id, s.b]));
    for (const rock of state.a) {
      const dot = rock.id.lastIndexOf('.');
      if (dot > 0 && !breaks.has(rock.id.slice(0, dot))) breaks.set(rock.id.slice(0, dot), rock.b);
    }
    const later = new Set<string>();
    const ensure = (id: string) => {
      if (this.asteroids.has(id)) return;
      const dot = id.lastIndexOf('.');
      if (dot < 0) return;
      const parent = id.slice(0, dot);
      ensure(parent);
      const at = breaks.get(parent);
      const piece = this.asteroids.get(parent);
      if (at === undefined || !piece) return;
      if (this.breaksAtOnce(piece)) this.destroy(parent, at);
      else later.add(rootOf(parent));
    };
    for (const rock of state.a) ensure(rock.id);
    const dust = new Set(state.d ?? []);
    for (const [id, piece] of [...this.asteroids]) {
      if (listed.has(id) || later.has(rootOf(id)) || piece.solid || piece.ground) continue;
      this.group.remove(piece.object);
      this.asteroids.delete(id);
      this.broken.set(id, breaks.get(id) ?? state.t);
      if (dust.has(id)) this.dust.add(id);
    }
    // the breaks of pieces never built here (a piece whose own pieces all crumbled since): kept as
    // the lead keeps them, so its families and the lead's agree
    for (const { id, b } of state.x) {
      if (this.broken.has(id) || this.asteroids.has(id) || later.has(rootOf(id))) continue;
      this.broken.set(id, b);
      if (dust.has(id)) this.dust.add(id);
    }
    for (const rock of state.a) {
      const asteroid = this.asteroids.get(rock.id);
      if (asteroid) asteroid.hitPoints = rock.hp;
    }
    for (const moved of state.m ?? []) if (take(moved)) this.move(moved);
    this.setClock(state.t);
    return later;
  }

  /** Whether a piece breaks at once: into copies of whole shapes, into none, or into pieces cut already (see world/fracture, ready, which asks the worker for them when not). */
  breaksAtOnce(piece: Asteroid): boolean {
    const fracture = this.fractures[piece.kind];
    return !fracture || piece.generation >= MAX_GENERATION || fracture.ready(piece.type, piecePath(piece.id));
  }

  /** Whether a family can be built again broken where `breaks` say without cutting a piece here and now (see breaksAtOnce). */
  familyReady(root: string, breaks: readonly (readonly [string, number])[], dust: readonly string[] = []): boolean {
    const origin = this.origins.get(root);
    const fracture = origin && this.fractures[origin.kind];
    if (!fracture) return true;
    return breaks.every(([id]) => {
      const path = piecePath(id);
      return path.length >= MAX_GENERATION || dust.includes(id) || fracture.ready(origin.type, path);
    });
  }

  /**
   * Nearest rock hit by a ray, with the distance along the ray; the well's body counts too, as a
   * hit without a rock (null), and with `obstacles` the obstacle's hull (the battleship) as well.
   * The hit is written into `into`: a caller in a hot loop passes one of its own it reuses (and
   * reads it before the next cast), the others get a fresh one.
   */
  raycast(origin: THREE.Vector3, direction: THREE.Vector3, maxDistance: number, obstacles = false, into?: RayHit): RayHit | null {
    return this.hitOf(this.cast(origin, direction, maxDistance, false, obstacles), into);
  }

  /**
   * The pieces a tube of radius `wall` around the line from `origin` along `direction` (unit
   * length) may meet within `length`, in the field's own order, written into `into`: those whose
   * bounding sphere, widened by the wall (and a unit for rounding), the line enters by then. A ray
   * inside the tube and parallel to the line, cast no farther, meets no other piece: where it
   * enters a piece's sphere, the line runs no farther than the wall from that point.
   */
  piecesAlong(origin: THREE.Vector3, direction: THREE.Vector3, length: number, wall: number, into: Asteroid[]): Asteroid[] {
    into.length = 0;
    for (const asteroid of this.asteroids.values()) {
      const enter = raySphere(origin, direction, asteroid.object.position, asteroid.radius + wall + 1);
      if (enter !== null && enter <= length) into.push(asteroid);
    }
    return into;
  }

  /** As raycast, but among `pieces` alone (see piecesAlong): the same pieces met in the same order, so the same hit to the bit for a ray they were gathered for. */
  raycastAmong(pieces: readonly Asteroid[], origin: THREE.Vector3, direction: THREE.Vector3, maxDistance: number, obstacles = false, into?: RayHit): RayHit | null {
    return this.hitOf(this.cast(origin, direction, maxDistance, false, obstacles, pieces), into);
  }

  /** The last cast's hit at `distance` as a RayHit (into `into` when given), or null for none. */
  private hitOf(distance: number | null, into?: RayHit): RayHit | null {
    if (distance === null) return null;
    const hit = into ?? { asteroid: null, distance: 0, center: castCenter! };
    hit.asteroid = castRock;
    hit.distance = distance;
    hit.center = castCenter!;
    hit.part = castPart;
    return hit;
  }

  /** Whether a ray meets anything within `max` that raycast would hit: the first hit found ends the search, its distance and rock unknown. */
  blocked(origin: THREE.Vector3, direction: THREE.Vector3, max: number, obstacles = false): boolean {
    return this.cast(origin, direction, max, true, obstacles) !== null;
  }

  /**
   * True when no rock (and not the well's body, nor an obstacle) lies between two points, and
   * the haze of the arena's air between them sums up to no more than `haze` (see world/air: the
   * eye's reach by default; the radar's or a lock's shorter or longer, Infinity for cover alone).
   */
  lineOfSight(from: THREE.Vector3, to: THREE.Vector3, haze = SIGHT_DEPTH): boolean {
    const distance = from.distanceTo(to);
    if (distance < 1) return true;
    return this.clearAir(from, to, haze) && this.clearLine(from, to);
  }

  /** True when no rock, well body or obstacle lies between two points: the line of sight without the haze (see lineOfSight). */
  clearLine(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const distance = from.distanceTo(to);
    if (distance < 1) return true;
    sight.subVectors(to, from).divideScalar(distance);
    return this.cast(from, sight, distance, true, true) === null;
  }

  /** The haze of the arena's air between two points sums up to no more than `haze` (see lineOfSight); always so in vacuum. */
  clearAir(from: THREE.Vector3, to: THREE.Vector3, haze = SIGHT_DEPTH): boolean {
    return !this.air || opticalDepth(this.air, from, to) <= haze;
  }

  /**
   * Where a ray first meets one piece (the distance along it, null for a miss): its box, its
   * measured surface or its ellipsoid, and what stands on it or reaches out of it. A ground of
   * hills and hollows is marched only as far as `max`: a hit beyond it may go unfound.
   */
  rayInto(asteroid: Asteroid, origin: THREE.Vector3, direction: THREE.Vector3, max = Infinity): number | null {
    let distance = asteroid.box ? rayPiece(asteroid, origin, direction, max) : asteroid.surface ? raySurface(asteroid, asteroid.surface, origin, direction) : rayEllipsoid(asteroid, origin, direction);
    rayPart = null;
    for (const part of this.attachments.get(asteroid.id) ?? NONE) {
      const along = rayAttachment(asteroid, part, origin, direction);
      if (along !== null && (distance === null || along < distance)) {
        distance = along;
        rayPart = part;
      }
    }
    return distance;
  }

  /**
   * The distance of the nearest hit along a ray within `max` (the rock hit, if any, in castRock),
   * or with `any` of the first hit found, which is all a line of sight needs; null for none.
   * Rocks whose bounding sphere the ray enters beyond the best hit so far are skipped; only
   * `pieces` are looked at (every piece of the field by default, see piecesAlong).
   */
  private cast(origin: THREE.Vector3, direction: THREE.Vector3, max: number, any: boolean, obstacles: boolean, pieces: Iterable<Asteroid> = this.asteroids.values()): number | null {
    let best: number | null = null;
    castRock = null;
    castCenter = null;
    castPart = false;
    const obstacle = obstacles ? this.obstacle : null;
    const hull = obstacle?.ray(origin, direction, max) ?? null;
    if (hull !== null) {
      if (any) return hull;
      best = hull;
      castCenter = obstacle!.position;
    }
    const well = this.well;
    if (well) {
      const distance = raySphere(origin, direction, well.position, well.radius);
      if (distance !== null && distance <= max && (best === null || distance < best)) {
        if (any) return distance;
        best = distance;
        castCenter = well.position;
      }
    }
    for (const asteroid of pieces) {
      const enter = raySphere(origin, direction, asteroid.object.position, asteroid.radius);
      if (enter === null || enter > (best ?? max)) continue;
      const distance = this.rayInto(asteroid, origin, direction, best ?? max);
      if (distance !== null && distance <= max && (best === null || distance < best)) {
        best = distance;
        castRock = asteroid;
        castCenter = asteroid.object.position;
        castPart = !!rayPart;
        // rock standing over a track is no lump about a middle: what was hit of it is the part met
        if (castPart && asteroid.spanned) castCenter = castMiddle.setFromMatrixPosition(rayPart!.matrix).applyMatrix4(asteroid.object.matrixWorld);
        if (any) return best;
      }
    }
    return best;
  }

  /** Whether a sphere touches the well's body: a ship there is lost. */
  insideWell(center: THREE.Vector3, radius: number): boolean {
    const well = this.well;
    return !!well && center.distanceTo(well.position) < well.radius + radius;
  }

  /** First asteroid whose surface is closer than radius to a point, a world's ground among them only if asked for. */
  overlap(center: THREE.Vector3, radius: number, ground = true): Asteroid | null {
    for (const asteroid of this.asteroids.values()) {
      if (!ground && asteroid.relief) continue;
      const reach = asteroid.radius + radius;
      if (asteroid.object.position.distanceToSquared(center) > reach * reach) continue;
      if (this.touches(asteroid, center, radius)) return asteroid;
    }
    return null;
  }

  /**
   * Whether any piece's surface is closer than radius to a point at another field time than the
   * field's (each posed then, and back): what every browser decides alike however its own clock
   * runs (where a sponsor probe shows up, see game/items); a piece crumbled by then is gone,
   * whether or not this browser's clock has passed it yet.
   */
  overlapAt(center: THREE.Vector3, radius: number, time: number): boolean {
    for (const asteroid of this.asteroids.values()) {
      if (asteroid.crumbles <= time) continue;
      const reach = asteroid.radius + radius;
      if (positionAt(asteroid, time, point).distanceToSquared(center) > reach * reach) continue;
      this.place(asteroid, time, false);
      const touching = this.touches(asteroid, center, radius);
      this.place(asteroid);
      if (touching) return true;
    }
    return false;
  }

  /** Whether a sphere touches a piece's own shape or what stands on it, as the piece is posed. */
  private touches(asteroid: Asteroid, center: THREE.Vector3, radius: number): boolean {
    if (asteroid.box ? pieceContact(asteroid, center, radius, pull) : asteroid.surface ? surfaceContact(asteroid, asteroid.surface, center, radius) : ellipsoidContact(asteroid, center, radius)) return true;
    for (const part of this.attachments.get(asteroid.id) ?? NONE) if (attachmentContact(asteroid, part, center, radius, pull)) return true;
    return false;
  }

  /**
   * Pushes a sphere out of an asteroid, or out of what stands on it (see attach). Returns the
   * outward surface normal when they touched (and moves center onto the surface), otherwise null.
   */
  resolve(asteroid: Asteroid, center: THREE.Vector3, radius: number, normal = new THREE.Vector3()): THREE.Vector3 | null {
    const shape = this.resolveShape(asteroid, center, radius, normal);
    if (shape) return shape;
    for (const part of this.attachments.get(asteroid.id) ?? NONE) {
      const surface = attachmentContact(asteroid, part, center, radius, normal);
      if (!surface) continue;
      // out of the box, into the piece's frame, into the world
      normal.transformDirection(part.matrix).transformDirection(asteroid.object.matrixWorld);
      point.copy(surface).applyMatrix4(part.matrix).applyMatrix4(asteroid.object.matrixWorld);
      center.copy(point).addScaledVector(normal, radius + 1);
      return normal;
    }
    return null;
  }

  /**
   * Things standing on pieces of the field that collide as they do (a mining rig's platform,
   * derrick, hut and boom, a buoy's mast), by the piece's id: solid boxes in the piece's own
   * frame, turning with it and gone with it when it breaks. Ships, beams, the hook, torpedoes,
   * wreckage, probes and the field's other pieces meet them as they meet the piece itself.
   */
  private readonly attachments = new Map<string, Attachment[]>();

  /** What stands on the piece `id` (see attach): nothing for most. */
  attachmentsOf(id: string): readonly Attachment[] {
    return this.attachments.get(id) ?? NONE;
  }

  /** Sets what stands on the piece `id` (see attachments), and widens its reach to take it in; kept for the pieces of this layout until another is generated. */
  attach(id: string, parts: Attachment[]) {
    this.attachments.set(id, parts);
    const asteroid = this.asteroids.get(id);
    if (asteroid) asteroid.radius = this.reachOf(asteroid, asteroid.radius);
  }

  /** How far a piece reaches with what stands on it (world units), at least `radius`: from its object's origin, where every broad phase centers its sphere (see boundingRadius). */
  private reachOf(asteroid: Asteroid, radius: number): number {
    const scale = asteroid.object.matrixWorld.getMaxScaleOnAxis();
    let reach = radius;
    for (const part of this.attachments.get(asteroid.id) ?? NONE) {
      for (let k = 0; k < 8; k++) {
        corner.set(k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1).multiply(part.half).applyMatrix4(part.matrix);
        reach = Math.max(reach, corner.length() * scale);
      }
    }
    return reach;
  }

  /** The piece's own shape only (see resolve). */
  private resolveShape(asteroid: Asteroid, center: THREE.Vector3, radius: number, normal: THREE.Vector3): THREE.Vector3 | null {
    if (asteroid.box) {
      const surface = pieceContact(asteroid, center, radius, normal);
      if (!surface) return null;
      normal.transformDirection(asteroid.object.matrixWorld);
      point.copy(surface).add(asteroid.center).applyMatrix4(asteroid.object.matrixWorld);
      center.copy(point).addScaledVector(normal, radius + 1);
      return normal;
    }
    if (asteroid.surface) {
      const contact = surfaceContact(asteroid, asteroid.surface, center, radius);
      if (!contact) return null;
      // out along the way from the center, onto the measured surface lifted by the sphere's radius
      surfaceNormal(asteroid.surface, contact.local, normal).transformDirection(asteroid.object.matrixWorld);
      point.copy(contact.local).multiplyScalar((contact.reach + 1 / contact.scale) / contact.length).add(asteroid.center).applyMatrix4(asteroid.object.matrixWorld);
      center.copy(point);
      return normal;
    }
    const contact = ellipsoidContact(asteroid, center, radius);
    if (!contact) return null;
    // gradient of the inflated ellipsoid, transformed back into the world
    normal.copy(contact.local).divide(contact.axes).divide(contact.axes).transformDirection(asteroid.object.matrixWorld);
    point.copy(contact.local).divideScalar(contact.length).add(asteroid.center).applyMatrix4(asteroid.object.matrixWorld);
    center.copy(point).addScaledVector(normal, 1);
    return normal;
  }

  /** Velocity of a rock's surface at a point (units/s): its drift and orbit plus its spin, now or at the field time `time` it is posed at (see pose). */
  surfaceVelocity(asteroid: Asteroid, point: THREE.Vector3, target = new THREE.Vector3(), time = this.clock): THREE.Vector3 {
    const arm = pull.subVectors(point, asteroid.object.position);
    target.copy(asteroid.spinAxis).multiplyScalar(asteroid.spinRate).cross(arm);
    target.add(driftAt(asteroid, time, v));
    // the orbit carries the rock about the field's center
    if (!asteroid.orbitRate) return target;
    return target.add(u.copy(asteroid.orbitAxis).multiplyScalar(asteroid.orbitRate).cross(asteroid.object.position));
  }

  /** Whether the field lies on a world's ground (see Placement.ground). */
  get grounded(): boolean {
    return this.grounds.length > 0;
  }

  /** What draws the pieces of the world's ground, with what lies on it (the benchmark hides them to measure them). */
  groundObjects(): THREE.Object3D[] {
    return this.grounds.map((ground) => ground.object);
  }

  /** The grounds as drawn, of the pieces of the world's ground that draw theirs on a grid (see drawnGround), each found once. */
  private readonly drawn = new Map<Asteroid, ScrapeGround | null>();

  /**
   * The ground as drawn under `position`: of the piece of the world's ground whose box it lies
   * over, if that piece draws its ground on a grid (see world/groundlod, drawnOn), with the
   * matrices between the grid's frame and the world; for what is laid on the ground as drawn (a
   * hull's scrape marks, see world/traces). Null over a ground drawn otherwise (a box's top) or
   * none.
   */
  drawnGround(position: THREE.Vector3): ScrapeGround | null {
    for (const ground of this.grounds) {
      const local = u.copy(position).applyMatrix4(ground.inverse).sub(ground.center);
      if (Math.abs(local.x) > ground.semiAxes.x || Math.abs(local.z) > ground.semiAxes.z) continue;
      let drawn = this.drawn.get(ground);
      if (drawn === undefined) {
        // the piece's ground lies where it was placed, for good
        const found = drawnGround(ground.template.object);
        ground.object.updateMatrixWorld(true);
        const toWorld = found && new THREE.Matrix4().multiplyMatrices(ground.object.matrixWorld, found.matrix);
        drawn = found && toWorld ? { grid: found.grid, toWorld, fromWorld: toWorld.clone().invert() } : null;
        this.drawn.set(ground, drawn);
      }
      if (drawn) return drawn;
    }
    return null;
  }

  /**
   * How high `position` lies over a world's ground (units, along the ground's normal there; see
   * Placement.ground), the nearest ground under it within its footprint, with the ground's outward
   * normal there into `normal`; null over no ground. A point below a ground's top lies at a
   * negative height. Only the ground itself counts: what stands on it (a rack, a module, a rock) is
   * not ground.
   */
  groundBelow(position: THREE.Vector3, normal: THREE.Vector3): number | null {
    let best: number | null = null;
    for (const ground of this.grounds) {
      const scale = ground.object.matrixWorld.getMaxScaleOnAxis();
      const local = u.copy(position).applyMatrix4(ground.inverse).sub(ground.center);
      const half = ground.semiAxes;
      if (Math.abs(local.x) > half.x || Math.abs(local.z) > half.z || local.y < -half.y) continue;
      const relief = ground.relief;
      const top = relief ? Math.min(half.y, relief(local.x, local.z)) : half.y;
      if (relief) {
        const x0 = Math.max(-half.x, local.x - RELIEF_STEP);
        const x1 = Math.min(half.x, local.x + RELIEF_STEP);
        const z0 = Math.max(-half.z, local.z - RELIEF_STEP);
        const z1 = Math.min(half.z, local.z + RELIEF_STEP);
        const at = (x: number, z: number) => Math.min(half.y, relief(x, z));
        groundNormal.set((at(x0, local.z) - at(x1, local.z)) / (x1 - x0), 1, (at(local.x, z0) - at(local.x, z1)) / (z1 - z0)).normalize();
      } else groundNormal.set(0, 1, 0);
      const height = (local.y - top) * groundNormal.y * scale;
      if (best !== null && height >= best) continue;
      best = height;
      normal.copy(groundNormal).transformDirection(ground.object.matrixWorld);
    }
    return best;
  }

  /**
   * The gravitational pull at a point (units/s²): an arena's massive body (its well), the world a
   * place lies on (its fall), or the tide of the planet a field rides its orbit about (see
   * FieldLayout.hill; the frame's turn a moving body feels comes on top, see world/hover
   * outside). The field's pieces pull as real ones do, a rock of 100 m with some
   * hundred-thousandth of a g: nothing a ship would notice, so nothing at all.
   */
  gravity(position: THREE.Vector3, target = new THREE.Vector3()): THREE.Vector3 {
    target.set(0, -this.fall, 0);
    for (const column of this.columns) target.y += columnPush(column, position);
    const well = this.well;
    if (well) {
      pull.subVectors(well.position, position);
      const distance = Math.max(pull.length(), well.radius);
      target.addScaledVector(pull.normalize(), wellPull(well, distance));
    }
    // a field riding an orbit: the planet's tide, all its gravity leaves in the frame that falls with it
    if (this.hill) hillTide(this.hill, position, target);
    return target;
  }
}

/** How hard `column` pushes up at `position` (units/s²): full on its axis (bent by its lean) at its foot, fading smoothly to its edge and linearly to its top. */
export function columnPush(column: Column, position: THREE.Vector3): number {
  const up = position.y - column.at.y;
  if (up <= 0 || up >= column.height) return 0;
  const bent = (up / column.height) * (up / column.height);
  const dx = position.x - column.at.x - column.lean.x * bent;
  const dz = position.z - column.at.z - column.lean.z * bent;
  const across = Math.sqrt(dx * dx + dz * dz) / column.radius;
  if (across >= 1) return 0;
  return column.push * (1 - across * across) * (1 - across * across) * (1 - up / column.height);
}

/** A solid box standing on a piece (see AsteroidField.attach): `matrix` takes the box's own frame into the piece's object frame, `inverse` back; `half` its half extents in its own frame. */
export interface Attachment {
  matrix: THREE.Matrix4;
  inverse: THREE.Matrix4;
  half: THREE.Vector3;
}

/** A box of `half` extents in a frame of its own, placed in a piece's object frame by `matrix` (see Attachment). */
export function attachment(matrix: THREE.Matrix4, half: THREE.Vector3): Attachment {
  return { matrix, inverse: matrix.clone().invert(), half };
}

const NONE: readonly Attachment[] = [];
const corner = new THREE.Vector3();

/**
 * A sphere against a box standing on a piece, in the box's own frame: the point of the box
 * closest to the sphere's center and the box's outward normal there (both in its frame), when the
 * sphere touches it; else null.
 */
function attachmentContact(asteroid: Asteroid, part: Attachment, center: THREE.Vector3, radius: number, normal: THREE.Vector3) {
  const scale = asteroid.object.matrixWorld.getMaxScaleOnAxis() * part.matrix.getMaxScaleOnAxis();
  const local = u.copy(center).applyMatrix4(asteroid.inverse).applyMatrix4(part.inverse);
  return boxContact(local, part.half, radius / scale, normal, closest);
}

/** Distance along a normalized ray to a box standing on a piece, or null. */
function rayAttachment(asteroid: Asteroid, part: Attachment, origin: THREE.Vector3, direction: THREE.Vector3): number | null {
  localOrigin.copy(origin).applyMatrix4(asteroid.inverse).applyMatrix4(part.inverse);
  localStep.copy(origin).add(direction).applyMatrix4(asteroid.inverse).applyMatrix4(part.inverse).sub(localOrigin);
  return rayBox(localOrigin, localStep, part.half);
}

const flown = new THREE.Vector3();
const flownVelocity = new THREE.Vector3();
const startVelocity = new THREE.Vector3();

/** Whether a piece flies its own conic about the well (see Asteroid.orbitMu): it circles one, and drifts off its circle. */
const ownConic = (a: Asteroid) => a.orbitMu !== 0 && (a.velocity.x !== 0 || a.velocity.y !== 0 || a.velocity.z !== 0);

/** A piece on its own conic (see ownConic): where it is `age` seconds after it was born, and how fast it moves there, into `position` and `velocity`. */
function conic(a: Asteroid, age: number, position: THREE.Vector3, velocity: THREE.Vector3) {
  // its drift was taken in the frame its orbit turns: the turn's speed where it was born on top
  startVelocity.copy(a.orbitAxis).multiplyScalar(a.orbitRate).cross(a.basePosition).add(a.velocity);
  kepler(a.orbitMu, a.basePosition, startVelocity, age, position, velocity);
}

/**
 * Where a piece of a field riding an orbit is laid out to move (see FieldLayout.hill), its
 * velocity at field time 0 into `velocity`: on a bounded relative orbit about the field's center
 * from `position`, or, a crossing share of them, on an orbit through `position` at a field time
 * of its own, `position` moved to where it is at field time 0.
 */
function relativeOrbit(r: Randomizer, layout: NonNullable<FieldLayout['hill']>, position: THREE.Vector3, velocity: THREE.Vector3) {
  const frame = layout.frame;
  if (r.nextFloat() < layout.crossing) {
    velocity.set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize().multiplyScalar(layout.speed);
    hill(frame, position, velocity, -r.range(layout.from, layout.to), position, velocity);
    return;
  }
  // no drift along the orbit: its speed along it twice the rate times its height less (see world/orbits hill)
  const reach = frame.rate * position.length() * layout.swing;
  velocity.copy(frame.up).multiplyScalar(r.range(-reach, reach));
  velocity.addScaledVector(frame.ahead, -2 * frame.rate * position.dot(frame.up));
  velocity.addScaledVector(frame.normal, r.range(-reach, reach));
}

/** Where a rock is at a field time: drifted from where it was born, carried along its orbit about the center, flown along its own conic about the well, or along its orbit relative to the one the field rides. */
function positionAt(a: Asteroid, time: number, target: THREE.Vector3): THREE.Vector3 {
  const age = time - a.born;
  if (a.hill) {
    hill(a.hill, a.basePosition, a.velocity, age, flown, flownVelocity);
    return target.copy(flown);
  }
  if (ownConic(a)) {
    conic(a, age, flown, flownVelocity);
    return target.copy(flown);
  }
  target.copy(a.basePosition).addScaledVector(a.velocity, age);
  return a.orbitRate ? applyAxisAngle(target, a.orbitAxis, a.orbitRate * age) : target;
}

/**
 * A rock's drift at a field time (units/s), into `target`: how it moves besides what its orbit's
 * turn carries (the turn's speed where it stands, see surfaceVelocity), in the world's axes; its
 * drift as born, turned with its orbit, or what is left of its speed on its own conic.
 */
function driftAt(a: Asteroid, time: number, target: THREE.Vector3): THREE.Vector3 {
  const age = time - a.born;
  if (a.hill) {
    hill(a.hill, a.basePosition, a.velocity, age, flown, flownVelocity);
    return target.copy(flownVelocity);
  }
  if (ownConic(a)) {
    conic(a, age, flown, flownVelocity);
    return target.copy(a.orbitAxis).multiplyScalar(-a.orbitRate).cross(flown).add(flownVelocity);
  }
  target.copy(a.velocity);
  return a.orbitRate ? applyAxisAngle(target, a.orbitAxis, a.orbitRate * age) : target;
}

/**
 * Point in the asteroid's own coordinates relative to the ellipsoid center, with the semi-axes
 * inflated by the sphere radius; the sphere touches the rock when the scaled point lies inside
 * the unit sphere.
 */
function ellipsoidContact(asteroid: Asteroid, center: THREE.Vector3, radius: number) {
  const scale = asteroid.object.matrixWorld.getMaxScaleOnAxis();
  const axes = v.copy(asteroid.semiAxes).addScalar(radius / scale);
  const local = u.copy(center).applyMatrix4(asteroid.inverse).sub(asteroid.center);
  awayFromMiddle(local);
  const length = hypot(local.x / axes.x, local.y / axes.y, local.z / axes.z);
  if (length >= 1) return null;
  ellipsoidTouch.length = length;
  return ellipsoidTouch;
}

/** A point at a piece's very middle has no way out: it is taken as the least bit above it (the same on every browser), so the contact pushes it up, never by a division by zero. */
function awayFromMiddle(local: THREE.Vector3) {
  if (local.lengthSq() < 1e-12) local.set(0, 1e-6, 0);
}

/**
 * The contacts the two functions report, reused: every caller reads one before the next
 * contact is asked for, and a ship's collisions ask for many every step.
 */
const ellipsoidTouch = { local: u, axes: v, length: 0 };
const surfaceTouch = { local: u, length: 0, reach: 0, scale: 1 };

/**
 * A sphere against a rock's measured surface: the sphere's center in the rock's own
 * coordinates (relative to its center), its distance from the center, and how far the surface
 * lifted by the sphere's radius reaches that way, when the sphere touches the rock; else null.
 */
function surfaceContact(asteroid: Asteroid, surface: Surface, center: THREE.Vector3, radius: number) {
  const scale = asteroid.object.matrixWorld.getMaxScaleOnAxis();
  const local = u.copy(center).applyMatrix4(asteroid.inverse).sub(asteroid.center);
  awayFromMiddle(local);
  const length = local.length();
  const reach = surface.radius(local) + radius / scale;
  if (length >= reach) return null;
  surfaceTouch.length = length;
  surfaceTouch.reach = reach;
  surfaceTouch.scale = scale;
  return surfaceTouch;
}

const side = new THREE.Vector3();
const across = new THREE.Vector3();
const there = new THREE.Vector3();
const here = new THREE.Vector3();
const nearby = new THREE.Vector3();
const base = new THREE.Vector3();

/**
 * The outward normal of a measured surface in the direction of `local`, from the surface
 * points a little to either side: a slope of the rock bounces a ship along its slope.
 */
function surfaceNormal(surface: Surface, local: THREE.Vector3, normal: THREE.Vector3): THREE.Vector3 {
  const direction = here.copy(local).normalize();
  // two directions across the way out
  tangentDirections(direction, side, across);
  const point0 = base.copy(direction).multiplyScalar(surface.radius(direction));
  nearby.copy(direction).addScaledVector(side, NORMAL_STEP).normalize();
  const point1 = there.copy(nearby).multiplyScalar(surface.radius(nearby)).sub(point0);
  nearby.copy(direction).addScaledVector(across, NORMAL_STEP).normalize();
  const point2 = nearby.multiplyScalar(surface.radius(nearby)).sub(point0);
  normal.crossVectors(point1, point2).normalize();
  // the cross product's sign depends on the order of the two: outward is away from the center
  if (normal.dot(direction) < 0) normal.negate();
  return normal;
}

/** The step to either side for a surface normal (share of the way out, about 3°). */
const NORMAL_STEP = 0.05;

const closest = new THREE.Vector3();

/** The pose (position, turn, scale) each piece's matrices were last reckoned for (see place). */
const reckoned = new WeakMap<THREE.Object3D, Float64Array>();

/**
 * Whether a piece's object stands as it stood when its matrices were last reckoned, to the bit;
 * if not, its pose now is kept as the one they are about to be reckoned for. The field's group
 * never moves, so the same pose gives the same matrices.
 */
function samePose(a: Asteroid): boolean {
  const { position: p, quaternion: q, scale: s } = a.object;
  let pose = reckoned.get(a.object);
  // to the bit: a zero's sign too
  if (pose && Object.is(pose[0], p.x) && Object.is(pose[1], p.y) && Object.is(pose[2], p.z) && Object.is(pose[3], q.x) && Object.is(pose[4], q.y) && Object.is(pose[5], q.z) && Object.is(pose[6], q.w) && Object.is(pose[7], s.x) && Object.is(pose[8], s.y) && Object.is(pose[9], s.z)) return true;
  if (!pose) reckoned.set(a.object, (pose = new Float64Array(10)));
  pose[0] = p.x;
  pose[1] = p.y;
  pose[2] = p.z;
  pose[3] = q.x;
  pose[4] = q.y;
  pose[5] = q.z;
  pose[6] = q.w;
  pose[7] = s.x;
  pose[8] = s.y;
  pose[9] = s.z;
  return false;
}

/**
 * A sphere against a box piece, in the piece's own coordinates: the point of the box closest
 * to the sphere's center (on its surface; for a center inside, on the face nearest to it) and
 * the outward normal there, when the sphere touches the box; otherwise null.
 */
function pieceContact(asteroid: Asteroid, center: THREE.Vector3, radius: number, normal: THREE.Vector3) {
  const scale = asteroid.object.matrixWorld.getMaxScaleOnAxis();
  const local = u.copy(center).applyMatrix4(asteroid.inverse).sub(asteroid.center);
  return asteroid.relief ? reliefContact(local, asteroid.semiAxes, asteroid.relief, radius / scale, normal, closest) : boxContact(local, asteroid.semiAxes, radius / scale, normal, closest);
}

/**
 * A ground of hills and hollows on top of a box piece (a moon's surface under a place): its
 * height (in the box's own coordinates, about its center) at each point of the box's footprint,
 * never above the box's top. The piece collides as that ground: whatever lies below it within
 * the footprint is inside. A ground with a `ceiling` (see world/ceiling) is marched by its rays
 * only where they come near it.
 */
export type Relief = ((x: number, z: number) => number) & { ceiling?: Ceiling };

/** The step for a ground's slope (units, in the box's coordinates). */
const RELIEF_STEP = 20;

/**
 * Where a sphere's footprint is sampled against a ground (see reliefContact): its middle, and
 * RELIEF_RING points on each of the rings at RELIEF_RINGS of its radius (as shares of it, in x
 * and z), so a steep wall beside the sphere is met as well as the ground beneath it.
 */
const RELIEF_RING = 8;
const RELIEF_RINGS = [0.5, 1];
const RELIEF_SAMPLES: readonly (readonly [number, number])[] = [
  [0, 0],
  ...RELIEF_RINGS.flatMap((share) => Array.from({ length: RELIEF_RING }, (_, k) => [share * cos((Math.PI * 2 * k) / RELIEF_RING), share * sin((Math.PI * 2 * k) / RELIEF_RING)] as const)),
];

/**
 * A sphere of `radius` around `local` (the box's coordinates) against a box's ground (see
 * Relief): the ground is sampled under the sphere's footprint (see RELIEF_SAMPLES), and where
 * it rises into the sphere deepest, that point of the ground goes into `closest` and the
 * ground's outward normal there into `normal`; null where it rises into it nowhere.
 */
export function reliefContact(local: THREE.Vector3, half: THREE.Vector3, relief: Relief, radius: number, normal: THREE.Vector3, closest: THREE.Vector3): THREE.Vector3 | null {
  if (local.y < -half.y - radius) return null;
  const ground = (x: number, z: number) => Math.min(half.y, relief(THREE.MathUtils.clamp(x, -half.x, half.x), THREE.MathUtils.clamp(z, -half.z, half.z)));
  if (Math.abs(local.x) > half.x || Math.abs(local.z) > half.z) {
    // beside the footprint: the box's side, as high as the ground at its edge, is solid
    const x = THREE.MathUtils.clamp(local.x, -half.x, half.x);
    const z = THREE.MathUtils.clamp(local.z, -half.z, half.z);
    closest.set(x, THREE.MathUtils.clamp(local.y, -half.y, ground(x, z)), z);
    const distance = closest.distanceTo(local);
    if (distance >= radius || distance === 0) return null;
    normal.subVectors(local, closest).divideScalar(distance);
    return closest;
  }
  // the sphere's lowest point over the ground's ceiling under the whole footprint (see world/ceiling):
  // no sample can rise into it, so none is taken; the answer is the one the samples would give
  if (relief.ceiling && pyramidOf(relief.ceiling, half).highest(local.x - radius, local.z - radius, local.x + radius, local.z + radius) < local.y - radius) return null;
  let deepest = 0;
  for (const [u, w] of RELIEF_SAMPLES) {
    const x = local.x + u * radius;
    const z = local.z + w * radius;
    const y = ground(x, z);
    // how far below the center the sphere reaches at this offset; the ground above that is inside it
    const into = y - (local.y - radius * Math.sqrt(Math.max(0, 1 - u * u - w * w)));
    if (into > deepest) {
      deepest = into;
      closest.set(x, y, z);
    }
  }
  if (deepest <= 0) return null;
  // a wall beside the sphere that rises over its center (a canyon's, a cliff's): the ground met is
  // where the wall crosses the center's height between the center and that sample, so the sphere
  // is pushed off the wall, never lifted up it to the ground's height there
  if (closest.y > local.y && ground(local.x, local.z) < local.y) {
    const toX = closest.x;
    const toZ = closest.z;
    let low = 0;
    let high = 1;
    for (let k = 0; k < RELIEF_WALL_STEPS; k++) {
      const middle = (low + high) / 2;
      if (ground(local.x + (toX - local.x) * middle, local.z + (toZ - local.z) * middle) > local.y) high = middle;
      else low = middle;
    }
    closest.set(local.x + (toX - local.x) * high, local.y, local.z + (toZ - local.z) * high);
  }
  normal.set(ground(closest.x - RELIEF_STEP, closest.z) - ground(closest.x + RELIEF_STEP, closest.z), 2 * RELIEF_STEP, ground(closest.x, closest.z - RELIEF_STEP) - ground(closest.x, closest.z + RELIEF_STEP)).normalize();
  return closest;
}

/** Halvings of the way to a wall that rises over a sphere's center (see reliefContact): to within a 16,000th of its radius. */
const RELIEF_WALL_STEPS = 14;

/**
 * How far along a ray (in the box's coordinates, `step` one world unit along it) it meets a box's
 * ground, marched in steps of RELIEF_MARCH and narrowed down; null when it does not. The march
 * stops at `max` world units along the ray (a hit within it is found as without the limit), since
 * a world's ground box spans kilometers and every step samples its relief, but where the ground
 * has a ceiling (see world/ceiling), a step above it samples nothing: it gives the answer the
 * sample would, so the ray stops at the same step and the same point.
 */
const RELIEF_MARCH = 200;
export function reliefRay(origin: THREE.Vector3, step: THREE.Vector3, half: THREE.Vector3, relief: Relief, max = Infinity): number | null {
  const enter = rayBox(origin, step, half);
  if (enter === null) return null;
  const length = step.length();
  const through = (2 * half.length()) / length;
  const pyramid = relief.ceiling ? pyramidOf(relief.ceiling, half) : null;
  const under = (t: number) => {
    const x = origin.x + step.x * t;
    const z = origin.z + step.z * t;
    if (Math.abs(x) > half.x || Math.abs(z) > half.z) return false;
    // over the box's top no ground can reach, nor over its ceiling: its relief is not sampled there
    const y = origin.y + step.y * t;
    if (y > half.y || (pyramid && pyramid.above(x, y, z))) return false;
    return y <= relief(x, z);
  };
  const stride = RELIEF_MARCH / length;
  if (under(enter)) return enter;
  const end = Math.min(enter + through, max);
  for (let t = enter; t < end; t += stride) {
    if (!under(t + stride)) continue;
    let low = t;
    let high = t + stride;
    for (let k = 0; k < 12; k++) {
      const middle = (low + high) / 2;
      if (under(middle)) high = middle;
      else low = middle;
    }
    return high;
  }
  return null;
}

const localOrigin = new THREE.Vector3();
/** One world unit along the ray, in the rock's own coordinates. */
const localStep = new THREE.Vector3();

/** A ray into the rock's own coordinates, relative to its center: into localOrigin and localStep. */
function toLocalRay(asteroid: Asteroid, origin: THREE.Vector3, direction: THREE.Vector3) {
  localOrigin.copy(origin).applyMatrix4(asteroid.inverse).sub(asteroid.center);
  localStep.copy(origin).add(direction).applyMatrix4(asteroid.inverse).sub(asteroid.center).sub(localOrigin);
}

/** Distance along a normalized ray to a box piece's surface (slabs), or null. */
function rayPiece(asteroid: Asteroid, origin: THREE.Vector3, direction: THREE.Vector3, max = Infinity): number | null {
  toLocalRay(asteroid, origin, direction);
  return asteroid.relief ? reliefRay(localOrigin, localStep, asteroid.semiAxes, asteroid.relief, max) : rayBox(localOrigin, localStep, asteroid.semiAxes);
}

/** Distance along a normalized ray to the asteroid's ellipsoid surface, or null. */
function rayEllipsoid(asteroid: Asteroid, origin: THREE.Vector3, direction: THREE.Vector3): number | null {
  toLocalRay(asteroid, origin, direction);
  // both scaled into the unit sphere
  const d = localStep.divide(asteroid.semiAxes);
  const o = localOrigin.divide(asteroid.semiAxes);
  const a = d.dot(d);
  const b = 2 * o.dot(d);
  const c = o.dot(o) - 1;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const near = (-b - root) / (2 * a);
  if (near >= 0) return near;
  return (-b + root) / (2 * a) >= 0 ? 0 : null;
}

/** A ray marches through a rock's measured surface in this many steps across its reach, then narrows the hit down in RAY_REFINE halvings. */
const RAY_STEPS = 24;
const RAY_REFINE = 8;
const marching = new THREE.Vector3();

/**
 * Distance along a normalized ray to a rock's measured surface, or null: through the sphere
 * the surface reaches to, step by step, until a point lies inside the surface, then narrowed
 * down between that step and the one before.
 */
function raySurface(asteroid: Asteroid, surface: Surface, origin: THREE.Vector3, direction: THREE.Vector3): number | null {
  toLocalRay(asteroid, origin, direction);
  const a = localStep.dot(localStep);
  const b = 2 * localOrigin.dot(localStep);
  const c = localOrigin.dot(localOrigin) - surface.reach * surface.reach;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const far = (-b + root) / (2 * a);
  if (far < 0) return null;
  const near = Math.max(0, (-b - root) / (2 * a));
  if (insideAlong(surface, near)) return near;
  const stride = (far - near) / RAY_STEPS;
  for (let i = 1; i <= RAY_STEPS; i++) {
    let hit = near + i * stride;
    if (!insideAlong(surface, hit)) continue;
    let miss = hit - stride;
    for (let k = 0; k < RAY_REFINE; k++) {
      const middle = (hit + miss) / 2;
      if (insideAlong(surface, middle)) hit = middle;
      else miss = middle;
    }
    return hit;
  }
  return null;
}

/** Whether the point `t` world units along the ray of raySurface (see toLocalRay) lies inside the surface. */
function insideAlong(surface: Surface, t: number) {
  marching.copy(localOrigin).addScaledVector(localStep, t);
  return marching.length() < surface.radius(marching);
}

const offset = new THREE.Vector3();

/** Distance along a normalized ray to the first intersection with a sphere, or null. */
export function raySphere(origin: THREE.Vector3, direction: THREE.Vector3, center: THREE.Vector3, radius: number): number | null {
  offset.subVectors(center, origin);
  const along = offset.dot(direction);
  const distSq = offset.lengthSq() - along * along;
  const radiusSq = radius * radius;
  if (distSq > radiusSq) return null;
  const half = Math.sqrt(radiusSq - distSq);
  const near = along - half;
  if (near >= 0) return near;
  return along + half >= 0 ? 0 : null;
}
