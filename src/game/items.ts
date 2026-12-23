import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rotateX, rotateY, rotateZ, setRotation } from '../detthree';
import { hash } from '../music/songs';
import { textSeed } from '../random';
import { FIELD_RADIUS, type AsteroidField } from '../world/asteroids';
import { contact, IMMOVABLE, MASS } from '../world/bodies';
import type { Ship } from '../ship/ship';
import { msg } from '../i18n/i18n';
import { inGrip, WELL_WARNING } from './alarms';
import { hazeUniforms } from '../view/haze';
import { boxUv, foilSurface, shine, solarWing, surfaced, unindexed, WING_BACK, WING_CELLS_ACROSS, WING_CELLS_ALONG, WING_FRONT, wornSurface, type Wear } from '../view/surfaces';

/** The wear of a sponsor's probe (see wornSurface). */
const PROBE_WEAR: Wear = { rust: 0.3, chips: 0.15, grime: 0.75, scratches: 0.6, seams: 0.85, dents: 0.4, stencils: ['PROPERTY OF SPONSOR', 'SN 0451', 'DO NOT OPEN'], roughness: 0.55, metalness: 0.4 };

/**
 * Items: sponsor probes that drift in the arena, each a sponsor's drone carrying one thing,
 * like the item boxes of a party brawler. Whoever flies through one takes what it carries: the
 * drone matches the ship's velocity as it comes (see DOCK_ACCEL) and clamps on. Twin lasers and
 * plating stay with the clone and fly out again as probes when it dies; the rest is used at once.
 * - twin: a second laser module with its own radiator and coolant: the two fire in turn, twice
 *   as fast, each shot with a whole shot's heat, its radiator shedding as much again (see
 *   ship/ship, TWIN_RADIATE).
 * - plating: two ablative plates over the stern that burn away as they take hits by their energy
 *   (see ship/ship, PLATES): four beams into the drive, or a little of a torpedo's blast.
 * - torpedoes: four more (TORPEDOES_PER_PROBE; a drill's lean load in the flight school and a campaign's job, DRILL_TORPEDOES).
 * - overdrive: a charge for the overdrive's dump: ready at once.
 * - repair: nanobots and their feedstock make hull, drive and thrusters whole over a few seconds (see ship/ship, REPAIR_SECONDS).
 * - nova: an overcharged reactor core, among the rarer kinds (WEIGHTS). The ship that holds it pulses for
 *   everyone to see, and its next shot is no laser: the core goes off, and every other ship
 *   around it is gone, and so is its own clone, printed again at once without counting as a
 *   death (see Arsenal.novaBlast). The President's battleship takes it on every part it reaches
 *   (see Fleet.novaHits). It stays with the clone until then, and flies out when it dies.
 */
/** A nova core destroys every other ship within this reach of where it goes off (units, 800 m). */
export const NOVA_RADIUS = 16000;
export type ItemKind = 'twin' | 'plating' | 'torpedoes' | 'overdrive' | 'repair' | 'nova' | 'decoys';
export const KINDS: readonly ItemKind[] = ['twin', 'plating', 'torpedoes', 'overdrive', 'repair', 'nova', 'decoys'];

/** A probe in flight as it travels to a browser that joins: id, kind, position, velocity, seconds left, and the luck of a sealed one (see Probe.luck). */
export type ProbeState = { i: string; k: ItemKind; p: number[]; v: number[]; u: number; x?: number };
/** How often each kind comes in a probe (relative), the coveted ones rarer. */
const WEIGHTS: Record<ItemKind, number> = { twin: 2, plating: 3, torpedoes: 3, overdrive: 2, repair: 3, nova: 2, decoys: 2 };
/** Sealed probes the radar names this way. */
export const SEALED_NAME = msg('Sealed probe');
/**
 * In a race the arena's probes are sealed: what one holds is decided when it is taken, by the
 * taker's place, so whoever lies behind catches up. The leaders' third mostly finds plating
 * and repairs, the middle the usual mix (WEIGHTS), the last third torpedoes, overdrives and
 * the nova cores, which the leaders never find.
 */
const PLACE_WEIGHTS: readonly Record<ItemKind, number>[] = [
  { twin: 1, plating: 4, torpedoes: 2, overdrive: 1, repair: 4, nova: 0, decoys: 1 },
  WEIGHTS,
  { twin: 3, plating: 1, torpedoes: 4, overdrive: 4, repair: 2, nova: 4, decoys: 3 },
];

/** The third of the field a place lies in: 0 the leaders, 1 the middle, 2 the last; a ship alone is the middle. */
export function placeBucket(place: number, count: number): number {
  if (count <= 1) return 1;
  const share = place / (count - 1);
  return share < 1 / 3 ? 0 : share > 2 / 3 ? 2 : 1;
}

export const ITEM_NAMES: Record<ItemKind, string> = {
  twin: msg('Twin laser'),
  plating: msg('Plating'),
  torpedoes: msg('+{n} torpedoes'),
  overdrive: msg('Overdrive charged'),
  repair: msg('Repair'),
  nova: msg('Nova core'),
  decoys: msg('Decoys'),
};
/** What each item does, in as few words as the HUD can show next to its name. */
export const ITEM_HINTS: Record<ItemKind, string> = {
  twin: msg('fires twice as fast'),
  plating: msg('soaks up four hits into the drive'),
  torpedoes: msg('extra torpedoes'),
  overdrive: msg('ready now'),
  repair: msg('ship as new in seconds'),
  nova: msg('next shot blows up everything around'),
  decoys: msg('two lures for a torpedo'),
};
/** A sealed probe's neon runs through the colors this often (1/s). */
const SEALED_CYCLE = 0.4;
/** The neon of each kind, so a pilot sees from afar what a probe carries. */
const COLORS: Record<ItemKind, number> = { twin: 0xff3fa4, plating: 0x4d91ff, torpedoes: 0xff9d00, overdrive: 0xffe04d, repair: 0x3dff9a, nova: 0xffffff, decoys: 0xb36bff };

