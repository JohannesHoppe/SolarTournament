import * as THREE from 'three';
import { SPIN_RATE, type FieldLayout, type Placement } from './asteroids';
import { FIELD_RADIUS } from './size';
import type { HillFrame } from './orbits';
import { hash } from '../music/songs';
import { textSeed } from '../random';
import { msg } from '../i18n/i18n';
import { SUN_DIRECTION } from './space';
import type { Mood } from './nebula';
import type { Ground } from './starmap';
import { HYDROGEN_HEAT, JUPITER_KELVIN, JUPITER_LAPSE } from './air';
import type { VeilColors } from './veils';
import { atan2, cos, pow, sin } from '../detmath';
import { setFromAxisAngle, setFromEuler } from '../detthree';
import { KEEL_HALF, KEEL_TYPE } from './shapes';
import { BAY_MOUTH, boneyardRacks, EROSION_TYPES, GROUND, PSYCHE_CENTER, PSYCHE_FALL, PSYCHE_RADIUS, RACK_Y, YARD_END, VESTA_GROUND_TYPE, OCCATOR_TYPE, WALL_TYPE, PHOBOS_TYPE, CALLISTO_TYPE, POST_TYPE, EUROPA_TYPE, STATION_TYPE, IO_TYPE, GANYMEDE_TYPE, TITAN_TYPE, ENCELADUS_TYPE, IAPETUS_TYPE, MIRANDA_TYPE, TRITON_TYPE, MEMORIAL_TYPE, PLUTO_TYPE, MOON_TYPE, BALLROOM_TYPE, MERCURY_TYPE, CAMP_TYPE, CITY_TYPES, CRACK_TYPE, THROAT_TYPE, BATTLE_TYPES, STRAIT_TYPES, ICE_TYPES, LINEAE_TYPE } from './yard';
import { BIODOME_FOUR, cityPlacements, hallAt, VENUS_AIR, VENUS_FALL, VENUS_SUN } from './venus';
import { VENUS_DECK_LIGHT, VENUS_ACCENT, VENUS_VEILS, VENUS_DEEP_LIGHT } from './highball';
import { CALORIS_GROUND, CAMP_AT, campPlacement, groundPlacement as mercuryGround, MERCURY_FALL, MERCURY_SUN } from './mercury';
import { CALLISTO_FALL, groundPlacement as callistoGround, JUPITER_AT, POST_HALF, postPlacement, VALHALLA_MARK } from './callisto';
import { SATURN_AT as TITAN_SATURN, SEA as KRAKEN_SEA, seaPlacement as titanSea, TITAN_AIR, TITAN_FALL } from './titan';
import { TITAN_DECK_LIGHT, TITAN_ACCENT, TITAN_VEILS, TITAN_DEEP_LIGHT } from './kraken';
import { CHARON_AT, groundPlacement as plutoGround, PLUTO_FALL } from './pluto';
import { domePlacement, EARTH_AT as MOON_EARTH, groundPlacement as moonGround, MOON_FALL } from './moon';
import { DEPOT_AT, ERIS_AT, HAUMEA_AT } from './ladder';
import { COMET_AT, GRANARY_AT, KILN_MARK, LANTERN_AT } from './granary';
import { GEYSER_COLUMNS, groundPlacement as tritonGround, memorialPlacement, NEPTUNE_AT, STATION_AT as MEMORIAL_AT, TRITON_FALL } from './triton';
import { groundPlacement as mirandaGround, MIRANDA_FALL, MOUTH as VERONA_MOUTH, URANUS_AT } from './miranda';
import { groundPlacement as iapetusGround, IAPETUS_FALL, SATURN_AT as IAPETUS_SATURN } from './iapetus';
import { ENCELADUS_FALL, groundPlacement as enceladusGround, SATURN_AT as ENCELADUS_SATURN } from './enceladus';
import { BLOCKS, GANYMEDE_FALL, groundPlacement as ganymedeGround, JUPITER_AT as GANYMEDE_JUPITER, LAND, untouched } from './ganymede';
import { FLUX_AT, groundPlacement as ioGround, IO_FALL, JUPITER_AT as IO_JUPITER, LAND as IO_LAND } from './io';
import { CRACK_MARK, EUROPA_FALL, fightGroundPlacement as lineaeGround, groundPlacement as europaGround, JUPITER_AT as EUROPA_JUPITER, stationPlacement } from './europa';
import { CRACK_GROUND, CRACK_JUPITER, CRACK_SUN, CRACK_TRACK, crackGroundPlacement, FINISH_MARK, icePlacements, stationPlacements as crackStations } from './crack';
import { landmarkPlacements, SEA_DEPTH, THROAT_AIR, THROAT_FINISH, throatGroundPlacement, THROAT_PREVIEW, THROAT_TRACK } from './throat';
import { BOUNDS as VALHALLA_BOUNDS, battlefieldPlacements, battleProbe, PAD_AT as VALHALLA_PADS, STEADFAST_MARK } from './battlefield';
import type { Bounds } from './arena';
import { WALL_TOP, wallPlacement } from './wall';
import { groundPlacement, MARS_AT, PHOBOS_FALL, PHOBOS_SUN, STICKNEY_FLOOR } from './phobos';
import { CERES_FALL, OCCATOR_SUN, CEREALIA, MARKET, occatorPlacements, onPlace, TERRACE } from './ceres';
import { RISE, slopeGround, SUMMIT, VESTA_FALL, VESTA_GROUND } from './vesta';

/** Where the HUD marks Io's flux tube: its foot on the plain. */
const FLUX_MARK = new THREE.Vector3(FLUX_AT.x, IO_LAND, FLUX_AT.z);

/** One standard gravity (units/s², 1 unit = 5 cm). */
const G = 196.2;
/**
 * Jupiter, whose cloud deck runs through its arena: a planet of JUPITER_RADIUS (units, 40 km) to
 * the deck, which lies in the reference plane at the field's center, so half the arena is open
 * space over its curved horizon and half is its air (see world/air). Its scale is the game's: the
 * real Jupiter is 143 000 km wide; a planet of 80 km shows its curve from a few kilometers up. Its
 * pull is the real one: JUPITER_GRAVITY (units/s², 24.8 m/s², 2.53 g) at the cloud tops, falling
 * off with the square of the distance from the real planet's center (JUPITER_BODY, units, its
 * radius of 71 492 km), so over the arena's 6.8 km of height it changes by two parts in ten
 * thousand, as near the real planet; only its direction is the drawn planet's, square to the
 * clouds the game shows (a deviation of up to 5° at the arena's edge, where the real planet's
 * curve would tilt it 0.003°). The arena's well, what a ship cannot fly into, is its core
 * JUPITER_FLOOR (units, 5 km) below the deck, deeper than the air lets any ship get alive.
 */
const JUPITER_RADIUS = 800000;
const JUPITER_FLOOR = 100000;
const JUPITER_GRAVITY = 24.79 / 0.05;
const JUPITER_BODY = 71492000 / 0.05;
const JUPITER_CENTER = new THREE.Vector3(0, -JUPITER_RADIUS, 0);
/**
 * Jupiter's wind under its cloud deck (units/s, 30 m/s; see world/air windIn): east, which over
 * the arena's 13° south runs along -z (the map's frame turns the planet's axis about z, see
 * world/landmarks JUPITER_LATITUDE). Its zonal jets blow up to 150 m/s at the cloud tops and
 * faster under them; at the arena's latitude, between its belts, 30 m/s. The clouds under the
 * deck drift with it (see world/jupiter), and it drags and heats what flies in it.
 */
const JUPITER_WIND = new THREE.Vector3(0, 0, -600);
/**
 * The black hole's event horizon (units, 350 m), in the middle of its arena. It pulls with
 * HOLE_PULL (units/s², 1 g) at HOLE_PULL_AT (units, 2 km), falling off with the square of the
 * distance: 4 g at 1 km, and the main drive's 13 g gets out from no nearer than about 555 m,
 * 1.6 times the horizon, so the zone no drive escapes begins just outside it; touching the
 * horizon is death. Its pull is the game's: a real hole of this size weighs about 0.12 suns (its
 * horizon is 2.95 km per sun) and pulls with some 400 billion g at 2 km (see README, Event Horizon).
 */
export const HOLE_RADIUS = 7000;
/**
 * The Corona's shade along the President's battleship's lane: where its orbit (SHADE_ORBIT, units,
 * 2.5 km round the middle, see game/fleet ORBIT) faces the sun, rocks stand on the sun's
 * side of it, a rock every SHADE_STEP of the orbit within SHADE_ARC of where it faces the sun
 * squarely, each SHADE_OUT beyond the orbit (units, 580 m: its hull's half width, the clearance it
 * keeps from rock and the rock itself to spare) and lifted as the sun's rays rise, so its shadow
 * falls across the hull's lane (SHADE_LANE); on to SHADE_SIDE, where the sun runs ever more along the lane,
 * each stands SHADE_OUT straight out from the orbit, its shadow running beside the lane. Ships
 * attacking the battleship hold in their shade, out of a sun that burns hulls (see ship/ship,
 * SUN_ABSORB); the field's own rocks shade the lane on the far side from the sun. Solid, so the
 * shade stays.
 */
const SHADE_ORBIT = 50700;
const SHADE_OUT = 11700;
const SHADE_STEP = (8 * Math.PI) / 180;
const SHADE_ARC = (53 * Math.PI) / 180;
const SHADE_SIDE = (101 * Math.PI) / 180;
const SHADE_SCALE = 3;
/** The height of the battleship's lane at the Corona (units: the field's plane, where the fights are, so the rocks shade them too), set for the arena (see ArenaProfile.lane), which the shade rocks' shadows fall across; rocks of SHADE_SCALE leave its hull ROCK_CLEAR and more as it passes. */
export const SHADE_LANE = 0;
/** Every other shade rock stands SHADE_RISE (units, 550 m) higher, so its shadow lies high over the battleship's deck, where ships attacking the reactor hold (see game/fleet siegeFrom: 600 m off it, steeply above), the others' beside its flanks. */
const SHADE_RISE = 11000;
function coronaShades(): Placement[] {
  const sun = new THREE.Vector3(SUN_DIRECTION.x, 0, SUN_DIRECTION.z).normalize();
  const rise = SUN_DIRECTION.y / Math.sqrt(SUN_DIRECTION.x * SUN_DIRECTION.x + SUN_DIRECTION.z * SUN_DIRECTION.z);
  const facing = atan2(sun.z, sun.x);
  const placements: Placement[] = [];
  for (let angle = -SHADE_SIDE, k = 0; angle <= SHADE_SIDE + 1e-9; angle += SHADE_STEP, k++) {
    const radial = new THREE.Vector3(cos(facing + angle), 0, sin(facing + angle));
    const facingSun = Math.abs(angle) <= SHADE_ARC + 1e-9;
    const out = facingSun ? SHADE_OUT / Math.max(0.6, radial.dot(sun)) : SHADE_OUT;
    const position = radial.clone().multiplyScalar(SHADE_ORBIT);
    if (facingSun) position.addScaledVector(sun, out);
    else position.addScaledVector(radial, out);
    position.y = SHADE_LANE + (k % 2) * SHADE_RISE + Math.max(0, position.clone().sub(radial.clone().multiplyScalar(SHADE_ORBIT)).dot(sun)) * rise;
    placements.push({ kind: 'rock', type: k % 16, scale: SHADE_SCALE, position, orientation: new THREE.Quaternion(), solid: true });
  }
  return placements;
}

const HOLE_PULL = G;
const HOLE_PULL_AT = 40000;