/**
 * A probe shows up every PROBE_EVERY seconds of a round, from PROBE_FIRST on, and drifts for
 * PROBE_LIFETIME seconds unless taken: at most four at once, the same on every browser whatever
 * was taken when.
 */
export const PROBE_FIRST = 20;
export const PROBE_EVERY = 25;
const PROBE_LIFETIME = PROBE_EVERY * 4;
/** A dead clone drops at most this many probes: twin laser, plating, nova core. */
const MAX_DROPS = 3;
/** s: how long a probe another browser took before this one has it (the arena's next, a death's drops not heard yet) counts as taken; a message's lag and a state's interval are far shorter. */
const AHEAD_SECONDS = 3;
/** A probe's reach (units, 15 m): a ship that comes this close plus its own radius takes it. */
export const PROBE_RADIUS = 300;
/** In a race, a probe lies this far (units, up to 40 m on each axis) off the line between two gates: well inside a gate's 120 m radius. */
const TRACK_SPREAD = 800;
/**
 * Places tried for an arena's probe before it is left out: in a world fought over many of the
 * places its arena hands out lie close over ground or hull and are refused, so it gets more
 * tries than free space ever needs.
 */
const PROBE_TRIES = 32;
/** A probe a dead clone dropped drifts this long (s) before it is gone. */
const DROP_LIFETIME = 45;
/** Dropped probes fly apart with up to this speed (units/s, 20 m/s) on top of the wreck's. */
const DROP_SPREAD = 400;
/**
 * A probe a hook let go (its cable cut by its hooker's death, or let go before it arrived)
 * drifts on with its speed, then its thrusters fly it back to its slot (see Probe.slot): up to
 * PROBE_THRUST (units/s², 4 g), never faster than PROBE_RETURN towards it (units/s, 100 m/s),
 * and slow enough to stop there with half that thrust. Within PROBE_SETTLE of its slot (units,
 * 5 m) and as slow against it (units/s) it is back on it, where every browser has it alike
 * again. A sponsor wants its probe where the pilots look for it; and a probe's place is the
 * one thing all browsers agree on without a word.
 */
export const PROBE_THRUST = 785;
const PROBE_RETURN = 2000;
/**
 * What a probe's thrusters in full give it (units/s², about 34 g, sized to what it weighs), of
 * which it burns only PROBE_THRUST flying home. On a hook's cable it burns them in full against
 * its swing across the cable: a sponsor wants its probe taken, so it helps the winch.
 */
export const PROBE_STEADY = 6667;
const PROBE_SETTLE = 100;
/**
 * A probe is a sponsor's drone: its frame (body, solar wings, dish, beacon, the drive it docks
 * with and its clamps) weighs PROBE_FRAME (kg), and on top of it what it carries (PROBE_LOAD):
 * a second laser module with its own radiator and coolant, two plates of ablative armor, four
 * torpedoes of a tonne (TORPEDOES_PER_PROBE, see game/torpedoes), a charge for the overdrive's
 * dump, nanobots with the feedstock they mend a hull from, a nova core, two decoys.
 */
export const PROBE_FRAME = MASS.probe;
export const PROBE_LOAD: Record<ItemKind, number> = { twin: 1200, plating: 120, torpedoes: 4 * MASS.torpedo, overdrive: 200, repair: 300, nova: 1700, decoys: 120 };
/** What a probe carrying `kind` weighs (kg). */
export const probeMass = (kind: ItemKind) => PROBE_FRAME + PROBE_LOAD[kind];
/**
 * A sponsor wants its probe taken, so a probe a ship is about to fly through (the ship's way
 * passes within reach of it and closes on it) matches that ship's velocity with its own drive,
 * at up to DOCK_ACCEL (units/s², 30 g; no clone aboard), just in time for the ship to meet it at
 * DOCK_SPEED (units/s, 5 m/s): its clamps take hold without a blow, whatever the ship's speed. At
 * the speed limit it starts some 130 m out and burns about a second; a heavy probe of torpedoes (4.3 t)
 * burns about 1.1 MN·s doing it, some 20 kg of hydrogen at the thrusters' 50 km/s. A ship that
 * turns away leaves it astray, and it flies back to its slot (see PROBE_THRUST), its drive in
 * full while it is faster than PROBE_RETURN against it.
 */
export const DOCK_ACCEL = 5886;
const DOCK_SPEED = 100;
/**
 * A probe meeting something solid (rock, ice, junk and hull, the President's battleship, a
 * ring, wreckage, a sponsor core: all at least ten times its mass, which hardly notice it)
 * bounces off as far out as its wings reach (PROBE_RADIUS), keeping PROBE_BOUNCE of the speed it
 * met it at; so does the slot it drifts on, which it flies back to, off what every browser has alike (see Probes.update).
 */
const PROBE_BOUNCE = 0.4;

export interface Probe {
  /** "r<round>.<n>" for the arena's probes, "<ship id>.<deaths>.<n>" for a dead clone's: the same probe on every browser. */
  id: string;
  kind: ItemKind;
  /** A sealed probe's luck: what it holds is decided by it and the taker's place (see PLACE_WEIGHTS); null for a probe that shows what it carries. */
  luck: number | null;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  /** A probe is a body (see world/bodies) on a hook's cable: its frame and what it carries (see probeMass). */
  readonly mass: number;
  /** Where the probe belongs now and how that place drifts: the same on every browser (round clock, or a dead clone's death). The probe flies there unless a hook moved it (see astray). */
  readonly slot: THREE.Vector3;
  readonly slotVelocity: THREE.Vector3;
  /** The ship whose hook reels it in, or null. */
  holder: Ship | null;
  /** Off its slot: on a cable, or flying back to it after one let go (see PROBE_THRUST). */
  astray: boolean;
  /** Matching the velocity of a ship about to fly through it (see Probes.dock). */
  docking: boolean;
  /** Gone after this (game time, s). */
  until: number;
  mesh: THREE.Group;
  /** The beacon that blinks in the color of what the probe carries. */
  beacon: THREE.Mesh;
}

/**
 * A probe's neon dims as the camera comes close, to NEON_NEAR of its brightness within
 * NEON_CLOSE (units, 15 m) and in full from NEON_FULL on (100 m): from afar it blooms so a
 * pilot sees what a probe carries, up close its glow no longer swamps the probe it rings.
 */
const NEON_NEAR = 0.35;
const NEON_CLOSE = 300;
const NEON_FULL = 2000;

/** A neon material that dims up close (see NEON_NEAR), by its depth in the view, in its own shaders; up close it shows as a tube of tinted white, whitest where it faces the eye, its color along its edges (a white one's a cool blue); in a planet's haze it fades as everything does. */
function nearDim(material: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying float vNeon;\nvarying float vFacing;\nvoid main() {').replace('#include <project_vertex>', `#include <project_vertex>\n  vFacing = abs(dot(normalize(normalMatrix * normal), normalize(mvPosition.xyz)));\n  vNeon = mix(${NEON_NEAR.toFixed(2)}, 1.0, smoothstep(${NEON_CLOSE.toFixed(1)}, ${NEON_FULL.toFixed(1)}, -mvPosition.z));`);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vNeon;\nvarying float vFacing;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>\n  float most = max(max(diffuseColor.r, diffuseColor.g), max(diffuseColor.b, 1e-4));\n  float pale = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) / most;\n  float near = (1.0 - vNeon) / ${(1 - NEON_NEAR).toFixed(2)};\n  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * mix(vec3(1.0), vec3(0.45, 0.6, 0.95), pale), diffuseColor.rgb + mix(2.3, 0.45, pale), smoothstep(0.35, 1.0, vFacing)), near) * vNeon;`);
  };
  material.customProgramCacheKey = () => 'probe-neon';
  return material;
}

/** A solar panel's box (units: 4.8 m long, 30 cm thick, 6 m wide); two of them on a boom to each side make the wings. */
const PANEL = [96, 6, 120] as const;
/** Where the panels' middles lie out along their booms, and how far behind the probe's middle (units), clear of the neon ring's plane. */
const PANELS_OUT = [118, 217] as const;
const WINGS_BACK = -80;
/** The neon ring: its radius, its tube's and where it stands before the probe's middle (units). */
const RING = 200;
const RING_TUBE = 8;
const RING_AT = 34;
/** The bus the frame is built round: an octagon of this radius (units), from its stern to its bow. */
const BUS = 66;
const BUS_STERN = -128;
const BUS_BOW = 92;
/** How large a repeat of the worn hull's plates and of the foil's crinkles is (units). */
const HULL_TILE = 230;
const FOIL_TILE = 150;

/**
 * The solar wing's texture on a panel's box (see solarWing): cells on the face towards +y, the
 * white back on the one towards -y, the frame's row on the edges; the cells as wide as the
 * junk's, WING_CELLS_ACROSS of them across the panel. BoxGeometry's faces in its order: ±x, ±y, ±z.
 */
function cells(box: THREE.BoxGeometry): THREE.BoxGeometry {
  const uv = box.attributes.uv;
  const tile = (PANEL[2] / WING_CELLS_ACROSS) * WING_CELLS_ALONG;
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4);
    const [from, to] = face === 2 ? WING_FRONT : face === 3 ? WING_BACK : [WING_FRONT[1], WING_FRONT[1]];
    uv.setXY(i, (uv.getX(i) * PANEL[0]) / tile, from + (to - from) * uv.getY(i));
  }
  return box;
}

/** A turned part along z: its profile as [radius, z] pairs, from the outside of one end round to the inside. */
const turned = (profile: readonly (readonly [number, number])[], sides: number) => rotateX(new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(Math.max(r, 0.01), z)), sides), Math.PI / 2);
/** An octagonal section of the bus along z, its faces flat. */
const section = (radius: number, from: number, to: number) => {
  const drum = rotateX(new THREE.CylinderGeometry(radius, radius, to - from, 8), Math.PI / 2).translate(0, 0, (from + to) / 2).toNonIndexed();
  drum.computeVertexNormals();
  return drum;
};

/**
 * A small probe (about 27 m wide), a drone built round an octagonal bus: its middle wrapped in
 * crinkled foil between worn collars, the drive's bell at its stern, at its bow the load in a drum
 * held by four clamps that open towards the ship it docks with. Four struts carry a hoop of steel
 * with the neon ring clipped to it, in the color of what the probe carries, so it shows from afar
 * (a thin tube of the same color rings the load's drum);
 * at each strut's end sits a block of thrusters. Two solar panels stand on a boom to each side
 * behind the ring, a dish hangs below the bus and a beacon blinks on a mast above it.
 */