export type ArenaId = 'belt' | 'rings' | 'junkyard' | 'giant' | 'corona' | 'hole' | 'derelict' | 'boneyard' | 'rheasilvia' | 'occator' | 'wall' | 'phobos' | 'callisto' | 'europa' | 'io' | 'ganymede' | 'titan' | 'enceladus' | 'iapetus' | 'miranda' | 'triton' | 'pluto' | 'haumea' | 'eris' | 'lantern' | 'granary' | 'ballroom' | 'mercury' | 'venus' | 'crack' | 'valhalla' | 'lineae' | 'throat';

/** What makes an arena: its field, its sky, and the rules its place in space brings. */
export interface ArenaProfile {
  id: ArenaId;
  /** Shown in neon when a round starts there (marked for translation, translated where shown). */
  name: string;
  tagline: string;
  layout: FieldLayout;
  /** The sunlight at the arena (W/m²), by its distance from the sun: 1,361 at Earth's, 50 at Jupiter's, 15 at Saturn's, 4.2 million at the Corona's 3.9 solar radii; a sunlit hull takes in a sliver of it (see ship/ship, SUN_ABSORB). */
  sunlight: number;
  /** Solar storms blind the sensors now and then (see game/environment, STORM_PERIOD). */
  storms: boolean;
  /** The sun: how large it shows, how bright it shines, its color, and where it stands if not in SUN_DIRECTION (a place's own, Caloris's on its horizon), with the ground the real sky is turned to there (see world/starmap's skyTurn). */
  sun: { size: number; intensity: number; color: number; direction?: THREE.Vector3; ground?: Ground };
  /** Its light and color mood: space, the sky's light, nebulae, stars, dust and the picture's grade (see MOODS). */
  mood: Mood;
  /** Where the camera of its preview picture stands and what it looks at (units); without, PREVIEW_FROM onto the center. */
  preview?: { from: [number, number, number]; at?: [number, number, number] };
  /** The big things that never move, besides the field's center and the sun, which the HUD marks (see Reference). */
  references: Reference[];
  /** The field's ice: its color against clean ice (linear RGB), so a block in full sun stays below white. */
  ice?: readonly [number, number, number];
  /** Half the thickness (units) of a layer of ice grains in the horizon plane, a ring's: harmless, but felt on the hull flying through (see RoundFx.hullPatter in view/roundfx). */
  grains?: number;
  /** Half the thickness (units) of a sheet drawn through the horizon plane, a ring's (see RING_SHEET): the President's battleship flies its lane clear of it. */
  sheet?: number;
  /** The height (units) the President's battleship's lane runs at where the arena sets it, the Corona's for the rocks it lays along it (see SHADE_LANE); else laid out from the field (see game/fleet). */
  lane?: number;
  /** The light of the haze of its air (see view/haze), right under the deck and deep down, where it is not Jupiter's (see world/jupiter). */
  hazeLight?: { deck: THREE.Color; deep: THREE.Color; accent: THREE.Color; veils: VeilColors; /** whether the deck hides what lies under it from an eye over it (see StormClouds) */ closed?: boolean };
  /** How far under its air's deck a sea lies (units), where one does: lightning ends on it. */
  sea?: number;
  /** A place of the campaign: no edge, no grid; a ship may fly on into the empty dark as far as it likes. */
  open?: boolean;
  /** The place whose scenery it shows around its field (see Landmarks.show), where it is not its own: a world fought over shares its place's ground and sky. */
  scenery?: ArenaId;
  /** Where a place of the campaign prints the own clone, and the point it faces (units); without, wherever the round's spawning finds room. */
  start?: { at: [number, number, number]; toward: [number, number, number] };
  /** An edge of its own over a world (see Bounds in world/arena): round its middle up to a ceiling; without, the sphere of ARENA_LIMIT. */
  bounds?: Bounds;
  /** Where a sponsor probe of a round shows up, from the numbers `h` gives (see Probes.schedule); without, anywhere in the field. */
  probeAt?: (h: (k: number) => number, out: THREE.Vector3) => THREE.Vector3;
  /** Over a world fought over, the pads its clones are printed on (the middles of their decks' tops, units); without, level ground at the field's edge. */
  pads?: readonly THREE.Vector3[];
}

/** How the HUD draws a fixed reference: each kind has a glyph of its own in style.css (.reference[data-glyph]). */
export type Glyph = 'center' | 'hole' | 'sun' | 'planet' | 'giant' | 'hull' | 'base' | 'battleship' | 'find';

/**
 * A fixed reference the HUD marks, on screen where it lies and at the screen's edge when it does
 * not (see Hud.setReferences): its glyph, its label (marked for translation), where it lies
 * (units), and, where `distance` is set, how far it is, measured to its surface `radius` away
 * from that point (units).
 */
export interface Reference {
  glyph: Glyph;
  label: string;
  position: THREE.Vector3;
  distance: boolean;
  radius?: number;
}

/** Saturn, beside the Rings of Saturn (units, 13 km off), whose ring runs through the arena in the horizon plane. */
export const SATURN_CENTER = new THREE.Vector3(-0.85, 0, 0.5).normalize().multiplyScalar(260000);
/**
 * Earth below the Satellite Junkyard, at its real size (EARTH_RADIUS, units, 6,371 km), the
 * field's center EARTH_ALTITUDE (units, 5,000 km) above it: a ball 68° across beneath the arena,
 * its disk wholly in front of the camera while the camera looks within 56° of its middle, and
 * beyond that only its rim in the picture, so it shows round, never as the pointed dome a horizon
 * reaching behind the camera makes (a deliberate deviation, see README: a real
 * mega-constellation orbits at some 550 km, where Earth is a floor filling half the sky). Not
 * straight below: tilted EARTH_TILT (11.5°) towards the sun, so the point beneath the arena lies
 * in the dusk (the sun 3.2° below its horizon): the terminator runs through the middle of the
 * ball, the day side towards the sun, the night with its cities away from it, and the arena
 * itself, high above, lies in sunlight (the sun 53° above Earth's rim as seen from it). It blocks
 * nothing; its pull is the orbit the arena rides (see JUNK_FRAME): the arena falls with it, and
 * only its tide and the frame's turn are felt.
 */
export const EARTH_RADIUS = 127420000;
export const EARTH_ALTITUDE = 100000000;
const EARTH_TILT = 0.2;
/** Straight down to the point beneath the arena, from the field's center. */
export const EARTH_DOWN = new THREE.Vector3(SUN_DIRECTION.x, 0, SUN_DIRECTION.z).normalize().multiplyScalar(sin(EARTH_TILT)).add(new THREE.Vector3(0, -cos(EARTH_TILT), 0));
export const EARTH_CENTER = EARTH_DOWN.clone().multiplyScalar(EARTH_RADIUS + EARTH_ALTITUDE);
/** Earth's strength (m³/s²): its pull times the square of the distance from its center. */
const EARTH_MU = 3.986004418e14;
/** The Satellite Junkyard's orbit: its distance from Earth's center (m, 11,371 km). */
const JUNK_ORBIT = (EARTH_RADIUS + EARTH_ALTITUDE) * 0.05;
/**
 * The frame the Satellite Junkyard rides (see world/orbits hill): its circular orbit, once
 * around in 3.35 h at 5.9 km/s (its rate, rad/s, 5.21e-4), Earth always beneath, its flight
 * square to the way down.
 */
const JUNK_UP = EARTH_DOWN.clone().negate();
const JUNK_AHEAD = new THREE.Vector3(1, 0, 0).addScaledVector(JUNK_UP, -JUNK_UP.x).normalize();
export const JUNK_FRAME: HillFrame = {
  rate: Math.sqrt(EARTH_MU / (JUNK_ORBIT * JUNK_ORBIT * JUNK_ORBIT)),
  up: JUNK_UP,
  ahead: JUNK_AHEAD,
  normal: new THREE.Vector3().crossVectors(JUNK_UP, JUNK_AHEAD),
};
/** Half the thickness of the ring's layer of ice grains through the arena's middle (units, 125 m: a layer 250 m thick). */
export const RING_LAYER = 2500;
/**
 * Saturn's ring is drawn as the two faces of a slab RING_SHEET above and below its plane (units,
 * 200 m): beyond the reach of every chunk of the layer (up to some 185 m) and short of the open
 * space's chunks (from some 255 m), so the sheet never cuts through the ice. Each face shows the
 * part of the slab beyond it as seen from the pilot, so the open space on the pilot's side stays
 * open (see world/landmarks, RING_THIN).
 */
export const RING_SHEET = 4000;

/** The camera of an arena's preview picture: far out and above, onto the center, so the landmark shows (see ArenaProfile.preview). */
export const PREVIEW_FROM: [number, number, number] = [70000, 30000, 70000];

/** The stern of the world ship drifted off: tilted by this angle (rad), sunk by STERN_DROP and shifted sideways by STERN_SHIFT (units). */
const STERN_TILT = 0.22;
const STERN_DROP = 4000;
const STERN_SHIFT = 3000;

/** Where a point along the stern's axis lies, `offset` units from where it broke. */
export const sternAt = (offset: number) => [offset * cos(STERN_TILT), -STERN_DROP + offset * sin(STERN_TILT)] as const;

/** Where the engine blocks sit along the stern half (units from its tilt's middle): their fore faces against its last section's end. */
const ENGINE_AT = 34800;
/** The hull of the wrecked world ship: two halves broken apart, hull sections of `hullSet` (1 torn, 2 engine, 3 tower, 4 spar; 5, 6, 7 sections with its paint: PER ASPERA, emblem and registry, AD ASTRA). */
function derelict(): Placement[] {
  const pieces: Placement[] = [];
  // turned by roll, yaw and pitch in that order; 'ZYX' pitches last, about the world's z, as the
  // stern's hull is tilted, whatever the yaw
  // the whole wreck one body, welded (see Placement.weld): the keel's girder holds the halves
  const add = (type: number, scale: number, x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0, order: THREE.EulerOrder = 'XYZ') =>
    pieces.push({
      kind: 'hull',
      type,
      scale,
      position: new THREE.Vector3(x, y, z),
      orientation: setFromEuler(new THREE.Quaternion(), roll, yaw, pitch, order),
      solid: true,
      weld: 0,
    });
  // the bow half: two sections of 700 m (the emblem and registry by the bridge, PER ASPERA aft
  // of it), the bridge tower on top, a spar across, the torn end
  // facing the gap
  add(6, 7, -43000, 0, 0);
  add(5, 7, -30000, 0, 0);
  add(3, 7, -36000, 3200, 0);
  add(1, 7, -17000, 0, 0);
  add(4, 7, -30000, 0, 0, Math.PI / 2);
  // the stern half broke off, tilted: its torn end faces back towards the bow
  const [x1, y1] = sternAt(12000);
  add(1, 7, x1, y1, STERN_SHIFT, Math.PI, -STERN_TILT);
  const [x2, y2] = sternAt(25000);
  add(7, 7, x2, y2, STERN_SHIFT, 0, STERN_TILT);
  const [x3, y3] = sternAt(ENGINE_AT);
  add(2, 7, x3, y3, STERN_SHIFT - 3000, 0, STERN_TILT);
  add(2, 7, x3, y3, STERN_SHIFT + 3000, 0, STERN_TILT);
  // the spar across the stern tilts with its hull: level across, turned about the hull's tilt
  add(4, 7, x2, y2, STERN_SHIFT, Math.PI / 2, STERN_TILT, 0, 'ZYX');
  pieces.push(...keelGirder());
  return pieces;
}