function probeParts() {
  const steel: THREE.BufferGeometry[] = [];
  const collar = (radius: number, from: number, to: number) => steel.push(section(radius, from, to));
  collar(BUS + 5, BUS_STERN, BUS_STERN + 26);
  collar(BUS + 5, -8, 8);
  collar(BUS + 5, BUS_BOW - 26, BUS_BOW);
  // the drive's bell, open to its throat
  steel.push(turned([[20, BUS_STERN], [26, BUS_STERN - 14], [44, BUS_STERN - 52], [40, BUS_STERN - 52], [22, BUS_STERN - 14], [0, BUS_STERN - 6]], 20));
  // the load's drum between its rims, and the clamps round it, each an arm with a claw bent inwards
  steel.push(turned([[0, BUS_BOW + 62], [36, BUS_BOW + 62], [42, BUS_BOW + 56], [42, BUS_BOW + 48], [37, BUS_BOW + 46], [37, BUS_BOW + 14], [42, BUS_BOW + 12], [42, BUS_BOW]], 20));
  for (let k = 0; k < 4; k++) {
    const turn = (k + 0.5) * (Math.PI / 2);
    const out = (part: THREE.BufferGeometry) => steel.push(rotateZ(part, turn));
    out(new THREE.BoxGeometry(12, 18, 84).translate(58, 0, BUS_BOW + 38));
    out(rotateY(new THREE.BoxGeometry(10, 16, 34), -0.7).translate(50, 0, BUS_BOW + 90));
    // the strut out to the hoop, a brace under it, the thrusters' block at its end with a nozzle to each side
    const reach = RING - BUS;
    out(new THREE.BoxGeometry(reach, 10, 14).translate(BUS + reach / 2, 0, RING_AT - 16));
    out(rotateY(new THREE.BoxGeometry(reach * 0.82, 6, 6), 0.52).translate(BUS + reach * 0.36, 0, RING_AT - 52));
    out(new THREE.BoxGeometry(26, 34, 30).translate(RING + 4, 0, RING_AT - 20));
    for (const side of [-1, 1]) out(rotateX(new THREE.CylinderGeometry(4, 9, 14, 10), side > 0 ? Math.PI : 0).translate(RING + 6, side * 23, RING_AT - 20));
  }
  // the clips that hold the tube
  for (let k = 0; k < 8; k++) steel.push(rotateZ(new THREE.BoxGeometry(RING_TUBE * 2 + 8, 9, RING_TUBE * 2 + 14).translate(RING, 0, RING_AT - 3), (k + 0.5) * (Math.PI / 4)));
  // the wings' booms, with a cross rib under every panel
  for (const side of [-1, 1]) {
    const tip = PANELS_OUT[1] + PANEL[0] / 2;
    steel.push(rotateZ(new THREE.CylinderGeometry(6, 6, tip - BUS + 10, 8), Math.PI / 2).translate(side * (BUS - 10 + (tip - BUS + 10) / 2), -9, WINGS_BACK));
    for (const x of PANELS_OUT) for (const along of [-1, 1]) steel.push(new THREE.BoxGeometry(5, 8, PANEL[2] * 0.96).translate(side * (x + along * PANEL[0] * 0.3), -6, WINGS_BACK));
  }
  // the dish below, open downwards, its horn on a stalk; the mast above with its lamp's socket
  const dish = turned([[6, 0], [30, 8], [52, 26], [50, 28], [28, 12], [0, 5]], 24);
  steel.push(rotateX(dish, Math.PI / 2 + 0.35).translate(0, -BUS - 26, -40));
  steel.push(rotateX(turned([[2.5, 0], [2.5, 34], [7, 36], [7, 42], [0, 42]], 8), Math.PI / 2 + 0.35).translate(0, -BUS - 26, -40));
  steel.push(new THREE.CylinderGeometry(7, 9, 34, 8).translate(0, -BUS - 12, -40));
  steel.push(new THREE.CylinderGeometry(4, 6, 62, 8).translate(0, BUS + 30, -30), new THREE.CylinderGeometry(16, 12, 10, 12).translate(0, BUS + 62, -30));
  // the hoop behind the neon, its plates laid along it
  const hoop = unindexed(new THREE.TorusGeometry(RING, 7, 8, 56).translate(0, 0, RING_AT - 14));
  const uv = hoop.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * RING) / HULL_TILE, (uv.getY(i) * 2 * Math.PI * 7) / HULL_TILE);
  const wing = mergeGeometries([-1, 1].flatMap((side) => PANELS_OUT.map((x) => cells(new THREE.BoxGeometry(...PANEL)).translate(side * x, 0, WINGS_BACK))));
  return {
    body: mergeGeometries([boxUv(mergeGeometries(steel.map(unindexed)), HULL_TILE), hoop]),
    foil: boxUv(section(BUS, BUS_STERN + 10, BUS_BOW - 10), FOIL_TILE),
    wing,
    beacon: new THREE.SphereGeometry(15, 14, 10).translate(0, BUS + 76, -30),
    ring: mergeGeometries([new THREE.TorusGeometry(RING, RING_TUBE, 10, 72).translate(0, 0, RING_AT), new THREE.TorusGeometry(38, 4, 8, 32).translate(0, 0, BUS_BOW + 30)]),
  };
}

/**
 * The probes of a round. Which probe shows up when, where and with what follows from the
 * room and round and the round clock, so every browser has the same probes without a word;
 * a dead clone's probes follow from its death. Taking a probe is told to the others. A hook
 * moves a probe off its slot: every browser pulls it on that ship's cable (see game/hook), and
 * once the cable is gone it flies back to its slot (see PROBE_THRUST).
 */
export class Probes {
  readonly group = new THREE.Group();
  readonly list: Probe[] = [];
  /** Probes of the arena shown so far this round, and the ids taken, so none comes back. */
  private shown = 0;
  private readonly taken = new Set<string>();
  /**
   * Ids another browser took a moment before this one has them (the next probe of the arena, the
   * drops of a death not heard yet), each with the time until it counts as taken: a probe that
   * turns up by then is gone at once, and a claim of one that never comes is forgotten, so no
   * browser can wipe out probes ahead of their time.
   */
  private readonly ahead = new Map<string, number>();
  private readonly parts = probeParts();
  /** A sponsor's probe is cheap and used again and again: grimy, dented, scratched, a serial and the sponsor's warning stenciled on, a little sheen of the sky on its metal. */
  private readonly hull = new THREE.MeshStandardMaterial({ ...surfaced(wornSurface(11, PROBE_WEAR), 1.2), color: 0xa8afb8, envMap: shine(), envMapIntensity: 0.5 });
  /** The wings' solar cells under glass (see solarWing): a sheen of the sky runs over them as the probe turns. */
  private readonly panels = new THREE.MeshStandardMaterial({ map: solarWing().map, roughnessMap: solarWing().orm, metalnessMap: solarWing().orm, roughness: 1, metalness: 1, emissive: 0x050a18, envMap: shine(), envMapIntensity: 1.2 });
  /** The bus's blanket of crinkled gold foil (see foilSurface). */
  private readonly foil = new THREE.MeshStandardMaterial({ map: foilSurface('gold').map, normalMap: foilSurface('gold').normalMap, roughness: 0.44, metalness: 0.7, envMap: shine(), envMapIntensity: 1 });
  private readonly beacons = new Map<ItemKind, THREE.MeshBasicMaterial>();
  private readonly sealed = nearDim(new THREE.MeshBasicMaterial({ toneMapped: false }));

  constructor() {
    for (const kind of KINDS) this.beacons.set(kind, nearDim(new THREE.MeshBasicMaterial({ color: new THREE.Color(COLORS[kind]).multiplyScalar(2.5), toneMapped: false })));
  }

  /** A probe's parts in every one of its materials, never shown, for the shaders compiled with the round's (see Render.warmShaders in view/render), so the first probe to show up does not stall a frame. */
  samples(): THREE.Group {
    const { body, foil, wing } = this.parts;
    const neons = [this.sealed, ...this.beacons.values()].map((neon) => new THREE.Mesh(body, neon));
    return new THREE.Group().add(new THREE.Mesh(body, this.hull), new THREE.Mesh(foil, this.foil), new THREE.Mesh(wing, this.panels), ...neons);
  }

  /** A new round: no probes, and the arena's probes count from the start. */
  reset() {
    while (this.list.length) this.remove(this.list[0]);
    this.shown = 0;
    this.taken.clear();
    this.ahead.clear();
  }

  /** Whether the probe `id` is gone at `now`: taken here or by another browser, or claimed a moment ahead (see `ahead`). */
  private gone(id: string, now: number): boolean {
    if (this.taken.has(id)) return true;
    const until = this.ahead.get(id);
    if (until === undefined) return false;
    this.ahead.delete(id);
    if (until < now) return false;
    this.taken.add(id);
    return true;
  }

  /**
   * The arena's probes due by `elapsed` seconds into round `round` of `seed`'s room (or solo
   * round): each at a place in the field and with a kind its number decides; places taken by
   * rock, or so deep in a massive body's grip that its pull alone would sound the escape gauge's
   * WARNING (see inGrip), are skipped over to the next one, and a probe none of PROBE_TRIES
   * places is clear for is left out. In a race they lie on the track: between two gates of
   * `track`, close to the straight line from one to the next (round the loop, or along an `open`
   * track from its start to its finish, never back from the finish to the start); in an arena
   * with places of its own for them (`at`, see ArenaProfile.probeAt) where it puts them.
   */
  schedule(seed: number, round: number, elapsed: number, now: number, field: AsteroidField, track: readonly THREE.Vector3[] = [], at?: (h: (k: number) => number, out: THREE.Vector3) => THREE.Vector3, open = false) {
    const legs = open ? track.length - 1 : track.length;
    while (PROBE_FIRST + this.shown * PROBE_EVERY <= elapsed) {
      const n = this.shown++;
      const id = `r${round}.${n}`;
      const left = PROBE_FIRST + n * PROBE_EVERY + PROBE_LIFETIME - elapsed;
      if (left <= 0 || this.gone(id, now)) continue;
      const position = new THREE.Vector3();
      let clear = false;
      for (let attempt = 0; attempt < PROBE_TRIES && !clear; attempt++) {
        const h = (k: number) => hash(seed, round, n, attempt, k) / 4294967296;
        if (track.length) {
          const gate = Math.floor(h(1) * legs);
          position
            .lerpVectors(track[gate], track[(gate + 1) % track.length], 0.25 + h(2) * 0.5)
            .add(new THREE.Vector3(h(3) * 2 - 1, h(4) * 2 - 1, h(5) * 2 - 1).multiplyScalar(TRACK_SPREAD));
        } else if (at) {
          at(h, position);
        } else {
          position.set(h(1) * 2 - 1, (h(2) * 2 - 1) * 0.5, h(3) * 2 - 1).multiplyScalar(FIELD_RADIUS * 0.8);
        }
        // the field as it stands at the probe's due time taken as a field time, not at this
        // browser's clock: each browser's runs a jitter apart, and the place must be the same
        // everywhere (a round's field starts with its round, so it is about where it is then)
        clear = !field.overlapAt(position, PROBE_RADIUS * 4, PROBE_FIRST + n * PROBE_EVERY) && !field.insideWell(position, PROBE_RADIUS * 20) && !inGrip(field.well, position, WELL_WARNING);
      }
      if (!clear) continue;
      // in a race the probe is sealed: its luck and the taker's place decide what it holds
      const luck = hash(seed, round, n, 99);
      this.add(id, kindOf(luck), position, new THREE.Vector3(), now, left, track.length ? luck : null);
    }
  }