/**
 * The keel's girder that survived the break (see README, The Derelict): from KEEL_IN (units, 60 m)
 * inside the bow's torn end, along the bottom of its core (KEEL_LOW under its middle), across the
 * gap to as far inside the stern's, in segments of world/shapes' KEEL_HALF, overlapping where they
 * join: bowed out sideways by KEEL_BOW and down by KEEL_SAG at its middle, kinked where it buckled
 * locally (KEEL_KINK down, at KEEL_KINK_AT of its way) and twisted by KEEL_TWIST along its length.
 * Every third segment, and both ends, are the ravaged one.
 */
const KEEL_IN = 1200;
const KEEL_LOW = 1600;
const KEEL_BOW = 300;
const KEEL_SAG = 500;
const KEEL_KINK = 200;
const KEEL_KINK_AT = 0.62;
const KEEL_TWIST = 0.6;
function keelGirder(): Placement[] {
  const across = new THREE.Vector3(1, 0, 0);
  const sternAxis = new THREE.Vector3(...sternAt(1), 0).sub(new THREE.Vector3(...sternAt(0), 0)).normalize();
  const sternUp = new THREE.Vector3(-sternAxis.y, sternAxis.x, 0);
  const from = new THREE.Vector3(-10000 - KEEL_IN, -KEEL_LOW, 0);
  const to = new THREE.Vector3(...sternAt(5000), STERN_SHIFT).addScaledVector(sternUp, -KEEL_LOW).addScaledVector(sternAxis, KEEL_IN);
  const way = to.clone().sub(from);
  const side = new THREE.Vector3(0, 1, 0).cross(way).normalize();
  const down = side.clone().cross(way).normalize();
  const count = Math.ceil(way.length() / (KEEL_HALF.x * 2 * 0.95));
  const point = (t: number) => {
    const kink = Math.max(0, 1 - Math.abs(t - KEEL_KINK_AT) / 0.12);
    return from.clone().addScaledVector(way, t).addScaledVector(side, sin(Math.PI * t) * KEEL_BOW).addScaledVector(down, sin(Math.PI * t) * KEEL_SAG + kink * KEEL_KINK);
  };
  return Array.from({ length: count }, (_, i) => {
    const a = point(i / count);
    const b = point((i + 1) / count);
    const turn = new THREE.Quaternion().setFromUnitVectors(across, b.clone().sub(a).normalize());
    turn.multiply(setFromAxisAngle(new THREE.Quaternion(), across, ((i + 0.5) / count) * KEEL_TWIST));
    const ravaged = i === 0 || i === count - 1 || i % 3 === 1;
    return { kind: 'hull', type: KEEL_TYPE + (ravaged ? 1 : 0), scale: 1, position: a.add(b).multiplyScalar(0.5), orientation: turn, solid: true, weld: 0 } as Placement;
  });
}

/**
 * The light and color mood of every arena (see Mood), set around its landmark, so each is
 * known at first glance. Every grade stays gentle: the HUD's azure and the orange of what to
 * act on keep their hue in the world (world/mood.test.ts), and a ship's tint stays its own.
 * Under the real sky (see world/starmap) the nebulae are veils of the arena's own light (dust,
 * the ring's glow, the sun's streamers), kept faint where they would cover the Milky Way as a
 * second, made-up one.
 */
/** The Long Ladder's rungs (Haumea, Eris, Lantern, Granary): ice in the dark, a body's white below, the sun a star among the others. */
/** Kraken Mare: over the haze a dim, cold sky and Saturn's cream; under it all orange twilight. */
const TITAN_MOOD: Mood = {
  space: 0x030201,
  sky: 0xa07850,
  ground: 0x3a2410,
  ambient: 1,
  nebulae: [
    { at: [-0.6, 0.5, -0.5], color: [0.07, 0.045, 0.02], size: 540000, shape: 1, turn: 2.2 },
    { at: [0.6, 0.3, 0.6], color: [0.04, 0.035, 0.03], size: 460000, shape: 0, turn: 1.1 },
  ],
  stars: 0.8,
  starmap: true,
  dust: [0.8, 0.6, 0.38],
  grade: { gain: [1.05, 1, 0.9], lift: [0.002, 0.0012, 0.0005], saturation: 0.95 },
};
/** The Lineae: Europa's bright, cold ice under Jupiter's cream, the sky's light from the ice itself, warmed from below by Jupiter's glow, dim, so a shadow on it is dark and still shows its form; a grade cooler than Callisto's. */
const EUROPA_MOOD: Mood = {
  space: 0x020203,
  sky: 0xaebccc,
  ground: 0x9c8470,
  throwsBack: 0xc8d2dc,
  ambient: 1.5,
  nebulae: [
    { at: [-0.6, 0.5, -0.5], color: [0.055, 0.04, 0.03], size: 540000, shape: 2, turn: 1.3 },
    { at: [0.6, 0.3, 0.6], color: [0.03, 0.04, 0.055], size: 460000, shape: 0, turn: 0.4 },
  ],
  stars: 0.9,
  starmap: true,
  dust: [0.66, 0.7, 0.76],
  grade: { gain: [0.98, 1, 1.03], lift: [0.0012, 0.0013, 0.0016], saturation: 0.9 },
};

/** Valhalla: Callisto's dark, icy ground under Jupiter's cream and rust, the sky's light warm from Jupiter's side, a far sun, a grade a little warmer than the inner moons'. */
const CALLISTO_MOOD: Mood = {
  space: 0x020202,
  sky: 0x9a8a70,
  ground: 0x24201a,
  throwsBack: 0x7a7468,
  // Jupiter stands bright over the plain and reaches into every shadow: pilots fight in these gorges
  ambient: 5,
  nebulae: [
    { at: [-0.6, 0.5, -0.5], color: [0.06, 0.04, 0.025], size: 540000, shape: 2, turn: 0.7 },
    { at: [0.6, 0.3, 0.6], color: [0.03, 0.035, 0.045], size: 460000, shape: 0, turn: 2.1 },
  ],
  stars: 0.9,
  starmap: true,
  dust: [0.64, 0.6, 0.54],
  grade: { gain: [1.02, 1, 0.95], lift: [0.0015, 0.0012, 0.0008], saturation: 0.92 },
};

/** Valhalla's gorges: the pale ice of their sunlit walls throws its light down into the shade between them, on top of Jupiter's, so a rival over the floor is still seen. */
const GORGE_MOOD: Mood = { ...CALLISTO_MOOD, sky: 0x9a9282, ambient: 9 };

const LADDER_MOOD: Mood = {
  space: 0x010102,
  sky: 0x80848c,
  ground: 0x26282c,
  ambient: 1.35,
  nebulae: [
    { at: [-0.6, 0.5, -0.5], color: [0.03, 0.035, 0.05], size: 540000, shape: 1, turn: 1.9 },
    { at: [0.6, 0.3, 0.6], color: [0.04, 0.035, 0.04], size: 460000, shape: 0, turn: 0.4 },
  ],
  stars: 1.1,
  starmap: true,
  dust: [0.75, 0.8, 0.85],
  grade: { gain: [0.98, 1, 1.02], lift: [0.0011, 0.0012, 0.0014], saturation: 0.86 },
};

const MOODS: Record<ArenaId, Mood> = {
  // dusty and warm: veils of amber and rust dust, a warm sky, ochre dust, a golden grade
  belt: {
    space: 0x040201,
    sky: 0xa08a70,
    ground: 0x30200f,
    ambient: 1.3,
    nebulae: [
      { at: [-1, 0.25, 0.3], color: [0.072, 0.033, 0.009], size: 576000, shape: 0, turn: 0.4 },
      { at: [0.75, -0.45, 0.55], color: [0.05, 0.018, 0.007], size: 504000, shape: 1, turn: 2.1 },
      { at: [0.15, 0.85, 0.6], color: [0.033, 0.021, 0.011], size: 432000, shape: 2, turn: 4 },
    ],
    stars: 0.75,
    starmap: true,
    dust: [0.75, 0.6, 0.42],
    grade: { gain: [1.03, 1, 0.95], lift: [0.0018, 0.0012, 0.0006], saturation: 0.86 },
  },
  // cool silver and gold: a silver-blue veil along the ring's plane, a faint gold one off it;
  // the sky's light silver, from below the gold of the lit ring
  rings: {
    space: 0x02030a,
    sky: 0xa4aab8,
    ground: 0x3c3020,
    ambient: 1.1,
    nebulae: [
      { at: [0.7, 0.12, -0.7], color: [0.043, 0.05, 0.078], size: 648000, shape: 2, turn: 1.5 },
      { at: [-0.4, 0.55, 0.75], color: [0.057, 0.042, 0.02], size: 468000, shape: 0, turn: 3.3 },
      { at: [0.3, -0.7, 0.6], color: [0.026, 0.03, 0.051], size: 432000, shape: 1, turn: 0.7 },
    ],
    stars: 1,
    starmap: true,
    dust: [0.62, 0.68, 0.8],
    grade: { gain: [0.98, 1, 1.03], lift: [0.001, 0.0012, 0.0018], saturation: 0.88 },
  },
  // Earth's night: blue-black above, the cities' warm glow from below, a faint airglow green in the dark
  junkyard: {
    space: 0x01020a,
    sky: 0x5a6c9c,
    ground: 0x5a3a1e,
    ambient: 1.3,
    nebulae: [
      { at: [-0.6, 0.6, 0.5], color: [0.01, 0.016, 0.048], size: 612000, shape: 1, turn: 2.6 },
      { at: [0.5, 0.75, -0.4], color: [0.008, 0.02, 0.036], size: 504000, shape: 2, turn: 0.2 },
    ],
    stars: 0.85,
    starmap: true,
    dust: [0.5, 0.6, 0.78],
    grade: { gain: [0.97, 1, 1.03], lift: [0.0006, 0.001, 0.0018], saturation: 0.88 },
  },
  // warm ochre-brown: a dusty amber glow over the clouds, the sky's light ochre (the haze takes it over below the deck)
  giant: {
    space: 0x040201,
    sky: 0xa48c6c,
    ground: 0x3c2414,
    ambient: 1.3,
    nebulae: [
      { at: [-0.7, 0.45, -0.5], color: [0.096, 0.055, 0.023], size: 576000, shape: 0, turn: 5 },
      { at: [0.6, 0.6, 0.5], color: [0.06, 0.031, 0.02], size: 468000, shape: 2, turn: 1.2 },
    ],
    stars: 0.85,
    starmap: true,
    dust: [0.72, 0.6, 0.45],
    grade: { gain: [1.03, 1, 0.95], lift: [0.0018, 0.0012, 0.0006], saturation: 0.9 },
  },
  // orange-white and blinding: the sky is the sun's scattered light, never black (see
  // world/corona), and lights everything warm from the sun's side, dim and orange from the far
  // side, so the shadows stay hard and dark; it drowns most stars, and the sun's outer
  // streamers glow across the sky
  corona: {
    space: 0x0a0402,
    sky: 0xffe2bc,
    ground: 0x5a2a0c,
    ambient: 0.8,
    sunward: true,
    nebulae: [
      { at: [0.5, 0.3, -1], color: [0.18, 0.13, 0.07], size: 756000, shape: 2, turn: 0.9 },
      { at: [-0.3, 0.05, -1], color: [0.12, 0.075, 0.035], size: 684000, shape: 0, turn: 2.5 },
      { at: [-0.6, -0.4, 0.7], color: [0.045, 0.019, 0.006], size: 540000, shape: 1, turn: 4.2 },
    ],
    stars: 0.15,
    starmap: true,
    dust: [0.9, 0.7, 0.5],
    grade: { gain: [1.03, 1, 0.95], lift: [0.002, 0.0013, 0.0007], saturation: 0.88 },
  },
  // warm and dark: a dark starfield (its stars a little brighter) with two faint dusky veils, so nothing
  // but the hole's own gas glows around it; a dim warm sky, warm dust, a warm grade
  hole: {
    space: 0x030202,
    sky: 0x5c4a3e,
    ground: 0x0e0806,
    ambient: 1,
    nebulae: [
      { at: [-1, 0.3, 0.2], color: [0.026, 0.02, 0.017], size: 612000, shape: 0, turn: 1 },
      { at: [0.6, -0.5, 0.8], color: [0.03, 0.017, 0.011], size: 504000, shape: 1, turn: 3.6 },
    ],
    stars: 1,
    starmap: true,
    dust: [0.85, 0.74, 0.62],
    grade: { gain: [1.03, 0.99, 0.95], lift: [0.0012, 0.0008, 0.0005], saturation: 0.92 },
  },
  // cold, washed out and solemn: a graveyard; a dim pale sun, a cold grey sky, one pale veil
  // over the wreck like a shroud, the colors drained
  derelict: {
    space: 0x020306,
    sky: 0x7c8aa0,
    ground: 0x15191f,
    ambient: 1.3,
    nebulae: [
      { at: [-0.3, 0.8, 0.4], color: [0.06, 0.07, 0.085], size: 612000, shape: 2, turn: 2 },
      { at: [0.7, -0.3, 0.6], color: [0.025, 0.03, 0.04], size: 504000, shape: 0, turn: 4.4 },
    ],
    stars: 0.9,
    starmap: true,
    dust: [0.55, 0.6, 0.66],
    grade: { gain: [0.97, 0.99, 1.02], lift: [0.001, 0.0014, 0.0018], saturation: 0.78 },
  },
  // the Belt gone cold: a grey-blue veil of the yard's dust, the sky's light pale, from below the
  // dull metal of Psyche, a cool grade with little color
  boneyard: {
    space: 0x020305,
    sky: 0x8894a4,
    ground: 0x2a2622,
    throwsBack: 0x58544e,
    ambient: 1.4,
    nebulae: [
      { at: [-0.9, 0.3, 0.3], color: [0.05, 0.055, 0.07], size: 576000, shape: 0, turn: 1.1 },
      { at: [0.6, 0.6, -0.5], color: [0.035, 0.035, 0.04], size: 468000, shape: 1, turn: 3.6 },
    ],
    stars: 0.8,
    starmap: true,
    dust: [0.6, 0.62, 0.66],
    grade: { gain: [0.98, 1, 1.03], lift: [0.0012, 0.0014, 0.002], saturation: 0.82 },
  },
  // Vesta's flank: a sun farther off than at Psyche, the sky's light the warm grey of the basalt
  // below, the Belt's dust a little brown, a grade between the Belt's warmth and the yard's cold
  rheasilvia: {
    space: 0x030304,
    sky: 0x9a9286,
    ground: 0x3a342d,
    throwsBack: 0x9c9488,
    ambient: 1.3,
    nebulae: [
      { at: [-0.7, 0.4, 0.6], color: [0.06, 0.05, 0.045], size: 540000, shape: 1, turn: 0.7 },
      { at: [0.5, 0.7, -0.5], color: [0.04, 0.038, 0.036], size: 420000, shape: 0, turn: 2.4 },
    ],
    stars: 0.85,
    starmap: true,
    dust: [0.66, 0.62, 0.56],
    grade: { gain: [1.01, 1, 0.98], lift: [0.0016, 0.0014, 0.0012], saturation: 0.86 },
  },
  // Occator's wall: Ceres's dark dust, the sky's light the cold grey of it with the town's warm
  // glow from below, a grade a little colder than Vesta's, the neon carrying the color
  occator: {
    space: 0x020304,
    sky: 0x7c8088,
    ground: 0x2c2826,
    throwsBack: 0x54504c,
    ambient: 1.25,
    nebulae: [
      { at: [-0.6, 0.5, 0.6], color: [0.045, 0.05, 0.06], size: 540000, shape: 0, turn: 1.9 },
      { at: [0.7, 0.5, -0.4], color: [0.05, 0.035, 0.045], size: 420000, shape: 1, turn: 0.4 },
    ],
    stars: 0.85,
    starmap: true,
    dust: [0.58, 0.6, 0.64],
    grade: { gain: [0.99, 1, 1.02], lift: [0.0012, 0.0013, 0.0017], saturation: 0.88 },
  },
  // the Solar Wall: open space on the lane to Mars, black and cold, the sun low beside the wall,
  // the searchlights' white and the sign's gold the only warmth
  wall: {
    space: 0x010203,
    sky: 0x5c6470,
    ground: 0x1a1c20,
    ambient: 1.1,
    nebulae: [
      { at: [0.7, 0.3, 0.6], color: [0.05, 0.03, 0.03], size: 560000, shape: 1, turn: 2.2 },
      { at: [-0.6, 0.6, -0.4], color: [0.03, 0.035, 0.05], size: 460000, shape: 0, turn: 0.9 },
    ],
    stars: 0.9,
    starmap: true,
    dust: [0.5, 0.52, 0.56],
    grade: { gain: [0.98, 1, 1.03], lift: [0.001, 0.0011, 0.0016], saturation: 0.84 },
  },
  // Phobos: its dark dust under Mars's rust-red glow, the sky's light warm from Mars's side
  phobos: {
    space: 0x020203,
    sky: 0x8a6a58,
    ground: 0x2a1e18,
    throwsBack: 0x4e4844,
    // Mars, 42° across, throws a few hundredths of the sun's light on the ground: its shadows are dim, never black
    ambient: 3.4,
    nebulae: [
      { at: [-0.6, 0.4, -0.6], color: [0.04, 0.035, 0.045], size: 520000, shape: 0, turn: 1.4 },
      { at: [0.7, 0.3, 0.5], color: [0.06, 0.035, 0.025], size: 460000, shape: 1, turn: 2.8 },
    ],
    stars: 0.85,
    starmap: true,
    dust: [0.6, 0.52, 0.46],
    grade: { gain: [1.02, 1, 0.97], lift: [0.0016, 0.0012, 0.001], saturation: 0.9 },
  },
  callisto: CALLISTO_MOOD,
  europa: EUROPA_MOOD,
  // the Crack as a race world: the Lineae's ice and sky
  crack: EUROPA_MOOD,
  // the Throat as a race world: Kraken Mare's haze and sky
  throat: TITAN_MOOD,
  // the worlds fought over: their places' ground and sky
  valhalla: GORGE_MOOD,
  lineae: EUROPA_MOOD,
  // Flux on Io: sulfur yellow under Jupiter's cream, the lava's orange from below, a warm grade
  io: {
    space: 0x030202,
    sky: 0xa89a70,
    ground: 0x4a3a18,
    throwsBack: 0xd2bc78,
    ambient: 1.3,
    nebulae: [
      { at: [-0.6, 0.5, -0.5], color: [0.06, 0.045, 0.02], size: 540000, shape: 1, turn: 0.9 },
      { at: [0.6, 0.3, 0.6], color: [0.045, 0.03, 0.06], size: 460000, shape: 2, turn: 2.6 },
    ],
    stars: 0.9,
    starmap: true,
    dust: [0.72, 0.64, 0.42],
    grade: { gain: [1.03, 1, 0.94], lift: [0.0016, 0.0012, 0.0006], saturation: 0.95 },
  },
  // the Tug Yards: grey ice over Ganymede's grey and brown ground, Jupiter's cream from above
  ganymede: {
    space: 0x020203,
    sky: 0x9a968a,
    ground: 0x2a2826,
    throwsBack: 0xa4a29e,
    ambient: 1.3,
    nebulae: [
      { at: [-0.6, 0.5, -0.5], color: [0.05, 0.04, 0.03], size: 540000, shape: 0, turn: 1.7 },
      { at: [0.6, 0.3, 0.6], color: [0.035, 0.04, 0.05], size: 460000, shape: 2, turn: 0.2 },
    ],
    stars: 0.9,
    starmap: true,
    dust: [0.66, 0.66, 0.66],
    grade: { gain: [1, 1, 1], lift: [0.0013, 0.0013, 0.0013], saturation: 0.88 },
  },
  titan: TITAN_MOOD,
  // the Plumes: white ice under a black sky, Saturn's cream filling a quarter of it, the plumes glittering
  enceladus: {
    space: 0x010203,
    sky: 0xb4ac98,
    ground: 0x3a3e44,
    throwsBack: 0xe8eef2,
    ambient: 1.3,
    nebulae: [
      { at: [-0.6, 0.5, -0.5], color: [0.035, 0.04, 0.055], size: 540000, shape: 2, turn: 0.6 },
      { at: [0.6, 0.3, 0.6], color: [0.05, 0.045, 0.035], size: 460000, shape: 1, turn: 2.9 },
    ],
    stars: 0.9,
    starmap: true,
    dust: [0.8, 0.86, 0.94],
    grade: { gain: [0.98, 1, 1.03], lift: [0.0012, 0.0013, 0.0016], saturation: 0.9 },
  },
  // Two Faces: soot and snow under a black sky, Saturn small with its ring opened
  iapetus: {
    space: 0x020202,
    sky: 0xa8a090,
    ground: 0x2a2620,
    throwsBack: 0x9a948c,
    ambient: 1.3,
    nebulae: [
      { at: [-0.6, 0.5, -0.5], color: [0.05, 0.04, 0.03], size: 540000, shape: 0, turn: 2.4 },
      { at: [0.6, 0.3, 0.6], color: [0.035, 0.04, 0.05], size: 460000, shape: 2, turn: 0.9 },
    ],
    stars: 0.95,
    starmap: true,
    dust: [0.7, 0.66, 0.6],
    grade: { gain: [1.02, 1, 0.97], lift: [0.0014, 0.0013, 0.0012], saturation: 0.9 },
  },
  // Verona: grey ice under a black sky, Uranus's pale cyan filling a fifth of it
  miranda: {
    space: 0x010203,
    sky: 0xa6b0ba,
    ground: 0x24282a,
    throwsBack: 0x929698,
    ambient: 2.2,
    nebulae: [
      { at: [-0.6, 0.5, -0.5], color: [0.03, 0.045, 0.05], size: 540000, shape: 1, turn: 0.4 },
      { at: [0.6, 0.3, 0.6], color: [0.04, 0.035, 0.05], size: 460000, shape: 0, turn: 2.1 },
    ],
    stars: 1,
    starmap: true,
    dust: [0.7, 0.78, 0.8],
    grade: { gain: [0.97, 1, 1.03], lift: [0.0011, 0.0014, 0.0015], saturation: 0.9 },
  },
  // Memorial: pinkish ice under a black sky, Neptune's blue over it, the geysers' dark dust
  triton: {
    space: 0x010103,
    sky: 0x8a9cc0,
    ground: 0x2c2628,
    throwsBack: 0xdccfca,
    ambient: 1.3,
    nebulae: [
      { at: [-0.6, 0.5, -0.5], color: [0.03, 0.04, 0.06], size: 540000, shape: 2, turn: 1.3 },
      { at: [0.6, 0.3, 0.6], color: [0.05, 0.035, 0.04], size: 460000, shape: 1, turn: 0.2 },
    ],
    stars: 1,
    starmap: true,
    dust: [0.4, 0.36, 0.34],
    grade: { gain: [1, 0.99, 1.02], lift: [0.0013, 0.0012, 0.0016], saturation: 0.9 },
  },
  // Last Light: pale ice in a dusk at noon, Charon grey over it, the sun a bright star
  pluto: {
    space: 0x010102,
    sky: 0x8c8a90,
    ground: 0x2a2624,
    throwsBack: 0xdcd0c4,
    ambient: 1.4,
    nebulae: [
      { at: [-0.6, 0.5, -0.5], color: [0.035, 0.035, 0.045], size: 540000, shape: 0, turn: 0.7 },
      { at: [0.6, 0.3, 0.6], color: [0.04, 0.03, 0.03], size: 460000, shape: 2, turn: 2.5 },
    ],
    stars: 1.05,
    starmap: true,
    dust: [0.7, 0.68, 0.66],
    grade: { gain: [1, 0.99, 0.99], lift: [0.0012, 0.0012, 0.0013], saturation: 0.88 },
  },
  haumea: LADDER_MOOD,
  eris: LADDER_MOOD,
  lantern: LADDER_MOOD,
  granary: LADDER_MOOD,
  // the Ballroom: grey regolith under a black sky, Earth's blue over it, the dome's warm gold
  ballroom: {
    space: 0x010102,
    sky: 0x8090a8,
    ground: 0x2a2a2c,
    throwsBack: 0x62605e,
    ambient: 1.3,
    nebulae: [
      { at: [-0.6, 0.5, -0.5], color: [0.03, 0.035, 0.05], size: 540000, shape: 2, turn: 2.3 },
      { at: [0.6, 0.3, 0.6], color: [0.05, 0.04, 0.03], size: 460000, shape: 1, turn: 1.0 },
    ],
    stars: 0.85,
    starmap: true,
    dust: [0.7, 0.7, 0.7],
    grade: { gain: [1.02, 1, 0.98], lift: [0.0013, 0.0013, 0.0013], saturation: 0.95 },
  },
  // Caloris: warm grey plains in a hard white glare, the black sky above it
  mercury: {
    space: 0x010101,
    sky: 0xa09888,
    ground: 0x34302a,
    throwsBack: 0x605a54,
    ambient: 1.2,
    nebulae: [
      { at: [-0.6, 0.5, -0.5], color: [0.03, 0.03, 0.035], size: 540000, shape: 1, turn: 0.4 },
      { at: [0.6, 0.3, 0.6], color: [0.045, 0.035, 0.025], size: 460000, shape: 2, turn: 1.9 },
    ],
    stars: 0.7,
    starmap: true,
    dust: [0.75, 0.7, 0.62],
    grade: { gain: [1.03, 1, 0.96], lift: [0.0012, 0.0012, 0.0011], saturation: 0.9 },
  },
  // Highball: a dim, golden sky of thick air over the acid clouds, the stars gone, the city's wine red and bronze and its lamps
  venus: {
    space: 0x5c4a2c,
    sky: 0xc8a878,
    ground: 0x6a5230,
    ambient: 0.6,
    nebulae: [],
    stars: 0,
    starmap: false,
    dust: [0.9, 0.85, 0.6],
    grade: { gain: [1.02, 1, 0.94], lift: [0.004, 0.0036, 0.002], saturation: 0.95 },
  },
};