  /**
   * Whether a probe id taken on another browser could be one: `now` for a probe this browser has
   * or knows taken, one of this round already due, or one a known ship's dead clone dropped;
   * `soon` for one this browser may have in a moment (the arena's next, any while the round is
   * not known yet as `round` -1, the drops of a death not heard yet); null for an invented id,
   * which never enters the list of probes taken.
   */
  plausible(id: string, round: number, deathsOf: (ship: string) => number | null): 'now' | 'soon' | null {
    if (this.find(id) || this.taken.has(id)) return 'now';
    const arena = /^r(\d+)\.(\d+)$/.exec(id);
    if (arena) {
      if (round < 0) return 'soon';
      const n = Number(arena[2]);
      return Number(arena[1]) !== round || n > this.shown ? null : n < this.shown ? 'now' : 'soon';
    }
    const drop = /^(.+)\.(\d+)\.(\d+)$/.exec(id);
    const deaths = drop ? deathsOf(drop[1]) : null;
    if (deaths === null || Number(drop![3]) >= MAX_DROPS) return null;
    const death = Number(drop![2]);
    return death <= deaths ? 'now' : death === deaths + 1 ? 'soon' : null;
  }

  /** The probes in flight, for a browser that joins: it takes them on their slots, wherever they drift (one on a cable just now is back there in a moment, see PROBE_THRUST). */
  snapshot(now: number): ProbeState[] {
    return this.list.map((probe) => ({ i: probe.id, k: probe.kind, p: probe.slot.toArray().map(Math.round), v: probe.slotVelocity.toArray().map(Math.round), u: +(probe.until - now).toFixed(1), ...(probe.luck === null ? {} : { x: probe.luck }) }));
  }

  /** Takes the probes in flight from the lead browser. */
  restore(states: readonly ProbeState[], now: number) {
    for (const state of states) {
      const existing = this.find(state.i);
      if (existing) this.remove(existing);
      this.add(state.i, state.k, new THREE.Vector3().fromArray(state.p), new THREE.Vector3().fromArray(state.v), now, state.u, state.x ?? null);
    }
  }

  /** A dead clone's items fly out as probes, with its wreck's momentum. */
  drop(shipId: string, deaths: number, kinds: readonly ItemKind[], position: THREE.Vector3, velocity: THREE.Vector3, now: number) {
    kinds.forEach((kind, k) => {
      const h = (i: number) => hash(textSeed(shipId), deaths, k, i) / 4294967296;
      const push = new THREE.Vector3(h(1) * 2 - 1, h(2) * 2 - 1, h(3) * 2 - 1).normalize().multiplyScalar(DROP_SPREAD * (0.5 + h(4) * 0.5));
      this.add(`${shipId}.${deaths}.${k}`, kind, position.clone(), push.add(velocity), now, DROP_LIFETIME, null);
    });
  }

  private add(id: string, kind: ItemKind, position: THREE.Vector3, velocity: THREE.Vector3, now: number, life: number, luck: number | null) {
    if (this.find(id) || this.gone(id, now)) return;
    const until = now + life;
    const { body, foil, wing, beacon: light, ring } = this.parts;
    const mesh = new THREE.Group();
    // a sealed probe runs through every color: nobody knows what it holds
    const neon = luck === null ? this.beacons.get(kind)! : this.sealed;
    const beacon = new THREE.Mesh(light, neon);
    mesh.add(new THREE.Mesh(body, this.hull), new THREE.Mesh(foil, this.foil), new THREE.Mesh(wing, this.panels), beacon, new THREE.Mesh(ring, neon));
    mesh.position.copy(position);
    this.group.add(mesh);
    this.list.push({ id, kind, luck, position: mesh.position, velocity, mass: probeMass(kind), slot: position.clone(), slotVelocity: velocity.clone(), holder: null, astray: false, docking: false, until, mesh, beacon });
  }

  /** A probe of this round with its slot moved to `position` and at rest there (the flight school's probes wait where its drills put them). */
  park(probe: Probe, position: THREE.Vector3) {
    probe.position.copy(position);
    probe.slot.copy(position);
    probe.velocity.set(0, 0, 0);
    probe.slotVelocity.set(0, 0, 0);
  }

  /** A hook took a probe on its cable: it leaves its slot. */
  hook(probe: Probe, holder: Ship) {
    probe.holder = holder;
    probe.astray = true;
  }