/**
 * The places of the campaign Lot 7731 (see docs/campaign/): flown alone, never in a tournament's
 * order of arenas. The Boneyard on Psyche: rows of racks of dead fighters (see world/yard) with
 * the lane to the yard office open through the middle, the yard's spoil (a few rocks) around
 * them, Psyche's metal 6 km below.
 */
export const PLACES: readonly ArenaProfile[] = [
  {
    id: 'boneyard',
    name: msg('The Boneyard'),
    tagline: msg('Forty thousand dead fighters in their racks, on a world of metal.'),
    // the yard's spoil: boulders of Psyche's metal pushed out to the yard's edge, lying just over the crater floor, still
    layout: { key: 'boneyard', seed: 7731, kind: 'rock', count: 18, minScale: 0.2, maxScale: 0.35, radius: FIELD_RADIUS, inner: FIELD_RADIUS * 0.85, flat: 30, lift: GROUND + 700, spin: 0, toughness: 800, placements: boneyardRacks(), fall: PSYCHE_FALL },
    sunlight: 162,
    storms: false,
    sun: { size: 30000, intensity: 3, color: 0xfff0dc },
    mood: MOODS.boneyard,
    preview: { from: [20000, 9000, 30000] },
    references: [{ glyph: 'planet', label: msg('Psyche'), position: PSYCHE_CENTER, distance: true, radius: PSYCHE_RADIUS }],
    // in the lane beside rack 7731, at the yard's far end, facing down the lane to the office
    start: { at: [-YARD_END, RACK_Y, 0], toward: [BAY_MOUTH, RACK_Y, 0] },
    open: true,
  },
  {
    id: 'rheasilvia',
    name: msg('Rheasilvia'),
    tagline: msg('Claims on the flank of a mountain twice as high as Everest, in a crater nearly as wide as Vesta.'),
    // the claims: boulders of the peak's basalt lying on its flank (see world/vesta), set down on the slope
    layout: { key: 'rheasilvia', seed: 2164, kind: 'rock', count: 22, minScale: 1.6, maxScale: 3.2, radius: FIELD_RADIUS, inner: 0, flat: 30, lift: VESTA_GROUND, rest: { ground: (x) => VESTA_GROUND + RISE * x }, spin: 0, toughness: 800, placements: [slopeGround(VESTA_GROUND_TYPE)], fall: VESTA_FALL },
    sunlight: 236,
    storms: false,
    // 2.4 AU from the sun, nearer than Psyche's 2.9: a little larger and brighter
    sun: { size: 36000, intensity: 3.4, color: 0xfff2e0 },
    mood: MOODS.rheasilvia,
    preview: { from: [26000, 9000, 30000] },
    references: [{ glyph: 'planet', label: msg('The summit'), position: SUMMIT, distance: true }],
    // down the flank from the claims, some 360 m over it, facing up the slope towards them
    start: { at: [-24000, 0, 6000], toward: [30000, 6000, 0] },
    open: true,
  },
  {
    id: 'occator',
    name: msg('Occator'),
    tagline: msg('The Rockborn capital, cut into the wall of a crater whose salt shines like two lamps left on.'),
    // a few boulders fallen from the wall, lying on the market terrace
    layout: { key: 'occator', seed: 3003, kind: 'rock', count: 8, minScale: 0.25, maxScale: 0.5, radius: FIELD_RADIUS, inner: 0, flat: 30, lift: TERRACE, rest: { ground: () => TERRACE }, spin: 0, toughness: 800, placements: occatorPlacements(OCCATOR_TYPE), fall: CERES_FALL },
    sunlight: 174,
    storms: false,
    // 2.8 AU from the sun, a little nearer than Psyche
    sun: { size: 31000, intensity: 3.1, color: 0xfff0dc, direction: OCCATOR_SUN },
    mood: MOODS.occator,
    preview: { from: onPlace(-30000, 6000, 20000).toArray() },
    references: [
      { glyph: 'planet', label: msg('Cerealia Facula'), position: CEREALIA, distance: true },
      { glyph: 'planet', label: msg('The market'), position: MARKET, distance: true },
    ],
    // out over the terrace's edge, some 160 m over it, facing the wall and the market
    start: { at: onPlace(-30000, 2000, 0).toArray(), toward: MARKET.toArray() },
    open: true,
  },
  {
    id: 'wall',
    name: msg('The Solar Wall'),
    tagline: msg('The biggest wall in the history of walls, and Mars is going to pay for it.'),
    // a few pieces of rubble drifting by the wall, all else open space
    layout: { key: 'wall', seed: 3500, kind: 'rock', count: 6, minScale: 0.2, maxScale: 0.45, radius: FIELD_RADIUS, inner: FIELD_RADIUS * 0.5, flat: 20, spin: SPIN_RATE, toughness: 800, placements: [wallPlacement(WALL_TYPE)] },
    sunlight: 420,
    storms: false,
    // 1.8 AU from the sun, on the lane from the Belt to Mars
    sun: { size: 40000, intensity: 3.6, color: 0xfff4e6 },
    mood: MOODS.wall,
    preview: { from: [-50000, 14000, 30000] },
    references: [{ glyph: 'planet', label: msg('The wall'), position: new THREE.Vector3(0, WALL_TOP, 0), distance: true }],
    // 2 km before the wall, facing it
    start: { at: [-40000, 0, 0], toward: [0, WALL_TOP, 0] },
    open: true,
  },  {
    id: 'phobos',
    name: msg('Stickney'),
    tagline: msg('The great crater of Phobos, and Mars filling half the sky.'),
    // nothing loose on the ground: its relief alone
    layout: { key: 'phobos', seed: 4000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [groundPlacement(PHOBOS_TYPE)], fall: PHOBOS_FALL },
    sunlight: 605,
    storms: false,
    // 1.5 AU from the sun
    sun: { size: 46000, intensity: 3.8, color: 0xfff4e6, direction: PHOBOS_SUN },
    mood: MOODS.phobos,
    preview: { from: [40000, 10000, 20000], at: [-20000, -10000, 0] },
    references: [
      { glyph: 'planet', label: msg('Stickney'), position: STICKNEY_FLOOR, distance: true },
      { glyph: 'planet', label: msg('Mars'), position: MARS_AT, distance: false },
    ],
    // over the crater's rim, facing down into it
    start: { at: [30000, 2000, 0], toward: [-20000, -8000, 0] },
    open: true,
  },
  {
    id: 'callisto',
    name: msg('Valhalla'),
    tagline: msg('The great basin of Callisto, its rings frozen like ripples in a pond, and Jupiter standing still over it.'),
    // nothing loose on the ground: its relief alone
    layout: { key: 'callisto', seed: 5000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [callistoGround(CALLISTO_TYPE), postPlacement(POST_TYPE)], fall: CALLISTO_FALL },
    sunlight: 50,
    storms: false,
    // 5.2 AU from the sun, as Jupiter's arena
    sun: { size: 30000, intensity: 3.4, color: 0xfff0dd },
    mood: MOODS.callisto,
    preview: { from: [30000, 8000, 30000], at: [-20000, -2000, 0] },
    references: [
      { glyph: 'planet', label: msg('Valhalla'), position: VALHALLA_MARK, distance: true },
      { glyph: 'planet', label: msg('Jupiter'), position: JUPITER_AT, distance: false },
    ],
    // over the ground, facing along the rings towards the basin
    start: { at: [30000, 2000, 0], toward: [-30000, 0, 0] },
    open: true,
  },
  {
    id: 'europa',
    name: msg('The Lineae'),
    tagline: msg('The cracked ice shell of Europa over its hidden ocean, and Jupiter hanging huge in its sky.'),
    // nothing loose on the ice: its relief, and the science station in the Crack
    layout: { key: 'europa', seed: 6000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [europaGround(EUROPA_TYPE), stationPlacement(STATION_TYPE, POST_HALF)], fall: EUROPA_FALL },
    sunlight: 50,
    storms: false,
    // 5.2 AU from the sun, as Jupiter's arena
    sun: { size: 30000, intensity: 3.4, color: 0xfff0dd },
    mood: MOODS.europa,
    preview: { from: [30000, 8000, 30000], at: [0, -4000, -10000] },
    references: [
      { glyph: 'planet', label: msg('The Crack'), position: CRACK_MARK, distance: true },
      { glyph: 'planet', label: msg('Jupiter'), position: EUROPA_JUPITER, distance: false },
    ],
    // over the ice beside the Crack, facing along it
    start: { at: [30000, 2000, 20000], toward: [0, 0, -30000] },
    open: true,
  },
  {
    id: 'io',
    name: msg('Flux'),
    tagline: msg('The sulfur plains of Io, a lava lake in its pit, and the flux tube crackling up to Jupiter.'),
    // nothing loose on the plain: its relief alone
    layout: { key: 'io', seed: 7000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [ioGround(IO_TYPE)], fall: IO_FALL },
    sunlight: 50,
    storms: false,
    // 5.2 AU from the sun, as Jupiter's arena
    sun: { size: 30000, intensity: 3.4, color: 0xfff0dd },
    mood: MOODS.io,
    preview: { from: [30000, 8000, 30000], at: [0, -2000, 0] },
    references: [
      { glyph: 'planet', label: msg('The flux tube'), position: FLUX_MARK, distance: true },
      { glyph: 'planet', label: msg('Jupiter'), position: IO_JUPITER, distance: false },
    ],
    // over the plain, facing the flux tube
    start: { at: [40000, 2000, 30000], toward: [2000, 0, -2000] },
    open: true,
  },
  {
    id: 'ganymede',
    name: msg('The Tug Yards'),
    tagline: msg('Blocks of ice the tugs let fall into the grooves of Ganymede, driven deep into its ground. The Loose hide among them.'),
    // the blocks of ice the tugs let fall, 100 to 350 m across and their shards, a third to more than half of each driven into the ground 200 m below the lane
    layout: { key: 'ganymede', seed: 8000, kind: 'ice', count: BLOCKS.length, spots: BLOCKS, minScale: 0.1, maxScale: 3.6, radius: FIELD_RADIUS, inner: 0, flat: 30, lift: LAND, rest: { ground: untouched, sink: [0.32, 0.56] }, spin: 0, toughness: 600, placements: [ganymedeGround(GANYMEDE_TYPE)], fall: GANYMEDE_FALL },
    sunlight: 50,
    storms: false,
    // 5.2 AU from the sun, as Jupiter's arena
    sun: { size: 30000, intensity: 3.4, color: 0xfff0dd },
    // hauled through the lanes and dropped into the dust: dull, a little brown
    ice: [0.15, 0.148, 0.145],
    mood: MOODS.ganymede,
    preview: { from: [30000, 8000, 30000], at: [0, -2000, 0] },
    references: [{ glyph: 'planet', label: msg('Jupiter'), position: GANYMEDE_JUPITER, distance: false }],
    // at the yard's edge, facing into it
    start: { at: [45000, 1000, 30000], toward: [0, 0, 0] },
    open: true,
  },
  {
    id: 'titan',
    name: msg('Kraken Mare'),
    tagline: msg('Titan’s methane sea under its orange haze, and Saturn over the haze, its ring a thin line.'),
    // nothing loose: the haze, and the sea under it
    layout: { key: 'titan', seed: 9000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [titanSea(TITAN_TYPE)], fall: TITAN_FALL, air: TITAN_AIR },
    sunlight: 15,
    storms: false,
    // 9.5 AU from the sun, a small cold disk
    sun: { size: 16000, intensity: 3, color: 0xfff0dd },
    mood: MOODS.titan,
    hazeLight: { deck: TITAN_DECK_LIGHT, deep: TITAN_DEEP_LIGHT, accent: TITAN_ACCENT, veils: TITAN_VEILS },
    sea: -KRAKEN_SEA,
    preview: { from: [30000, 6000, 30000], at: [0, -6000, 0] },
    references: [{ glyph: 'planet', label: msg('Saturn'), position: TITAN_SATURN, distance: false }],
    // over the haze, facing down into it
    start: { at: [40000, 2000, 30000], toward: [0, -8000, 0] },
    open: true,
  },
  {
    id: 'enceladus',
    name: msg('The Plumes'),
    tagline: msg('Enceladus’s south pole: four tiger stripes in the white ice, jets of ice rising from them, and Saturn filling the sky.'),
    // nothing loose: the ground, its stripes and their plumes
    layout: { key: 'enceladus', seed: 10000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [enceladusGround(ENCELADUS_TYPE)], fall: ENCELADUS_FALL },
    sunlight: 15,
    storms: false,
    // 9.5 AU from the sun, as Titan's
    sun: { size: 16000, intensity: 3, color: 0xfff0dd },
    mood: MOODS.enceladus,
    preview: { from: [30000, 6000, 30000], at: [0, -8000, 0] },
    references: [{ glyph: 'planet', label: msg('Saturn'), position: ENCELADUS_SATURN, distance: false }],
    // over the plain, facing across the stripes
    start: { at: [40000, 0, 30000], toward: [0, -4000, 0] },
    open: true,
  },
  {
    id: 'iapetus',
    name: msg('Two Faces'),
    tagline: msg('Iapetus’s great ridge along its equator, soot-dark on one side and snow-bright on the other, Saturn’s ring opened in the sky.'),
    // nothing loose: the plain and its ridge
    layout: { key: 'iapetus', seed: 11000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [iapetusGround(IAPETUS_TYPE)], fall: IAPETUS_FALL },
    sunlight: 15,
    storms: false,
    // 9.5 AU from the sun, as Titan's
    sun: { size: 16000, intensity: 3, color: 0xfff0dd },
    mood: MOODS.iapetus,
    preview: { from: [30000, 6000, 30000], at: [0, -8000, 0] },
    references: [{ glyph: 'planet', label: msg('Saturn'), position: IAPETUS_SATURN, distance: false }],
    // over the bright plain south of the ridge, facing it
    start: { at: [30000, 2000, 50000], toward: [0, -4000, 0] },
    open: true,
  },
  {
    id: 'miranda',
    name: msg('Verona'),
    tagline: msg('Verona Rupes on Miranda, the tallest cliff in the solar system, the Loose’s hideout in its face, and Uranus lying on its side in the sky.'),
    // nothing loose: the upland, the cliff and its foot
    layout: { key: 'miranda', seed: 13000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [mirandaGround(MIRANDA_TYPE)], fall: MIRANDA_FALL },
    sunlight: 3.8,
    storms: false,
    // 19 AU from the sun, a small, cold disk
    sun: { size: 10000, intensity: 2.6, color: 0xfff0dd },
    mood: MOODS.miranda,
    preview: { from: [30000, 8000, 40000], at: [0, -6000, 0] },
    references: [
      { glyph: 'planet', label: msg('The hideout'), position: VERONA_MOUTH, distance: true },
      { glyph: 'planet', label: msg('Uranus'), position: URANUS_AT, distance: false },
    ],
    // over the upland at the cliff's edge, facing south over it
    start: { at: [40000, 20000, -20000], toward: [30000, 14000, 20000] },
    open: true,
  },
  {
    id: 'triton',
    name: msg('Memorial'),
    tagline: msg('Triton’s pinkish plain, its geysers throwing dark dust and anything that flies into them, the Navy’s oldest station, and Neptune in the sky.'),
    // nothing loose: the plain, its geysers and the station
    layout: { key: 'triton', seed: 14000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [tritonGround(TRITON_TYPE), memorialPlacement(MEMORIAL_TYPE)], fall: TRITON_FALL, columns: GEYSER_COLUMNS },
    sunlight: 1.5,
    storms: false,
    // 30 AU from the sun, a bright star more than a disk
    sun: { size: 7000, intensity: 2.4, color: 0xfff0dd },
    mood: MOODS.triton,
    preview: { from: [30000, 6000, 30000], at: [0, -8000, 0] },
    references: [
      { glyph: 'planet', label: msg('Memorial Station'), position: MEMORIAL_AT, distance: true },
      { glyph: 'planet', label: msg('Neptune'), position: NEPTUNE_AT, distance: false },
    ],
    // over the plain, facing the geyser field
    start: { at: [55000, 0, 40000], toward: [0, -6000, 0] },
    open: true,
  },
  {
    id: 'pluto',
    name: msg('Last Light'),
    tagline: msg('The edge of Pluto’s heart, a plain of nitrogen ice in slowly overturning cells, its mountains of water ice, and Charon fixed in the sky.'),
    // nothing loose: the heart's plain and its mountains
    layout: { key: 'pluto', seed: 15000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [plutoGround(PLUTO_TYPE)], fall: PLUTO_FALL },
    sunlight: 0.57,
    storms: false,
    // 49 AU from the sun in 2584: a bright star, noon as dim as dusk on Earth
    sun: { size: 5000, intensity: 2, color: 0xfff0dd },
    mood: MOODS.pluto,
    preview: { from: [30000, 6000, 30000], at: [0, -8000, 0] },
    references: [{ glyph: 'planet', label: msg('Charon'), position: CHARON_AT, distance: false }],
    // over the plain, facing the mountains
    start: { at: [50000, 0, 30000], toward: [-30000, -6000, 0] },
    open: true,
  },
  {
    id: 'haumea',
    name: msg('Haumea’s Ring'),
    tagline: msg('Blocks of water ice in a thin ring round Haumea, the stretched dwarf planet that spins in its middle once in four hours.'),
    // the ring's ice: a thin layer of blocks, 200 m thick, across the field
    layout: { key: 'haumea', seed: 16000, kind: 'ice', count: 34, minScale: 0.3, maxScale: 1, radius: FIELD_RADIUS, inner: 8000, flat: 2000, spin: SPIN_RATE, toughness: 600 },
    sunlight: 0.54,
    storms: false,
    // 50 AU from the sun: a bright star
    sun: { size: 5000, intensity: 2, color: 0xfff0dd },
    // the crust knocked off Haumea, dimly lit
    ice: [0.34, 0.34, 0.36],
    mood: MOODS.haumea,
    preview: { from: [30000, 8000, 30000], at: [0, 0, 0] },
    references: [{ glyph: 'planet', label: msg('Haumea'), position: HAUMEA_AT, distance: false }],
    // at the ring's edge, facing into it
    start: { at: [50000, 0, 30000], toward: [0, 0, 0] },
    open: true,
  },
  {
    id: 'eris',
    name: msg('The Second Depot'),
    tagline: msg('The Ministry’s fuel depot over Eris, one of the brightest bodies known, its moon Dysnomia beside it, loose ice drifting round both.'),
    // loose ice round the depot
    layout: { key: 'eris', seed: 16100, kind: 'ice', count: 20, minScale: 0.3, maxScale: 0.8, radius: FIELD_RADIUS, inner: 10000, spin: SPIN_RATE, toughness: 600 },
    sunlight: 0.15,
    storms: false,
    // 95 AU from the sun: a star, brighter than the rest
    sun: { size: 3000, intensity: 1.8, color: 0xfff0dd },
    // frost under a sun that is a star
    ice: [0.36, 0.36, 0.37],
    mood: MOODS.eris,
    preview: { from: [30000, 8000, 30000], at: [0, 0, 0] },
    references: [
      { glyph: 'planet', label: msg('Depot'), position: DEPOT_AT, distance: true },
      { glyph: 'planet', label: msg('Eris'), position: ERIS_AT, distance: false },
    ],
    // on the field's far side from the depot, facing it
    start: { at: [50000, 0, 30000], toward: [-50000, 4000, -30000] },
    open: true,
  },
  {
    id: 'lantern',
    name: msg('Kiln'),
    tagline: msg('The settlers’ beacons over Lantern, a black world as big as Mars, warm under its thick air, its night lit by lightning and heat wells.'),
    // nothing loose: the settlers' beacons over the black world
    layout: { key: 'lantern', seed: 17000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800 },
    sunlight: 0.034,
    storms: false,
    // 200 AU from the sun: a star among the others
    sun: { size: 2000, intensity: 1.6, color: 0xfff0dd },
    mood: MOODS.lantern,
    preview: { from: [30000, 8000, 30000], at: [0, 0, 0] },
    references: [
      { glyph: 'planet', label: msg('Kiln'), position: KILN_MARK, distance: true },
      { glyph: 'planet', label: msg('Lantern'), position: LANTERN_AT, distance: false },
    ],
    start: { at: [50000, 0, 40000], toward: [40000, 3000, 20000] },
    open: true,
  },
  {
    id: 'granary',
    name: msg('Granary'),
    tagline: msg('The Feeders’ store of comets, thousands parked in a ring round a small ice world, the Feeders’ tugs sweeping it with their sensors.'),
    // the parked comets: a layer of ice 300 m thick across the field
    layout: { key: 'granary', seed: 17100, kind: 'ice', count: 40, minScale: 0.5, maxScale: 1.3, radius: FIELD_RADIUS, inner: 6000, flat: 3000, spin: SPIN_RATE, toughness: 600 },
    sunlight: 0.011,
    storms: false,
    // 350 AU from the sun: a star among the others
    sun: { size: 1500, intensity: 1.5, color: 0xfff0dd },
    // comets in store: dark dust over the ice, as a nucleus is
    ice: [0.13, 0.122, 0.112],
    mood: MOODS.granary,
    preview: { from: [30000, 8000, 30000], at: [0, 0, 0] },
    references: [
      { glyph: 'planet', label: msg('The comet'), position: COMET_AT, distance: true },
      { glyph: 'planet', label: msg('Granary'), position: GRANARY_AT, distance: false },
    ],
    // at the store's near side, facing into it
    start: { at: [55000, 0, 35000], toward: [0, 0, 0] },
    open: true,
  },
  {
    id: 'ballroom',
    name: msg('The Ballroom'),
    tagline: msg('The President’s ballroom on the Moon, a dome of gold and glass on the grey plain, and Earth hanging over it.'),
    // nothing loose: the plain, its craters and the dome
    layout: { key: 'ballroom', seed: 19000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [moonGround(MOON_TYPE), domePlacement(BALLROOM_TYPE)], fall: MOON_FALL },
    sunlight: 1361,
    storms: false,
    // at Earth's distance from the sun
    sun: { size: 30000, intensity: 3.4, color: 0xfff4e6 },
    mood: MOODS.ballroom,
    preview: { from: [30000, 6000, 30000], at: [0, -12000, 0] },
    references: [{ glyph: 'planet', label: msg('Earth'), position: MOON_EARTH, distance: false }],
    // over the plain, facing the dome
    start: { at: [50000, 0, 30000], toward: [0, -12000, 0] },
    open: true,
  },
  {
    id: 'mercury',
    name: msg('Caloris'),
    tagline: msg('The floor of Mercury’s greatest basin, the sun miners’ camp on it, their solar fields beyond, and a morning sun three times as wide as at Earth.'),
    // nothing loose: the plain, its ridges and craters, the camp
    layout: { key: 'mercury', seed: 20000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: [mercuryGround(MERCURY_TYPE), campPlacement(CAMP_TYPE, POST_HALF)], fall: MERCURY_FALL },
    // Mercury at its nearest, a third of an astronomical unit from the sun, when Caloris faces it: nine times Earth's sunlight, still a sliver for the radiators
    sunlight: 12000,
    storms: true,
    // three times as wide as at Earth; on the horizon, the camp on the terminator
    sun: { size: 90000, intensity: 4.4, color: 0xfff8ee, direction: MERCURY_SUN, ground: CALORIS_GROUND },
    mood: MOODS.mercury,
    preview: { from: [30000, 6000, 30000], at: [0, -12000, 0] },
    references: [{ glyph: 'planet', label: msg('Sun miners’ camp'), position: CAMP_AT, distance: true }],
    // over the plain, facing the camp
    start: { at: [50000, 0, 30000], toward: [0, -12000, 0] },
    open: true,
  },
  {
    id: 'venus',
    name: msg('Highball'),
    tagline: msg('Colateral Cola’s floating city over Venus: an airship of wine red and bronze, gardens under glass, a hotel in the shape of the bottle, and the acid clouds below.'),
    // nothing loose: the city, on the air over the acid clouds
    layout: { key: 'venus', seed: 21000, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: cityPlacements(CITY_TYPES), fall: VENUS_FALL, air: VENUS_AIR },
    sunlight: 2600,
    storms: false,
    // 0.72 AU from the sun: 1.4 times as wide as at Earth, softened by the thick air over the city
    sun: { size: 42000, intensity: 3.6, color: 0xffdca8, direction: VENUS_SUN },
    mood: MOODS.venus,
    hazeLight: { deck: VENUS_DECK_LIGHT, deep: VENUS_DEEP_LIGHT, accent: VENUS_ACCENT, veils: VENUS_VEILS, closed: true },
    preview: { from: [30000, 4000, 30000], at: [0, -2000, 0] },
    references: [{ glyph: 'planet', label: msg('Biodome four'), position: hallAt(BIODOME_FOUR), distance: true }],
    // off the city's edge, facing it
    start: { at: [45000, 0, 30000], toward: [0, -2000, 0] },
    open: true,
  },
];

/** The arenas of free space, where every mode is played but a race in the Corona and at the Event Horizon (see RACE_ARENAS; a race is also flown over the worlds of RACE_WORLDS). A tournament plays them in an order of its own; the default arena (see DEFAULT_ARENA) is the home of the flight school. */
export const ARENAS: readonly ArenaProfile[] = [
  {
    id: 'belt',
    name: msg('The Belt'),
    tagline: msg('Forty rocks, ten ships long each. Cover is everywhere.'),
    layout: { key: 'belt', seed: 11, kind: 'rock', count: 40, minScale: 2.5, maxScale: 7, radius: FIELD_RADIUS, inner: 0, spin: SPIN_RATE, toughness: 800, course: { form: 'circuit', layout: 'grand' } },
    sunlight: 187,
    storms: false,
    sun: { size: 30000, intensity: 3.2, color: 0xffe4bf },
    mood: MOODS.belt,
    preview: { from: [32000, 12000, 32000] },
    references: [],
  },
  {
    id: 'rings',
    name: msg('Rings of Saturn'),
    tagline: msg('Inside a ring of ice, as thin as a sheet. Up and down are open.'),
    // small chunks in the ring's layer, cover and obstacles among its grains; a few large ones
    // in the open space above and below it
    layout: {
      key: 'rings',
      course: { form: 'circuit', layout: 'sweep' },
      seed: 23,
      kind: 'ice',
      count: 120,
      minScale: 0.5,
      maxScale: 1.5,
      radius: FIELD_RADIUS * 1.3,
      inner: 0,
      flat: 1600,
      open: { count: 16, minScale: 2, maxScale: 2.6, from: 8000, to: 24000, radius: FIELD_RADIUS },
      spin: 0.08,
      toughness: 500,
    },
    grains: RING_LAYER,
    sheet: RING_SHEET,
    sunlight: 15,
    storms: false,
    sun: { size: 26000, intensity: 3, color: 0xf2f4ff },
    // clean ice, a little dust in it: its lit side shows its relief
    ice: [0.42, 0.43, 0.44],
    mood: MOODS.rings,
    references: [{ glyph: 'planet', label: msg('Saturn'), position: SATURN_CENTER, distance: false }],
  },
  {
    id: 'junkyard',
    name: msg('The Satellite Junkyard'),
    tagline: msg('The Orbital Freedom Network rots in orbit. Its junk crosses at 25 m/s; Earth glows below.'),
    layout: {
      key: 'junkyard',
      seed: 195,
      // its junk orbits across the loop: two straights between two bends, lined up for between them
      course: { form: 'circuit', layout: 'sweep' },
      kind: 'debris',
      count: 90,
      minScale: 1,
      maxScale: 3,
      radius: FIELD_RADIUS * 1.2,
      inner: 12000,
      // the network's shell drifting about the hub on its relative orbits at up to 3 m/s; two in
      // five crossing the field at 25 m/s, as the debris of its collisions does, coming and going
      // through the round
      hill: { frame: JUNK_FRAME, swing: 0.5, crossing: 0.4, speed: 500, from: -60, to: 360 },
      spin: 0.15,
      toughness: 500,
      // the network's dead relay hub in the middle: an engine block and two spars across, one body
      placements: [
        { kind: 'hull', type: 2, scale: 6, position: new THREE.Vector3(0, 0, 0), orientation: new THREE.Quaternion(), solid: true, weld: 0 },
        { kind: 'hull', type: 4, scale: 8, position: new THREE.Vector3(0, 0, 0), orientation: setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), Math.PI / 2), solid: true, weld: 0 },
        { kind: 'hull', type: 4, scale: 8, position: new THREE.Vector3(0, 0, 0), orientation: setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 0, 1), Math.PI / 2), solid: true, weld: 0 },
      ],
    },
    sunlight: 1361,
    storms: false,
    sun: { size: 30000, intensity: 3.2, color: 0xfff0dd },
    mood: MOODS.junkyard,
    // the mark lies on the way down to Earth, within the camera's reach (the HUD marks only what lies there)
    references: [{ glyph: 'planet', label: msg('Earth'), position: EARTH_DOWN.clone().multiplyScalar(450000), distance: false }],
  },
  {
    id: 'giant',
    name: msg('Jupiter'),
    tagline: msg('Half in space, half in the clouds. The deeper, the thicker the air: it hides, it brakes, it burns.'),
    layout: {
      key: 'giant',
      course: { form: 'circuit', layout: 'grand' },
      seed: 47,
      kind: 'rock',
      count: 22,
      minScale: 2,
      maxScale: 5,
      radius: FIELD_RADIUS,
      inner: 0,
      spin: SPIN_RATE,
      toughness: 800,
      well: { position: JUPITER_CENTER, radius: JUPITER_RADIUS - JUPITER_FLOOR, surfaceGravity: JUPITER_GRAVITY * pow((JUPITER_BODY + JUPITER_FLOOR) / JUPITER_BODY, 2), body: JUPITER_BODY },
      air: { center: JUPITER_CENTER, radius: JUPITER_RADIUS, clear: 0.5, kelvin: JUPITER_KELVIN, lapse: JUPITER_LAPSE, heatCapacity: HYDROGEN_HEAT, sound: 18000, wind: JUPITER_WIND },
    },
    sunlight: 50,
    storms: false,
    sun: { size: 30000, intensity: 2.5, color: 0xfff0dd },
    mood: MOODS.giant,
    // straight down, and how high above the cloud deck
    references: [{ glyph: 'giant', label: msg('Jupiter'), position: JUPITER_CENTER, distance: true, radius: JUPITER_RADIUS }],
  },
  {
    id: 'corona',
    name: msg('Corona'),
    tagline: msg('Close to the sun. Its light burns any hull out of the shadows, and its storms blind the sensors.'),
    layout: { key: 'corona', seed: 59, kind: 'rock', count: 30, minScale: 2.5, maxScale: 6, radius: FIELD_RADIUS, inner: 0, spin: SPIN_RATE, toughness: 800, placements: coronaShades() },
    sunlight: 4.2e6,
    lane: SHADE_LANE,
    storms: true,
    sun: { size: 150000, intensity: 5.8, color: 0xffe0b4 },
    mood: MOODS.corona,
    references: [],
  },
  {
    id: 'hole',
    name: msg('Event Horizon'),
    tagline: msg('A black hole in the middle pulls everything in. Past 555 m no drive gets out.'),
    layout: {
      key: 'hole',
      seed: 61,
      kind: 'rock',
      count: 20,
      minScale: 1.5,
      maxScale: 4,
      radius: FIELD_RADIUS * 1.3,
      inner: 28000,
      flat: 2500,
      // on the circular orbits the hole's pull holds them on: 167 m/s at 1.4 km, 116 m/s at 2.9 km
      orbit: { axis: 'vertical' },
      spin: 0.06,
      toughness: 800,
      well: { position: new THREE.Vector3(0, 0, 0), radius: HOLE_RADIUS, surfaceGravity: (HOLE_PULL * HOLE_PULL_AT * HOLE_PULL_AT) / (HOLE_RADIUS * HOLE_RADIUS) },
    },
    sunlight: 0.005,
    storms: false,
    sun: { size: 20000, intensity: 1.9, color: 0xffe6cc },
    mood: MOODS.hole,
    preview: { from: [40000, 16000, 40000] },
    // the hole is the field's center: it takes the center's mark, measured to its horizon
    references: [{ glyph: 'hole', label: msg('Black hole'), position: new THREE.Vector3(), distance: true, radius: HOLE_RADIUS }],
  },
  {
    id: 'derelict',
    name: msg('The Derelict'),
    tagline: msg('A world ship, broken in two. Nothing else out here: only its hull to hide behind.'),
    layout: { key: 'derelict', seed: 71, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, course: { form: 'circuit', layout: 'sweep' }, placements: derelict() },
    sunlight: 3,
    storms: false,
    sun: { size: 30000, intensity: 2.7, color: 0xe6edf7 },
    mood: MOODS.derelict,
    preview: { from: [20000, 20000, 50000], at: [-3000, 0, 0] },
    // the middle of each half of the world ship
    references: [
      { glyph: 'hull', label: msg('Bow'), position: new THREE.Vector3(-30000, 0, 0), distance: true },
      { glyph: 'hull', label: msg('Stern'), position: new THREE.Vector3(...sternAt(25000), STERN_SHIFT), distance: true },
    ],
  },
];