  /** The hook of `holder` let go of its probe, if it held one: it flies back to its slot. */
  letGo(probe: Probe, holder: Ship) {
    if (probe.holder === holder) probe.holder = null;
  }

  /**
   * Probes drift, turn slowly and blink; one a hook let go flies back to its slot; a dropped
   * one is gone after its time, or in the arena's massive body. A probe bounces off `solids`;
   * its slot only off `shared`, those of them every browser has (nearly) alike (the field's
   * pieces, the rings, the battleship), so the slots stay the same everywhere: a probe that met
   * anything else (a core in tow, wreckage, each where this browser has it) left its slot and
   * flies back to it.
   */
  update(dt: number, now: number, field: AsteroidField, solids: readonly Solid[], shared: readonly Solid[]) {
    this.sealed.color.setHSL((now * SEALED_CYCLE) % 1, 1, 0.6).multiplyScalar(2.5);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const probe = this.list[i];
      probe.slot.addScaledVector(probe.slotVelocity, dt);
      for (const solid of shared) bounce(solid, probe.slot, probe.slotVelocity);
      // a slot behind what only this browser sees there (a core in tow, wreckage) is waited
      // for, drifting, until that is gone
      const returning = probe.astray && !probe.holder && !probe.docking && clear(probe.slot, solids, shared);
      if (returning) homeIn(probe, dt);
      probe.position.addScaledVector(probe.velocity, dt);
      let bumped = false;
      for (const solid of solids) if (bounce(solid, probe.position, probe.velocity) && !shared.includes(solid)) bumped = probe.astray = true;
      if (returning && !bumped && probe.position.distanceTo(probe.slot) < PROBE_SETTLE && probe.velocity.distanceTo(probe.slotVelocity) < PROBE_SETTLE) {
        probe.position.copy(probe.slot);
        probe.velocity.copy(probe.slotVelocity);
        probe.astray = false;
      }
      setRotation(probe.mesh, 0.3, now * 0.4, 0.15);
      probe.beacon.visible = now % 1 < 0.6;
      if (now >= probe.until || field.insideWell(probe.position, PROBE_RADIUS)) this.remove(probe);
    }
  }

  /**
   * Each probe not on a cable matches the velocity of a ship about to fly through it (see
   * DOCK_ACCEL), the one that asks the hardest burn of it, so that ship meets it at DOCK_SPEED;
   * it leaves its slot for it, and flies back to it if the ship turns away.
   */
  dock(ships: readonly { readonly alive: boolean; readonly radius: number; readonly flight: { readonly position: THREE.Vector3; readonly velocity: THREE.Vector3 } }[], dt: number) {
    for (const probe of this.list) {
      probe.docking = false;
      if (probe.holder) continue;
      let best = 0;
      for (const ship of ships) {
        if (!ship.alive) continue;
        dockLine.subVectors(probe.position, ship.flight.position);
        dockClosing.subVectors(ship.flight.velocity, probe.velocity);
        const closing = dockClosing.length();
        if (closing <= DOCK_SPEED) continue;
        const along = dockLine.dot(dockClosing) / closing;
        const reach = ship.radius + PROBE_RADIUS;
        // closing on it, and its way passes within reach
        if (along <= 0 || dockLine.lengthSq() - along * along >= reach * reach) continue;
        const need = (closing * closing - DOCK_SPEED * DOCK_SPEED) / (2 * Math.max(along - reach, 1));
        if (need >= DOCK_ACCEL * 0.8 && need > best) {
          best = need;
          dockBurn.copy(dockClosing).divideScalar(closing);
        }
      }
      probe.docking = best > 0;
      if (best <= 0) continue;
      probe.velocity.addScaledVector(dockBurn, Math.min(best, DOCK_ACCEL) * dt);
      probe.astray = true;
    }
  }

  /** The probe a ship of `radius` at `position` flies through, if any. */
  touching(position: THREE.Vector3, radius: number): Probe | null {
    for (const probe of this.list) if (probe.position.distanceTo(position) < radius + PROBE_RADIUS) return probe;
    return null;
  }

  /** The nearest probe within `range` of a point, if any; with a `field`, only one in sight of the point (no rock between). */
  nearest(position: THREE.Vector3, range: number, field?: Pick<AsteroidField, 'lineOfSight'>): Probe | null {
    let best: Probe | null = null;
    let distance = range;
    for (const probe of this.list) {
      const d = probe.position.distanceTo(position);
      if (d < distance && (!field || field.lineOfSight(position, probe.position))) {
        best = probe;
        distance = d;
      }
    }
    return best;
  }

  find(id: string): Probe | null {
    return this.list.find((probe) => probe.id === id) ?? null;
  }

  /** A probe was taken (here or on another browser): it is gone and does not come back. */
  take(probe: Probe) {
    this.taken.add(probe.id);
    this.remove(probe);
  }

  /** The ids of the probes taken this round, for a browser that joins. */
  takenIds(): string[] {
    return [...this.taken];
  }

  /**
   * A probe id taken on another browser, before or after this one has it: the probe, if this one
   * has it. One this browser may only have `soon` (see plausible) counts as taken until `now` and
   * AHEAD_SECONDS, and only if it turns up by then.
   */
  takeId(id: string, now = 0, soon = false): Probe | null {
    const probe = this.find(id);
    if (!probe && soon) {
      this.ahead.set(id, now + AHEAD_SECONDS);
      return null;
    }
    this.taken.add(id);
    if (probe) this.remove(probe);
    return probe;
  }

  private remove(probe: Probe) {
    const index = this.list.indexOf(probe);
    if (index >= 0) this.list.splice(index, 1);
    this.group.remove(probe.mesh);
  }
}