/**
 * The worlds a race is flown over besides the arenas of free space: tournament arenas of their
 * own, played only by races, each with its ground, its gravity and a track from a start to a
 * finish (see CourseForm 'track').
 */
export const RACE_WORLDS: readonly ArenaProfile[] = [
  {
    id: 'crack',
    name: msg('The Crack'),
    tagline: msg("Down a rift in Europa's ice and through its gorge, over its chaos and its ridges, Jupiter low ahead."),
    // a rift in Europa's ice along 23 km, the plates of ice fallen in it, the science station on its floor, the outposts on its rims, and the track
    layout: {
      key: 'crack',
      seed: 6500,
      kind: 'rock',
      count: 0,
      minScale: 1,
      maxScale: 1,
      radius: FIELD_RADIUS,
      inner: 0,
      spin: 0,
      toughness: 800,
      placements: [crackGroundPlacement(CRACK_TYPE), ...crackStations(STATION_TYPE, POST_HALF), ...icePlacements(ICE_TYPES)],
      fall: EUROPA_FALL,
      course: { form: 'track', points: CRACK_TRACK.points, gates: CRACK_TRACK.gates, branches: CRACK_TRACK.branches },
    },
    sunlight: 50,
    storms: false,
    // 5.2 AU from the sun, as Jupiter's arena, low behind a racer heading for Jupiter
    sun: { size: 30000, intensity: 3.4, color: 0xfff0dd, direction: CRACK_SUN, ground: CRACK_GROUND },
    mood: MOODS.crack,
    // over the rift's second segment, looking down it at Jupiter
    preview: { from: [9000, 2000, 60000], at: [0, -5000, 10000] },
    references: [
      { glyph: 'planet', label: msg('Finish'), position: FINISH_MARK, distance: true },
      { glyph: 'planet', label: msg('Jupiter'), position: CRACK_JUPITER, distance: false },
    ],
    open: true,
  },
  {
    id: 'throat',
    name: msg('The Throat'),
    tagline: msg("Through the winding strait of Titan's methane sea, low under the orange haze, carving in its air."),
    // the strait's sea, banks, bluffs and the Mesa under Titan's air, drawn clearer, its landmarks, and the track with its branch through the canyon
    layout: {
      key: 'throat',
      seed: 9500,
      kind: 'rock',
      count: 0,
      minScale: 1,
      maxScale: 1,
      radius: FIELD_RADIUS,
      inner: 0,
      spin: 0,
      toughness: 800,
      placements: [throatGroundPlacement(THROAT_TYPE), ...landmarkPlacements(STRAIT_TYPES, EROSION_TYPES)],
      fall: TITAN_FALL,
      air: THROAT_AIR,
      course: { form: 'track', points: THROAT_TRACK.points, gates: THROAT_TRACK.gates, branches: THROAT_TRACK.branches },
    },
    sunlight: 15,
    storms: false,
    // 9.5 AU from the sun, a small cold disk
    sun: { size: 16000, intensity: 3, color: 0xfff0dd },
    mood: MOODS.throat,
    hazeLight: { deck: TITAN_DECK_LIGHT, deep: TITAN_DEEP_LIGHT, accent: TITAN_ACCENT, veils: TITAN_VEILS },
    sea: SEA_DEPTH,
    // low over the water before the Esses, looking along the strait
    preview: THROAT_PREVIEW,
    references: [
      { glyph: 'planet', label: msg('Finish'), position: THROAT_FINISH, distance: true },
      { glyph: 'planet', label: msg('Saturn'), position: TITAN_SATURN, distance: false },
    ],
    open: true,
  },
];

/**
 * The worlds a deathmatch is fought over besides the arenas of free space: tournament arenas of
 * their own, played only by deathmatches, each a world's ground under its gravity with the
 * arena's edge around its middle: Valhalla on Callisto, its scarps packed tight round the wreck of
 * the battlecruiser Steadfast, low and tight under its own edge (see world/battlefield), and the
 * Lineae on Europa with the Crack (200 m wide, 800 m deep) running through the middle, the science
 * station on its floor and a field of chaos terrain on the plain east of it (see world/europa,
 * fightHeight), the sphere of ARENA_LIMIT round it.
 */
export const FIGHT_WORLDS: readonly ArenaProfile[] = [
  {
    id: 'valhalla',
    name: msg('Valhalla'),
    tagline: msg("Callisto's ring zone packed tight, scarp after scarp, and in the furrow through them the Navy's battlecruiser Steadfast, broken in two."),
    // its ground of scarps and gorges, the cruiser's halves, the spires of ice and the clones' pads (see world/battlefield)
    layout: { key: 'valhalla', seed: 5100, kind: 'rock', count: 0, minScale: 1, maxScale: 1, radius: FIELD_RADIUS, inner: 0, spin: 0, toughness: 800, placements: battlefieldPlacements(BATTLE_TYPES), fall: CALLISTO_FALL },
    sunlight: 50,
    storms: false,
    // 5.2 AU from the sun, as Jupiter's arena, a little brighter for the ice its fights churn up
    sun: { size: 30000, intensity: 4.4, color: 0xfff0dd },
    mood: MOODS.valhalla,
    // over a scarp, looking down the furrow at the cruiser's stern half
    preview: { from: [24000, 2000, 9000], at: [6000, -2400, 0] },
    references: [
      { glyph: 'hull', label: msg('Steadfast'), position: STEADFAST_MARK, distance: true },
      { glyph: 'planet', label: msg('Jupiter'), position: JUPITER_AT, distance: false },
    ],
    bounds: VALHALLA_BOUNDS,
    probeAt: battleProbe,
    pads: VALHALLA_PADS,
  },
  fought('europa', 'lineae', 6100, lineaeGround(LINEAE_TYPE)),
];

/** A world fought over on a place of the campaign (`place`): its ground (or a `ground` of its own in the place's first piece's stead), gravity, sky and references, as arena `id` with a field of its own (`seed`), the arena's edge around it and the clones printed where the round finds room. */
function fought(place: ArenaId, id: ArenaId, seed: number, ground?: Placement): ArenaProfile {
  const { open: _open, start: _start, ...profile } = PLACES.find((p) => p.id === place)!;
  const placements = ground ? [ground, ...(profile.layout.placements ?? []).slice(1)] : profile.layout.placements;
  return { ...profile, id, layout: { ...profile.layout, key: id, seed, placements }, mood: MOODS[id], scenery: place };
}

/** The arenas of free space that are fights, never races: the Corona (its storms blind the course) and the Event Horizon (the hole's pull is the fight). */
const FIGHT_ONLY: readonly ArenaId[] = ['corona', 'hole'];
/** The arenas a race may be flown in: the race worlds first, then those of free space that are no fights alone. */
export const RACE_ARENAS: readonly ArenaProfile[] = [...RACE_WORLDS, ...ARENAS.filter((arena) => !FIGHT_ONLY.includes(arena.id))];
/** The arenas a deathmatch may be fought in: those of free space and the worlds fought over. */
export const FIGHT_ARENAS: readonly ArenaProfile[] = [...ARENAS, ...FIGHT_WORLDS];
/** Every arena of a tournament: free space, the race worlds and the worlds fought over. */
export const TOURNAMENT_ARENAS: readonly ArenaProfile[] = [...ARENAS, ...RACE_WORLDS, ...FIGHT_WORLDS];

/** The arenas a round of a mode may be played in: a race's, a deathmatch's, or those of free space for every other mode. */
export const arenasFor = (mode: string): readonly ArenaProfile[] => (mode === 'race' ? RACE_ARENAS : mode === 'deathmatch' ? FIGHT_ARENAS : ARENAS);

export const arenaById = (id: string): ArenaProfile | undefined => TOURNAMENT_ARENAS.find((arena) => arena.id === id) ?? PLACES.find((place) => place.id === id);

/** The arena the game shows unless something else is chosen: the menu's backdrop, the flight school's home and the solo round's first choice. */
export const DEFAULT_ARENA: ArenaProfile = arenaById('rings')!;

/** The arena whose field has this layout key (see FieldState). */
export const arenaByKey = (key: string): ArenaProfile | undefined => TOURNAMENT_ARENAS.find((arena) => arena.layout.key === key) ?? PLACES.find((place) => place.layout.key === key);

/**
 * The arena of a tournament round: the room's code shuffles the arenas of the round's mode into an
 * order of its own, and the rounds walk through it, so no arena comes twice before all others
 * have come. A race walks through the race worlds and the arenas of free space together, the
 * Corona and the Event Horizon left to the fights (see RACE_ARENAS); a deathmatch is fought every other time in free space and over a world, each in
 * an order of its own (`nth` the round's place among the room's deathmatches: every round of a
 * room of deathmatches, every fifth of a mixed one); every other mode stays in free space. Every
 * browser works it out alike from code and round.
 */
export function arenaOfRound(room: string, round: number, mode = 'other', nth = round): ArenaProfile {
  const shuffled = (arenas: readonly ArenaProfile[], salt: number) => arenas.map((arena, i) => ({ arena, key: hash(textSeed(room), i, salt) })).sort((a, b) => a.key - b.key);
  if (mode === 'deathmatch') {
    const worlds = nth % 2 === 1;
    const order = shuffled(worlds ? FIGHT_WORLDS : ARENAS, worlds ? 17 : 13);
    return order[Math.floor(nth / 2) % order.length].arena;
  }
  const order = shuffled(mode === 'race' ? RACE_ARENAS : ARENAS, 13);
  return order[round % order.length].arena;
}