const toSlot = new THREE.Vector3();
/** A ship's way to a probe, how it closes on it and the way the probe burns to match it (see Probes.dock). */
const dockLine = new THREE.Vector3();
const dockClosing = new THREE.Vector3();
const dockBurn = new THREE.Vector3();
const change = new THREE.Vector3();
const hullNormal = new THREE.Vector3();
const bouncing = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), mass: PROBE_FRAME };
const hull = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), mass: IMMOVABLE };

/** A push out of one part of an obstacle may leave a probe in the next (two boxes of a hull meeting, a gap narrower than the probe between the keel and a battery's barrels below it): it is pushed out this many times at most. */
const BOUNCE_PASSES = 16;

/**
 * Whether a sphere at `position` of `radius` touches something solid: if it does, `position` is
 * pushed out onto it, `normal` is its outward normal there and `moving` how fast its surface
 * moves; true then.
 */
export type Solid = (position: THREE.Vector3, radius: number, normal: THREE.Vector3, moving: THREE.Vector3) => boolean;

/** Whether a probe at `slot` would touch none of `solids` besides the `shared` ones. */
function clear(slot: THREE.Vector3, solids: readonly Solid[], shared: readonly Solid[]): boolean {
  for (const solid of solids) if (!shared.includes(solid) && solid(spot.copy(slot), PROBE_RADIUS, hullNormal, hull.velocity)) return false;
  return true;
}

const spot = new THREE.Vector3();

/** A probe (or its slot) at `position` moving at `velocity` bounces off what it touches (see PROBE_BOUNCE): what it touches does not notice it. True when it touched. */
function bounce(touch: Solid, position: THREE.Vector3, velocity: THREE.Vector3): boolean {
  let touched = false;
  for (let pass = 0; pass < BOUNCE_PASSES && touch(position, PROBE_RADIUS, hullNormal, hull.velocity); pass++) {
    touched = true;
    bouncing.position.copy(position);
    bouncing.velocity.copy(velocity);
    hull.position.copy(position);
    contact(bouncing, hull, hullNormal, PROBE_BOUNCE, 0, true, false);
    velocity.copy(bouncing.velocity);
  }
  return touched;
}

const surfacePoint = new THREE.Vector3();

/** The field's rock, ice, junk and hull as a Solid (see bounce): a piece at least thousands of times a probe's mass. */
export function fieldSolid(field: AsteroidField): Solid {
  return (position, radius, normal, moving) => {
    const rock = field.overlap(position, radius);
    if (!rock || !field.resolve(rock, position, radius, normal)) return false;
    field.surfaceVelocity(rock, surfacePoint.copy(position).addScaledVector(normal, -radius), moving);
    return true;
  };
}

/** What else stands in the field (the President's battleship) as a Solid (see bounce). */
export function obstacleSolid(field: AsteroidField): Solid {
  return (position, radius, normal, moving) => {
    const obstacle = field.obstacle;
    if (!obstacle?.push(position, radius, normal)) return false;
    moving.copy(obstacle.velocity);
    return true;
  };
}

/** A probe off its slot burns towards the speed that brings it back there (see PROBE_THRUST). */
function homeIn(probe: Probe, dt: number) {
  toSlot.subVectors(probe.slot, probe.position);
  const distance = toSlot.length();
  const speed = Math.min(Math.sqrt(PROBE_THRUST * distance), PROBE_RETURN);
  change.copy(probe.slotVelocity);
  if (distance > 1e-6) change.addScaledVector(toSlot, speed / distance);
  change.sub(probe.velocity);
  const burn = change.length();
  // far off the speed it wants (a dock the ship turned away from), its drive in full
  const thrust = burn > PROBE_RETURN ? DOCK_ACCEL : PROBE_THRUST;
  probe.velocity.addScaledVector(change, burn > 0 ? Math.min(1, (thrust * dt) / burn) : 0);
}

/** What a probe gives a taker in the `bucket` third of the field (see placeBucket): its kind, or for a sealed one what its luck and the place make of it. */
export const contents = (probe: Probe, bucket: number): ItemKind => (probe.luck === null ? probe.kind : kindOf(probe.luck, PLACE_WEIGHTS[bucket] ?? WEIGHTS));

/** The kind of a probe from a hash, by the weights. */
function kindOf(h: number, weights = WEIGHTS): ItemKind {
  const total = KINDS.reduce((sum, kind) => sum + weights[kind], 0);
  let pick = h % total;
  for (const kind of KINDS) {
    if (pick < weights[kind]) return kind;
    pick -= weights[kind];
  }
  return 'repair';
}

/** The items a clone holds, as one number for its state: twin laser (1), plating charges (2 each, up to 2), nova core (8), decoys (16 each, up to 3). */
export const packItems = (twin: boolean, plating: number, nova: boolean, decoys = 0) => (twin ? 1 : 0) + plating * 2 + (nova ? 8 : 0) + Math.min(3, decoys) * 16;
/** The most what a dead clone held packs to (see packItems: twin laser, plating's two bits, nova core; no decoys). */
export const HELD_MAX = packItems(true, 3, true);
export const unpackItems = (packed: number) => ({ twin: (packed & 1) === 1, plating: (packed >> 1) & 3, nova: (packed & 8) === 8, decoys: (packed >> 4) & 3 });
