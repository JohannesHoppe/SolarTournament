import * as THREE from 'three';
import { RETORTS } from './retorts';
import { msg, t, decimals } from '../i18n/i18n';
import { ADA, ANNOUNCER_ADMITTED, ANNOUNCER_BOUNTY, ANNOUNCER_TITAN, ANNOUNCER_UNDYING, BANDIT, CAMPAIGN, CRISP, FRESH, HEDDA, JACK, KEEPER, KESH, LANES, NAVY, OSK, PERIHELION, PIM, PRESIDENT, QUILL, RELIEF, RASK, SAW, SPARE, TALLY, TANKER, TIPS, VEY, TOMA, YELKA, WALT } from '../music/lines';
import { ahead, aimError, clear, CORE_SHARE, DEBRIS_FILL, DRILL, burstOnRock, faceOpenSpace, holdFor, passRing, PIPE_BORE, RING_RADIUS, own, saying, stop, type Aside, type Attempt, type Drill, type Markers, type SchoolContext } from '../game/school';
import type { Skill, Skills } from '../ship/bots';
import { MASS } from '../world/bodies';
import { RISE, VESTA_GROUND } from '../world/vesta';
import { CLIFF_X, MARKET_DOCK, onFace, onPlace, TERRACE } from '../world/ceres';
import { hullInLight } from '../world/wall';
import { inGrooves, surfaceHeight as phobosHeight } from '../world/phobos';
import { POST_AT, POST_HALF, surfaceHeight as callistoHeight } from '../world/callisto';
import { ARENA_LIMIT } from '../world/arena';
import { crackMiddle, LAND as EUROPA_LAND, stationPlacement } from '../world/europa';
import { SEA as SEA_LEVEL } from '../world/titan';
import { FLUX_AT, fluxStatic, LAND as IO_LAND, surfaceHeight as ioHeight } from '../world/io';
import { BARGE_BOW, BARGE_STERN, sulfurFreighter, tug } from '../world/barge';
import { DEPOT_AT } from '../world/ladder';
import { COMET_AT, COURIER_BUOYS, inSensor, STEALTH_FROM } from '../world/granary';
import { DOME_HEIGHT, surfaceHeight as moonHeight } from '../world/moon';
import { crestZ, surfaceHeight as iapetusHeight } from '../world/iapetus';
import { faceAt, MOUTH as VERONA_MOUTH, TOP as VERONA_TOP, URANUS_AT } from '../world/miranda';
import { GEYSER_RADIUS, GEYSERS_AT, LAND as TRITON_LAND, STATION_AT as MEMORIAL_AT } from '../world/triton';
import { bridgeTower, DECKS, HATCHES, LOG, TOWER_HALF } from '../world/bridgetower';
import { surfaceHeight as plutoHeight } from '../world/pluto';
import { ridgeNorth, surfaceHeight as mercuryHeight } from '../world/mercury';
import { BIODOME_FOUR, DECK as VENUS_DECK, hallAt, HALL_HALF } from '../world/venus';
import { BILLBOARD_HALF, colaBillboard, yacht } from '../world/yacht';
import { TURNS } from '../world/claimhut';
import { AGAIN, NEXT_WEEK } from '../world/holdup';
import { SAYS } from '../world/notice';
import { COLD, LOVELY, MOTHER } from '../world/rehearsal';
import { MAIL, NO_SEA, THE_SEA } from '../world/ninth';
import { HIGHER, IS_LOVELY, TELL_THEM, THE_SUN } from '../world/seaview';
import { ASKS_FUEL, HOW_LONG, ONE_LOAD, TAKES_CUP, THIRTY } from '../world/shift';
import { CALLS } from '../world/tanker';
import { ANSWERS, CALLS_FIRST, CALLS_LAST, CALLS_SECOND } from '../world/rollcall';
import { ASKS, CONTENT, PRICE } from '../world/stall';
import { SHOWN, TURNED } from '../world/weldbay';
import { VALVE_LOCKS, WARREN_AT, warren } from '../world/warren';
import { P0, P_FAINT, RAT_SECONDS, VALVE_STICK, VALVES, vent } from './vent';
import { setFromAxisAngle, slerp } from '../detthree';
import { LAND as ENCELADUS_LAND, STRIPE_NAMES, STRIPE_WAY, VENTS } from '../world/enceladus';
import type { Asteroid, RayHit } from '../world/asteroids';
import { MAIN_THRUST } from '../ship/flight';
import { PLACE_PEOPLE } from './standing';
import type { Claim } from '../world/mining';
import { arenaById, type ArenaId } from '../world/arenas';
import type { AsteroidField } from '../world/asteroids';
import { BAY_HALF_WIDTH, BAY_MOUTH, GROUND, HOPPER, PAD, RACK_GAP, RACK_HEIGHT, RACK_LENGTH, ROW_SPACING, YARD_END } from '../world/yard';
import { atan2, cos, exp, hypot, sin } from '../detmath';
import { RacingLine } from '../game/racingline';
import { CLAMP_AT, cruiser } from '../world/cruiser';
import { addDebt } from './bill';
import { type Campaign, cloneLabel, cloneNumber, type MissionId, type Module, LASER_PRICE, OVERHAUL_PRICE, PANELS_PRICE, PLATING_PRICE, RADIATORS_PRICE, TUBE_PRICE, DRIVE_ONE_PRICE, HOOK_PRICE, SECOND_TUBE_PRICE, THRUSTERS_ONE_PRICE, PLATING_TWO_PRICE, DRIVE_TWO_PRICE, TUBES_ONE_PRICE, OVERDRIVE_PRICE, THRUSTERS_TWO_PRICE, THRUSTERS_THREE_PRICE, PLATING_THREE_PRICE, DRIVE_THREE_PRICE, TUBES_TWO_PRICE, TUBES_THREE_PRICE, type Mission } from './campaign';
import { LASER_RANGE, SILENT_RANGE, type Ship } from '../ship/ship';
import { CHARGE_FUSE } from '../game/charges';
import { Randomizer, textSeed } from '../random';
import { pitWave } from './gullet';
import type { SceneName } from './scenes';
import { meet, type VisitId } from './talks';
import { WREN_HATCH, wren } from '../world/wrenship';
import { berthedShip, CLAMP, PRINT_LOCK, printStation } from '../world/printstation';
import type { HuntPlace } from './finds';

/**
 * The missions of Lot 7731 (see docs/campaign/STORY.md, section 3), each a run of drills on the
 * flight school's machinery, flown in the campaign's places. The prologue and chapter 1, the
 * Boneyard on Psyche: the first link, the menial jobs, the mining cutter, Patience docking.
 */

/** A line said at a place of the campaign: Nicole's, or someone's on the comm (see castOf). */
const said = (line: string, arena: ArenaId = 'boneyard'): Drill => ({ ...saying(line), arena });

/** The Host's own words at a place of the campaign, said back or thought (see Drill.own). */
const mine = (how: 'says' | 'thinks', line: string, arena: ArenaId = 'boneyard'): Drill => ({ ...own(how, line), arena });

const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** How far back along a race's loop (rad of its ellipse) a clone that flies in to the start is printed (see groundLoop): some 1.5 km on the Stickney Grand's. */
const APPROACH_ARC = 0.76;
/** The yard's middle, over the middle of the lane (the place's center). */
const OFFICE = point(0, 0, 0);
/** The crusher's hopper, behind the depot's hall. */
const CRUSHER = HOPPER;
/** Where the end of a row of racks stands, out at the lane's ends: the row's beacon. */
const rowEnd = (side: -1 | 1, row: number) => point(side * (YARD_END + 800), GROUND + RACK_HEIGHT + 100, row * ROW_SPACING);

/**
 * Lamplighter (1.1): six dead beacons on masts at the ends of the rows, the haulers' marks into
 * the yard, relit one after the other: holding within LAMP_REACH (units, 40 m) of a beacon's lamp
 * for LAMP_HOLD seconds brings it to life, flickering more and more, until it lights for good and
 * blinks on; all six before the shift ends (LAMP_SHIFT seconds).
 */
const LAMP_REACH = 800;
const LAMP_HOLD = 3;
const LAMP_SHIFT = 360;
/** The beacons in the order they are lit: the depot's side first, nearest the pad, then the far side from its outer row in. */
export const LAMPS = [rowEnd(1, -1), rowEnd(1, -2), rowEnd(1, -3), rowEnd(-1, -3), rowEnd(-1, -2), rowEnd(-1, -1)];
/**
 * The way across to the far side (to LAMPS[LAMP_FAR]) runs round the rows' ends, never along a
 * row: out beyond the last row (row -4 ends some 1.06 km from the lane) at the lamps' height, across, and in;
 * each point of it counts as passed within LAMP_VIA_REACH (units, 100 m).
 */
export const LAMP_FAR = 3;
export const LAMP_VIA = [point(YARD_END + 800, GROUND + RACK_HEIGHT + 100, -24000), point(-(YARD_END + 800), GROUND + RACK_HEIGHT + 100, -24000)];
const LAMP_VIA_REACH = 2000;

/** Out of the depot's bay first, from the pad a job starts on: the point 120 m before its mouth on the lane, where a clone in the bay is led before anything else. */
const BAY_EXIT = point(BAY_MOUTH - 2400, GROUND + RACK_HEIGHT + 100, 0);
const inBay = (position: THREE.Vector3) => position.x > BAY_MOUTH - 400 && Math.abs(position.z) < BAY_HALF_WIDTH;

/** How far the clone has to fly to the next beacon along the way the marker leads (units). */
function lampWay(ctx: SchoolContext, a: Attempt): number {
  const lamp = a.points[a.next];
  if (!lamp) return 0;
  let from = ctx.me.flight.position;
  let way = 0;
  if (inBay(from)) {
    way += from.distanceTo(BAY_EXIT);
    from = BAY_EXIT;
  }
  for (let i = a.next >= LAMP_FAR ? a.count : LAMP_VIA.length; i < LAMP_VIA.length; i++) {
    way += from.distanceTo(LAMP_VIA[i]);
    from = LAMP_VIA[i];
  }
  return way + from.distanceTo(lamp);
}

/** The next beacon's marks: its buoy over the lamp and the sphere to hold in (see lamplighter). */
let lampMarks: THREE.Object3D[] = [];
function markLamp(a: Attempt, markers: Markers) {
  for (const mark of lampMarks) mark.removeFromParent();
  lampMarks = [];
  const lamp = a.points[a.next];
  if (!lamp) return;
  markers.buoy(lamp.clone().setY(lamp.y + 600));
  lampMarks = [markers.root.children[markers.root.children.length - 1], markers.zone(lamp, LAMP_REACH)];
}

const lamplighter: Drill = {
  line: CAMPAIGN.lamplighter,
  keys: ['turn', 'drive', 'brake'],
  arena: 'boneyard',
  autopilot: true,
  enter(_, a, markers) {
    markers.clear();
    a.points = LAMPS.map((lamp) => lamp.clone());
    for (const lamp of a.points) markers.beacon(lamp, lamp.y - GROUND);
    // the beacons a lost clone lit stay lit (see keep); the last one, lit by a clone that died
    // right after, is lit again
    a.next = Math.min(a.kept[0] ?? 0, a.points.length - 1);
    for (let i = 0; i < a.next; i++) markers.lightBeacon(i);
    // a.count: the points of the way across to the far side passed (see LAMP_VIA)
    a.count = 0;
    markLamp(a, markers);
  },
  keep: (_, a) => [a.next],
  done(ctx, a, markers) {
    if (a.next >= LAMP_FAR && a.count < LAMP_VIA.length && ctx.me.flight.position.distanceTo(LAMP_VIA[a.count]) < LAMP_VIA_REACH) a.count++;
    const lit = holdFor(ctx, a, ctx.me.flight.position.distanceTo(a.points[a.next]) < LAMP_REACH, LAMP_HOLD);
    markers.chargeBeacon(a.next, Math.min(1, a.held / LAMP_HOLD));
    if (!lit) return false;
    markers.lightBeacon(a.next);
    a.held = 0;
    a.next++;
    markLamp(a, markers);
    return a.next >= a.points.length;
  },
  fail: (_, a) => (a.seconds > LAMP_SHIFT ? CAMPAIGN.lamplighterLate : null),
  // across to the far side, the way round the rows' ends first
  waypoint: (ctx, a) => (inBay(ctx.me.flight.position) ? BAY_EXIT : a.next >= LAMP_FAR && a.count < LAMP_VIA.length ? LAMP_VIA[a.count] : (a.points[a.next] ?? null)),
  mark: (ctx, a) =>
    a.held > 0
      ? t('Lighting beacon {n}/{total}: hold still', { n: a.next + 1, total: a.points.length })
      : t('Beacon {n}/{total} · {m} m · {seconds} s', { n: a.next + 1, total: a.points.length, m: Math.round(lampWay(ctx, a) * 0.05), seconds: Math.max(0, Math.ceil(LAMP_SHIFT - a.seconds)) }),
};

/**
 * Live Target (1.2): tourists pay to shoot at the hull. Three gunners on a ring around the yard
 * fire, each every TARGET_INTERVAL seconds; their sights show the ship as it was TARGET_LAG ago
 * and lead it along the flight it had then, so they hit a ship that sits still or flies straight
 * and miss one that changed its flight since (a jink with the thrusters, a turn, a burn of the
 * drive); the ship lives TARGET_SECONDS inside TARGET_ZONE of the yard's middle
 * (units, 1.5 km: the racks, the lane and the depot's bay with its pad, where the job starts) by
 * jinking, with the autopilot, as every job of chapter 1 is flown. Out of the zone the mark
 * counts down TARGET_GRACE seconds to fly back in, under a warning with the same countdown;
 * longer starts it over. Every hit takes TARGET_FINE coins off the pay (see complete), as the
 * attempt stands, and the hit past TARGET_HITS has the tourists want their money back: the
 * whole pay (TARGET_PAY), and the job is flown to its end for nothing (it is never failed by
 * hits; flown again, the pay it lost is paid, see campaign/campaign, Campaign.owed). The first
 * TARGET_WARMUP seconds only one gunner fires; on the first hit Nicole calls the slide and the
 * panel shows its keys large for SLIDE_SHOW seconds. The keys shown are the slide and the
 * turn only: the autopilot keeps the ship moving along the nose at TARGET_CRUISE (units/s,
 * 30 m/s) without the drive's key (see Drill.cruise). The zone's edge lights up as the ship
 * nears it (within TARGET_EDGE), orange once the ship is out.
 */
const TARGET_SECONDS = 90;
export const TARGET_ZONE = 30000;
const TARGET_GRACE = 3;
const TARGET_INTERVAL = 1.2;
export const TARGET_PAY = 300;
export const TARGET_WARMUP = 10;
const SLIDE_SHOW = 4;
export const TARGET_CRUISE = 600;
/**
 * How old the sights' picture of the ship is (s): a tourist's reaction and aim. A jink dodges the
 * shot once it has moved the hull a hit radius (17 m) off the line it was flying: the welded
 * thrusters of the scrap hull (70 m/s², 7 g) held to one side move it 35 m off in that second.
 */
const TARGET_LAG = 1;
/** The sights take the ship's place and flight every SIGHT_STEP seconds and keep them TARGET_LAG long. */
const SIGHT_STEP = 0.05;
const SIGHTED = Math.round(TARGET_LAG / SIGHT_STEP) + 1;
const TARGET_FINE = 5;
/**
 * The hits an attempt may take, measured with the job harness (src/test/jobbehaviors.ts, jink): a
 * middling Host jinking about the yard took 19 to 33 hits in the 90 s on twelve seeds, flying the
 * same legs without the slide keys some 170, sitting still 211, nearly every shot.
 * Past TARGET_HITS a ship at rest is out after some 17 s, one flying straight soon after.
 */
export const TARGET_HITS = 40;
/** The zone's edge lights up within this of it (units, 300 m), and its caution sounds while the ship flies outwards there. */
const TARGET_EDGE = 6000;
const GUNNERS = [point(0, 6000, -24000), point(20000, 3000, 12000), point(-20000, 4000, 12000)];
/** The yard's middle, the zone's center (see TARGET_ZONE). */
export const YARD_MIDDLE = OFFICE;

const towardYard = new THREE.Vector3();
const lead = new THREE.Vector3();
/** What the sights saw of the ship (see TARGET_LAG): a ring of its places and velocities, when each was taken, and the slot taken next (the oldest). */
const sighted = Array.from({ length: SIGHTED }, () => ({ at: 0, position: new THREE.Vector3(), velocity: new THREE.Vector3() }));
let sightNext = 0;

/** The sights take the ship as it is now (attempt seconds `at`); at the attempt's start, the whole ring. */
function sight(ship: Ship, at: number, all = false) {
  for (let k = 0; k < SIGHTED; k++) {
    if (!all && k !== sightNext) continue;
    sighted[k].at = at;
    sighted[k].position.copy(ship.flight.position);
    sighted[k].velocity.copy(ship.flight.velocity);
  }
  sightNext = (sightNext + 1) % SIGHTED;
}

/** What the tourists take off Live Target's pay for `hits` (see TARGET_FINE): past TARGET_HITS, all of it. */
export const targetFine = (hits: number) => (hits > TARGET_HITS ? TARGET_PAY : hits * TARGET_FINE);

export const liveTarget: Drill = {
  line: CAMPAIGN.liveTarget,
  keys: ['slide', 'turn'],
  arena: 'boneyard',
  autopilot: true,
  cruise: TARGET_CRUISE,
  // the slide's keys large for a few seconds from the first hit on (a.litAt)
  bigKeys: (_, a) => a.seconds - a.litAt < SLIDE_SHOW,
  enter(ctx, a, markers) {
    stop(ctx);
    // an attempt begun far out of the yard (the last one left it) starts back on the pad
    if (ctx.me.flight.position.distanceTo(OFFICE) > 2 * TARGET_ZONE) ctx.me.flight.position.set(...ON_PAD.at);
    sight(ctx.me, a.seconds, true);
    markers.zone(OFFICE, TARGET_ZONE, true);
    a.lastShot = 0;
    // a.jinks: the hits taken in this attempt
    a.jinks = 0;
    a.next = 0;
    ctx.fine(0);
  },
  done(ctx, a, markers) {
    // a.held: the seconds out of the zone without a break, counted once the clone has been in it
    // this attempt (a.next 1): an attempt begun again out where the last one failed fails no sooner
    // than the Host is back inside
    const position = ctx.me.flight.position;
    const distance = position.distanceTo(OFFICE);
    const out = distance > TARGET_ZONE;
    if (!out) a.next = 1;
    a.held = out && a.next ? a.held + ctx.dt : 0;
    markers.zoneEdge(out ? 1 : Math.max(0, 1 - (TARGET_ZONE - distance) / TARGET_EDGE), out);
    towardYard.subVectors(OFFICE, position);
    if (a.held > 0) ctx.alarm({ id: 'zone', level: 'warning', text: t('OUT OF THE YARD · BACK INSIDE'), direction: towardYard, seconds: Math.max(0, TARGET_GRACE - a.held) });
    else if (a.next && distance > TARGET_ZONE - TARGET_EDGE && ctx.me.flight.velocity.dot(towardYard) < 0) ctx.alarm({ id: 'zone', level: 'caution', text: t('YARD EDGE'), direction: towardYard });
    if (a.seconds - sighted[(sightNext + SIGHTED - 1) % SIGHTED].at >= SIGHT_STEP) sight(ctx.me, a.seconds);
    // the warm-up's one gunner at its own pace, then all three in turn
    const warmUp = a.seconds < TARGET_WARMUP;
    if (a.seconds - a.lastShot > (warmUp ? TARGET_INTERVAL : TARGET_INTERVAL / GUNNERS.length)) {
      a.lastShot = a.seconds;
      a.count = warmUp ? 0 : (a.count + 1) % GUNNERS.length;
      // the oldest the sights keep, led on along its flight to now
      const seen = sighted[sightNext];
      lead.copy(seen.position).addScaledVector(seen.velocity, a.seconds - seen.at);
      if (ctx.fireAt(GUNNERS[a.count], lead)) {
        a.jinks++;
        // the first hit: the moment to slide (see bigKeys)
        if (a.jinks === 1) {
          a.litAt = a.seconds;
          ctx.urge(CAMPAIGN.slideNow);
        }
        if (a.jinks === TARGET_HITS + 1) ctx.say([RASK.liveTargetRefund]);
        ctx.fine(targetFine(a.jinks));
      }
    }
    return a.seconds >= TARGET_SECONDS;
  },
  fail: (_, a) => (a.held > TARGET_GRACE ? CAMPAIGN.liveTargetOut : null),
  mark: (_, a) =>
    !a.next
      ? t('Back into the yard')
      : a.held > 0
      ? t('Out of the yard: back inside in {seconds} s', { seconds: Math.max(0, Math.ceil(TARGET_GRACE - a.held)) })
      : a.jinks > TARGET_HITS
        ? t('Stay alive: {seconds} s · hits {hits} · the tourists want their money back', { seconds: Math.max(0, Math.ceil(TARGET_SECONDS - a.seconds)), hits: a.jinks })
        : t('Stay alive: {seconds} s · hits {hits}/{limit} · ☉ {fine} off the pay', { seconds: Math.max(0, Math.ceil(TARGET_SECONDS - a.seconds)), hits: a.jinks, limit: TARGET_HITS, fine: targetFine(a.jinks) }),
  // the yard's middle marked until the clone is back inside it
  waypoint: (_, a) => (a.next ? null : OFFICE),
};

/**
 * Canister Sweep (1.3): salvage canisters drifting in the gaps between the rows, one at a time:
 * fly through one (within CANISTER_REACH, units, 30 m) to take it in tow (it hangs on a cable
 * behind the stern and swings out in the turns, see Markers.tow), then through the crusher behind
 * the depot (within CRUSHER_REACH, 60 m) to deliver it.
 */
const CANISTER_REACH = 600;
const CRUSHER_REACH = 1200;
const between = ROW_SPACING / 2;
const CANISTERS = [point(-2 * (RACK_LENGTH + RACK_GAP), GROUND + 500, between), point(RACK_LENGTH + RACK_GAP, GROUND + 300, -between), point(2 * (RACK_LENGTH + RACK_GAP), GROUND + 800, 3 * between), point(-(RACK_LENGTH + RACK_GAP), GROUND + 400, -3 * between)];

/**
 * The props of the step the sweep is at: a canister drifting where it is to be taken, or, on the
 * way to the crusher, the canister in tow behind the ship (`me`) and the crusher marked.
 */
function sweepMarkers(a: Attempt, markers: Markers, me: Ship) {
  markers.clear();
  const target = a.points[a.next];
  if (!target) return;
  const towing = a.next % 2 === 1;
  if (towing) markers.tow(markers.canister(me.flight.position), me);
  else markers.canister(target);
  if (towing) markers.buoy(target, 1.5);
  markers.zone(target, towing ? CRUSHER_REACH : CANISTER_REACH);
}

const canisterSweep: Drill = {
  line: CAMPAIGN.canisterSweep,
  keys: ['turn', 'drive', 'brake'],
  arena: 'boneyard',
  autopilot: true,
  enter(ctx, a, markers) {
    // canister, crusher, canister, crusher…
    a.points = CANISTERS.flatMap((canister) => [canister.clone(), CRUSHER.clone()]);
    sweepMarkers(a, markers, ctx.me);
  },
  done(ctx, a, markers) {
    const reach = a.next % 2 ? CRUSHER_REACH : CANISTER_REACH;
    if (ctx.me.flight.position.distanceTo(a.points[a.next]) > reach) return false;
    a.next++;
    sweepMarkers(a, markers, ctx.me);
    return a.next >= a.points.length;
  },
  waypoint: (_, a) => a.points[a.next] ?? null,
  mark: (_, a) => (a.next % 2 ? t('Crusher') : t('Canister {n}/{total}', { n: a.next / 2 + 1, total: CANISTERS.length })),
};

/**
 * First Cut (1.5): break FIRST_CUT rocks of the yard's spoil with the Rockborn's mining charges
 * (FIRST_CUT_CHARGES of them, see game/charges) and fly through
 * ORE_NEEDED glints of ore. Every rock broken sheds GLINTS_PER_ROCK glints off its surface,
 * drifting away at GLINT_SPEED (units/s, 3 to 8 m/s); one is taken within GLINT_REACH (units,
 * 25 m). The marker leads to the nearest glint, else to the nearest rock.
 */
const FIRST_CUT = 3;
const FIRST_CUT_CHARGES = 8;
const ORE_NEEDED = 20;
const GLINTS_PER_ROCK = 7;
const GLINT_SPEED = [60, 160] as const;
const GLINT_REACH = 500;

/** The glints of ore (`count` of them) the `nth` rock broken in an attempt sheds off its surface (see SchoolContext brokenAt, brokenReach), the same every attempt, among the attempt's points. */
function glintsOf(a: Attempt, markers: Markers, ctx: SchoolContext, nth: number, count = GLINTS_PER_ROCK) {
  const r = new Randomizer(nth * 7 + 1);
  for (let i = 0; i < count; i++) {
    const way = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
    // blown off the rock's surface, outside all of its pieces, which part only slowly
    const from = ctx.brokenAt.clone().addScaledVector(way, ctx.brokenReach);
    a.points.push(markers.glint(from, way.multiplyScalar(r.range(GLINT_SPEED[0], GLINT_SPEED[1]))));
  }
}

/** A glint within GLINT_REACH of the pilot taken (one a frame): gone, and counted in a.next. */
function takeGlint(ctx: SchoolContext, a: Attempt, markers: Markers) {
  const glint = a.points.find((point) => ctx.me.flight.position.distanceTo(point) <= GLINT_REACH);
  if (!glint) return;
  markers.remove(glint);
  a.points.splice(a.points.indexOf(glint), 1);
  a.next++;
}

/** The middle of the field's piece nearest the pilot that is not solid (rock or ice it can break), if any; walks the field without allocating, as it runs every step. */
function nearestRock(ctx: SchoolContext, wanted: (id: string) => boolean = () => true): THREE.Vector3 | null {
  let best: THREE.Vector3 | null = null;
  let nearest = Infinity;
  for (const rock of ctx.field.asteroids.values()) {
    if (rock.solid || !wanted(rock.id)) continue;
    const distance = rock.object.position.distanceToSquared(ctx.me.flight.position);
    if (distance < nearest) {
      nearest = distance;
      best = rock.object.position;
    }
  }
  return best;
}

/** The point of `points` nearest the pilot, if any. */
function nearestOf(ctx: SchoolContext, points: readonly THREE.Vector3[]): THREE.Vector3 | null {
  let best: THREE.Vector3 | null = null;
  let nearest = Infinity;
  for (const position of points) {
    const distance = position.distanceTo(ctx.me.flight.position);
    if (distance < nearest) {
      nearest = distance;
      best = position;
    }
  }
  return best;
}

/**
 * A mining job whose charges ran out short of what it needs (`short`) gets a crate more from the
 * yard, CRATE_WAIT seconds after the last went (its last charge's fuse run out, the rock it broke
 * shedding its glints): `count` charges again, CRATE_PRICE on the debt, and Rask says so. The
 * attempt keeps the moment the clone ran out in a.litAt (NaN while it carries charges).
 */
export const CRATE_PRICE = 200;
export const CRATE_WAIT = CHARGE_FUSE + 2;
export function crateWhenOut(ctx: SchoolContext, a: Attempt, short: boolean, count: number) {
  if (ctx.chargesLeft > 0 || !short) {
    a.litAt = NaN;
    return;
  }
  if (Number.isNaN(a.litAt)) a.litAt = a.seconds;
  if (a.seconds - a.litAt < CRATE_WAIT) return;
  ctx.mining(count);
  ctx.owe(CRATE_PRICE);
  ctx.say([RASK.crate]);
  a.litAt = NaN;
}

const firstCut: Drill = {
  line: CAMPAIGN.firstCut,
  keys: ['turn', 'drive', 'charge'],
  arena: 'boneyard',
  autopilot: true,
  enter(ctx, a) {
    ctx.mining(FIRST_CUT_CHARGES);
    // a.count: rocks broken before the attempt, a.jinks: rocks whose glints are out, a.next: glints taken
    a.count = ctx.rocksBroken;
    a.jinks = 0;
    a.next = 0;
    a.points = [];
    a.litAt = NaN;
    ctx.me.heat = 0;
    ctx.me.overheated = false;
  },
  done(ctx, a, markers) {
    // a rock just broken sheds its glints, the same ones every attempt
    while (a.jinks < ctx.rocksBroken - a.count) glintsOf(a, markers, ctx, ++a.jinks);
    takeGlint(ctx, a, markers);
    // out of charges with rock still to break or too few glints out there to take: a crate more
    crateWhenOut(ctx, a, ctx.rocksBroken - a.count < FIRST_CUT || a.next + a.points.length < ORE_NEEDED, FIRST_CUT_CHARGES);
    return ctx.rocksBroken - a.count >= FIRST_CUT && a.next >= ORE_NEEDED;
  },
  waypoint: (ctx, a) => (a.points.length ? nearestOf(ctx, a.points) : nearestRock(ctx)),
  mark: (ctx, a) =>
    t('Rock {n}/{total} · ore {ore}/{needed} · charges {left}', { n: Math.min(FIRST_CUT, ctx.rocksBroken - a.count + (ctx.rocksBroken - a.count < FIRST_CUT ? 1 : 0)), total: FIRST_CUT, ore: a.next, needed: ORE_NEEDED, left: ctx.chargesLeft }),
};

/**
 * Docking Lane (1.6): Patience (see world/patience) lies at her berth over the yard; loose hulls
 * drift at her, one after the other, LANE_WAVES of them, from LANE_FROM (units, 1 km) off at
 * LANE_SPEED (units/s, 40 m/s). Each has to be shot before it strikes her hull; LANE_STRIKES
 * strikes fail it. Her hull is solid to the Host's ship too.
 */
const BERTH = point(0, 4000, -6000);
const LANE_WAVES = 6;
const LANE_FROM = 20000;
const LANE_SPEED = 800;
const LANE_STRIKES = 3;
/** Where a hull struck Patience, and the way out of her (scratch). */
const struck = new THREE.Vector3();
const strikeNormal = new THREE.Vector3();
/** The ways the hulls come from, one after the other: from above and the sides, over the racks. */
const LANE_FROM_WAYS = [point(0.6, 0.8, 0), point(-0.5, 0.6, -0.62), point(0, 0.7, 0.71), point(-0.8, 0.6, 0), point(0.5, 0.5, -0.71), point(0.3, 0.9, 0.3)].map((way) => way.normalize());

const dockingLane: Drill = {
  line: CAMPAIGN.dockingLane,
  keys: ['turn', 'drive', 'fire'],
  arena: 'boneyard',
  autopilot: true,
  enter(ctx, a, markers) {
    stop(ctx);
    markers.hauler(BERTH);
    a.count = 0;
    a.jinks = 0;
    a.lit = false;
  },
  done(ctx, a, markers) {
    const drone = ctx.drone;
    // the next hull comes once the last is gone, shot or past
    if (!a.lit || !drone || !drone.alive) {
      if (a.lit && drone && !drone.alive) a.count++;
      if (a.count >= LANE_WAVES) return true;
      const from = clear(ctx, LANE_FROM_WAYS[a.count % LANE_FROM_WAYS.length].clone().multiplyScalar(LANE_FROM).add(BERTH), 1500);
      ctx.spawnDrone(from, new THREE.Vector3().subVectors(BERTH, from).setLength(LANE_SPEED));
      a.lit = true;
      return false;
    }
    // a little wider than the hull: the round's contacts have pushed it out to exactly its radius
    if (markers.touchesHull(struck.copy(drone.flight.position), drone.radius * 1.1, strikeNormal)) {
      a.jinks++;
      ctx.removeDrone();
      a.lit = false;
    }
    return false;
  },
  fail: (_, a) => (a.jinks >= LANE_STRIKES ? CAMPAIGN.dockingLaneStruck : null),
  waypoint: (ctx) => (ctx.drone?.alive ? ctx.drone.flight.position : BERTH),
  // how far the hull drifting in is, and whether the cutter reaches it (see CUTTER_REACH)
  mark: (ctx, a) => {
    const values = { n: Math.min(LANE_WAVES, a.count + 1), total: LANE_WAVES, m: Math.round((ctx.drone?.alive ? ctx.drone.flight.position.distanceTo(ctx.me.flight.position) : 0) * 0.05), strikes: a.jinks, max: LANE_STRIKES };
    return inReach(ctx) ? t('Hull {n}/{total} · {m} m · in reach · strikes {strikes}/{max}', values) : t('Hull {n}/{total} · {m} m · close in · strikes {strikes}/{max}', values);
  },
  warn: (ctx) => !!ctx.drone?.alive && !inReach(ctx),
};

/** Whether the drone a drill set out lies within the own laser's reach (the cutter's 400 m: see Perks.laserReach). */
export const inReach = (ctx: SchoolContext) => !!ctx.drone?.alive && ctx.drone.flight.position.distanceTo(ctx.me.flight.position) - ctx.drone.radius <= LASER_RANGE * ctx.me.perks.laserReach;

/** Fits the mining cutter (see hullOf), on for the Docking Lane, on the debt: the yard adds its price to what the Host owes. */
export const CUTTER_PRICE = 1200;
const fitCutter = (campaign: Campaign) => {
  // fitted once, put on the debt once, however often the job begins
  if (campaign.parts.includes('cutter')) return;
  campaign.parts.push('cutter');
  addDebt(campaign, CUTTER_PRICE);
};

/**
 * The salvaged flight computer crashes (see SchoolContext.crash): its fault on the screen for
 * CRASH_SECONDS while it boots again, and under the static a second voice, clean, the old
 * navigator's, calling Scout Two (CAMPAIGN.holdCourse; see Speaker, its own voice): the first
 * thing in the campaign nobody can explain.
 */
const CRASH_SECONDS = 2.5;
const crash: Drill = {
  line: msg('NAVIGATION UNIT · MEMORY FAULT · REBOOTING'),
  keys: [],
  arena: 'boneyard',
  silent: true,
  enter(ctx) {
    ctx.crash();
    ctx.urge(CAMPAIGN.holdCourse);
  },
  done: (_, a) => a.seconds > CRASH_SECONDS,
};

/**
 * Cold Boot (0.1): out of rack 7731 along the lane to the depot, into bay 3 and down onto its
 * pad. The approach ends where the brake still stops the ship well short of the bay's mouth
 * (see brakeReach); the brake there takes the ship below DOCK_SLOW (units/s, 10 m/s); then the
 * pad's clamps catch it (see CLAMP_REACH).
 */
const DOCK_SLOW = 200;
export const MOUTH = point(BAY_MOUTH, PAD.y + 400, 0);
/**
 * The approach ends this far from the bay's mouth at the least (units, 1.2 km), and farther at a
 * speed whose stop takes more: the brake's stopping distance with the main drive's real push
 * (MAIN_THRUST times what the hull's drive gives, a cracked bell's 0.6), BRAKE_LEAD seconds of
 * flight on top for the flip and the Host's hand, and BRAKE_SPARE (units, 300 m) to spare.
 */
export const APPROACH_NEAR = 24000;
const BRAKE_LEAD = 2;
const BRAKE_SPARE = 6000;
/** How far from the bay's mouth (units) the approach ends at the ship's speed now (see APPROACH_NEAR). */
export function brakeReach(ship: Ship): number {
  const speed = ship.flight.velocity.length();
  const push = MAIN_THRUST * ship.flight.driveFactor;
  return Math.max(APPROACH_NEAR, (push > 0 ? (speed * speed) / (2 * push) : Infinity) + speed * BRAKE_LEAD + BRAKE_SPARE);
}

const approach: Drill = {
  line: CAMPAIGN.depotTurn,
  keys: ['turn', 'drive'],
  arena: 'boneyard',
  autopilot: true,
  // control at once: Rask calls the Host up while the hull already flies, and on a keyboard and
  // mouse Nicole says how the mouse steers (the first thing a newcomer has to know)
  flying: true,
  lead: RASK.come,
  asides: [{ line: TIPS.mouse, when: (ctx) => ctx.device === 'keyboard' }],
  enter: (_, __, markers) => markers.buoy(MOUTH, 1.5),
  done(ctx, a) {
    // Nicole says once why the drive gives no more (see BELL_CAP)
    if (ctx.me.flight.limited && !a.told) a.told = ctx.say([CAMPAIGN.bellCap]);
    return ctx.me.flight.position.distanceTo(MOUTH) < brakeReach(ctx.me);
  },
  waypoint: () => MOUTH,
  mark: (ctx) => t('Bay 3 · {m} m', { m: Math.round(ctx.me.flight.position.distanceTo(MOUTH) * 0.05) }),
};

/**
 * Nicole calls the brake in Cold Boot whatever drill it is at (CAMPAIGN.brakeNow, and BRAKE on
 * the HUD): whenever the ship, faster than CALL_FROM (units/s, 10 m/s) and not braking, would
 * reach the bay's mouth or strike anything solid on its way within BRAKE_CALL seconds; her line
 * again no sooner than CALL_AGAIN seconds after.
 */
export const BRAKE_CALL = 6;
const CALL_FROM = 200;
const CALL_AGAIN = 6;
let brakeCalledAt = -Infinity;
const heading = new THREE.Vector3();
const toMouth = new THREE.Vector3();
const onCourse: RayHit = { asteroid: null, distance: 0, center: new THREE.Vector3() };

/** Seconds until the ship reaches the bay's mouth or strikes what lies on its way, flying on as it flies (Infinity: never). */
export function timeToStrike(ctx: SchoolContext): number {
  const flight = ctx.me.flight;
  const speed = flight.velocity.length();
  if (speed <= 0) return Infinity;
  heading.copy(flight.velocity).divideScalar(speed);
  toMouth.subVectors(MOUTH, flight.position);
  const closing = toMouth.dot(flight.velocity);
  // how long to the mouth's distance at the speed it closes on it
  const mouth = closing > 0 ? toMouth.lengthSq() / closing : Infinity;
  const hit = ctx.field.raycast(flight.position, heading, speed * BRAKE_CALL, false, onCourse);
  return Math.min(mouth, hit ? Math.max(0, hit.distance - ctx.me.radius) / speed : Infinity);
}

function callBrake(ctx: SchoolContext) {
  const speed = ctx.me.flight.velocity.length();
  if (ctx.braking || speed < CALL_FROM) return;
  const time = timeToStrike(ctx);
  if (time >= BRAKE_CALL) return;
  ctx.alarm({ id: 'brake', level: 'warning', text: t('BRAKE'), direction: heading, seconds: time });
  // a clock set back (a new round) calls again at once
  if (ctx.now < brakeCalledAt) brakeCalledAt = -Infinity;
  if (ctx.now - brakeCalledAt >= CALL_AGAIN && ctx.urge(CAMPAIGN.brakeNow)) brakeCalledAt = ctx.now;
}

const slowDown: Drill = {
  line: CAMPAIGN.depotBrake,
  keys: ['brake'],
  arena: 'boneyard',
  flying: true,
  enter: (_, __, markers) => markers.buoy(MOUTH, 1.5),
  done: (ctx) => ctx.me.flight.velocity.length() < DOCK_SLOW,
  waypoint: () => MOUTH,
  mark: (ctx) => t('{speed} m/s', { speed: Math.round(ctx.me.flight.velocity.length() * 0.05) }),
};

/**
 * The pad's clamps catch the hull within CLAMP_REACH of its middle across (units, 40 m), no
 * higher over it than CLAMP_HEIGHT (units, 50 m: the hover field holds a hull some 20 m up) and
 * slower than CLAMP_SPEED (units/s, 5 m/s): their arms reach out and draw it down onto the pad's
 * middle, at a ship's resting height over it (ON_PAD), over CLAMP_SECONDS. A Host still in the
 * bay DOCK_TIP seconds after the dock's line hears how.
 */
const CLAMP_REACH = 800;
const CLAMP_HEIGHT = 1000;
const CLAMP_SPEED = 100;
const CLAMP_SECONDS = 2;
const DOCK_TIP = 30;
/** The pad's mark turns orange within this of it across (units, 200 m), while the hull is too fast or too high for the clamps. */
const DOCK_NEAR = 4000;
/** Where the clamps settle a hull: over the pad's middle at a ship's resting height (see ON_PAD). */
const DOCKED = point(PAD.x, PAD.y + 400, PAD.z);
const across = (ctx: SchoolContext) => hypot(ctx.me.flight.position.x - PAD.x, ctx.me.flight.position.z - PAD.z);
const tooHigh = (ctx: SchoolContext) => ctx.me.flight.position.y - PAD.y > CLAMP_HEIGHT;
const tooFast = (ctx: SchoolContext) => ctx.me.flight.velocity.length() > CLAMP_SPEED;

const dock: Drill = {
  line: CAMPAIGN.depotDock,
  keys: ['turn', 'drive', 'slide', 'brake'],
  arena: 'boneyard',
  flying: true,
  enter(_, a, markers) {
    markers.buoy(PAD.clone().setY(PAD.y + 200), 0.8);
    markers.padRing(PAD.clone().setY(PAD.y + 20), CLAMP_REACH);
    // a.lit: the clamps have the hull, since a.litAt, from where it was (a.site)
    a.lit = false;
  },
  done(ctx, a, markers) {
    if (!a.lit) {
      const over = across(ctx) < CLAMP_REACH;
      markers.padState(over ? 'over' : 'away');
      if (over && !tooHigh(ctx) && !tooFast(ctx)) {
        a.lit = true;
        a.litAt = a.seconds;
        a.site.copy(ctx.me.flight.position);
        markers.padState('clamped');
      } else {
        // still in the bay after a while: how it is done
        if (a.seconds > DOCK_TIP && !a.told) a.told = ctx.say([CAMPAIGN.dockTip]);
        return false;
      }
    }
    // the clamps draw the hull down onto the pad's middle
    const k = THREE.MathUtils.smoothstep(a.seconds - a.litAt, 0, CLAMP_SECONDS);
    stop(ctx);
    ctx.me.flight.position.lerpVectors(a.site, DOCKED, k);
    return k >= 1;
  },
  waypoint: () => PAD,
  mark: (ctx, a) =>
    a.lit
      ? t('Clamps · {n} %', { n: Math.round(100 * THREE.MathUtils.smoothstep(a.seconds - a.litAt, 0, CLAMP_SECONDS)) })
      : tooHigh(ctx) && across(ctx) < DOCK_NEAR
        ? t('Pad · {m} m · {speed} m/s · too high', { m: Math.round(across(ctx) * 0.05), speed: Math.round(ctx.me.flight.velocity.length() * 0.05) })
        : t('Pad · {m} m · {speed} m/s', { m: Math.round(across(ctx) * 0.05), speed: Math.round(ctx.me.flight.velocity.length() * 0.05) }),
  warn: (ctx, a) => !a.lit && across(ctx) < DOCK_NEAR && (tooFast(ctx) || tooHigh(ctx)),
};

/** Cold Boot's flight to the pad is one group: a clone lost anywhere in it flies it again from the approach, said anew (see Drill.rewind). */
const LANE_AGAIN = { to: approach, line: CAMPAIGN.newCloneSameLane };
approach.rewind = slowDown.rewind = dock.rewind = LANE_AGAIN;

/**
 * A job's drill as the campaign flies it (docs/campaign/STORY.md, "One brief, then fly"): it counts
 * while its words are said (see Drill.flying), `lead` first, why the job is flown in the words of
 * whoever gives it (at most some fifteen words), then the drill's line, Nicole's how (at most some
 * twelve; the numbers stand in the HUD's mark), and the story's `asides` told in flight (see
 * Drill.asides), never with the hull held.
 */
function job(drill: Drill, lead?: string, ...asides: (string | Aside)[]): Drill {
  return { ...drill, flying: true, lead, asides: [...(drill.asides ?? []), ...asides.map((aside) => (typeof aside === 'string' ? { line: aside } : aside))] };
}

/**
 * The way to a job, flown (a place's establishing approach): to a buoy at `to`, or `to` (units)
 * ahead along the nose and a quarter of that up, clear of rock, reached within ARRIVE_REACH (units,
 * 300 m); `lead` (a place's words) and `asides` (what Pim fitted since the job before) said on the
 * way, and the approach over only once they are said (see Drill.talks), so the job's brief follows
 * them. ARRIVE_DISTANCE (units, 1.2 km) is the way out to a job that starts where its clone does.
 */
const ARRIVE_REACH = 6000;
const ARRIVE_LIFT = 0.25;
const ARRIVE_DISTANCE = 24000;
const arrive = (arena: ArenaId, to: number | THREE.Vector3, lead: string, ...asides: (string | Aside)[]): Drill =>
  job(
    {
      line: msg('On the way: fly to the buoy.'),
      silent: true,
      keys: ['turn', 'drive', 'brake'],
      arena,
      autopilot: true,
      talks: true,
      enter(ctx, a, markers) {
        const at = typeof to === 'number' ? ahead(ctx, 0, ARRIVE_LIFT, -1).sub(ctx.me.flight.position).setLength(to).add(ctx.me.flight.position) : to.clone();
        a.points = [clear(ctx, at, 2000)];
        markers.buoy(a.points[0], 1.5);
      },
      done: (ctx, a) => ctx.me.flight.position.distanceTo(a.points[0]) < ARRIVE_REACH,
      waypoint: (_, a) => a.points[0] ?? null,
      mark: (ctx, a) => t('On the way · {m} m', { m: Math.round(Math.max(0, ctx.me.flight.position.distanceTo(a.points[0]) - ARRIVE_REACH) * 0.05) }),
    },
    lead,
    ...asides,
  );

/**
 * A part just fitted, tried at once at a job's start (its shakedown): Pim's `lead` while it goes on,
 * Nicole's `line` with the part's keys shown large; done once the Host used it (`used`), with
 * SHAKEDOWN_RATINGS for the job (see SchoolContext.shakedown), or after SHAKEDOWN_SECONDS without:
 * it never fails. Only a part that brings a key of its own gets one (the dodge, the torpedo, the
 * overdrive; the hook's is the job after it, the cutter's and the laser's the fight they are fitted
 * for); what only flies or bears better (a bell, a radiator, plating) Pim names in the job's flight.
 */
const SHAKEDOWN_SECONDS = 20;
function shakedown(spec: { line: string; lead: string; arena: ArenaId; keys: Drill['keys']; enter?: Drill['enter']; used(ctx: SchoolContext, a: Attempt): boolean; waypoint?: Drill['waypoint']; mark: string }, ...asides: (string | Aside)[]): Drill {
  return job(
    {
      line: spec.line,
      keys: spec.keys,
      arena: spec.arena,
      autopilot: true,
      bigKeys: () => true,
      enter: spec.enter,
      done(ctx, a) {
        if (!a.told && spec.used(ctx, a)) {
          a.told = true;
          ctx.shakedown();
        }
        return a.told || a.seconds > SHAKEDOWN_SECONDS;
      },
      waypoint: spec.waypoint,
      mark: (_, a) => t('{part} · {seconds} s', { part: t(spec.mark), seconds: Math.max(0, Math.ceil(SHAKEDOWN_SECONDS - a.seconds)) }),
    },
    spec.lead,
    ...asides,
  );
}

/** The dodge, tried once (Pim's thruster parts off the Peak Run's prize table). */
const dodgeShakedown = shakedown({
  line: CAMPAIGN.dodge,
  lead: PIM.thrusters,
  arena: 'rheasilvia',
  keys: ['dodge'],
  enter: (ctx, a) => (a.count = ctx.dodges),
  used: (ctx, a) => ctx.dodges > a.count,
  mark: msg('Dodge'),
});

/** The first torpedo, fired at a drone 600 m ahead (the tube off Io's miners, with the bell's tuning). */
const torpedoShakedown = shakedown(
  {
    line: CAMPAIGN.torpedo,
    lead: PIM.tube,
    arena: 'io',
    keys: ['turn', 'torpedo'],
    enter(ctx, a) {
      ctx.spawnDrone(clear(ctx, ahead(ctx, 0, 0, -12000), 2000), new THREE.Vector3());
      a.count = ctx.me.torpedoes;
    },
    used: (ctx, a) => ctx.me.torpedoes < a.count,
    waypoint: (ctx) => (ctx.drone?.alive ? ctx.drone.flight.position : null),
    mark: msg('Torpedo'),
  },
  PIM.driveOne,
);

/** The overdrive, fired once into open space (the Loose's hack, fitted at their hideout). */
const OVERDRIVE_ROOM = 30000;
const overdriveShakedown = shakedown(
  {
    line: CAMPAIGN.overdrive,
    lead: SPARE.hideout,
    arena: 'miranda',
    keys: ['overdrive'],
    enter(ctx, a) {
      ctx.readyOverdrive();
      faceOpenSpace(ctx, OVERDRIVE_ROOM);
      a.litAt = ctx.me.overdriveReadyAt;
    },
    used: (ctx, a) => ctx.me.overdriveReadyAt !== a.litAt,
    mark: msg('Overdrive'),
  },
  SPARE.overdrive,
  PIM.overdrive,
);

/**
 * The clone climbs out of the cockpit into a scene in person (see campaign/scenes): the hull held
 * in its clamps, the canopy open, the clone up in the room CLIMB_SECONDS later, looking around.
 */
const CLIMB_SECONDS = 4;
const climbOut = (scene: SceneName, line: string, arena: ArenaId = 'boneyard'): Drill => ({
  line,
  keys: ['turn'],
  arena,
  silent: true,
  sceneAfter: scene,
  enter(ctx) {
    stop(ctx);
    ctx.stage(scene);
  },
  done: (_, a) => a.seconds > CLIMB_SECONDS,
});

/** A line Nicole says about what the clone just felt in a scene in person, the touch jolting through the link as it begins. */
const felt = (line: string): Drill => ({ ...said(line), enter: (ctx) => ctx.feel() });

/** A line said in the room of a scene in person at a place of the campaign. */
const inRoom = (line: string, arena: ArenaId): Drill => said(line, arena);

/** A talk in person (see campaign/talks), in the scene the clone stands in or in `scene`, which it steps into first: it stays until they are done talking. */
const talking = (who: VisitId, line: string, arena: ArenaId, scene?: SceneName): Drill => ({
  line,
  // the answers are pressed on the screen: no keys to show
  keys: [],
  arena,
  silent: true,
  ...(scene && { sceneAfter: scene }),
  enter: (ctx) => {
    if (scene) ctx.stage(scene);
    ctx.talk(who);
  },
  done: (ctx) => ctx.talkOver,
  leave: (ctx) => ctx.talk(null),
});

/** Somebody's word the Host may answer three ways (see campaign/retorts), in the cockpit or in the room he stands in: `line` opens it; passed over on a job flown again. */
const retort = (who: keyof typeof RETORTS, line: string, arena: ArenaId = 'boneyard'): Drill => ({ ...talking(who, line, arena), talk: true });

/**
 * The campaign's first minute (docs/campaign/STORY.md, "The opening"): the Host awake on couch 14
 * in Rask's cellar, its own eyes opening on him and Pim, a few words, and the lever that throws it
 * into the hull in rack 7731, the picture white for THROWN_SECONDS.
 */
const awake: Drill = { ...talking('cellar', msg('Couch 14, in the cellar under the depot.'), 'boneyard', 'cellar'), scene: 'cellar' };
const THROWN_SECONDS = 1.1;
const thrown: Drill = {
  line: msg('The link takes hold.'),
  keys: [],
  arena: 'boneyard',
  silent: true,
  sceneAfter: null,
  enter(ctx) {
    ctx.linkLost(THROWN_SECONDS, true);
    ctx.stage(null);
    stop(ctx);
  },
  done: (_, a) => a.seconds > THROWN_SECONDS,
};

/** The clone climbs back into the cockpit, the hull still held: the scene is over, and `line` said. */
const climbIn = (line: string, arena: ArenaId): Drill => ({ ...said(line, arena), sceneAfter: null, enter: (ctx) => {
    ctx.stage(null);
    stop(ctx);
  } });

/** Pim welds the thrusters while she talks (see hullOf): free, she says, and Rask need not know. */
const fitPatch = (campaign: Campaign) => {
  if (!campaign.parts.includes('patch')) campaign.parts.push('patch');
};

/** Where every mission after the first begins: docked on bay 3's pad, the nose out of the bay. */
export const ON_PAD = { at: [PAD.x, PAD.y + 400, PAD.z] as const, toward: [BAY_MOUTH - 20000, PAD.y + 400, PAD.z] as const };

/**
 * Claim Survey (2.1): five claims filed, each marked by its buoy (see world/mining), flown past
 * in the order they were filed, within SURVEY_REACH (units, 100 m) of each, before the survey
 * window shuts (SURVEY_WINDOW seconds). The mark stands SURVEY_CLEAR (units, 75 m) out from the
 * buoy, away from its rock: a Host who flies straight at it flies past the claim, never into it.
 */
const SURVEY_CLAIMS = 5;
const SURVEY_REACH = 2000;
const SURVEY_CLEAR = 1500;
const SURVEY_WINDOW = 480;

const claimSurvey: Drill = {
  line: CAMPAIGN.claimSurvey,
  keys: ['turn', 'drive', 'brake'],
  arena: 'rheasilvia',
  autopilot: false,
  enter(ctx, a, markers) {
    a.points = ctx.claims().slice(0, SURVEY_CLAIMS).map(({ buoy, rock }) => {
      const center = ctx.field.asteroids.get(rock)?.object.position;
      return center ? buoy.addScaledVector(heading.subVectors(buoy, center).normalize(), SURVEY_CLEAR) : buoy;
    });
    // the claims a lost clone logged stay logged (see keep); the last, logged by a clone that died right after, is flown again
    a.next = Math.min(a.kept[0] ?? 0, a.points.length - 1);
    surveyMarkers(a, markers);
  },
  keep: (_, a) => [a.next],
  done(ctx, a, markers) {
    if (ctx.me.flight.position.distanceTo(a.points[a.next]) >= SURVEY_REACH) return false;
    a.next++;
    surveyMarkers(a, markers);
    return a.next >= a.points.length;
  },
  fail: (_, a) => (a.seconds > SURVEY_WINDOW ? CAMPAIGN.claimSurveyLate : null),
  waypoint: (_, a) => a.points[a.next] ?? null,
  mark: (_, a) => t('Claim {n}/{total} · {seconds} s left', { n: a.next + 1, total: a.points.length, seconds: Math.max(0, Math.ceil(SURVEY_WINDOW - a.seconds)) }),
};

/** The next claim's buoy in its sphere; the others wait their turn. */
function surveyMarkers(a: Attempt, markers: Markers, reach = SURVEY_REACH) {
  markers.clear();
  const next = a.points[a.next];
  if (next) markers.zone(next, reach);
}

/**
 * Cut and Haul (2.2): the claim beside a working rig (the claim without a rig nearest to one
 * with a rig, see world/mining) cracked with HAUL_CHARGES mining charges (see game/charges), and
 * HAUL_ORE glints (HAUL_GLINTS a break) of its ore flown
 * through (its pieces shed them as First Cut's rocks do, see glintsOf), wherever its pieces
 * drift once it breaks. Every beam that strikes a rig or a buoy takes RIG_FINE coins off the pay;
 * it cannot fail.
 */
const HAUL_ORE = 40;
/**
 * A claim's rock is rich: each break of it sheds HAUL_GLINTS glints, so the rock and its first
 * pieces hold the haul, its smallest pieces crumbling to dust 90 s after they broke off (see
 * world/asteroids CRUMBLE_AFTER) whether a charge reached them or not.
 */
const HAUL_GLINTS = 11;
const HAUL_CHARGES = 24;
const ORE_PAY = 35;
const RIG_FINE = 50;
/** The claim's rock the haul cuts in the running attempt: it and its pieces (see ofClaim). */
let hauled = '';
/** Whether a piece is the claim's rock or one of the pieces it broke into (see world/fracture: a piece's id is its parent's and a dot more). */
const ofClaim = (id: string) => id === hauled || id.startsWith(`${hauled}.`);

/** The claim the haul cuts: the one without a rig nearest to a claim with one. */
function haulClaim(ctx: SchoolContext): Asteroid | null {
  const claims = ctx.claims();
  let best: Asteroid | null = null;
  let nearest = Infinity;
  for (const claim of claims) {
    if (claim.rig) continue;
    const rock = ctx.field.asteroids.get(claim.rock);
    if (!rock) continue;
    for (const rigged of claims) {
      const rig = rigged.rig ? ctx.field.asteroids.get(rigged.rock) : undefined;
      const distance = rig ? rig.object.position.distanceTo(rock.object.position) : Infinity;
      if (distance < nearest) {
        nearest = distance;
        best = rock;
      }
    }
  }
  return best;
}

const cutAndHaul: Drill = {
  line: CAMPAIGN.cutAndHaul,
  keys: ['turn', 'drive', 'charge'],
  arena: 'rheasilvia',
  autopilot: false,
  enter(ctx, a) {
    ctx.mining(HAUL_CHARGES);
    // a.count: rocks broken before the attempt, a.jinks: breaks whose glints are out, a.next: ore taken
    // the claim cut before is kept while its rock or a piece of it is out there: a new attempt
    // hauls on from it, never from a claim the Host has not touched
    let claim: Asteroid | null = null;
    if (hauled) for (const piece of ctx.field.asteroids.values()) if (ofClaim(piece.id)) claim ??= piece;
    if (!claim) {
      claim = haulClaim(ctx);
      hauled = claim?.id ?? '';
    }
    // where the claim's rock (or its first piece) stood as the attempt began, for the marker
    a.site.copy(claim?.object.position ?? ctx.me.flight.position);
    a.count = ctx.rocksBroken;
    a.jinks = 0;
    // the ore a lost clone hauled stays hauled (see keep), all but the last piece: a drill done from its first step never ends (see Attempt.armed)
    a.next = Math.min(a.kept[0] ?? 0, HAUL_ORE - 1);
    a.points = [];
    // and so do the beams on the rig, its fine with them
    a.rigBeams = ctx.rigBeams - (a.kept[1] ?? 0);
    a.litAt = NaN;
    ctx.me.heat = 0;
    ctx.me.overheated = false;
  },
  keep: (ctx, a) => [a.next, ctx.rigBeams - a.rigBeams],
  done(ctx, a, markers) {
    // the claim's pieces shed their glints; a rock broken elsewhere sheds none for this job
    while (a.jinks < ctx.rocksBroken - a.count) {
      a.jinks++;
      if (hauled && ofClaim(ctx.brokenId)) glintsOf(a, markers, ctx, a.jinks, HAUL_GLINTS);
    }
    takeGlint(ctx, a, markers);
    // out of charges with too few glints out there for the haul: a crate more
    crateWhenOut(ctx, a, a.next + a.points.length < HAUL_ORE, HAUL_CHARGES);
    ctx.fine((ctx.rigBeams - a.rigBeams) * RIG_FINE);
    return a.next >= HAUL_ORE;
  },
  waypoint(ctx, a) {
    // the nearest glint, else the nearest piece of the claim
    return a.points.length ? nearestOf(ctx, a.points) : nearestRock(ctx, ofClaim);
  },
  mark: (ctx, a) => t('Ore {ore}/{needed} · rig hits {hits} · charges {left}', { ore: a.next, needed: HAUL_ORE, hits: ctx.rigBeams - a.rigBeams, left: ctx.chargesLeft }),
};

/**
 * Raiders who come in turns, `wave` at a time (or as many as it says for the turn after `before` came), `total` of them: the next turn once the last is
 * down, sent by `send` (how many, and how many came before them), which spawns them (see
 * SchoolContext.spawnJumpers, which counts each turn's downs and hits afresh). A Host of middling
 * skill wins a fight of one against one mostly and of one against two seldom (see
 * src/test/jobsuite), so a story's band of foes comes at it a few at a time. The attempt keeps
 * the count: a.count raiders sent, a.next of them down in the turns before this one, a.jinks
 * the hits of those turns on what they shot at; enter clears them (see turnsStart).
 */
function inTurns(ctx: SchoolContext, a: Attempt, total: number, wave: number | ((before: number) => number), send: (count: number, before: number) => void) {
  const flying = a.count - a.next;
  if (a.count >= total || (a.count > 0 && ctx.jumpersDown < flying)) return;
  a.next += flying;
  a.jinks += ctx.rigWear;
  const count = Math.min(typeof wave === 'number' ? wave : wave(a.count), total - a.count);
  send(count, a.count);
  a.count += count;
}

/** A fight in turns begins: none sent, none down, no hits (see inTurns). */
function turnsStart(ctx: SchoolContext, a: Attempt) {
  ctx.removeJumpers();
  a.count = 0;
  a.next = 0;
  a.jinks = 0;
}
/** The raiders of a fight in turns shot down so far, and their hits on what they shot at (see inTurns). */
const turnsDown = (ctx: SchoolContext, a: Attempt) => a.next + ctx.jumpersDown;
const turnsWear = (ctx: SchoolContext, a: Attempt) => a.jinks + ctx.rigWear;
/**
 * A drill that keeps its progress over a clone's death (see Drill.keep) is done no sooner than
 * this many seconds in: a clone lost the moment the last raider went down hands on a drill
 * already done, and an attempt after a death counts only once it was not (see Attempt.armed).
 */
const TAKEN_UP = 1;

/**
 * Saw Brothers (2.3): JUMPERS claim-jumpers of JUMPER_SKILL saw at the rig nearest the place's
 * middle, one brother at a time while the others watch, the next taking the saw once the one
 * at it is down (see inTurns, and DrillActors.jumpers: he holds off it and fires at it until a ship
 * comes near, then fights); JUMPERS_DOWN of them shot down wins, and the third runs; the rig
 * falls at RIG_FALLS hits of theirs, and the attempt starts over. They fly what claim-jumpers
 * have, a mining cutter as the Host's and no torpedoes (see SchoolContext.cutterGear). Measured
 * against a Host of middling skill (see src/test/jobsuite), with the cutter: all three at once
 * sawed the rig off (30 hits) before it got there and won none of 2 seeds; in turns, the rig
 * falling at 60, 3 of 5; at 90, 4 of 5. With a shot heard on the sensors (see Ship.silent), the
 * brothers of 0.15 with full lasers and torpedoes won none of 3; with the cutter and no tubes 3
 * of 3, and against a casual Host (src/test/jobsuite, CASUAL) 1 of 4, at 0.1 and the rig falling
 * at 120 3 of 4, at 0.05 3 of 3. A brother shot down stays down when the clone dies (see
 * Drill.keep): the fight begun anew each time, a casual Host won 5 of 19 attempts.
 */
const JUMPERS = 3;
const JUMPER_SKILL = 0.05;
const JUMPERS_DOWN = 2;
const RIG_FALLS = 120;
const SAW_NAMES = ['Saw', 'Saw', 'Saw'];
/** The music turns to the fight once the pilot is this near the rig (units, 1.2 km): the brothers hold 400 m off it and heed a ship within 800 m of them. */
const SAW_FIGHT = 24000;

/** The claim whose rig the Saw Brothers saw at: of those with a rig, the one nearest the place's middle. */
function sawnClaim(ctx: SchoolContext): Claim | null {
  let best: Claim | null = null;
  for (const claim of ctx.claims()) if (claim.rig && (!best || claim.rig.length() < best.rig!.length())) best = claim;
  return best;
}

const sawBrothers: Drill = {
  line: CAMPAIGN.sawBrothers,
  keys: ['turn', 'drive', 'fire'],
  arena: 'rheasilvia',
  // the claim's calm while the brothers saw; the music turns the moment the fight does
  turn: (ctx, a) => (turnsDown(ctx, a) > 0 || ctx.me.flight.position.distanceTo(a.site) < SAW_FIGHT ? 'fight' : undefined),
  autopilot: false,
  enter(ctx, a) {
    turnsStart(ctx, a);
    // a brother shot down stays down for the next clone
    a.count = a.next = a.kept[0] ?? 0;
    a.site.copy(sawnClaim(ctx)?.rig ?? ctx.me.flight.position);
    ctx.me.heat = 0;
    ctx.me.overheated = false;
  },
  done(ctx, a) {
    inTurns(ctx, a, JUMPERS, 1, (count, before) => {
      const claim = sawnClaim(ctx);
      if (!claim?.rig) return;
      ctx.spawnJumpers(claim.rock, claim.rig, count, JUMPER_SKILL, SAW_NAMES.slice(before));
      ctx.cutterGear();
    });
    return a.seconds >= TAKEN_UP && turnsDown(ctx, a) >= JUMPERS_DOWN;
  },
  keep: (ctx, a) => [turnsDown(ctx, a)],
  fail: (ctx, a) => (turnsWear(ctx, a) >= RIG_FALLS ? CAMPAIGN.sawBrothersFell : null),
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: (_, a) => a.site,
  mark: (ctx, a) => t('Down {n}/{needed} · rig {wear}/{falls}', { n: turnsDown(ctx, a), needed: JUMPERS_DOWN, wear: turnsWear(ctx, a), falls: RIG_FALLS }),
};

/**
 * The Peak Run (2.4): the Rockborn kids' race through PEAK_RINGS sections of an old ore line's
 * pipe (see Markers.pipe), hung on an ellipse round the claims (PEAK_REACH and PEAK_DEPTH its half
 * axes), PEAK_OVER above the flank, PEAK_LAPS laps against PEAK_RIVALS rivals of PEAK_SKILL (see
 * DrillActors.racers); a pipe counts flown through its bore, either way. In the first PEAK_PODIUM it wins;
 * later, the attempt starts over. The kids fly their claims' cutters and no torpedoes (see
 * RaceSpec.cutters) and never finish a clone: slower than the Host, they have its drive before
 * them all race long, and shooting to kill they beat a casual Host (see src/test/jobsuite, CASUAL)
 * on 5 of 10 seeds, less skilled ones on all ten; sparing it, both Hosts win all ten.
 */
export const PEAK_RINGS = 6;
const PEAK_REACH = 32000;
const PEAK_DEPTH = 24000;
const PEAK_OVER = 6000;
export const PEAK_LAPS = 2;
const PEAK_RIVALS = 3;
const PEAK_SKILL = 0.2;
const PEAK_PODIUM = 3;
const peak = groundLoop(PEAK_RINGS, [0, 0], PEAK_REACH, PEAK_DEPTH, PEAK_OVER, (x) => VESTA_GROUND + RISE * x);
export const PEAK_COURSE = peak.course;
/** Where the racers line up: on the ellipse a stretch before the first pipe, coming at its bore along the loop (a pipe is flown through along its axis, never from the side). */
export const PEAK_START = peak.start;

/**
 * A race of a mission against rivals (see DrillActors.racers): `laps` laps through `marks` (each facing
 * along the loop, from the mark before it to the mark after it), pipes of PIPE_BORE standing on
 * `ground` (a height by x), rings of the Games of RING_RADIUS, or with `buoys` a pair of beacon
 * buoys a mark (the opening between them as wide as a ring's, BUOY_GATE of RING_RADIUS off its
 * middle on either side, level); home among the first `podium` wins, later the race is flown
 * again (`lost` said).
 */
const BUOY_GATE = 0.9;
const buoyAcross = new THREE.Vector3();
interface RaceSpec {
  line: string;
  lost: string;
  arena: ArenaId;
  marks: readonly THREE.Vector3[];
  laps: number;
  pipes: { ground: (x: number) => number } | null;
  buoys?: boolean;
  rivals: { names: readonly string[]; skills: readonly number[] };
  /** The rivals fly the Rockborn's claim cutters and no torpedoes, and never finish a clone (see SchoolContext.cutterGear, spareClones). */
  cutters?: boolean;
  podium: number;
  /** What a mark is called under the waypoint, with the lap: a text marked with msg(). */
  mark: string;
}

function race(spec: RaceSpec): Drill {
  const count = spec.marks.length;
  const bore = spec.pipes ? PIPE_BORE : RING_RADIUS;
  return {
    line: spec.line,
    keys: ['turn', 'drive', 'brake'],
    arena: spec.arena,
    // a race against rivals
    music: 'fight',
    autopilot: true,
    enter(ctx, a, markers) {
      stop(ctx);
      a.points = spec.marks.map((mark) => clear(ctx, mark.clone(), bore * 2));
      a.normals = a.points.map((_, i) => a.points[(i + 1) % count].clone().sub(a.points[(i + count - 1) % count]).normalize());
      a.points.forEach((mark, i) => {
        if (spec.pipes) markers.pipe(mark, a.normals[i], spec.pipes.ground(mark.x));
        else if (spec.buoys) {
          buoyAcross.set(-a.normals[i].z, 0, a.normals[i].x).normalize().multiplyScalar(RING_RADIUS * BUOY_GATE);
          markers.buoy(mark.clone().add(buoyAcross));
          markers.buoy(mark.clone().sub(buoyAcross));
        } else markers.ring(mark, a.normals[i]);
      });
      a.pipes = !!spec.pipes;
      a.buoys = !!spec.buoys;
      a.loop = true;
      a.next = 0;
      a.side = NaN;
      a.warned = false;
      const skills = spec.rivals.skills.map((skill) => skill);
      ctx.spawnRacers(a.points, a.normals, bore, spec.laps, skills.length, skills[0], ctx.me.flight.position, spec.rivals.names, skills);
      if (spec.cutters) {
        ctx.cutterGear();
        ctx.spareClones();
      }
    },
    done(ctx, a) {
      const k = a.next % count;
      const offset = a.site.subVectors(ctx.me.flight.position, a.points[k]);
      const side = offset.dot(a.normals[k]);
      const crossed = Number.isFinite(a.side) && a.side < 0 !== side < 0;
      a.side = side;
      if (!crossed || offset.addScaledVector(a.normals[k], -side).length() >= bore) return false;
      a.next++;
      a.side = NaN;
      if (a.next < count * spec.laps) return false;
      // home: among the first, or the race is lost
      a.warned = ctx.racersFinished >= spec.podium;
      return !a.warned;
    },
    fail: (_, a) => (a.warned ? spec.lost : null),
    leave: (ctx) => ctx.removeRacers(),
    waypoint: (_, a) => a.points[a.next % count] ?? null,
    mark: (_, a) => t(spec.mark, { lap: Math.min(spec.laps, Math.floor(a.next / count) + 1), laps: spec.laps, n: (a.next % count) + 1, total: count }),
  };
}

const peakRun = race({
  line: CAMPAIGN.peakRun,
  lost: CAMPAIGN.peakRunLost,
  arena: 'rheasilvia',
  marks: PEAK_COURSE,
  laps: PEAK_LAPS,
  pipes: { ground: (x) => VESTA_GROUND + RISE * x },
  rivals: { names: ['Nix', 'Bean', 'Spark'], skills: Array.from({ length: PEAK_RIVALS }, () => PEAK_SKILL) },
  cutters: true,
  podium: PEAK_PODIUM,
  mark: msg('Lap {lap}/{laps} · pipe {n}/{total}'),
});

/**
 * The Stickney Grand (4.1): GRAND_RINGS rings of the Games on an ellipse (GRAND_REACH by
 * GRAND_DEPTH, about GRAND_MIDDLE) that dives from over Stickney's rim down into the crater and
 * out again, each GRAND_OVER over Phobos's ground beneath it; GRAND_LAPS laps against Perihelion
 * (who has never died) and four others; home among the first GRAND_PODIUM goes to Lanes Watch.
 * Perihelion hunts the Host's clone: at 0.65 a middling Host lost 4.4 clones a job and finished 9
 * of 14, at 0.5 3.6 and 12, at 0.4 1.4 and all 14 (a casual one 3.7, 2.1 and 1.5).
 */
export const GRAND_RINGS = 8;
const GRAND_REACH = 44000;
const GRAND_DEPTH = 32000;
const GRAND_MIDDLE = -12000;
const GRAND_OVER = 6000;
export const GRAND_LAPS = 3;
const GRAND_PODIUM = 3;
/**
 * A race's loop of `rings` rings over a moon's ground: an ellipse `reach` by `depth` about (x, z) of
 * `middle`, each ring `over` the ground (`height`) beneath it; where the racers line up, on the
 * ellipse half a radian before the first ring, facing it; and where a clone flies in to the start
 * from (`approach`), APPROACH_ARC further back along the ellipse at the same height over the ground,
 * facing the start.
 */
function groundLoop(rings: number, middle: readonly [number, number], reach: number, depth: number, over: number, height: (x: number, z: number) => number) {
  const at = (angle: number) => {
    const x = middle[0] + cos(angle) * reach;
    const z = middle[1] + sin(angle) * depth;
    return point(x, height(x, z) + over, z);
  };
  const course = Array.from({ length: rings }, (_, k) => at((k / rings) * Math.PI * 2));
  const grid = at(-0.5);
  return { course, start: { at: grid.toArray() as [number, number, number], toward: course[0].toArray() as [number, number, number] }, approach: { at: at(-0.5 - APPROACH_ARC).toArray() as [number, number, number], toward: grid.toArray() as [number, number, number] } };
}
const grand = groundLoop(GRAND_RINGS, [GRAND_MIDDLE, 0], GRAND_REACH, GRAND_DEPTH, GRAND_OVER, phobosHeight);
export const GRAND_COURSE = grand.course;
/** Where the racers line up: on the ellipse a stretch before the first ring, facing it; and where the Host's clone is printed, to fly in to it over Hedda's words. */
export const GRAND_START = grand.start;
export const GRAND_APPROACH = grand.approach;
const GRAND_GRID = point(...GRAND_START.at);

const stickneyGrand = race({
  line: CAMPAIGN.stickneyGrand,
  lost: CAMPAIGN.stickneyGrandLost,
  arena: 'phobos',
  marks: GRAND_COURSE,
  laps: GRAND_LAPS,
  pipes: null,
  rivals: { names: ['Perihelion', 'Vasquez', 'Kade', 'Moth', 'Dray'], skills: [0.4, 0.35, 0.35, 0.3, 0.3] },
  podium: GRAND_PODIUM,
  mark: msg('Lap {lap}/{laps} · ring {n}/{total}'),
});

/**
 * The Flux Tube Race (7.1): the sulfur miners' race, FLUX_RINGS rings on an ellipse over Io's
 * plain (FLUX_REACH by FLUX_DEPTH about FLUX_MIDDLE), each FLUX_OVER over the ground beneath it,
 * one side of it running past the flux tube: the nearer, the more the link crackles (see
 * fluxStatic). FLUX_LAPS laps against Perihelion and four of the miners; home among the first
 * FLUX_PODIUM. Perihelion hunts the Host's clone all race, his laser and torpedoes its only
 * killer: at 0.55 a middling Host lost 6.5 clones a race and finished 5 of 14, at 0.45 4.5 and 10,
 * at 0.35 1.3 and all 14 (a casual one 4.0, 2.8 and 1.0).
 */
export const FLUX_RINGS = 8;
const FLUX_REACH = 22000;
const FLUX_DEPTH = 16000;
const FLUX_MIDDLE = [-20000, 6000] as const;
const FLUX_OVER = 6000;
export const FLUX_LAPS = 2;
const FLUX_PODIUM = 2;
const flux = groundLoop(FLUX_RINGS, FLUX_MIDDLE, FLUX_REACH, FLUX_DEPTH, FLUX_OVER, ioHeight);
export const FLUX_COURSE = flux.course;
export const FLUX_START = flux.start;

const fluxRace = race({
  line: CAMPAIGN.fluxTubeRace,
  lost: CAMPAIGN.fluxTubeRaceLost,
  arena: 'io',
  marks: FLUX_COURSE,
  laps: FLUX_LAPS,
  pipes: null,
  // the sulfur miners' own race: their beacon buoys, not the Ministry's rings
  buoys: true,
  rivals: { names: ['Perihelion', 'Brimstone', 'Cinder', 'Kade', 'Moth'], skills: [0.35, 0.35, 0.35, 0.3, 0.3] },
  podium: FLUX_PODIUM,
  mark: msg('Lap {lap}/{laps} · beacons {n}/{total}'),
});
/** The race, the link crackling by the tube (see fluxStatic). */
const fluxTubeRace: Drill = {
  ...fluxRace,
  done(ctx, a, markers) {
    ctx.linkStatic(fluxStatic(ctx.me.flight.position));
    return fluxRace.done(ctx, a, markers);
  },
};

/**
 * The Colateral Cola Circuit over Kraken Mare (chapter 9): HEAT_RINGS Ministry coils on an ellipse
 * (HEAT_REACH by HEAT_DEPTH) whose one side runs HEAT_HIGH over Titan's haze deck and whose
 * other dips HEAT_LOW into it, where the air brakes and hides (see world/air). The Qualifying
 * Heat (9.1): HEAT_LAPS laps against Perihelion and four of the Circuit, home among the first
 * HEAT_PODIUM. The Circuit Final (9.4) is a round of its own: a race down the Throat of Kraken
 * Mare (world/throat) against the same field, home first (see Mission.trial).
 */
export const HEAT_RINGS = 8;
const HEAT_REACH = 44000;
const HEAT_DEPTH = 32000;
const HEAT_HIGH = 3000;
const HEAT_LOW = -6000;
export const HEAT_LAPS = 3;
const heatHeight = (x: number) => HEAT_LOW + ((HEAT_HIGH - HEAT_LOW) * (x / HEAT_REACH + 1)) / 2;
const heat = groundLoop(HEAT_RINGS, [0, 0], HEAT_REACH, HEAT_DEPTH, 0, heatHeight);
export const HEAT_COURSE = heat.course;
export const HEAT_START = heat.start;
/**
 * The Circuit's field: Perihelion holding back on the sponsor's own Circuit, and four of its
 * racers. A middling Host with both fins (Sponsor Night) won 1 of 4 seeds of the Qualifying Heat
 * against 0.65 and 0.35 to 0.45, its clones shot down in the haze. A casual Host over 19 to 25
 * flights: Perihelion of 0.45 and the four of 0.25 to 0.35 won 72 % and took 3.7 clones a flight,
 * at these skills 95 % and 1.3.
 */
const CIRCUIT_RIVALS = { names: ['Perihelion', 'Vasquez', 'Fizz', 'Kade', 'Vega'], skills: [0.3, 0.3, 0.25, 0.25, 0.2] };
/**
 * The Final's field, the same racers flying harder and Perihelion racing for the win. A round's bot flies at its skill's
 * pace (see raceSpeedOf in ship/bots): the four at 172 to 188 m/s, Perihelion at
 * 202 m/s. A simulated Host alone on the track takes 110 to 131 s in free
 * drift by its hands, 77 to 79 s with the autopilot.
 */
const FINAL_RIVALS = { names: CIRCUIT_RIVALS.names, skills: [0.78, 0.6, 0.5, 0.45, 0.4] };

const qualifyingHeat = race({
  line: CAMPAIGN.qualifyingHeat,
  lost: CAMPAIGN.qualifyingHeatLost,
  arena: 'titan',
  marks: HEAT_COURSE,
  laps: HEAT_LAPS,
  pipes: null,
  rivals: CIRCUIT_RIVALS,
  podium: 3,
  mark: msg('Lap {lap}/{laps} · ring {n}/{total}'),
});

/**
 * The Pit Fight (9.2): the Host and five of the Circuit in the haze PIT_DEPTH under the deck, every
 * ship for itself (see SchoolContext.brawl), for PIT_SECONDS; the Host's kills placed among
 * theirs, among the first PIT_PODIUM wins (a tie counts for the rival); the clock run out
 * placed lower starts it over.
 */
const PIT_SECONDS = 180;
const PIT_PODIUM = 3;
const PIT_FIELD = point(0, -12000, 0);
const PIT_NAMES = ['Brix', 'Volta', 'Mako', 'Sable', 'Rook'];
const PIT_SKILL = 0.75;
/** The Host's place in the Pit Fight by kills: one more than the rivals with at least as many. */
const pitPlace = (ctx: SchoolContext) => 1 + ctx.jumperKills.filter((kills) => kills >= ctx.me.kills).length;

const pitFight: Drill = {
  line: CAMPAIGN.pitFight,
  keys: ['turn', 'drive', 'fire'],
  arena: 'titan',
  autopilot: false,
  music: 'fight',
  enter(ctx) {
    ctx.spawnJumpers(null, PIT_FIELD, PIT_NAMES.length, PIT_SKILL, PIT_NAMES, 12000, true);
    ctx.brawl();
    ctx.me.kills = 0;
    ctx.me.heat = 0;
    ctx.me.overheated = false;
  },
  done: (ctx, a) => a.seconds >= PIT_SECONDS && pitPlace(ctx) <= PIT_PODIUM,
  fail: (ctx, a) => (a.seconds >= PIT_SECONDS && pitPlace(ctx) > PIT_PODIUM ? CAMPAIGN.pitFightLost : null),
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: () => PIT_FIELD,
  mark: (ctx, a) => t('Place {place} · {seconds} s left', { place: pitPlace(ctx), seconds: Math.max(0, Math.ceil(PIT_SECONDS - a.seconds)) }),
};

/**
 * The Haze Duel (9.3): Perihelion alone (PERIHELION_SKILL: a sharp shot with quick reflexes,
 * his clone never dead yet, with a bot's gear of the Games), DUEL_FIELD under Titan's deck, where the eye
 * sees some 600 m and the radar twice that; once his hull is down to
 * PERIHELION_BREAK (of 100) he breaks off, as he always does before his clone can die, and the
 * duel is won.
 */
const PERIHELION_SKILL: Skills = { aim: 0.8, reflexes: 0.9, daring: 0.6 };
const PERIHELION_BREAK = 12;
const DUEL_FIELD = point(0, -25000, 0);
const DUEL_GONE = point(-60000, -10000, -20000);

/**
 * A duel with one rival who never lets a clone die (the Haze Duel's Perihelion, Spare): `name` of
 * `skill` at `field`, fighting every ship he sees; once his hull is down to `breakAt` (of 100) he
 * flies off to `gone` with any `escorts` (a few of the Navy beside him), says his `taunts` over
 * the comm, Nicole says `breaks`, and the duel is won a few seconds later; `armed` he carries a
 * bot's gear of the Games.
 */
function duel(spec: { line: string; arena: ArenaId; name: string; skill: Skill | ((ctx: SchoolContext) => Skill); field: THREE.Vector3; breakAt: number; gone: THREE.Vector3; breaks: string; taunts?: readonly string[]; mark: string | ((ctx: SchoolContext) => string); armed?: boolean; escorts?: { names: readonly string[]; skill: number } }): Drill {
  const names = [spec.name, ...(spec.escorts?.names ?? [])];
  return {
    line: spec.line,
    keys: ['turn', 'drive', 'fire'],
    arena: spec.arena,
    autopilot: false,
    music: 'fight',
    enter(ctx) {
      const leader = typeof spec.skill === 'function' ? spec.skill(ctx) : spec.skill;
      const skills = names.slice(0, names.length).map((_, i) => i ? spec.escorts!.skill : leader);
      ctx.spawnJumpers(null, spec.field, skills.length, skills, names, 8000, true);
      if (spec.armed) ctx.armLeader();
      ctx.me.heat = 0;
      ctx.me.overheated = false;
    },
    done(ctx, a) {
      if (!Number.isNaN(a.doneAt)) return a.seconds >= a.doneAt;
      if (ctx.leaderDown || ctx.leaderHull <= spec.breakAt) {
        ctx.standDown(spec.gone);
        ctx.say([...(spec.taunts ?? []), spec.breaks]);
        a.doneAt = a.seconds + 4;
      }
      return false;
    },
    leave: (ctx) => ctx.removeJumpers(),
    waypoint: () => null,
    mark: (ctx) => (typeof spec.mark === 'string' ? t(spec.mark, { hull: Math.round(ctx.leaderHull) }) : spec.mark(ctx)),
  };
}

const hazeDuel = duel({ line: CAMPAIGN.hazeDuel, arena: 'titan', name: 'Perihelion', skill: PERIHELION_SKILL, field: DUEL_FIELD, breakAt: PERIHELION_BREAK, gone: DUEL_GONE, breaks: CAMPAIGN.hazeDuelBreaks, taunts: [PERIHELION.cola], armed: true, mark: msg('Perihelion · hull {hull} %') });

/** Methane Echo (9.5): the seventh echo, low over Kraken Mare, ECHO_SEVEN_OVER over the sea, where the haze hides it from the eye and not from the radar. */
const ECHO_SEVEN_OVER = 1600;
export const ECHO_SEVEN = point(25000, SEA_LEVEL + ECHO_SEVEN_OVER, -20000);

/** The second tube, from the Circuit's pits, on for the Plume Yacht (10.1): two torpedoes a clone (see hullOf), at SECOND_TUBE_PRICE. */
const fitSecondTube = (campaign: Campaign) => {
  if (campaign.parts.includes('secondTube')) return;
  campaign.parts.push('secondTube');
  buy(campaign, SECOND_TUBE_PRICE);
};
/** Thrusters I, the Circuit's nozzles, on for the Plume Yacht (10.1): the thrusters a step past stock (see hullOf), at THRUSTERS_ONE_PRICE. */
const fitThrustersOne = (campaign: Campaign) => {
  if (campaign.parts.includes('thrustersOne')) return;
  campaign.parts.push('thrustersOne');
  buy(campaign, THRUSTERS_ONE_PRICE);
};

/** Voice II, on for Hello, Host (10.2): Nicole's own voice, clean, from a board out of Crisp's yacht (see Module, Speaker.thin). */
const fitVoice = (campaign: Campaign) => {
  if (!campaign.modules.includes('voice')) campaign.modules.push('voice');
};

/**
 * Hello, Host (10.2): Spare, the clone lost in Io's flux tube, in a grey interceptor over the
 * tiger stripes, fighting as the Host fought until Io (ctx.spare, see campaign/campaign,
 * spareSkills), with a bot's gear of the Games; once his hull is down to SPARE_BREAK (of 100) he breaks off, as the Host would,
 * and hails.
 */
const SPARE_BREAK = 10;
const SPARE_FIELD = point(0, ENCELADUS_LAND + 10000, 0);
const SPARE_GONE = point(60000, ENCELADUS_LAND + 30000, -30000);

/** Spare in the boots a reclamation drone snatched off the Host's body (see campaign/remains): Nicole sees them, he answers; said only once a drone has snatched a pair. */
const spareBoots: Drill[] = [CAMPAIGN.spareBoots, SPARE.boots].map((line) => ({ ...said(line, 'enceladus'), skip: (ctx: SchoolContext) => !ctx.bootsTaken }));
/** Spare's mark names the number his clone was printed with (see campaign/campaign, Campaign.spare): the Host's own, from Io. */
const spareMark = (ctx: SchoolContext) =>
  ctx.spareNumber ? t('Spare · clone {n} · hull {hull} %', { n: cloneLabel(ctx.spareNumber), hull: Math.round(ctx.leaderHull) }) : t('Spare · hull {hull} %', { hull: Math.round(ctx.leaderHull) });
const helloHost = duel({ line: CAMPAIGN.helloHost, arena: 'enceladus', name: 'Spare', skill: (ctx) => ctx.spare, field: SPARE_FIELD, breakAt: SPARE_BREAK, gone: SPARE_GONE, breaks: CAMPAIGN.spareBreaks, armed: true, mark: spareMark });

/**
 * Tiger Stripes (10.3): a time trial down the four stripes, through TIGER_PER_STRIPE coils of the
 * Ministry over each, leased for a Colateral Cola ad and moored at the vents (the second and the
 * fourth of each stripe, see VENTS), TIGER_OVER over the plain so the trough and its ridges stay
 * clear beneath; down the first stripe, back up the second, and so on. The clock starts at the
 * first coil, and every coil after it within TIGER_TIME (the ad's length) wins; a coil missed
 * starts it over.
 */
const TIGER_PER_STRIPE = 2;
const TIGER_OVER = 3200;
export const TIGER_TIME = 75;
/** The gold time (s): between a middling bot's 64 s and a sharp one's 57 s (see missions.test.ts). */
export const TIGER_GOLD = 60;
const VENTS_PER = VENTS.length / STRIPE_NAMES.length;
export const TIGER_COURSE = STRIPE_NAMES.flatMap((_, k) => {
  const coils = [1, 3].map((i) => VENTS[k * VENTS_PER + i].clone().setY(ENCELADUS_LAND + TIGER_OVER));
  return k % 2 ? coils.reverse() : coils;
});
/** Each coil faces along its stripe, the way it is flown. */
export const TIGER_NORMALS = TIGER_COURSE.map((_, i) => STRIPE_WAY.clone().multiplyScalar(Math.floor(i / TIGER_PER_STRIPE) % 2 ? -1 : 1));
const TIGER_FROM = TIGER_COURSE[0].clone().addScaledVector(STRIPE_WAY, -20000);
export const TIGER_START = { at: [TIGER_FROM.x, TIGER_FROM.y, TIGER_FROM.z] as const, toward: [TIGER_COURSE[0].x, TIGER_COURSE[0].y, TIGER_COURSE[0].z] as const };

const tigerStripes = timeTrial({ line: CAMPAIGN.tigerStripes, arena: 'enceladus', points: TIGER_COURSE, normals: TIGER_NORMALS, time: TIGER_TIME, gold: TIGER_GOLD, missed: CAMPAIGN.tigerStripesMissed, slow: CAMPAIGN.tigerStripesSlow });

/** Main drive II and Radiators II, on for the Last of the Tallymen (11.3), paid by the Ministry's money: each the hangar's second step (see hullOf), at DRIVE_TWO_PRICE each. */
const fitDriveTwo = (campaign: Campaign) => {
  for (const part of ['driveTwo', 'radiatorsTwo'] as const) {
    if (campaign.parts.includes(part)) continue;
    campaign.parts.push(part);
    buy(campaign, DRIVE_TWO_PRICE);
  }
};

/** Torpedo tubes I, the trials' prize, on for the Verona Drop (13.1): the tubes' first step (see hullOf), at TUBES_ONE_PRICE. */
const fitTubesOne = (campaign: Campaign) => {
  if (campaign.parts.includes('tubesOne')) return;
  campaign.parts.push('tubesOne');
  buy(campaign, TUBES_ONE_PRICE);
};

/** The Ring Trials' arena (chapter 12): the Rings of Saturn, the Games' own. */
const RINGS: ArenaId = 'rings';

/**
 * Verona Drop (13.1): down the face of Verona Rupes to the hideout's mouth through DROP_BUOYS
 * buoys, each DROP_OFF_BUOY south of the face (units, 150 m), from near the top edge at
 * DROP_FROM_X down and along to the mouth; reached within DROP_REACH, in order. Faster than
 * DROP_SPEED (units/s, 150 m/s: slow beside the ships' 250 m/s), or once at the first buoy more than DROP_OFF (units, 300 m) off
 * the face (south of it, below the top), and the Navy's scopes see the hull: it starts over.
 */
const DROP_BUOYS = 6;
const DROP_FROM_X = 40000;
const DROP_OFF_BUOY = 3000;
const DROP_REACH = 1600;
const DROP_SPEED = 3000;
const DROP_OFF = 6000;
export const DROP_COURSE = Array.from({ length: DROP_BUOYS }, (_, i) => {
  const share = (i + 1) / DROP_BUOYS;
  const x = DROP_FROM_X + (VERONA_MOUTH.x - DROP_FROM_X) * share;
  const y = VERONA_TOP - 2000 + (VERONA_MOUTH.y - (VERONA_TOP - 2000)) * share;
  return point(x, y, faceAt(x, y) + DROP_OFF_BUOY);
});

/** Where the drop starts: south of the face, over its top edge, east of the first buoy. */
export const DROP_START = (() => {
  const x = DROP_FROM_X + 15000;
  return { at: [x, VERONA_TOP + 4000, faceAt(x, VERONA_TOP) + 6000] as const, toward: [DROP_COURSE[0].x, DROP_COURSE[0].y, DROP_COURSE[0].z] as const };
})();

const veronaDrop: Drill = {
  line: CAMPAIGN.veronaDrop,
  keys: ['turn', 'drive', 'brake'],
  arena: 'miranda',
  autopilot: false,
  enter(ctx, a, markers) {
    // held still, so a restart for flying too fast never fails again on its first frame
    stop(ctx);
    a.points = DROP_COURSE.map((buoy) => buoy.clone());
    surveyMarkers(a, markers, DROP_REACH);
  },
  done(ctx, a, markers) {
    if (ctx.me.flight.position.distanceTo(a.points[a.next]) >= DROP_REACH) return false;
    a.next++;
    surveyMarkers(a, markers, DROP_REACH);
    return a.next >= a.points.length;
  },
  fail(ctx, a) {
    const at = ctx.me.flight.position;
    if (ctx.me.flight.velocity.length() > DROP_SPEED) return CAMPAIGN.veronaFast;
    // how far south of the face the hull flies, at its own height
    return a.next > 0 && at.y < VERONA_TOP && at.z - faceAt(at.x, at.y) > DROP_OFF ? CAMPAIGN.veronaOff : null;
  },
  waypoint: (_, a) => a.points[a.next] ?? null,
  mark: (ctx, a) => t('Buoy {n}/{total} · {speed} m/s', { n: Math.min(a.next + 1, a.points.length), total: a.points.length, speed: Math.round(ctx.me.flight.velocity.length() * 0.05) }),
};

/**
 * The overdrive, the Loose's reactor dump, on for the Sweep (13.3) and fired once at its start (see overdriveShakedown), at OVERDRIVE_PRICE; and among the Loose
 * Pim brushes the Magpie's livery on and rebuilds the scout's nose, mast and pod, for nothing.
 */
const fitOverdrive = (campaign: Campaign) => {
  if (!campaign.parts.includes('magpie')) campaign.parts.push('magpie');
  if (campaign.parts.includes('overdrive')) return;
  campaign.parts.push('overdrive');
  buy(campaign, OVERDRIVE_PRICE);
};
/** Thrusters II, on for the Geyser Field (14.1): the thrusters' second step (see hullOf), at THRUSTERS_TWO_PRICE. */
const fitThrustersTwo = (campaign: Campaign) => {
  if (campaign.parts.includes('thrustersTwo')) return;
  campaign.parts.push('thrustersTwo');
  buy(campaign, THRUSTERS_TWO_PRICE);
};

/**
 * The Sweep (13.3): SWEEPERS Navy fighters of SWEEP_SKILL come in from SWEEP_FROM for the hideout's
 * mouth, to hold SWEEP_HOLD off it (units, 200 m); Spare flies on the Host's wing (with the Host's
 * habits, ctx.spare). One of them within SWEEP_REACH of the mouth (units, 300 m) for SWEEP_SIT
 * seconds in a row opens the hideout and starts it over; the mouth kept clear SWEEP_SECONDS, or
 * all of them down, wins. Measured against a Host of middling skill (see src/test/jobsuite): six
 * printed at the mouth itself, sitting on it 8 s before the Host was there, won 1 of 4 seeds;
 * four coming in from afar, 15 s to sit, 2 of 5; three, 20 s to sit, 3 of 4.
 */
const SWEEPERS = 3;
const SWEEP_SKILL = 0.5;
const SWEEP_HOLD = 4000;
const SWEEP_REACH = 6000;
const SWEEP_SIT = 20;
const SWEEP_SECONDS = 180;
/** The Navy pilots' names (never translated). */
const SWEEP_NAMES = ['Lt. Marr', 'Lt. Okafor', 'Ens. Vale', 'Ens. Brandt', 'Ens. Sato', 'Lt. Reyes'];
const SWEEP_FROM = point(30000, -6000, 50000);

/**
 * The Quiet Man let go over Europa (Choice 'quietManSpared') comes for the Sweep's first seconds,
 * without a word: he comes up from behind (WING_FAR off) onto the Host's wing (WING_AT off, units: 60 m to
 * the right, 15 m up and 110 m ahead by the Host's nose, where the Host sees him; he follows its
 * turns by WING_FOLLOW a second) within WING_CLOSE seconds, keeps there until WING_SECONDS, then burns away
 * along WING_AWAY (units/s², 3 g) and is gone WING_GONE seconds later. He fires at nobody and
 * nobody at him (see SchoolContext.flock), so the fight is the same with him and without. Nicole
 * names him once he is there.
 */
const WING_AT = point(1200, 300, -2200);
const WING_FAR = point(1500, 800, 14500);
const WING_FOLLOW = 1.2;
const WING_CLOSE = 5;
const WING_SECONDS = 20;
const WING_AWAY = point(-420, 360, -200);
const WING_GONE = 15;
const QUIET_MAN: readonly string[] = ['The Quiet Man'];
const wingAt = new THREE.Vector3();
const wingFlight = new THREE.Vector3();
const wingLeft = new THREE.Vector3();
/** The attitude he keeps formation by: the Host's as the attempt began, following it. */
const wingTurn = new THREE.Quaternion();
const wing: readonly THREE.Vector3[] = [wingAt];
function onTheWing(ctx: SchoolContext, a: Attempt) {
  if (a.seconds > WING_SECONDS + WING_GONE || !ctx.chose('quietManSpared')) {
    ctx.flock([], QUIET_MAN, wingFlight);
    return;
  }
  const away = a.seconds - WING_SECONDS;
  if (away <= 0) {
    const far = 1 - THREE.MathUtils.smoothstep(a.seconds, 0, WING_CLOSE);
    const me = ctx.me.flight;
    if (a.seconds <= ctx.dt) wingTurn.copy(me.orientation);
    else slerp(wingTurn, me.orientation, Math.min(1, WING_FOLLOW * ctx.dt));
    a.site.copy(WING_AT).addScaledVector(WING_FAR, far).applyQuaternion(wingTurn).add(me.position);
    wingAt.copy(a.site);
    wingFlight.copy(wingLeft.copy(ctx.me.flight.velocity));
  } else {
    wingAt.copy(a.site).addScaledVector(wingLeft, away).addScaledVector(WING_AWAY, (away * away) / 2);
    wingFlight.copy(wingLeft).addScaledVector(WING_AWAY, away);
  }
  ctx.flock(wing, QUIET_MAN, wingFlight, true);
  if (!a.told && a.seconds >= WING_CLOSE) a.told = ctx.say([CAMPAIGN.sweepQuietMan]);
}

const theSweep: Drill = {
  line: CAMPAIGN.sweep,
  keys: ['turn', 'drive', 'fire'],
  arena: 'miranda',
  autopilot: false,
  music: 'fight',
  enter(ctx, a) {
    ctx.removeJumpers();
    // printed out where they come from, and on their way to the mouth at once
    ctx.spawnJumpers(null, SWEEP_FROM, SWEEPERS, SWEEP_SKILL, SWEEP_NAMES, SWEEP_HOLD);
    ctx.moveJumpers(VERONA_MOUTH);
    ctx.wingman('Spare', ctx.spare, SWEEP_FROM.clone().lerp(VERONA_MOUTH, 0.8));
    ctx.me.heat = 0;
    ctx.me.overheated = false;
    // a.jinks: the seconds a Navy ship has sat on the mouth in a row
    a.jinks = 0;
    a.lastShot = a.seconds;
  },
  done(ctx, a) {
    onTheWing(ctx, a);
    const dt = stepOf(a);
    a.jinks = ctx.jumperNear(VERONA_MOUTH, SWEEP_REACH) ? a.jinks + dt : 0;
    return a.seconds >= SWEEP_SECONDS || ctx.jumpersDown >= SWEEPERS;
  },
  fail: (_, a) => (a.jinks >= SWEEP_SIT ? CAMPAIGN.sweepLost : null),
  leave(ctx) {
    ctx.removeJumpers();
    ctx.removeWingman();
    ctx.flock([], QUIET_MAN, wingFlight);
  },
  waypoint: () => VERONA_MOUTH,
  mark: (ctx, a) => t('Navy {n}/{total} · {seconds} s left', { n: SWEEPERS - ctx.jumpersDown, total: SWEEPERS, seconds: Math.max(0, Math.ceil(SWEEP_SECONDS - a.seconds)) }),
};

/**
 * Heart Run (15.1): the Feeder pilots' race over Pluto's heart, HEART_LAPS laps of HEART_RINGS
 * rings on an ellipse over the plain east of the mountains, clear of them, HEART_OVER over the ground; only first
 * home wins, and the Feeders take Patience on.
 */
const HEART_RINGS = 8;
export const HEART_LAPS = 2;
/** The rings' height over the ground (units, 300 m): more than twice a ring's radius, so no ring is set clear of the ground (see clear). */
const HEART_OVER = 6000;
const heartLoop = groundLoop(HEART_RINGS, [24000, 0], 38000, 30000, HEART_OVER, plutoHeight);
export const HEART_COURSE = heartLoop.course;
export const HEART_START = heartLoop.start;
const heartRun = race({
  line: CAMPAIGN.heartRun,
  lost: CAMPAIGN.heartRunLost,
  arena: 'pluto',
  marks: HEART_COURSE,
  laps: HEART_LAPS,
  pipes: null,
  rivals: { names: ['Wick', 'Ember', 'Lumen', 'Cinder', 'Ash'], skills: [0.6, 0.5, 0.45, 0.45, 0.4] },
  podium: 1,
  mark: msg('Lap {lap}/{laps} · ring {n}/{total}'),
});

/**
 * Terminator Run (a side trip to Mercury): the sun miners' morning race round their camp in
 * Caloris, TERMINATOR_LAPS laps of TERMINATOR_RINGS rings on an ellipse over the plain and its
 * ridges, TERMINATOR_OVER over the ground (more than twice a ring's radius, see HEART_OVER); the
 * first two home are paid.
 */
const TERMINATOR_RINGS = 8;
export const TERMINATOR_LAPS = 2;
const TERMINATOR_OVER = 6000;
const terminatorLoop = groundLoop(TERMINATOR_RINGS, [0, 0], 40000, 28000, TERMINATOR_OVER, mercuryHeight);
export const TERMINATOR_COURSE = terminatorLoop.course;
export const TERMINATOR_START = terminatorLoop.start;
const terminatorRun = race({
  line: CAMPAIGN.terminatorRun,
  lost: CAMPAIGN.terminatorRunLost,
  arena: 'mercury',
  marks: TERMINATOR_COURSE,
  laps: TERMINATOR_LAPS,
  pipes: null,
  rivals: { names: ['Glare', 'Noonday', 'Sunspot', 'Scorch', 'Dazzle'], skills: [0.3, 0.25, 0.2, 0.2, 0.15] },
  podium: 2,
  mark: msg('Lap {lap}/{laps} · ring {n}/{total}'),
});

/** Mercury's echo (a side trip), over the crest of the wrinkle ridge north of the miners' camp, ECHO_MERCURY_OVER over it. */
const ECHO_MERCURY_X = -20000;
const ECHO_MERCURY_OVER = 1500;
export const ECHO_MERCURY = point(ECHO_MERCURY_X, mercuryHeight(ECHO_MERCURY_X, ridgeNorth(ECHO_MERCURY_X)) + ECHO_MERCURY_OVER, ridgeNorth(ECHO_MERCURY_X));

/**
 * Cloud Line (a side trip to Venus): Colateral Cola's race round Highball, CLOUD_LAPS laps of
 * CLOUD_RINGS rings on an ellipse, its eastern half CLOUD_DIP under the acid clouds' deck (units,
 * 150 m, where the haze hides a ring until it is close and the air brakes and heats the hull), its
 * western half at CLOUD_HIGH (units, 200 m under the field's middle, 800 m over the deck, along the
 * hull under the city's own deck); only first home wins.
 */
const CLOUD_RINGS = 8;
export const CLOUD_LAPS = 2;
const CLOUD_DIP = 3000;
const CLOUD_HIGH = -4000;
const cloudLoop = groundLoop(CLOUD_RINGS, [0, 0], 40000, 32000, 0, (x) => (x > 0 ? VENUS_DECK - CLOUD_DIP : CLOUD_HIGH));
export const CLOUD_COURSE = cloudLoop.course;
export const CLOUD_START = cloudLoop.start;
const cloudLine = race({
  line: CAMPAIGN.cloudLine,
  lost: CAMPAIGN.cloudLineLost,
  arena: 'venus',
  marks: CLOUD_COURSE,
  laps: CLOUD_LAPS,
  pipes: null,
  rivals: { names: ['Fizz', 'Sparkle', 'Syrup', 'Bubbles', 'Caramel'], skills: [0.6, 0.5, 0.5, 0.45, 0.4] },
  podium: 1,
  mark: msg('Lap {lap}/{laps} · ring {n}/{total}'),
});

/** Venus's echo (a side trip), over the roof of biodome four, ECHO_VENUS_OVER over it. */
const ECHO_VENUS_OVER = 1500;
export const ECHO_VENUS = hallAt(BIODOME_FOUR).add(point(0, HALL_HALF.y + ECHO_VENUS_OVER, 0));

/** The tenth echo (15.2), over the edge of the mountains by Pluto's heart, ECHO_TEN_OVER over their ground. */
const ECHO_TEN_X = -36000;
const ECHO_TEN_Z = 12000;
const ECHO_TEN_OVER = 1500;
export const ECHO_TEN = point(ECHO_TEN_X, plutoHeight(ECHO_TEN_X, ECHO_TEN_Z) + ECHO_TEN_OVER, ECHO_TEN_Z);

/** Nicole's wells, on for the Drain (18.1), which shows them at once (see wellsOrbit): her escape gauge and orbit readout (see Module). */
const fitWells = (campaign: Campaign) => {
  if (!campaign.modules.includes('wells')) campaign.modules.push('wells');
};
/** Plating III, the Feeders' plate, on for Haumea's Ring (16.1): the plating's third step (see hullOf), at PLATING_THREE_PRICE. */
const fitPlatingThree = (campaign: Campaign) => {
  if (campaign.parts.includes('platingThree')) return;
  campaign.parts.push('platingThree');
  buy(campaign, PLATING_THREE_PRICE);
};

/**
 * Haumea's Ring (16.1): the depot crews' race between beacons in Haumea's ring, two laps of
 * HAUMEA_RINGS rings on an ellipse among the ring's ice; only first home wins. A casual Host wins 3
 * of 8 attempts against this field, 3 of 14 against one of 0.5 to 0.35.
 */
const HAUMEA_RINGS = 8;
export const HAUMEA_LAPS = 2;
const haumeaLoop = groundLoop(HAUMEA_RINGS, [0, 0], 46000, 36000, 0, () => 0);
export const HAUMEA_COURSE = haumeaLoop.course;
export const HAUMEA_START = haumeaLoop.start;
const haumeaRing = race({
  line: CAMPAIGN.haumeaRing,
  lost: CAMPAIGN.haumeaRingLost,
  arena: 'haumea',
  marks: HAUMEA_COURSE,
  laps: HAUMEA_LAPS,
  pipes: null,
  rivals: { names: ['Rime', 'Sleet', 'Hoar', 'Glaze'], skills: [0.43, 0.4, 0.36, 0.32] },
  podium: 1,
  mark: msg('Lap {lap}/{laps} · ring {n}/{total}'),
});

/** The Hunter (16.3): Perihelion (skill 0.6), the Ministry's hunter now, and two Navy fighters (0.35) at Eris; at 35 % of his hull he breaks off again. A casual Host wins 3 of 5 attempts, 3 of 13 against 0.7 and 0.5. */
const hunter = duel({ line: CAMPAIGN.hunter, arena: 'eris', name: 'Perihelion', skill: 0.6, field: point(-10000, 0, 0), breakAt: 35, gone: point(-60000, 20000, 40000), breaks: CAMPAIGN.hunterBreaks, taunts: [PERIHELION.attempt, PERIHELION.paper], mark: msg('Perihelion · hull {hull} %'), escorts: { names: ['Lt. Ames', 'Ens. Kolb'], skill: 0.35 } });

/** Main drive III and Radiators III, from the Ladder's depot, on for Granary (17.1), as the letters are flown: each the hangar's third step (see hullOf), at DRIVE_THREE_PRICE each. */
const fitDriveThree = (campaign: Campaign) => {
  for (const part of ['driveThree', 'radiatorsThree'] as const) {
    if (campaign.parts.includes(part)) continue;
    campaign.parts.push(part);
    buy(campaign, DRIVE_THREE_PRICE);
  }
};

/**
 * The way to Granary (17.1) leads by Kiln over Lantern: the settlers' letters, the courier calling
 * at the first KILN_CALLS of their beacons (COURIER_BUOYS, see world/granary) in turn, within
 * COURIER_REACH, inside KILN_WINDOW seconds.
 */
const COURIER_REACH = 1600;
const KILN_CALLS = 3;
const KILN_WINDOW = 120;
const kiln: Drill = {
  line: CAMPAIGN.kiln,
  keys: ['turn', 'drive', 'brake'],
  arena: 'lantern',
  autopilot: true,
  enter(_, a, markers) {
    a.points = COURIER_BUOYS.slice(0, KILN_CALLS).map((buoy) => buoy.clone());
    surveyMarkers(a, markers, COURIER_REACH);
  },
  done(ctx, a, markers) {
    if (ctx.me.flight.position.distanceTo(a.points[a.next]) >= COURIER_REACH) return false;
    a.next++;
    surveyMarkers(a, markers, COURIER_REACH);
    return a.next >= a.points.length;
  },
  fail: (_, a) => (a.seconds > KILN_WINDOW ? CAMPAIGN.kilnLate : null),
  waypoint: (_, a) => a.points[a.next] ?? null,
  mark: (_, a) => t('Beacon {n}/{total} · {seconds} s left', { n: Math.min(a.next + 1, a.points.length), total: a.points.length, seconds: Math.max(0, Math.ceil(KILN_WINDOW - a.seconds)) }),
};

/** The comet bound for the Ninth at Granary: the field's piece nearest COMET_AT (see world/granary). */
function cometOf(ctx: SchoolContext): THREE.Vector3 {
  return cometPiece(ctx)?.object.position ?? COMET_AT;
}

/** The comet itself as a piece of the field: the one nearest COMET_AT, or null in a field without pieces. */
function cometPiece(ctx: SchoolContext): Asteroid | null {
  let best: Asteroid | null = null;
  let nearest = Infinity;
  for (const piece of ctx.field.asteroids.values()) {
    const far = piece.object.position.distanceTo(COMET_AT);
    if (far < nearest) {
      nearest = far;
      best = piece;
    }
  }
  return best;
}

/**
 * Granary itself (17.1): into the Feeders' store, to the comet bound for the Ninth (cometOf), within
 * COMET_REACH of it; a tug's sensor cone holding the hull SENSOR_HOLD seconds sees it once (see
 * inSensor); seen twice fails it, and every attempt begins over the store's near side, above the
 * cones (STEALTH_FROM), so flying straight on through them never gets a Host there bit by bit.
 */
const COMET_REACH = 8000;
const SENSOR_HOLD = 0.4;
const granaryStealth: Drill = {
  line: CAMPAIGN.granary,
  keys: ['turn', 'drive', 'brake'],
  arena: 'granary',
  autopilot: true,
  enter(ctx, a, markers) {
    ctx.me.flight.position.copy(STEALTH_FROM);
    stop(ctx);
    a.points = [cometOf(ctx)];
    markers.clear();
    markers.zone(a.points[0], COMET_REACH);
    // a.held: the hull's time in a cone; a.count: how often it was seen
    a.held = 0;
    a.count = 0;
  },
  done(ctx, a) {
    if (inSensor(ctx.me.flight.position, ctx.field.clock)) {
      a.held += ctx.dt;
      if (a.held >= SENSOR_HOLD && a.held - ctx.dt < SENSOR_HOLD) {
        a.count++;
        if (a.count === 1) ctx.say([CAMPAIGN.granarySeen]);
      }
    } else a.held = 0;
    return ctx.me.flight.position.distanceTo(a.points[0]) < COMET_REACH;
  },
  fail: (_, a) => (a.count >= 2 ? CAMPAIGN.granaryLost : null),
  waypoint: (_, a) => a.points[0] ?? null,
  mark: (_, a) => t('Seen {n} of 2', { n: a.count }),
};

/** The eleventh echo (17.2), among the parked comets at Granary. */
export const ECHO_ELEVEN = point(-30000, 4000, 10000);

/**
 * Ride the Comet (17.3): the comet hooked and held on to for RIDE_SECONDS while Patience pushes it
 * out. As it is pushed it sheds its shower: while the hull hangs on the hook, every SHED_EVERY
 * seconds a piece of SHED_RADIUS breaks off the comet's face towards the hull at SHED_SPEED,
 * aimed where the hull will be, give or take SHED_SPREAD, so swinging on the cable takes it out of
 * their way; a piece that strikes the hull hits as hard as one of the Games' shower (ctx.pelt), a
 * piece that meets rock bursts there, and one SHED_REACH off the comet is gone.
 */
const RIDE_SECONDS = 30;
const SHED_EVERY = 1.6;
/** A piece of the shower: 3 m across, 80 m/s (units). */
const SHED_RADIUS = 60;
const SHED_SPEED = 1600;
/** How far off the hull's way a piece may be aimed (units, 30 m), and how far from the comet it flies (units, 3 km). */
const SHED_SPREAD = 600;
const SHED_REACH = 60000;
/** The pieces in flight: each one's live position (see Markers.debris) and its flight. */
const shed: { at: THREE.Vector3; along: THREE.Vector3 }[] = [];
const shedFace = new THREE.Vector3();
const shedAim = new THREE.Vector3();
let shedding = new Randomizer(1704);

/** The comet sheds a piece towards the hull (see rideComet): from where the line from the hull to the comet meets its face. */
function shedPiece(ctx: SchoolContext, comet: THREE.Vector3, markers: Markers) {
  const me = ctx.me.flight;
  shedFace.subVectors(comet, me.position).normalize();
  const reach = me.position.distanceTo(comet);
  const face = ctx.field.raycast(me.position, shedFace, reach);
  // out of the comet's face, twice its size towards the hull
  const start = me.position.clone().addScaledVector(shedFace, (face?.distance ?? reach) - SHED_RADIUS * 2);
  const flight = start.distanceTo(me.position) / SHED_SPEED;
  shedAim.copy(me.position).addScaledVector(me.velocity, flight);
  shedAim.x += shedding.range(-1, 1) * SHED_SPREAD;
  shedAim.y += shedding.range(-1, 1) * SHED_SPREAD;
  shedAim.z += shedding.range(-1, 1) * SHED_SPREAD;
  const along = shedAim.sub(start).setLength(SHED_SPEED).clone();
  shed.push({ at: markers.debris(start, along, SHED_RADIUS), along });
}

/** The pieces in flight that strike the hull (or `also`, Scout One) pelt it and go; those that burst on rock or flew past `comet` are taken away. */
function shower(ctx: SchoolContext, comet: THREE.Vector3, markers: Markers, also: Ship | null = null) {
  for (let i = shed.length - 1; i >= 0; i--) {
    const { at, along } = shed[i];
    const struck = [ctx.me, also].find((ship) => !!ship?.alive && at.distanceTo(ship.flight.position) < SHED_RADIUS + ship.radius) ?? null;
    if (struck) ctx.pelt(at, shedAim.copy(along).normalize(), struck);
    if (struck || burstOnRock(at) || at.distanceTo(comet) > SHED_REACH) {
      markers.remove(at);
      shed.splice(i, 1);
    }
  }
}

/** The comet Ride the Comet's attempt rides (see its enter). */
let ridden: Asteroid | null = null;

const rideComet: Drill = {
  line: CAMPAIGN.rideComet,
  keys: ['hook', 'turn', 'drive'],
  arena: 'granary',
  autopilot: false,
  keepsDrift: () => true,
  enter(ctx, a) {
    // the comet as the attempt begins: the piece the hook must hold, whatever drifts nearer later
    // the comet ridden before is kept while it is out there: a block of ice drifted nearer its place is never taken for it
    if (!ridden || ctx.field.asteroids.get(ridden.id) !== ridden) ridden = cometPiece(ctx);
    a.points = [ridden?.object.position ?? COMET_AT];
    a.held = 0;
    shed.length = 0;
    shedding = new Randomizer(1704);
    // a.lastShot: when the comet shed its last piece (attempt seconds)
    a.lastShot = 0;
  },
  done(ctx, a, markers) {
    const comet = a.points[0];
    // only the comet counts, never a block of ice the hook bit instead
    const riding = ctx.hookedRock !== null && ctx.hookedRock === ridden;
    if (riding && a.seconds - a.lastShot >= SHED_EVERY) {
      a.lastShot = a.seconds;
      shedPiece(ctx, comet, markers);
    }
    shower(ctx, comet, markers);
    return holdFor(ctx, a, riding, RIDE_SECONDS);
  },
  leave: () => {
    shed.length = 0;
  },
  waypoint: (_, a) => a.points[0] ?? null,
  mark: (ctx, a) => (ctx.hookedRock !== null && ctx.hookedRock === ridden ? t('Holding on · {seconds} s', { seconds: Math.max(0, Math.ceil(RIDE_SECONDS - a.held)) }) : t('Hook the comet')),
};

/** Torpedo tubes II and III, from the Feeders, on for the Drain (18.1): the tubes' second and third steps, at TUBES_TWO_PRICE and TUBES_THREE_PRICE. */
const fitTubes = (campaign: Campaign) => {
  for (const [part, price] of [['tubesTwo', TUBES_TWO_PRICE], ['tubesThree', TUBES_THREE_PRICE]] as const) {
    if (campaign.parts.includes(part)) continue;
    campaign.parts.push(part);
    buy(campaign, price);
  }
};

/**
 * The Ninth (chapter 18), at the primordial black hole (the Event Horizon): Scout One, the
 * Magpie's twin, parked among the Feeders' ice at SCOUT_AT, held there where the ice orbiting the
 * hole never comes by (held still in its way, a passing block would crush her; a ship the HUD names; see
 * SchoolContext.spawnDrone). The Drain (18.1): the crosshair held on it SCAN_HOLD seconds, within
 * SCAN_ANGLE and SCAN_REACH, scans it, and the search is over.
 */
export const SCOUT_AT = point(-26000, 7000, 28000);
const SCAN_HOLD = 2;
const SCAN_ANGLE = 0.05;
const SCAN_REACH = 30000;
const SCOUT_NAME = 'Scout One';
const scoutStill = new THREE.Vector3();

/** Scout One where she lies, held still among the ice (the hole's pull on her answered by the Feeders' moorings). */
function parkScout(ctx: SchoolContext) {
  // a Scout One lost (to the guns, the shower) is printed again, so a restart never begins with her dead
  if (!ctx.drone || ctx.drone.name !== SCOUT_NAME || !ctx.drone.alive) ctx.spawnDrone(SCOUT_AT, scoutStill, SCOUT_NAME, MASS.scout);
  ctx.drone!.flight.position.copy(SCOUT_AT);
  ctx.drone!.flight.velocity.set(0, 0, 0);
}

/**
 * A body of ice held under the crosshair as long is scanned too: Nicole calls it ice, and the
 * mark counts the bodies scanned (the attempt keeps them in `scanned`, the one under the crosshair
 * in a.site and since when in a.lastShot). DRAIN_HINT seconds into the search she narrows it.
 */
const DRAIN_HINT = 45;
const scanned = new Set<string>();
let underCrosshair = '';

/** The piece of the field under the crosshair within SCAN_ANGLE and SCAN_REACH, if any (its id). */
function bodyAimed(ctx: SchoolContext): string {
  let best = '';
  let least = SCAN_ANGLE;
  for (const rock of ctx.field.asteroids.values()) {
    if (rock.object.position.distanceTo(ctx.me.flight.position) > SCAN_REACH) continue;
    const error = aimError(ctx, rock.object.position);
    if (error < least) {
      least = error;
      best = rock.id;
    }
  }
  return best;
}

const theDrain: Drill = {
  line: CAMPAIGN.drain,
  keys: ['turn', 'drive', 'brake'],
  arena: 'hole',
  autopilot: true,
  enter(ctx, a) {
    parkScout(ctx);
    a.held = 0;
    a.lastShot = 0;
    a.told = false;
    scanned.clear();
    underCrosshair = '';
  },
  done(ctx, a) {
    parkScout(ctx);
    // a body of ice held as long as a scan takes: ice, and the next
    const aimed = aimError(ctx, SCOUT_AT) < SCAN_ANGLE ? '' : bodyAimed(ctx);
    if (aimed !== underCrosshair) {
      underCrosshair = aimed;
      a.lastShot = a.seconds;
    } else if (aimed && !scanned.has(aimed) && a.seconds - a.lastShot >= SCAN_HOLD) {
      scanned.add(aimed);
      ctx.say([CAMPAIGN.drainIce]);
    }
    if (a.seconds > DRAIN_HINT && !a.told) a.told = ctx.say([CAMPAIGN.drainHint]);
    return holdFor(ctx, a, aimError(ctx, SCOUT_AT) < SCAN_ANGLE && ctx.me.flight.position.distanceTo(SCOUT_AT) < SCAN_REACH, SCAN_HOLD);
  },
  waypoint: () => null,
  mark: (_, a) =>
    a.held > 0
      ? t('Scanning · {seconds} s', { seconds: decimals(Math.max(0, SCAN_HOLD - a.held), 1) })
      : underCrosshair && !scanned.has(underCrosshair)
        ? t('Scanning · {seconds} s', { seconds: decimals(Math.max(0, SCAN_HOLD - (a.seconds - a.lastShot)), 1) })
        : t('Hold the crosshair on a body · scanned {n}', { n: scanned.size }),
};

/**
 * The Drain's first beat (18.1): Nicole's wells (see Module) fitted, she shows them at once, the
 * flight school's orbit drill about the hole (DRILL.orbit: half a turn in a stable orbit, free
 * drift) in her words, so the Orbit at the chapter's end is flown by a rule already learnt.
 */
const wellsOrbit: Drill = { ...DRILL.orbit, line: CAMPAIGN.wells, praise: undefined };

/** Scout One found (18.2): the hull comes alongside her, within ALONGSIDE (units, 200 m), while Nicole sees herself; over once her words are said. */
const ALONGSIDE = 4000;
const alongside: Drill = job({
  line: msg('Come alongside Scout One.'),
  silent: true,
  keys: ['turn', 'drive', 'brake'],
  arena: 'hole',
  autopilot: true,
  talks: true,
  enter: (ctx) => parkScout(ctx),
  done(ctx) {
    parkScout(ctx);
    return ctx.me.flight.position.distanceTo(SCOUT_AT) < ALONGSIDE;
  },
  waypoint: () => SCOUT_AT,
  mark: (ctx) => t('Scout One · {m} m', { m: Math.round(ctx.me.flight.position.distanceTo(SCOUT_AT) * 0.05) }),
}, undefined, CAMPAIGN.helloMe, CAMPAIGN.stove);

/**
 * The Feeders' Comet (18.3): Navy fighters, GUNS of GUN_SKILL, firing at Scout One where she lies
 * one after another, the next once the one before is down and the hull is back within GUN_WAIT
 * of her (units, 600 m, where the gun printed beside her heeds the hull; raiders at her, see
 * inTurns); all of them down wins, Scout One hit to death fails it. Measured against a Host of
 * middling skill (see src/test/jobsuite): three of 0.5 at once won none of 3 seeds, one after
 * another none of 3 either, while Scout One lay where the hole's ice crushed her at fixed
 * moments of the field; moored clear of it (see SCOUT_AT), two of 0.45 won 3 of 3.
 */
const GUNS = 2;
const GUN_SKILL = 0.45;
const GUN_WAIT = 12000;
const GUN_NAMES = ['Lt. Ravel', 'Ens. Quint', 'Ens. Mott'];
/**
 * Where the Feeders' Comet begins (and a clone is printed): 600 m off Scout One, facing her, clear
 * of the ice, so the Host is with her when the guns open up on her (they would sink her long before
 * a clone from the field's edge got there).
 */
const FEEDERS_FROM = SCOUT_AT.clone().add(point(8000, 2000, 8000));
export const FEEDERS_START = { at: [FEEDERS_FROM.x, FEEDERS_FROM.y, FEEDERS_FROM.z] as const, toward: [SCOUT_AT.x, SCOUT_AT.y, SCOUT_AT.z] as const };

/** The first seconds of an attempt at the Feeders' Comet, in which Scout One lost is printed again instead of failing it (s). */
const SCOUT_GRACE = 3;
const feedersComet: Drill = {
  line: CAMPAIGN.feedersComet,
  keys: ['turn', 'drive', 'fire'],
  arena: 'hole',
  autopilot: false,
  music: 'fight',
  enter(ctx, a) {
    // printed anew for every attempt: a torpedo still homing on her from the last one flies on past
    ctx.removeDrone();
    parkScout(ctx);
    turnsStart(ctx, a);
  },
  done(ctx, a) {
    // a torpedo of the last attempt's still in flight to where she lies is no fault of this one: she is printed again
    if (ctx.drone?.alive || a.seconds < SCOUT_GRACE) parkScout(ctx);
    // the next gun comes in once the hull is back with her: they want her, not a dogfight far off
    if (ctx.me.alive && ctx.me.flight.position.distanceTo(SCOUT_AT) < GUN_WAIT) inTurns(ctx, a, GUNS, 1, (count, before) => ctx.spawnJumpers(null, SCOUT_AT, count, GUN_SKILL, GUN_NAMES.slice(before), 8000));
    return turnsDown(ctx, a) >= GUNS;
  },
  fail: (ctx, a) => (!ctx.drone?.alive && a.seconds >= SCOUT_GRACE ? CAMPAIGN.feedersCometLost : null),
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: () => SCOUT_AT,
  mark: (ctx, a) => t('Navy {n}/{total} · Scout One {hull} %', { n: GUNS - turnsDown(ctx, a), total: GUNS, hull: Math.max(0, Math.round(ctx.drone?.hull ?? 0)) }),
};

/**
 * The Feeders' Comet, the tow (18.3): the comet the Ministry threw at Scout One, its head
 * TOW_SECONDS out, coming along TOW_ROUTE at TOW_HEAD_SPEED (a tumbling chunk of TOW_HEAD_RADIUS
 * the Host sees come); hooked, Scout One is free of her moorings, and the hook's cable drags her.
 * When the head arrives she must lie TOW_CLEAR off its route, or it takes her.
 */
const TOW_SECONDS = 45;
/** The head's way: along this direction to Scout One, at 100 m/s (units/s), 20 m across (units). */
const TOW_ROUTE = new THREE.Vector3(-1, 0.15, -0.4).normalize();
const TOW_HEAD_SPEED = 2000;
const TOW_HEAD_RADIUS = 400;
/** How far off the head's route Scout One has to lie when it passes (units, 75 m): the head and her hull clear of each other. */
const TOW_CLEAR = 1500;
const towOff = new THREE.Vector3();
/**
 * The shower running ahead of the head: from TOW_SHOWER_FROM to TOW_SHOWER_TO seconds into the
 * tow, every TOW_SHOWER_EVERY seconds a piece of SHED_RADIUS comes down the route at
 * TOW_PIECE_SPEED (160 m/s) from TOW_PIECE_FROM (2 km) up it, along the route through where
 * Scout One lies moored, give or take TOW_PIECE_SPREAD (45 m) off it: towed off the route, she
 * leaves its way; a piece that strikes her or the hull hits as hard as one of the Games' shower
 * (see shower).
 */
const TOW_SHOWER_FROM = 10;
const TOW_SHOWER_TO = 32;
const TOW_SHOWER_EVERY = 1.5;
const TOW_PIECE_SPEED = 3200;
const TOW_PIECE_FROM = 40000;
const TOW_PIECE_SPREAD = 900;

/** A piece of the head's shower, coming down the route through SCOUT_AT, give or take TOW_PIECE_SPREAD off it. */
function showerAt(markers: Markers) {
  shedAim.set(shedding.range(-1, 1), shedding.range(-1, 1), shedding.range(-1, 1)).multiplyScalar(TOW_PIECE_SPREAD).add(SCOUT_AT);
  const start = shedAim.clone().addScaledVector(TOW_ROUTE, -TOW_PIECE_FROM);
  const along = TOW_ROUTE.clone().multiplyScalar(TOW_PIECE_SPEED);
  shed.push({ at: markers.debris(start, along, SHED_RADIUS), along });
}

/** How far Scout One lies off the head's route (units). */
function offRoute(at: THREE.Vector3): number {
  towOff.subVectors(at, SCOUT_AT);
  return towOff.addScaledVector(TOW_ROUTE, -towOff.dot(TOW_ROUTE)).length();
}

const towScout: Drill = {
  line: CAMPAIGN.towScout,
  keys: ['hook', 'turn', 'drive'],
  arena: 'hole',
  autopilot: false,
  keepsDrift: () => true,
  towsDrone: true,
  enter(ctx, a, markers) {
    // taken away first, so no cable of the attempt before pulls her or the hull
    ctx.removeDrone();
    parkScout(ctx);
    // a.told: Scout One has been on the hook, and lies free of her moorings
    a.told = false;
    a.lastShot = 0;
    shed.length = 0;
    shedding = new Randomizer(1803);
    const start = SCOUT_AT.clone().addScaledVector(TOW_ROUTE, -TOW_HEAD_SPEED * TOW_SECONDS);
    a.points = [markers.debris(start, TOW_ROUTE.clone().multiplyScalar(TOW_HEAD_SPEED), TOW_HEAD_RADIUS)];
  },
  done(ctx, a, markers) {
    const scout = ctx.drone;
    if (ctx.hookedShip && ctx.hookedShip === scout) a.told = true;
    if (!a.told && scout?.alive) parkScout(ctx);
    // the shower running ahead of the head, down its route
    if (scout?.alive && a.seconds >= TOW_SHOWER_FROM && a.seconds < TOW_SHOWER_TO && a.seconds - a.lastShot >= TOW_SHOWER_EVERY) {
      a.lastShot = a.seconds;
      showerAt(markers);
    }
    shower(ctx, SCOUT_AT, markers, scout);
    return a.seconds >= TOW_SECONDS && !!scout?.alive && offRoute(scout.flight.position) >= TOW_CLEAR;
  },
  leave: () => {
    shed.length = 0;
  },
  fail: (ctx, a) => (!ctx.drone?.alive || (a.seconds >= TOW_SECONDS && offRoute(ctx.drone.flight.position) < TOW_CLEAR) ? CAMPAIGN.feedersCometLost : null),
  waypoint: (_, a) => (a.told ? null : SCOUT_AT),
  mark: (ctx, a) => t('Comet in {seconds} s · Scout One {meters} m off its route', { seconds: Math.max(0, Math.ceil(TOW_SECONDS - a.seconds)), meters: Math.round(offRoute(ctx.drone?.flight.position ?? SCOUT_AT) * 0.05) }),
};

/**
 * First Death (18.4): four Navy fighters (FINAL_ESCORT_SKILL), FINAL_WAVE at a time, then
 * Perihelion (FINAL_SKILL) once they are down (see bountyInTurns), Spare on the Host's wing (with
 * its habits, ctx.spare); all of them down ends it, no breaking off.
 */
const FINAL_SKILL = 0.75;
const FINAL_ESCORT_SKILL = 0.5;
const FINAL_WAVE = 2;
const FINAL_FIELD = point(-10000, 2000, 20000);
const FINAL_BAND = ['Lt. Ames', 'Ens. Kolb', 'Lt. Hale', 'Ens. Dorn', 'Perihelion'];
const finalFight = bountyInTurns(
  CAMPAIGN.firstDeath,
  'hole',
  FINAL_FIELD,
  FINAL_BAND,
  FINAL_BAND.map((name) => (name === 'Perihelion' ? FINAL_SKILL : FINAL_ESCORT_SKILL)),
  FINAL_WAVE,
  'Perihelion',
  (ctx, _, down, total) => (down < total - 1 ? t('Navy fighters down {n}/{total}', { n: down, total: total - 1 }) : t('Perihelion · hull {hull} %', { hull: Math.round(ctx.leaderHull) })),
);
const firstDeath: Drill = {
  ...finalFight,
  enter(ctx, a, markers) {
    finalFight.enter!(ctx, a, markers);
    ctx.wingman('Spare', ctx.spare, ctx.me.flight.position.clone().add(point(2000, 500, 0)));
  },
  leave(ctx) {
    ctx.removeJumpers();
    ctx.removeWingman();
  },
  waypoint: () => null,
};

/**
 * Orbit (18.5): the Magpie flown into a stable orbit about the hole inside the disk's glare, as
 * the flight school's orbit drill asks; Patience's printer is gone, so a death goes black first
 * (see Drill.lastClone), and
 * Scout One drifting ORBIT_SCOUT ahead of the hull along its flight, at her own mass (MASS.scout):
 * hooked, she is towed, and the orbit counts only while she hangs on the hook; lost to the hole,
 * the attempt starts over.
 */
const ORBIT_SCOUT = 3000;
const lastOrbit: Drill = {
  ...DRILL.orbit,
  line: CAMPAIGN.lastOrbit,
  praise: undefined,
  lastClone: true,
  keys: ['hook', 'drive', 'turn'],
  towsDrone: true,
  enter(ctx, a) {
    DRILL.orbit.enter!(ctx, a);
    const flight = ctx.me.flight;
    // the last attempt's hook lets go of her before she stands elsewhere
    ctx.removeDrone();
    ctx.spawnDrone(flight.position.clone().addScaledVector(towOff.copy(flight.velocity).normalize(), ORBIT_SCOUT), flight.velocity.clone(), SCOUT_NAME, MASS.scout);
    ctx.drone!.hull = 100;
  },
  done(ctx, a) {
    const towed = !!ctx.drone && ctx.hookedShip === ctx.drone;
    if (!towed) a.swept = 0;
    return DRILL.orbit.done(ctx, a) && towed;
  },
  fail: (ctx) => (!ctx.drone?.alive ? CAMPAIGN.scoutLost : DRILL.orbit.fail!(ctx)),
  waypoint: (ctx) => (ctx.drone && ctx.hookedShip !== ctx.drone ? ctx.drone.flight.position : null),
};

/**
 * The Parade (19.1): ten of the Ministry's rings in a line over the Ballroom's dome, PARADE_OVER
 * over its crown; the Magpie's slot (a zone of SLOT_REACH, 60 m) moves along them at PARADE_SPEED
 * (units/s, 100 m/s) from PARADE_FROM to PARADE_TO; out of the slot SLOT_GRACE seconds in a row
 * breaks formation and starts it over; the slot at the line's end wins.
 */
const PARADE_RINGS = 10;
const PARADE_OVER = 6000;
const PARADE_SPEED = 2000;
const SLOT_REACH = 1200;
const SLOT_GRACE = 3;
const PARADE_HEIGHT = moonHeight(0, 0) + DOME_HEIGHT + PARADE_OVER;
export const PARADE_FROM = point(62000, PARADE_HEIGHT, 0);
export const PARADE_TO = point(-62000, PARADE_HEIGHT, 0);
const PARADE_WAY = point(-1, 0, 0);
export const PARADE_COURSE = Array.from({ length: PARADE_RINGS }, (_, k) => new THREE.Vector3().lerpVectors(PARADE_FROM, PARADE_TO, (k + 0.5) / PARADE_RINGS));
const slotNow = new THREE.Vector3();
let slotMark: THREE.Mesh | null = null;
/** The other new Hosts' clones in the parade, in a diamond round the Magpie's slot, FLOCK_SPACING off it (units, 120 m); their callsigns (never translated). */
const FLOCK_SPACING = 2400;
const FLOCK_OFFSETS = [point(0, FLOCK_SPACING, 0), point(0, -FLOCK_SPACING, 0), point(0, 0, FLOCK_SPACING), point(0, 0, -FLOCK_SPACING)];
const FLOCK_NAMES = ['Kestrel', 'Halcyon', 'Vireo', 'Jackdaw'];
const flockAt = FLOCK_OFFSETS.map(() => new THREE.Vector3());
const flockVelocity = new THREE.Vector3();

/** The flock where the slot is: each clone at its place round it, flying the parade's way at its speed, or at rest at its end. */
function flyFlock(ctx: SchoolContext) {
  FLOCK_OFFSETS.forEach((offset, i) => flockAt[i].copy(slotNow).add(offset));
  flockVelocity.copy(PARADE_WAY).multiplyScalar(slotNow.distanceTo(PARADE_TO) < 1 ? 0 : PARADE_SPEED);
  ctx.flock(flockAt, FLOCK_NAMES, flockVelocity);
}

/** Where the slot is `seconds` after the parade set out, stopped at the line's end. */
export function slotAt(seconds: number, out: THREE.Vector3): THREE.Vector3 {
  return out.lerpVectors(PARADE_FROM, PARADE_TO, Math.min(1, (seconds * PARADE_SPEED) / PARADE_FROM.distanceTo(PARADE_TO)));
}

/**
 * The certification in flight: the Ministry's firmware loads while the parade flies, and as the
 * hull passes each of these rings one of the aids Nicole earned on the road goes dark (see
 * SchoolContext.dim), in the order the firmware takes them, while she
 * says her last words (see the parade's asides): the racing line, the radar, the threat warnings
 * and with them the marks over the ships, the wells' gauge and orbit; at the ninth her own voice
 * goes (CAMPAIGN.certification, cut off), and at the line's end the certified Nicole greets the Host.
 */
const DIMS: readonly (readonly [number, readonly Module[]])[] = [
  [2, ['racingLine']],
  [4, ['radar']],
  [6, ['threat', 'targeting']],
  [8, ['wells']],
];
const CERTIFIED_AT = 9;
/** The rings of the parade the own hull has passed (they stand in a line along -x). */
const ringsPassed = (ctx: SchoolContext) => {
  let passed = 0;
  for (const ring of PARADE_COURSE) if (ctx.me.flight.position.x < ring.x) passed++;
  return passed;
};

const parade: Drill = {
  line: CAMPAIGN.parade,
  keys: ['turn', 'drive', 'brake'],
  arena: 'ballroom',
  autopilot: true,
  enter(ctx, a, markers) {
    stop(ctx);
    markers.clear();
    // every aid back for the attempt: a broken formation runs the parade, and the loading, again
    ctx.dim(null);
    for (const ring of PARADE_COURSE) markers.ring(ring, PARADE_WAY);
    // the racing line through the rings, but no ring to make for: the slot is the mark (no normals, so no ring's brackets)
    a.points = PARADE_COURSE.map((ring) => ring.clone());
    a.normals = [];
    a.next = 0;
    slotMark = markers.zone(slotAt(0, slotNow), SLOT_REACH);
    ctx.me.flight.position.copy(PARADE_FROM);
    a.track = new RacingLine(a.points, false, ctx.me.flight.position);
    slotAt(0, slotNow);
    flyFlock(ctx);
    // a.held: the seconds out of the slot in a row
    a.held = 0;
  },
  done(ctx, a) {
    slotAt(a.seconds, slotNow);
    slotMark?.position.copy(slotNow);
    flyFlock(ctx);
    a.next = ringsPassed(ctx);
    for (const [ring, modules] of DIMS) if (a.next >= ring) for (const module of modules) ctx.dim(module);
    a.held = ctx.me.flight.position.distanceTo(slotNow) > SLOT_REACH ? a.held + ctx.dt : 0;
    return slotNow.distanceTo(PARADE_TO) < 1 && ctx.me.flight.position.distanceTo(slotNow) <= SLOT_REACH;
  },
  fail: (_, a) => (a.held >= SLOT_GRACE ? CAMPAIGN.paradeLost : null),
  leave: (ctx) => ctx.flock([], FLOCK_NAMES, flockVelocity),
  waypoint: () => slotNow,
  mark: (ctx) => t('Slot · {meters} m', { meters: Math.round(ctx.me.flight.position.distanceTo(slotNow) * 0.05) }),
  // her last words in flight, each as its aid goes dark
  asides: [
    ...DIMS.map(([ring], k) => ({ line: [CAMPAIGN.dimLine, CAMPAIGN.dimRadar, CAMPAIGN.dimThreat, CAMPAIGN.dimWells][k], when: (_: SchoolContext, a: Attempt) => a.next >= ring })),
    { line: CAMPAIGN.certification, when: (_, a) => a.next >= CERTIFIED_AT },
  ],
};

/**
 * The Deal (18.6): Quill on the Ministry's channel while the Host flies to her cruiser (see
 * world/cruiser) holding station DEAL_AT, 1.1 km over the hole’s disk, its flank to the hull; the Host
 * signs by flying into the clamps on that flank (within CLAMP_CATCH of them on that flank's side, units, 300 m, slower
 * than CLAMP_CATCH_SPEED, units/s, 30 m/s: their arms draw the hull in over CLAMP_SECONDS), or
 * first asks for Spare, held in the Navy's clamps on the far flank, by holding within ASK_REACH of
 * him (units, 150 m) ASK_HOLD seconds (Quill answers, and the campaign remembers it, see Choice).
 * Over once the hull is clamped and every word is said; it never fails.
 */
const DEAL_AT = point(45000, 22000, 0);
const DEAL_CLAMP = CLAMP_AT.clone().add(DEAL_AT);
const SPARE_HELD = CLAMP_AT.clone().setZ(-CLAMP_AT.z).add(DEAL_AT);
const SPARE_CLAMPED = [SPARE_HELD];
const DEAL_FROM = DEAL_CLAMP.clone().add(point(0, 0, 30000));
export const DEAL_START = { at: [DEAL_FROM.x, DEAL_FROM.y, DEAL_FROM.z] as const, toward: [DEAL_CLAMP.x, DEAL_CLAMP.y, DEAL_CLAMP.z] as const };
const CLAMP_CATCH = 6000;
const CLAMP_CATCH_SPEED = 600;
const ASK_REACH = 3000;
const ASK_HOLD = 2;
const SPARE_NAME = ['Spare'];
const dealTurn = new THREE.Quaternion();
const heldStill = new THREE.Vector3();

const theDeal: Drill = {
  line: CAMPAIGN.deal,
  keys: ['turn', 'drive', 'brake'],
  arena: 'hole',
  autopilot: true,
  talks: true,
  enter(ctx, a, markers) {
    markers.clear();
    markers.bargeAt(DEAL_AT, dealTurn, cruiser);
    ctx.flock([SPARE_HELD], SPARE_NAME, heldStill);
    // a.lit: the clamps have the hull, since a.litAt, from where it was (a.site); a.told: Spare asked for
    a.lit = false;
    a.told = false;
  },
  done(ctx, a) {
    ctx.flock(SPARE_CLAMPED, SPARE_NAME, heldStill);
    if (!a.told && !a.lit && holdFor(ctx, a, ctx.me.flight.position.distanceTo(SPARE_HELD) < ASK_REACH, ASK_HOLD)) {
      a.told = true;
      ctx.choose('askedForSpare');
      ctx.say([QUILL.stray]);
    }
    if (!a.lit) {
      // on the near flank's side only: never through the hull from beside Spare on the far one
      if (ctx.me.flight.position.z < DEAL_AT.z || ctx.me.flight.position.distanceTo(DEAL_CLAMP) > CLAMP_CATCH || ctx.me.flight.velocity.length() > CLAMP_CATCH_SPEED) return false;
      a.lit = true;
      a.litAt = a.seconds;
      a.site.copy(ctx.me.flight.position);
    }
    const k = THREE.MathUtils.smoothstep(a.seconds - a.litAt, 0, CLAMP_SECONDS);
    stop(ctx);
    ctx.me.flight.position.lerpVectors(a.site, DEAL_CLAMP, k);
    return k >= 1;
  },
  leave: (ctx) => ctx.flock([], SPARE_NAME, heldStill),
  waypoint: (_, a) => (a.lit ? null : DEAL_CLAMP),
  mark: (ctx, a) => (a.lit ? t('Clamps · {n} %', { n: Math.round(100 * THREE.MathUtils.smoothstep(a.seconds - a.litAt, 0, CLAMP_SECONDS)) }) : t('Clamps · {m} m', { m: Math.round(ctx.me.flight.position.distanceTo(DEAL_CLAMP) * 0.05) })),
};

/**
 * The Host wakes (19.1, after the parade): for the first time since Rask's cellar the eyes are its
 * own, not a clone's, on couch 14 of the Ministry's tournament ship, where the Games keep their
 * Hosts (see campaign/scenes, 'couch'; world/couches). Its face it sees only as a glare in the lid's
 * glass: he does not know it (his name he gets at the first round's end, CAMPAIGN.remember). Pim, off to the side, says what she sees, and
 * the Host lies there a while longer, its head turned with the stick, before the link boots into
 * a clone again for the first round of the Games.
 */
const WAKE_SECONDS = 6;
const LINGER_SECONDS = 10;
const wake: Drill = {
  line: msg('Couch 14 opens on the Ministry’s ship. The light is too bright. No clone this time. These are your own eyes.'),
  keys: ['turn'],
  arena: 'ballroom',
  silent: true,
  sceneAfter: 'couch',
  enter(ctx) {
    stop(ctx);
    ctx.stage('couch');
  },
  done: (_, a) => a.seconds > WAKE_SECONDS,
};
const linger: Drill = {
  line: msg('These are your own hands. And in the lid’s glass is the face you only knew from your clones.'),
  keys: ['turn'],
  arena: 'ballroom',
  silent: true,
  sceneAfter: 'couch',
  done: (_, a) => a.seconds > LINGER_SECONDS,
};
const relink: Drill = {
  line: msg('The link boots into a clone in the Magpie, in the Rings. Your first round of the Games.'),
  keys: [],
  arena: 'ballroom',
  silent: true,
  sceneAfter: null,
  enter(ctx) {
    ctx.stage(null);
    stop(ctx);
  },
  done: (_, a) => a.seconds > CLAMP_SECONDS,
};

/** Plating II, from Crisp's people, on for Hello, Host (10.2): the plating's second step (see hullOf), at PLATING_TWO_PRICE. */
const fitPlatingTwo = (campaign: Campaign) => {
  if (campaign.parts.includes('platingTwo')) return;
  campaign.parts.push('platingTwo');
  buy(campaign, PLATING_TWO_PRICE);
};

/**
 * Debt Day (4.2): Ma Tally's collectors, COLLECTORS of skill COLLECTOR_SKILL, come for the hull over
 * Phobos's grooves beyond Stickney's rim one after another, the next once the one before is down
 * (see inTurns), fighting every ship they see (guards of the drill's point, see DrillActors.jumpers);
 * all of them shot down, and a Navy cutter hails (the next lines): the debt is bought, and from
 * then on the benefactor holds it (see Campaign.held). Measured against a Host of middling skill
 * (see src/test/jobsuite): six of 0.35 at once, four of them to shoot down, won none of 2 seeds;
 * three of 0.25 in turns, 3 of 3; with a shot heard on the sensors (see Ship.silent), the hull
 * worn down from fight to fight, three of 0.25 0 of 3, of 0.15 1 of 4, two of 0.2 3 of 3.
 */
const COLLECTORS = 2;
const COLLECTOR_SKILL = 0.2;
const COLLECTOR_NAMES = ['Docket', 'Lien', 'Arrears'];
const GROOVES = point(48000, phobosHeight(48000, 0) + 4000, 0);

const debtDay: Drill = {
  line: CAMPAIGN.debtDay,
  keys: ['turn', 'drive', 'fire'],
  arena: 'phobos',
  autopilot: false,
  music: 'fight',
  enter(ctx, a) {
    turnsStart(ctx, a);
    ctx.me.heat = 0;
    ctx.me.overheated = false;
  },
  done(ctx, a) {
    inTurns(ctx, a, COLLECTORS, 1, (count, before) => ctx.spawnJumpers(null, GROOVES, count, COLLECTOR_SKILL, COLLECTOR_NAMES.slice(before), 12000, true));
    return turnsDown(ctx, a) >= COLLECTORS;
  },
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: () => GROOVES,
  mark: (ctx, a) => t('Collectors down {n}/{needed}', { n: turnsDown(ctx, a), needed: COLLECTORS }),
};

/**
 * Groove Shoot (4.3): a camera drone of Lanes Watch films the hull flying a groove of the land
 * beyond Stickney's rim, under GROOVE_LOW (units, 60 m) over the ground and faster than
 * GROOVE_FAST (units/s, 20 m/s), for GROOVE_HOLD seconds without a break.
 */
const GROOVE_LOW = 1200;
const GROOVE_FAST = 400;
const GROOVE_HOLD = 30;
export const GROOVE_START = point(50000, phobosHeight(50000, -40000) + 800, -40000);

const grooveShoot: Drill = {
  line: CAMPAIGN.grooveShoot,
  keys: ['turn', 'drive', 'brake'],
  arena: 'phobos',
  autopilot: false,
  done(ctx, a) {
    const { position, velocity } = ctx.me.flight;
    const low = position.y - phobosHeight(position.x, position.z) < GROOVE_LOW;
    return holdFor(ctx, a, low && inGrooves(position.x, position.z) && velocity.length() > GROOVE_FAST, GROOVE_HOLD);
  },
  waypoint: (_, a) => (a.held > 0 ? null : GROOVE_START),
  mark: (ctx, a) => t('Low in a groove {seconds}/{needed} s · {meters} m over the ground', { seconds: Math.floor(a.held), needed: GROOVE_HOLD, meters: Math.round((ctx.me.flight.position.y - phobosHeight(ctx.me.flight.position.x, ctx.me.flight.position.z)) / 20) }),
};

/**
 * Pilot Episode (5.1): Lanes Watch's first show, which the Host is meant to win: a duel. The
 * Tallyman Red Ledger, of skill BOUNTY_SKILL, comes alone, his two wingmen holding back off
 * camera, fighting every ship he sees over Valhalla's craters (a guard of BOUNTY_FIELD, see
 * DrillActors.jumpers, and bountyInTurns); Red Ledger shot down ends it. Measured against a Host
 * of middling skill (see src/test/jobsuite): Red Ledger and both wingmen at once at 0.2 won 1 of
 * 4 seeds, at 0.1 6 of 8; the three one after the other, the hull worn down from fight to fight,
 * 2 of 6.
 */
const BOUNTY_NAMES = ['Red Ledger'];
const BOUNTY_SKILL = 0.1;
const BOUNTY_FIELD = point(-30000, callistoHeight(-30000, 20000) + 5000, 20000);

/**
 * A story's bounty fought in turns, as the campaign's rule for a band of foes has it (see
 * inTurns): `names` and `skills` in the order the raiders come, `wave` at a time, the next once
 * those flying are down, each guarding `field` and fighting every ship it sees; all of them down
 * wins. The target is the one named `target`; `arm` gives it a bot's gear of the Games once it
 * comes (Hollow Jack).
 */
function bountyInTurns(line: string, arena: ArenaId, field: THREE.Vector3, names: readonly string[], skills: readonly number[], wave: number, target: string, mark: (ctx: SchoolContext, a: Attempt, down: number, total: number) => string, arm = false): Drill {
  return {
    line,
    keys: ['turn', 'drive', 'fire'],
    arena,
    autopilot: false,
    music: 'fight',
    enter(ctx, a) {
      turnsStart(ctx, a);
      ctx.me.heat = 0;
      ctx.me.overheated = false;
    },
    done(ctx, a) {
      // the target comes alone: a turn of escorts ends short of it
      const turn = (before: number) => {
        const at = names.indexOf(target, before);
        return at === before ? 1 : at < 0 ? wave : Math.min(wave, at - before);
      };
      inTurns(ctx, a, names.length, turn, (count, before) => {
        ctx.spawnJumpers(null, field, count, skills.slice(before), names.slice(before), 12000, true);
        if (arm && names[before] === target) ctx.armLeader();
      });
      return turnsDown(ctx, a) >= names.length;
    },
    leave: (ctx) => ctx.removeJumpers(),
    waypoint: () => field,
    mark: (ctx, a) => mark(ctx, a, turnsDown(ctx, a), names.length),
  };
}

/** A bounty of Lanes Watch's at `arena`: raiders named `names` (the target first) of `skills`, guarding `field`, fighting every ship they see; the target shot down ends it. */
const bounty = (line: string, arena: ArenaId, field: THREE.Vector3, names: readonly string[], skills: number | readonly number[]): Drill => ({
  line,
  keys: ['turn', 'drive', 'fire'],
  arena,
  autopilot: false,
  music: 'fight',
  enter(ctx) {
    ctx.spawnJumpers(null, field, names.length, skills, names, 12000, true);
    ctx.me.heat = 0;
    ctx.me.overheated = false;
  },
  done: (ctx) => ctx.leaderDown,
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: () => field,
  mark: () => t('Bounty: {name}', { name: names[0] }),
});

const pilotEpisode = bountyInTurns(
  CAMPAIGN.pilotEpisode,
  'callisto',
  BOUNTY_FIELD,
  BOUNTY_NAMES,
  BOUNTY_NAMES.map(() => BOUNTY_SKILL),
  1,
  BOUNTY_NAMES[0],
  () => t('Bounty: {name}', { name: BOUNTY_NAMES[0] }),
);

/**
 * Last of the Tallymen (11.3): Ma Tally (skill LAST_TALLY_SKILL) and LAST_TALLY_ESCORTS escorts
 * (ESCORT_SKILL) round her last tug (see world/barge), moored over Iapetus's dark face, fighting
 * every ship they see: she sends her escorts first, one after the other, and comes herself once
 * they are down (see inTurns); all of them shot down wins. Measured against a Host of middling
 * skill (see src/test/jobsuite): Ma Tally of 0.55 and three escorts of 0.5 at once won none of
 * 3 seeds; as built, 3 of 3.
 */
const LAST_TALLY_SKILL = 0.5;
const LAST_TALLY_ESCORTS = 2;
const ESCORT_SKILL = 0.35;
const LAST_TALLY_FIELD = point(10000, -2000, -50000);
const TALLY_TUG_TURN = new THREE.Quaternion();
/** In the order they come: the escorts, then Ma Tally. */
const LAST_TALLY_NAMES = ['Docket', 'Lien', 'Ma Tally'];
const lastTallymen: Drill = {
  ...bounty(CAMPAIGN.lastTallymen, 'iapetus', LAST_TALLY_FIELD, LAST_TALLY_NAMES, ESCORT_SKILL),
  enter(ctx, a, markers) {
    turnsStart(ctx, a);
    markers.bargeAt(LAST_TALLY_FIELD.clone().setY(LAST_TALLY_FIELD.y - 3000), TALLY_TUG_TURN, tug);
    ctx.me.heat = 0;
    ctx.me.overheated = false;
  },
  done(ctx, a) {
    inTurns(ctx, a, LAST_TALLY_ESCORTS + 1, 1, (count, before) => ctx.spawnJumpers(null, LAST_TALLY_FIELD, count, before < LAST_TALLY_ESCORTS ? ESCORT_SKILL : LAST_TALLY_SKILL, LAST_TALLY_NAMES.slice(before), 12000, true));
    return turnsDown(ctx, a) > LAST_TALLY_ESCORTS;
  },
  mark: (ctx, a) => t('Tallymen {n}/{total}', { n: turnsDown(ctx, a), total: LAST_TALLY_ESCORTS + 1 }),
};

/**
 * Valhalla Sprint (5.3): SPRINT_COILS coils of the Ministry, which Lanes Watch leases for the show,
 * in a straight line across Valhalla's ridges along -x, SPRINT_GAP apart (units, 1 km), level at
 * SPRINT_OVER over the highest ground under the line; the clock starts at the first coil, and
 * every coil after it within SPRINT_TIME wins; each coil's core throws the ship on, a coil missed
 * starts it over.
 */
const SPRINT_COILS = 6;
const SPRINT_FROM = 62000;
const SPRINT_GAP = 20000;
const SPRINT_OVER = 2000;
export const SPRINT_TIME = 26;
/** The gold time (s): between a middling bot's 25 s and a sharp one's 21 s (see missions.test.ts). */
export const SPRINT_GOLD = 22;
const SPRINT_WAY = point(-1, 0, 0);
const SPRINT_HEIGHT = (() => {
  let highest = -Infinity;
  for (let x = -SPRINT_FROM; x <= SPRINT_FROM; x += 250) highest = Math.max(highest, callistoHeight(x, 0));
  return highest + SPRINT_OVER;
})();
export const SPRINT_COURSE = Array.from({ length: SPRINT_COILS }, (_, k) => point(SPRINT_FROM - (k + 1) * SPRINT_GAP, SPRINT_HEIGHT, 0));
export const SPRINT_START = { at: [SPRINT_FROM, SPRINT_HEIGHT, 0] as const, toward: [0, SPRINT_HEIGHT, 0] as const };

/**
 * A time trial through coils of the Ministry (Valhalla Sprint, Tiger Stripes): `points` flown in
 * order, each through its face along `normals`; the first counts only flown along its normal, so
 * a pilot coming back to start over turns first; the clock starts at the first coil, and every
 * coil after it within `time` wins; each coil's core throws the ship on along it, a coil missed
 * (`missed`) or the clock run out (`slow`) starts it over; within `gold` the job's gold is won.
 */
function timeTrial(spec: { line: string; arena: ArenaId; points: readonly THREE.Vector3[]; normals: readonly THREE.Vector3[]; time: number; gold: number; missed: string; slow: string; lay?: (field: AsteroidField) => { points: THREE.Vector3[]; normals: THREE.Vector3[] }; timeOf?: (points: readonly THREE.Vector3[]) => number }): Drill {
  // the last coil flown within the gold time this attempt: the gold is the job's only once the
  // drill counts (its clone lives on, see school's SURVIVE), never from an attempt lost after it
  let golden = false;
  // the limit of the course as laid (a courier run's, lifted clear of the field), else the trial's own
  let limit = spec.time;
  return {
    line: spec.line,
    gold: spec.gold,
    keys: ['drive', 'turn'],
    arena: spec.arena,
    music: 'fight',
    autopilot: true,
    enter(ctx, a, markers) {
      golden = false;
      // a course laid where the field lies (a courier run's), or the trial's fixed one
      const laid = spec.lay?.(ctx.field);
      a.points = laid?.points ?? spec.points.map((coil) => coil.clone());
      a.normals = laid?.normals ?? spec.normals.map((normal) => normal.clone());
      limit = laid && spec.timeOf ? spec.timeOf(laid.points) : spec.time;
      a.points.forEach((coil, i) => markers.ring(coil, a.normals[i]));
      markers.highlight(0);
    },
    done(ctx, a, markers) {
      if (a.next === 0 && ctx.me.flight.velocity.dot(a.normals[0]) <= 0) {
        a.side = NaN;
        return false;
      }
      const off = passRing(ctx, a);
      if (off === null) return false;
      if (off >= RING_RADIUS) {
        a.warned = true;
        return false;
      }
      markers.highlight(a.next);
      if (off < RING_RADIUS * CORE_SHARE) ctx.boost(a.normals[a.next - 1]);
      if (a.next === 1) a.clockFrom = a.seconds;
      if (a.next < a.points.length) return false;
      // the last coil within the gold time: the job's gold (see campaign/campaign, gold)
      golden = a.seconds - a.clockFrom <= spec.gold;
      return true;
    },
    leave: (ctx) => {
      if (golden) ctx.goldTime();
    },
    fail: (_, a) => (a.warned ? spec.missed : a.seconds - a.clockFrom > limit ? spec.slow : null),
    waypoint: (_, a) => a.points[a.next] ?? null,
    mark: (_, a) => (Number.isFinite(a.clockFrom) ? t('Coil {n}/{total} · {seconds} s left', { n: a.next + 1, total: a.points.length, seconds: Math.max(0, Math.ceil(limit - (a.seconds - a.clockFrom))) }) : t('Coil {n}/{total}', { n: a.next + 1, total: a.points.length })),
  };
}

/**
 * The courier runs (docs/campaign/STORY.md, "Side jobs at every place"): at each place of
 * COURIER_PLACES, once its first job is done, a contract on the star map: COURIER_BEACONS beacons
 * (the Ministry's coils) in order from the place's start, the first COURIER_FIRST ahead along the
 * way it faces, the next COURIER_GAP on each, weaving up to COURIER_WEAVE to either side (seeded
 * by the place), at the start's height, each lifted in steps of COURIER_LIFT until clear of the
 * field's pieces; flown as a time trial, its limit by the course's length (at COURIER_PACE,
 * units/s, well over what a middling bot flies), its gold time the place's own (COURIER_PLACES:
 * between what a middling bot and a sharp one fly there, measured in missions.test.ts, for air,
 * gravity and the lifts make each place its own).
 */
const COURIER_BEACONS = 6;
const COURIER_FIRST = 16000;
const COURIER_GAP = 14000;
const COURIER_WEAVE = 5000;
const COURIER_LIFT = 1000;
export const COURIER_PACE = 2800;
/** The places with a courier run, each with the job whose doing offers it (the place's first) and its gold time (s). */
export const COURIER_PLACES: readonly (readonly [ArenaId, MissionId, number])[] = [
  ['rheasilvia', 'rheasilvia', 21],
  ['occator', 'occator', 19],
  ['phobos', 'stickneyGrand', 15],
  ['callisto', 'pilotEpisode', 21],
  ['europa', 'dose', 17],
  ['io', 'fluxTubeRace', 19],
  ['ganymede', 'hollowJack', 19],
  ['titan', 'qualifyingHeat', 16],
  ['enceladus', 'plumeYacht', 18],
  ['iapetus', 'theRidge', 15],
  ['triton', 'geyserField', 15],
  ['pluto', 'heartRun', 15],
  ['haumea', 'haumeaRing', 16],
  ['eris', 'rungTwo', 16],
  ['lantern', 'granary', 18],
  ['granary', 'granary', 16],
  ['ballroom', 'parade', 17],
];

/** A place's courier course where `field` lies (see COURIER_PLACES), or as drawn before it is laid (null): its beacons and the way each is flown through. */
export function layCourier(field: AsteroidField | null, arena: ArenaId): { points: THREE.Vector3[]; normals: THREE.Vector3[] } {
  const start = arenaById(arena)!.start!;
  const from = new THREE.Vector3(...start.at);
  const way = new THREE.Vector3(...start.toward).sub(from).setY(0).normalize();
  const across = new THREE.Vector3(-way.z, 0, way.x);
  const r = new Randomizer(textSeed(`courier:${arena}`));
  const points = Array.from({ length: COURIER_BEACONS }, (_, k) => {
    const beacon = from.clone().addScaledVector(way, COURIER_FIRST + k * COURIER_GAP).addScaledVector(across, r.range(-1, 1) * COURIER_WEAVE);
    for (let lift = 0; field && lift < 40 && field.overlap(beacon, RING_RADIUS * 2); lift++) beacon.y += COURIER_LIFT;
    return beacon;
  });
  const normals = points.map((beacon, k) => beacon.clone().sub(k ? points[k - 1] : from).normalize());
  return { points, normals };
}

/** A courier course's length from its first beacon to its last (units), for its limit and its gold time. */
export const courierLength = (points: readonly THREE.Vector3[]) => points.slice(1).reduce((sum, beacon, k) => sum + beacon.distanceTo(points[k]), 0);

/** A courier course's limit (s): its length at COURIER_PACE; the course flown is laid on the place's field, lifted clear of its pieces, and takes the limit of its own length. */
export const courierLimit = (points: readonly THREE.Vector3[]) => Math.ceil(courierLength(points) / COURIER_PACE);

/** A courier run's limit and gold time at a place (s): the limit of its course as drawn (see courierLimit); the gold the place's own. */
export function courierTimes(arena: ArenaId): { time: number; gold: number } {
  return { time: courierLimit(layCourier(null, arena).points), gold: COURIER_PLACES.find(([place]) => place === arena)![2] };
}

/** A courier run's drill at a place: its time trial, laid on the place's own field. */
function courier(arena: ArenaId): Drill {
  return timeTrial({ line: CAMPAIGN.courier, arena, points: [], normals: [], ...courierTimes(arena), missed: CAMPAIGN.courierMissed, slow: CAMPAIGN.courierSlow, lay: (field) => layCourier(field, arena), timeOf: courierLimit });
}

/**
 * The ambushes (docs/campaign/STORY.md, "Side jobs at every place"): at each place of
 * COURIER_PLACES, once its first job is done, AMBUSHERS bandits of AMBUSH_SKILL (fewer or weaker at
 * the places of AMBUSH_EASED) lie in wait on the
 * client's lane, round the courier course's first beacon (clear of the place's ground) AMBUSH_HOLD
 * off it (units, 300 m), fighting every ship they see; all of them down wins.
 */
const AMBUSHERS = 3;
const AMBUSH_SKILL = 0.2;
/**
 * The places whose bandits are fewer or fly weaker, as measured against a Host of middling skill
 * with the hull it has when the ambush comes up (see src/test/jobsuite; seeds won of those flown,
 * flying stopped once the verdict was certain). Their number decides it, their skill hardly:
 * three of 0.2 won 0 of 3 seeds at Rheasilvia, Occator, Phobos, Europa, the Tug Yards and Titan,
 * 1 of 4 at Triton, 2 of 5 at Callisto, Enceladus, Iapetus and Granary, 3 of 9 at Io; three of 0.1
 * no better (0 of 3 at Rheasilvia, Occator, Callisto, Titan and Io). Two of 0.2 won 3 of 3 at the
 * Tug Yards, Enceladus, Iapetus, Triton and Granary, but 0 of 3 at Rheasilvia (with the mining
 * cutter, 400 m; of skill 0 too), 4 of 9 at Occator, 5 of 9 at Europa, 5 of 8 at Titan, 4 of 7
 * at Io, 1 of 4 at Phobos and 2 of 5 at Callisto (of 0.1 there 4 of 7 each, and 0 of 3 at
 * Europa); one of 0.2 won 4 of 4 or 5 of 5 at each of these seven.
 * At the Ballroom three of 0.2 won 1 of 4 seeds, of 0.1 3 of 3. At Pluto, Eris and the Lantern,
 * where raiders pressing the hull shove it into a spin, three of 0.2 won 1 of 4, 3 of 7 and 2 of
 * 6; one of 0.2 3 of 3, 4 of 4 and 4 of 4. Once a shot is heard on the sensors (see Ship.silent),
 * three of 0.1 won 2 of 5 at the Ballroom and three of 0.2 none of 3 at Haumea; two won both.
 */
const AMBUSH_EASED: Partial<Record<ArenaId, { bandits: number; skill: number }>> = { ballroom: { bandits: 2, skill: 0.1 }, haumea: { bandits: 2, skill: 0.2 }, rheasilvia: { bandits: 1, skill: 0.2 }, occator: { bandits: 1, skill: 0.2 }, phobos: { bandits: 1, skill: 0.2 }, callisto: { bandits: 1, skill: 0.2 }, europa: { bandits: 1, skill: 0.2 }, io: { bandits: 1, skill: 0.2 }, ganymede: { bandits: 2, skill: 0.2 }, titan: { bandits: 1, skill: 0.2 }, enceladus: { bandits: 2, skill: 0.2 }, iapetus: { bandits: 2, skill: 0.2 }, triton: { bandits: 2, skill: 0.2 }, granary: { bandits: 2, skill: 0.2 }, pluto: { bandits: 1, skill: 0.2 }, eris: { bandits: 1, skill: 0.2 }, lantern: { bandits: 1, skill: 0.2 } };
const AMBUSH_HOLD = 6000;
/** The bandits' names (never translated). */
const AMBUSH_NAMES = ['Rook', 'Jinx', 'Moth'];
const AMBUSH_PAY = 1000;
const AMBUSH_RATINGS = 80;

/** How many bandits lie in wait at a place, and of what skill. */
export const ambushAt = (arena: ArenaId) => AMBUSH_EASED[arena] ?? { bandits: AMBUSHERS, skill: AMBUSH_SKILL };

function ambush(arena: ArenaId): Drill {
  const { bandits, skill } = ambushAt(arena);
  return {
    line: CAMPAIGN.ambush,
    keys: ['turn', 'drive', 'fire'],
    arena,
    autopilot: false,
    music: 'fight',
    enter(ctx) {
      ctx.spawnJumpers(null, layCourier(ctx.field, arena).points[0], bandits, skill, AMBUSH_NAMES, AMBUSH_HOLD, true);
      ctx.me.heat = 0;
      ctx.me.overheated = false;
    },
    done: (ctx) => ctx.jumpersDown >= bandits,
    leave: (ctx) => ctx.removeJumpers(),
    waypoint: () => null,
    mark: (ctx) => t('Bandits {n}/{total}', { n: bandits - ctx.jumpersDown, total: bandits }),
  };
}

/**
 * The mining runs (docs/campaign/STORY.md, "Side jobs at every place"): at each place of
 * MINING_PLACES, where loose rock or ice drifts, once its first job is done: break rock with
 * MINE_CHARGES mining charges (see game/charges) and fly
 * MINE_ORE glints of its ore in (they spring from what breaks, as First Cut's, see glintsOf),
 * MINE_SECONDS from the first break, before the buyer's barge leaves; the clock run out starts it
 * over.
 */
const MINE_ORE = 12;
const MINE_CHARGES = 12;
const MINE_SECONDS = 90;
/** The places with loose rock or ice near their start (measured in missions.test.ts). */
export const MINING_PLACES: readonly ArenaId[] = ['rheasilvia', 'occator', 'ganymede', 'haumea', 'eris', 'granary'];
const MINE_PAY = 900;
const MINE_RATINGS = 60;

function miningRun(arena: ArenaId): Drill {
  return {
    line: CAMPAIGN.mining,
    keys: ['turn', 'drive', 'charge'],
    arena,
    autopilot: false,
    enter(ctx, a) {
      ctx.mining(MINE_CHARGES);
      // a.count: rocks broken before the attempt, a.jinks: breaks whose glints are out, a.next: ore taken
      a.count = ctx.rocksBroken;
      a.jinks = 0;
      a.next = 0;
      a.points = [];
      a.clockFrom = NaN;
      a.litAt = NaN;
      ctx.me.heat = 0;
      ctx.me.overheated = false;
    },
    done(ctx, a, markers) {
      while (a.jinks < ctx.rocksBroken - a.count) glintsOf(a, markers, ctx, ++a.jinks);
      // every charge gone and no rock broken: no clock runs, so a crate more
      crateWhenOut(ctx, a, a.jinks === 0, MINE_CHARGES);
      if (a.jinks > 0 && Number.isNaN(a.clockFrom)) a.clockFrom = a.seconds;
      takeGlint(ctx, a, markers);
      return a.next >= MINE_ORE;
    },
    fail: (_, a) => (a.seconds - a.clockFrom > MINE_SECONDS ? CAMPAIGN.miningSlow : null),
    waypoint: (ctx, a) => (a.points.length ? nearestOf(ctx, a.points) : nearestRock(ctx)),
    mark: (_, a) => (Number.isFinite(a.clockFrom) ? t('Ore {ore}/{needed} · {seconds} s left', { ore: a.next, needed: MINE_ORE, seconds: Math.max(0, Math.ceil(MINE_SECONDS - (a.seconds - a.clockFrom))) }) : t('Ore {ore}/{needed}', { ore: a.next, needed: MINE_ORE })),
  };
}

/** The courier runs as jobs: one per place, offered once its first job is done (see Mission.side), paying COURIER_PAY the first time. */
const COURIER_PAY = 800;
const COURIER_RATINGS = 60;
const couriers: Mission[] = COURIER_PLACES.map(([arena, after]) => ({ id: `courier:${arena}`, name: msg('Courier Run'), drills: [job(courier(arena))], pay: COURIER_PAY, ratings: COURIER_RATINGS, side: after, courier: arena }));
/** The mining runs as jobs: one per place of MINING_PLACES, offered as its courier run is. */
const miningRuns: Mission[] = MINING_PLACES.map((arena) => ({ id: `mining:${arena}`, name: msg('Mining Run'), drills: [job(miningRun(arena))], pay: MINE_PAY, ratings: MINE_RATINGS, side: COURIER_PLACES.find(([place]) => place === arena)![1], mining: arena }));
/** The ambushes as jobs: one per place of the courier runs, offered as they are. */
const ambushes: Mission[] = COURIER_PLACES.map(([arena, after]) => ({ id: `ambush:${arena}`, name: msg('Ambush'), drills: [job(ambush(arena))], pay: AMBUSH_PAY, ratings: AMBUSH_RATINGS, side: after, ambush: arena }));

/**
 * The bounties under Rask's counter (docs/campaign/STORY.md, "Under the counter"): at each place
 * of the courier runs, three wanted faces, one after the other, each offered once the one before
 * is done, the second only once the place's people count the Host as Known, the third as Trusted
 * (see campaign/standing). The target and its escorts (BOUNTY_TIERS) guard the courier course's
 * third beacon, fighting every ship they see; the last tier's target flies with a bot's gear of
 * the Games, the hook and the nanobots. The target shot down ends it.
 */
export const BOUNTY_TIERS: readonly { target: number; escorts: number; skill: number; pay: number; ratings: number }[] = [
  { target: 0.45, escorts: 1, skill: 0.4, pay: 1500, ratings: 100 },
  { target: 0.5, escorts: 2, skill: 0.35, pay: 2500, ratings: 150 },
  { target: 0.55, escorts: 3, skill: 0.4, pay: 4000, ratings: 250 },
];
/**
 * The wanted faces in the order of COURIER_PLACES (never translated): three a place whose people
 * count the Host (see campaign/standing), the second and third offered only as they trust it;
 * one where nobody does (the Ballroom, whose guests count nobody).
 */
const WANTED: readonly (readonly string[])[] = [
  ['Gravel Mae', 'Scrapjaw', 'Saint Abrasive'],
  ['Twitch Okono', 'The Dowager', 'Lucky Pell'],
  ['Corporal Nobody', 'Red Tibor', 'Halfprint'],
  ['Mother Static', 'Slick Ines', 'The Accountant'],
  ['Blue Fenn', 'Coldsnap', 'Widow Ardent'],
  ['Sulfur Pike', 'Ash Kowal', 'Brimstone Lu'],
  ['Hookhand Vos', 'Tug Thief Dara', 'Old Leverage'],
  ['Methane Joe', 'Pit Boss Sorrel', 'Throttle'],
  ['Geyser Kim', 'Brightwork', 'Yacht Killer'],
  ['Halfface Rue', 'Soot', 'The Ridge Saint'],
  ['Admiral Nobody', 'Frostbite Cole', 'Plume'],
  ['Heartbreak Wu', 'Charon’s Coin', 'Tombaugh'],
  ['Spinner', 'Egg Thief Imre', 'Tumble'],
  ['Last Rung', 'Dysnomia Jane', 'Hollow Ruth'],
  ['Kiln Rat', 'Lantern Moll', 'Glow'],
  ['Feeder Fang', 'Snowball', 'The Harvester'],
  ['Gala Crasher'],
];
/** The places of the bounties in an air thick enough to hide a wing: a face there keeps one escort fewer, its gang unable to hold formation where it cannot see itself. */
const HAZE_PLACES: readonly ArenaId[] = ['titan'];
/**
 * The faces flown weaker than their tier at a place, as measured against a Host of middling skill
 * with the hull it has when the bounty comes up (see src/test/jobsuite): the target's and its
 * escorts' skill and, where given, how many escorts fly with it, by tier (null: the tier's own).
 * A face with two escorts or more is a coin thrown for that Host in the first chapters, with one
 * it wins mostly; their skill counts far less than their number. A third tier stays the hardest
 * of its place: its face flies with the hook and the nanobots.
 * Rheasilvia and Occator, flown with the mining cutter (400 m): at the tiers' own 0 of 3 seeds won
 * (Occator's first 1 of 4); the face of 0.1 to 0.35 with one escort of 0 to 0.2, 2 of 5 or 0 of
 * 3; the face alone, of 0.2, 0.3 and 0.4, 4 of 4 each.
 * Phobos's second and third (0.15 and 0.2, escorts of 0.1 and 0.15): at the tiers' own 0 of 3 and
 * 2 of 5, with two and three escorts 4 of 5 and 3 of 7 (with two 2 of 6), the third with one 4 of 6.
 * Callisto's second and third (0.35 and 0.4, escorts of 0.2 and 0.25): at the tiers' own 3 of 9
 * and 5 of 11; with their escorts 1 of 4 and 2 of 5; with one escort 3 of 3 (4 of 6 on seven) and
 * 4 of 6. Europa's second and third (0.4 and 0.45, one escort of 0.15 and 0.2): at the tiers' own
 * 3 of 9 and 0 of 3; as set here 4 of 4 and 4 of 5. Io's second (0.4, one escort of 0.3): at the
 * tier's own 3 of 7, at 0.45 with one escort of 0.3 16 of 25, with one of 0.2 16 of 24, at 0.4
 * (one escort of 0.3) 16 of 22; its third (0.45 alone, with the hook): at the tier's own
 * 0 of 3, with two escorts of 0.3 1 of 4, with one 4 of 7 and 2 of 5, with one of 0.2 1 of 5,
 * alone 4 of 5. Titan's second and third (0.45, escorts of 0.3, one fewer in the haze): at the
 * tiers' own 3 of 7 and 0 of 3; as set here 3 of 4 and 4 of 4. Iapetus's second (0.45, one escort of
 * 0.3): at the tier's own 1 of 4, as set here 4 of 4. The Tug Yards' and Iapetus's third (0.45,
 * escorts of 0.3, at Iapetus two of them): at the tier's own 2 of 5 and 1 of 4; as set here 4 of 4
 * and 4 of 5. The Lantern's third with three escorts of 0.35: 5 of 6, then 2 of 5; with two 4 of 4.
 * The first faces at Phobos (Corporal Nobody), Callisto (Mother Static), Europa (Blue Fenn) and Io
 * (Sulfur Pike) with their escorts: at the tier's own a Host of middling skill won 1 of 4 seeds at
 * Europa, none of 3 at Io and 2 of 7 at Callisto; Phobos at 0.2 and 0.2 4 of 9, at 0.2 and 0.1 3 of
 * 8; Europa at 0.4 and 0.35 2 of 7. As set here: 6 of 6 at Phobos, 6 of 8 at Callisto, 6 of 9 at Europa.
 * The third face at the Lantern (Glow), in a field with nothing to hide behind: at the tier's own
 * 1 of 4 seeds won (1 of 6 on more), at 0.45 and 0.35 5 of 6.
 * Once raiders pressing the hull shove it into a spin: Callisto's second and third with one escort
 * 2 of 5 and 1 of 4, alone 3 of 3 each; Io's first with one 2 of 5, alone 3 of 3; Titan's third
 * with two escorts in the haze 1 of 4, with one 3 of 3.
 * Once a shot is heard on the sensors (see Ship.silent): Phobos's second with two escorts 2 of 5,
 * with one 4 of 4 and more; Rheasilvia's third at 0.4 1 of 4, at 0.3 won; Europa's first with its
 * escort 2 of 5 (at 0.3 and 0.15 1 of 4), alone; the Tug Yards' third with three escorts 2 of 5,
 * with two won (see src/test/jobsuite for the seeds of the last run).
 * With a hand of its own for every flight (see src/test/jobhost, HAND_VARIES): Europa's third with
 * one escort 1 of 10, alone 9 of 9; Io's second with one 18 of 29, alone 12 of 12.
 */
const FACES_EASED: Partial<Record<ArenaId, readonly ({ target: number; skill: number; escorts?: number } | null)[]>> = {
  rheasilvia: [{ target: 0.2, skill: 0, escorts: 0 }, { target: 0.3, skill: 0, escorts: 0 }, { target: 0.3, skill: 0, escorts: 0 }],
  occator: [{ target: 0.2, skill: 0, escorts: 0 }, { target: 0.3, skill: 0, escorts: 0 }, { target: 0.4, skill: 0, escorts: 0 }],
  phobos: [{ target: 0.1, skill: 0.1 }, { target: 0.15, skill: 0.1, escorts: 1 }, { target: 0.2, skill: 0.15, escorts: 1 }],
  callisto: [{ target: 0.3, skill: 0.2 }, { target: 0.35, skill: 0.2, escorts: 0 }, { target: 0.4, skill: 0.25, escorts: 0 }],
  europa: [{ target: 0.35, skill: 0.2, escorts: 0 }, { target: 0.4, skill: 0.15, escorts: 1 }, { target: 0.45, skill: 0.2, escorts: 0 }],
  io: [{ target: 0.4, skill: 0.35, escorts: 0 }, { target: 0.4, skill: 0.3, escorts: 0 }, { target: 0.45, skill: 0.3, escorts: 0 }],
  ganymede: [null, null, { target: 0.45, skill: 0.3, escorts: 2 }],
  titan: [null, { target: 0.45, skill: 0.3 }, { target: 0.45, skill: 0.3, escorts: 2 }],
  iapetus: [null, { target: 0.45, skill: 0.3, escorts: 1 }, { target: 0.45, skill: 0.3, escorts: 2 }],
  lantern: [null, null, { target: 0.45, skill: 0.35, escorts: 2 }],
};
/** How many escorts fly with the face of a tier (0, 1, 2) at a place. */
const escortsOf = (arena: ArenaId, tier: number) => (FACES_EASED[arena]?.[tier]?.escorts ?? BOUNTY_TIERS[tier].escorts) - (HAZE_PLACES.includes(arena) ? 1 : 0);
function wanted(arena: ArenaId, name: string, tier: number): Drill {
  const { target, skill } = FACES_EASED[arena]?.[tier] ?? BOUNTY_TIERS[tier];
  const escorts = escortsOf(arena, tier);
  // the field they guard is laid where the place's field lies, as the attempt begins
  const field = new THREE.Vector3();
  const drill = bounty(CAMPAIGN.wanted, arena, field, [name, ...AMBUSH_NAMES, 'Wick', 'Burr'].slice(0, 1 + escorts), [target, skill]);
  return {
    ...drill,
    enter(ctx, a, markers) {
      field.copy(layCourier(ctx.field, arena).points[2]);
      drill.enter!(ctx, a, markers);
      if (tier === BOUNTY_TIERS.length - 1) ctx.armLeader();
    },
  };
}

/** The bounties as jobs: three at each place of the courier runs whose people count the Host, one where nobody does (see BOUNTY_TIERS, WANTED). */
const bounties: Mission[] = COURIER_PLACES.flatMap(([arena, after], p) =>
  WANTED[p].map((name, tier): Mission => ({
    id: `bounty:${arena}:${tier + 1}`,
    name: msg('Bounty'),
    drills: [job(wanted(arena, name, tier))],
    pay: BOUNTY_TIERS[tier].pay,
    ratings: BOUNTY_TIERS[tier].ratings,
    side: tier ? `bounty:${arena}:${tier}` : after,
    bounty: { place: arena, tier: tier + 1 },
    standing: tier,
  })),
);
/** The face wanted by a bounty (see WANTED), for the star map's poster. */
export const wantedName = (mission: Mission) => (mission.bounty ? WANTED[COURIER_PLACES.findIndex(([place]) => place === mission.bounty!.place)][mission.bounty.tier - 1] : '');
/** Whether the face wanted by a bounty flies with escorts, for the poster's "and friends". */
export const wantedFriends = (mission: Mission) => !!mission.bounty && escortsOf(mission.bounty.place, mission.bounty.tier - 1) > 0;

/**
 * The smuggling runs under Rask's counter (docs/campaign/STORY.md, "Under the counter"): at each
 * place of the courier runs, once its people count the Host as Known, cargo for the courier
 * course's last beacon, the drop. Two of the Ministry's patrol cutters circle beside the straight
 * lane to it (SMUGGLE_PATROLS, SMUGGLE_ASIDE off the lane, SMUGGLE_CIRCLE round), so that a ship
 * coasting along the lane passes them farther than SILENT_RANGE (1 km) and nearer than
 * SMUGGLE_SIGHT. Their drives burn, so the Host's sensors mark them from the start of the lane,
 * wherever no rock hides them, and the Host knows when to go silent. Silent, it slips by, though a patrol within SILENT_RANGE sees it all the same;
 * hot (its drive burning, or fired within SILENT_AFTER), a patrol within SMUGGLE_SIGHT sees it.
 * Seen, the attempt starts over, from the lane's start. Held at the drop within
 * SMUGGLE_REACH, slower than SMUGGLE_REST for SMUGGLE_HOLD seconds, the cargo is handed over;
 * SMUGGLE_SECONDS for all of it.
 */
export const SMUGGLE_PATROLS = [0.55, 0.9] as const;
export const SMUGGLE_ASIDE = 32000;
export const SMUGGLE_CIRCLE = 8000;
export const SMUGGLE_SIGHT = 40000;
const SMUGGLE_ORBIT = 60;
const SMUGGLE_REACH = 6000;
const SMUGGLE_REST = 200;
const SMUGGLE_HOLD = 3;
const SMUGGLE_SECONDS = 240;
const SMUGGLE_PAY = 1400;
const SMUGGLE_RATINGS = 60;
const PATROL_NAMES = ['Patrol Vigil', 'Patrol Census'];

/** A smuggling run's lane at a place: its start, its drop, and the patrols' centers beside it (lifted clear of the field's pieces where `field` lies). */
export function smuggleLane(field: AsteroidField | null, arena: ArenaId): { from: THREE.Vector3; drop: THREE.Vector3; patrols: THREE.Vector3[] } {
  const start = arenaById(arena)!.start!;
  const from = new THREE.Vector3(...start.at);
  const drop = layCourier(field, arena).points[COURIER_BEACONS - 1];
  const way = drop.clone().sub(from).setY(0).normalize();
  const across = new THREE.Vector3(-way.z, 0, way.x);
  const patrols = SMUGGLE_PATROLS.map((share, k) => {
    const center = new THREE.Vector3().lerpVectors(from, drop, share).addScaledVector(across, k % 2 ? -SMUGGLE_ASIDE : SMUGGLE_ASIDE);
    for (let lift = 0; field && lift < 40 && field.overlap(center, SMUGGLE_CIRCLE + RING_RADIUS); lift++) center.y += COURIER_LIFT;
    return center;
  });
  return { from, drop, patrols };
}

/** Where each patrol cutter is `seconds` into the attempt: round its center, the two half a turn apart. */
export function patrolsAt(patrols: readonly THREE.Vector3[], seconds: number, out: THREE.Vector3[]) {
  patrols.forEach((center, k) => {
    const angle = (seconds / SMUGGLE_ORBIT) * 2 * Math.PI + k * Math.PI;
    out[k].set(center.x + cos(angle) * SMUGGLE_CIRCLE, center.y, center.z + sin(angle) * SMUGGLE_CIRCLE);
  });
}

function smuggling(arena: ArenaId): Drill {
  let lane: ReturnType<typeof smuggleLane> | null = null;
  const cutters = SMUGGLE_PATROLS.map(() => new THREE.Vector3());
  const patrolVelocity = new THREE.Vector3();
  return {
    line: CAMPAIGN.smuggle,
    keys: ['drive', 'turn', 'slide'],
    arena,
    autopilot: false,
    enter(ctx, a, markers) {
      lane = smuggleLane(ctx.field, arena);
      // every attempt from the lane's start, at rest: one begun again where the last was seen would be seen again at once
      ctx.me.flight.position.copy(lane.from);
      stop(ctx);
      markers.zone(lane.drop, SMUGGLE_REACH);
      patrolsAt(lane.patrols, 0, cutters);
      ctx.flock(cutters, PATROL_NAMES, patrolVelocity, true);
      // a.warned: a patrol saw the ship hot
      a.warned = false;
      a.held = 0;
    },
    done(ctx, a) {
      patrolsAt(lane!.patrols, a.seconds, cutters);
      ctx.flock(cutters, PATROL_NAMES, patrolVelocity, true);
      // a hot ship is seen within SMUGGLE_SIGHT, a silent one too within SILENT_RANGE (see Ship.detectable)
      const sight = ctx.me.silent(ctx.now) ? SILENT_RANGE : SMUGGLE_SIGHT;
      if (cutters.some((cutter) => cutter.distanceTo(ctx.me.flight.position) < sight)) a.warned = true;
      a.held = ctx.me.flight.position.distanceTo(lane!.drop) <= SMUGGLE_REACH && ctx.me.flight.velocity.length() < SMUGGLE_REST ? a.held + ctx.dt : 0;
      return a.held >= SMUGGLE_HOLD;
    },
    fail: (_, a) => (a.warned ? CAMPAIGN.smuggleSeen : a.seconds > SMUGGLE_SECONDS ? CAMPAIGN.smuggleSlow : null),
    leave: (ctx) => ctx.flock([], PATROL_NAMES, patrolVelocity),
    waypoint: () => lane?.drop ?? null,
    mark: (ctx) => (ctx.me.silent(ctx.now) ? t('Drop · running silent') : t('Drop · running hot')),
  };
}

/**
 * The Pit under the Gullet (docs/campaign/STORY.md, "The Pit"): waves of the Pit's fighters (see
 * campaign/gullet, pitWave) over the crater floor before Occator's terrace, round the courier
 * course's fourth beacon, every one against the Host, each wave spawned once the last is down;
 * the night ends when the clone does (see CampaignRun.cloneLost), its waves cleared counted by pitCleared.
 */
const PIT_FIGHTERS = ['Gristle', 'Molar', 'Nine Lives', 'Cinder', 'Ratchet'];
let pitCleared = 0;
/** The waves cleared in the Pit tonight. */
export const pitWaves = () => pitCleared;
const pitAt = new THREE.Vector3();
const pitNight: Drill = {
  line: CAMPAIGN.pitNight,
  keys: ['turn', 'drive', 'fire'],
  arena: 'occator',
  autopilot: false,
  music: 'fight',
  enter(ctx) {
    pitCleared = 0;
    pitAt.copy(layCourier(ctx.field, 'occator').points[3]);
    const { count, skill } = pitWave(1);
    ctx.spawnJumpers(null, pitAt, count, skill, PIT_FIGHTERS, 12000, true);
    ctx.me.heat = 0;
    ctx.me.overheated = false;
  },
  done(ctx) {
    if (ctx.jumpersDown < pitWave(pitCleared + 1).count) return false;
    pitCleared++;
    const { count, skill } = pitWave(pitCleared + 1);
    ctx.spawnJumpers(null, pitAt, count, skill, PIT_FIGHTERS, 12000, true);
    return false;
  },
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: () => pitAt,
  mark: (ctx) => t('Wave {n} · {left} left', { n: pitCleared + 1, left: pitWave(pitCleared + 1).count - ctx.jumpersDown }),
};
/** A night in the Pit, from the Gullet: never done, never the story's (see Mission.pit). */
const pit: Mission = { id: 'pit', name: msg('The Pit'), drills: [job(pitNight, KESH.pit)], pay: 0, pit: true };

/** The smuggling runs as jobs: one at each place of the courier runs with a people of its own, offered once they count the Host as Known. */
const smugglingRuns: Mission[] = COURIER_PLACES.filter(([arena]) => PLACE_PEOPLE[arena]).map(([arena, after]) => ({ id: `smuggle:${arena}`, name: msg('Smuggling Run'), drills: [job(smuggling(arena))], pay: SMUGGLE_PAY, ratings: SMUGGLE_RATINGS, side: after, smuggle: arena, standing: 1 }));

/**
 * Pest control (docs/campaign/STORY.md, "Pest control"): Kesh's job for the Rockborn at Occator,
 * once Occator is reached. The warren (see world/warren), an old gallery overrun by rats, is
 * vented from outside: a beam that ends within VALVE_REACH of a valve's lock opens it, and it stays
 * open until it sticks shut again on its own (VALVE_STICK, from the attempt's seed), to be shot
 * open once more. The sector's pressure falls as campaign/vent works it out from the valves open,
 * shown on the mark; once it has stood below P_FAINT for RAT_SECONDS the rats are dead and the job
 * is done. No clock: the sealed gallery never takes air back in. Its frost plumes show at the open
 * valves, as thick as the pressure still pushes.
 */
const VALVE_REACH = 80;
const PEST_PAY = 1200;
const PEST_RATINGS = 80;
/** Where the job's clone starts: 400 m off the warren on the crater's side, 100 m up, facing it. */
const PEST_START = { at: WARREN_AT.clone().add(point(0, 1900, -8000)).toArray(), toward: WARREN_AT.toArray() } as const;
const WARREN_TURN = new THREE.Quaternion();
/** The valves' locks in the world, and the frost plume's size at the full pressure (units, 6 m). */
const VALVES_AT = VALVE_LOCKS.map((lock) => lock.clone().add(WARREN_AT));
const PLUME = 120;
/** Scratch: the valves shut now. */
const valvesShut: THREE.Vector3[] = [];
function pestControl(): Drill {
  // the sector's pressure (kPa), when each valve sticks shut again (attempt seconds), the beams seen, the seconds below P_FAINT
  const sector = { pressure: P0, shutAt: [] as number[], strikes: 0, faint: 0, plumes: [] as THREE.Sprite[], r: new Randomizer(1) };
  const opened = (a: Attempt) => {
    let open = 0;
    for (const at of sector.shutAt) if (at > a.seconds) open++;
    return open;
  };
  return {
    line: CAMPAIGN.vent,
    keys: ['turn', 'drive', 'fire'],
    arena: 'occator',
    autopilot: false,
    enter(ctx, _, markers) {
      markers.iceTugAt(0, WARREN_AT, WARREN_TURN, warren);
      sector.pressure = P0;
      sector.shutAt = VALVES_AT.map(() => -Infinity);
      sector.strikes = markers.strikes;
      sector.faint = 0;
      sector.r = new Randomizer(textSeed('warren'));
      sector.plumes = VALVES_AT.map((valve) => {
        const plume = markers.frost(valve);
        plume.visible = false;
        return plume;
      });
      ctx.me.heat = 0;
      ctx.me.overheated = false;
    },
    done(ctx, a, markers) {
      // a beam on a lock shut opens it, for as long as it holds
      if (markers.strikes !== sector.strikes) {
        sector.strikes = markers.strikes;
        VALVES_AT.forEach((valve, k) => {
          if (sector.shutAt[k] <= a.seconds && markers.strike.distanceTo(valve) < VALVE_REACH) sector.shutAt[k] = a.seconds + sector.r.range(VALVE_STICK[0], VALVE_STICK[1]);
        });
      }
      // one stuck shut again this step: Nicole says so
      if (sector.shutAt.some((at) => at <= a.seconds && at > a.seconds - ctx.dt)) ctx.urge(CAMPAIGN.ventShut);
      sector.pressure = vent(sector.pressure, opened(a), ctx.dt);
      if (sector.pressure < P_FAINT) sector.faint += ctx.dt;
      sector.plumes.forEach((plume, k) => {
        plume.visible = sector.shutAt[k] > a.seconds;
        plume.scale.setScalar(PLUME * (0.3 + sector.pressure / P0));
      });
      return sector.faint >= RAT_SECONDS;
    },
    waypoint: (ctx, a) => {
      valvesShut.length = 0;
      for (let k = 0; k < VALVES_AT.length; k++) if (sector.shutAt[k] <= a.seconds) valvesShut.push(VALVES_AT[k]);
      return nearestOf(ctx, valvesShut) ?? WARREN_AT;
    },
    mark: (_, a) => {
      const gauge = t('Sector {kpa} kPa · valves open {open}/{total}', { kpa: Math.round(sector.pressure), open: opened(a), total: VALVES });
      return sector.faint > 0 ? `${gauge} · ${t('rats {seconds} s', { seconds: Math.max(0, Math.ceil(RAT_SECONDS - sector.faint)) })}` : gauge;
    },
  };
}
const pestControlJob: Mission = { id: 'pestControl', name: msg('Pest Control'), drills: [retort('rats', KESH.pests, 'occator'), job(pestControl(), RASK.binders), said(CAMPAIGN.ventDone, 'occator'), said(KESH.pestsDone, 'occator')], pay: PEST_PAY, ratings: PEST_RATINGS, side: 'occator', pest: 'occator', start: PEST_START };

/**
 * Kesh's Cave (docs/campaign/STORY.md, "What people need"): the cave her husband never got. BORES
 * boreholes in the first cliff beside the market, one of them loaded by him long ago: the clone
 * holds still within BORE_REACH (units, 32 m) of each in turn for BORE_HOLD while the gel is pressed in (at the
 * last only the wire is joined), then has BORE_FUSE to get clear; they go off one after the other,
 * BORE_GAP apart, each with a mining charge's blast (see game/charges). Done once the last has
 * gone off and the clone still flies. No clock but the fuse; a lost clone keeps the holes filled.
 */
const BORE_REACH = 650;
const BORE_HOLD = 2;
const BORE_FUSE = 15;
const BORE_GAP = 0.5;
/** How long after the last blast the job ends (s): the rubble seen flying. */
const BORE_WATCH = 4;
/** How far before the rock the clone's mark for a hole stands (units, 2 m), and the rubble a hole throws: how many pieces, how fast (units/s, 8 to 25 m/s); the holes stand 65 m apart, so none is in reach at another. */
const BORE_LAMP = 40;
const BORE_RUBBLE = 5;
const RUBBLE_SPEED = [160, 500] as const;
/** The holes, in two rows up the cliff from the market outwards: where along the wall (units) and at which share of the cliff's rise; the mark before each. */
export const BORES: readonly THREE.Vector3[] = [[2400, 0.65], [3700, 0.65], [5000, 0.65], [5000, 0.85], [3700, 0.85], [2400, 0.85]].map(([w, share]) => {
  const hole = onFace(1, w, share);
  return onPlace(hole.x - BORE_LAMP, hole.y, w);
});
/** Where the clone is sent to watch from: 600 m out over the terrace, twice as far as a charge's blast reaches and more. */
export const BORE_CLEAR = onPlace(CLIFF_X - 11000, TERRACE + 4500, 3700);
const BORE_START = { at: BORE_CLEAR.toArray(), toward: BORES[1].toArray() } as const;

const boreCave: Drill = {
  line: CAMPAIGN.bore,
  keys: ['turn', 'drive', 'brake'],
  arena: 'occator',
  autopilot: true,
  enter(_, a, markers) {
    markers.clear();
    a.points = BORES.map((lamp) => lamp.clone());
    for (const lamp of a.points) markers.borehole(lamp, onPlace(-1, 0, 0), BORE_LAMP);
    // the holes a lost clone filled stay filled (see keep); the last is wired up again
    a.next = Math.min(a.kept[0] ?? 0, BORES.length - 1);
    for (let i = 0; i < a.next; i++) markers.lightBeacon(i);
    // a.litAt: when the fuse was lit; a.count: the holes gone off
    a.litAt = NaN;
    a.count = 0;
  },
  keep: (_, a) => [a.next],
  asides: [{ line: CAMPAIGN.boreHis, when: (_, a) => a.next === BORES.length - 1 }],
  done(ctx, a, markers) {
    if (a.next < BORES.length) {
      const filled = holdFor(ctx, a, ctx.me.flight.position.distanceTo(a.points[a.next]) < BORE_REACH, BORE_HOLD);
      markers.chargeBeacon(a.next, Math.min(1, a.held / BORE_HOLD));
      if (!filled) return false;
      markers.lightBeacon(a.next);
      a.held = 0;
      a.next++;
      if (a.next < BORES.length) return false;
      a.litAt = a.seconds;
      ctx.urge(CAMPAIGN.boreClear);
    }
    const since = a.seconds - a.litAt - BORE_FUSE;
    while (a.count < BORES.length && since >= a.count * BORE_GAP) {
      const hole = a.points[a.count];
      const r = new Randomizer(textSeed(`bore ${a.count}`));
      // the rock leaves along the hole, out of the cliff towards the crater
      // each piece starts clear of the cliff by its own size: one that touches rock is gone
      for (let i = 0; i < BORE_RUBBLE; i++) {
        const size = r.range(40, 160);
        const out = onPlace(-1, r.range(-0.3, 0.6), r.range(-0.6, 0.6)).normalize();
        markers.debris(onPlace(-1, 0, 0).multiplyScalar(size * DEBRIS_FILL).add(hole), out.multiplyScalar(r.range(...RUBBLE_SPEED)), size);
      }
      ctx.blast(hole);
      a.count++;
    }
    return a.count === BORES.length && since >= (BORES.length - 1) * BORE_GAP + BORE_WATCH && ctx.me.alive;
  },
  waypoint: (_, a) => a.points[a.next] ?? BORE_CLEAR,
  warn: (_, a) => a.next >= BORES.length && a.count < BORES.length,
  mark: (ctx, a) =>
    a.next >= BORES.length
      ? t('GET CLEAR · {seconds} s', { seconds: Math.max(0, Math.ceil(a.litAt + BORE_FUSE - a.seconds)) })
      : a.held > 0
        ? t('Filling borehole {n}/{total}: hold still', { n: a.next + 1, total: BORES.length })
        : t('Borehole {n}/{total} · {m} m', { n: a.next + 1, total: BORES.length, m: Math.round(ctx.me.flight.position.distanceTo(a.points[a.next]) * 0.05) }),
};
const keshsCave: Mission = { id: 'keshsCave', name: msg('Kesh’s Cave'), drills: [job(boreCave, KESH.boreBrief), said(CAMPAIGN.boreDone, 'occator'), said(KESH.boreDone, 'occator')], pay: 0, side: 'occator', need: { who: 'kesh', place: 'occator' }, fit: meet('kesh'), start: BORE_START };

/**
 * Stunt Double (docs/campaign/STORY.md, "Stunt deaths"): Bellamy Crisp pays the Host, once
 * Colateral Cola has signed it (Swing Shift), to crash into the brand's new billboard at the tug
 * yards for an ad: nose first at STUNT_SPEED or faster. The crash is the shot; the clone dies of it
 * as it would, and its print is booked as any other, and Crisp's lawyers bill the board's repair
 * (STUNT_BILL on the debt): a net loss, and the feeds love it.
 */
const STUNT_SPEED = 2000;
/** Scratch: the hull off the billboard, that along the billboard's own axes, and the turn into them. */
const stuntOff = new THREE.Vector3();
const stuntAcross = new THREE.Vector3();
const stuntTurn = new THREE.Quaternion();
const STUNT_BILL = 400;
const STUNT_PAY = 300;
const STUNT_RATINGS = 200;
/** Where the billboard stands: 1.5 km ahead of the yards' start along its way, lifted clear of the yard's ice. */
const STUNT_AHEAD = 30000;
function billboardAt(field: AsteroidField | null): { at: THREE.Vector3; turn: THREE.Quaternion } {
  const start = arenaById('ganymede')!.start!;
  const from = point(...start.at);
  const way = point(...start.toward).sub(from).setY(0).normalize();
  const at = from.clone().addScaledVector(way, STUNT_AHEAD);
  while (field?.overlap(at, BILLBOARD_HALF.x * 1.5)) at.y += 2000;
  // its face (+z) towards where the clone comes from
  const turn = setFromAxisAngle(new THREE.Quaternion(), point(0, 1, 0), atan2(-way.x, -way.z));
  return { at, turn };
}
function stunt(): Drill {
  const board = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), face: new THREE.Vector3() };
  return {
    line: CRISP.stunt,
    keys: ['turn', 'drive'],
    arena: 'ganymede',
    autopilot: false,
    flying: true,
    enter(ctx, _a, markers) {
      Object.assign(board, billboardAt(ctx.field));
      board.face.set(0, 0, 1).applyQuaternion(board.turn);
      markers.iceTugAt(0, board.at, board.turn, colaBillboard);
    },
    // into its face, nose first and fast: within its edges and a ship's length of its face, closing at
    // STUNT_SPEED (a.lit), the bill booked once; the clone killed by it is the shot: the next one's
    // attempt keeps it (see keep) and counts as it lives
    done(ctx, a) {
      if (a.kept[0] === 1) return a.jinks++ > 0;
      const off = stuntOff.copy(ctx.me.flight.position).sub(board.at);
      const into = -ctx.me.flight.velocity.dot(board.face);
      const across = stuntAcross.copy(off).applyQuaternion(stuntTurn.copy(board.turn).invert());
      const reach = ctx.me.radius;
      if (!a.lit && off.dot(board.face) < BILLBOARD_HALF.z + 700 && off.dot(board.face) > 0 && Math.abs(across.x) < BILLBOARD_HALF.x + reach && Math.abs(across.y) < BILLBOARD_HALF.y + reach && into >= STUNT_SPEED) {
        a.lit = true;
        ctx.owe(STUNT_BILL);
      }
      return a.lit;
    },
    keep: (_ctx, a) => [a.lit || a.kept[0] === 1 ? 1 : 0],
    waypoint: () => board.at,
    mark: (ctx) => t('Billboard · {speed} m/s, Crisp wants {stunt}', { speed: Math.round(ctx.me.flight.velocity.length() * 0.05), stunt: STUNT_SPEED * 0.05 }),
  };
}
const stuntDouble: Mission = { id: 'stuntDouble', name: msg('Stunt Double'), drills: [stunt(), said(CRISP.stuntDone, 'ganymede'), said(CAMPAIGN.stuntDone, 'ganymede')], pay: STUNT_PAY, ratings: STUNT_RATINGS, side: 'swingShift' };

const valhallaSprint = timeTrial({ line: CAMPAIGN.valhallaSprint, arena: 'callisto', points: SPRINT_COURSE, normals: SPRINT_COURSE.map(() => SPRINT_WAY), time: SPRINT_TIME, gold: SPRINT_GOLD, missed: CAMPAIGN.valhallaSprintMissed, slow: CAMPAIGN.valhallaSprintSlow });

/** Radiators I, on for Dose (6.1): a tug yard's radiators of the first grade, a step up (see hullOf), at RADIATORS_PRICE. */
const fitRadiators = (campaign: Campaign) => {
  if (campaign.parts.includes('radiators')) return;
  campaign.parts.push('radiators');
  buy(campaign, RADIATORS_PRICE);
};

/**
 * Ice Run (5.2): a convoy of CONVOY ice tugs flies its lane across Valhalla, CONVOY_GAP apart,
 * at CONVOY_SPEED, level CONVOY_OVER over the highest ground under it, out of the arena towards
 * Ganymede. LOOSE_QUIET seconds in, ICE_RAIDERS raiders of the Loose (skill ICE_RAIDER_SKILL) come
 * for the frontmost tug still free, one after another, the next once the one before is down (see
 * inTurns; all four of 0.45 at once won none of 3 seeds against a Host of middling skill, see
 * src/test/jobsuite, four in turns 3 of 5, three 4 of 5; with a shot heard on the sensors, see
 * Ship.silent, three 0 of 3, three of 0.3 3 of 5, two of 0.25 and of 0.35 3 of 3, a casual Host never losing to 0.25 and 2 of 5 attempts to 0.35), holding LOOSE_HOLD off it; they never fire beams at a tug, only
 * harpoons (see Markers.hook), and they fight a ship that comes near. A harpooned tug is dragged
 * off its lane at DRAG while its raider lives and glides back once it is shot down; dragged
 * TUG_GONE off its lane, it is lost. The convoy at its lane's end with at most one tug lost wins;
 * a second lost fails it. A clone lost leaves the convoy where it was (see keepEscort).
 */
const CONVOY = 3;
const CONVOY_GAP = 8000;
const CONVOY_SPEED = 600;
const CONVOY_OVER = 3000;
const CONVOY_FROM = point(-55000, 0, 25000);
const CONVOY_TO = point(55000, 0, -15000);
const CONVOY_WAY = new THREE.Vector3().subVectors(CONVOY_TO, CONVOY_FROM).normalize();
const CONVOY_LENGTH = CONVOY_FROM.distanceTo(CONVOY_TO);
const CONVOY_HEIGHT = (() => {
  let highest = -Infinity;
  for (let s = 0; s <= 1; s += 0.005) highest = Math.max(highest, callistoHeight(CONVOY_FROM.x + (CONVOY_TO.x - CONVOY_FROM.x) * s, CONVOY_FROM.z + (CONVOY_TO.z - CONVOY_FROM.z) * s));
  return highest + CONVOY_OVER;
})();
const CONVOY_TURN = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-1, 0, 0), CONVOY_WAY);
/** Sideways off the lane, the way a dragged tug goes (level, square to the lane). */
const CONVOY_SIDE = new THREE.Vector3(-CONVOY_WAY.z, 0, CONVOY_WAY.x);
const ICE_RAIDERS = 2;
const ICE_RAIDER_SKILL = 0.35;
const LOOSE_SKILL = 0.45;
const LOOSE_HOLD = 5000;
const LOOSE_QUIET = 15;
/** The Loose's names, their own (never translated). */
const LOOSE_NAMES = ['Driftwood', 'Salvo', 'Magpie Jack', 'Lanyard'];
const DRAG = 300;
export const TUG_GONE = 16000;
/** A freed tug's way back to its lane: its offset shrinks by e every TUG_BACK seconds. */
const TUG_BACK = 4;
const waypointAt = new THREE.Vector3();
/** Each tug's offset from its lane and whether it is lost, for the running attempt. */
const convoyOff = Array.from({ length: CONVOY }, () => new THREE.Vector3());
const convoyLost: boolean[] = [];
const tugNow = new THREE.Vector3();

/** Where tug `index` would be on its lane `seconds` after the convoy set out, from its place in the line to the lane's end. */
export function convoyAt(index: number, seconds: number, out: THREE.Vector3): THREE.Vector3 {
  const along = Math.min(CONVOY_LENGTH, Math.max(0, seconds * CONVOY_SPEED - index * CONVOY_GAP));
  out.copy(CONVOY_FROM).addScaledVector(CONVOY_WAY, along);
  out.y = CONVOY_HEIGHT;
  return out;
}

/**
 * The tugs a drill escorts against the Loose, a step on (see Markers.hook): each held tug is
 * dragged off its lane at DRAG towards its raider's side, a lost one drifts on, a freed one
 * glides back; dragged TUG_GONE off its lane it is lost (`lost`, then `onLost`). `laneAt` says
 * where a tug would be on its lane now; each is posed turned by `turn`. The frontmost tug still
 * free, or null.
 */
function haul(markers: Markers, dt: number, count: number, laneAt: (i: number, out: THREE.Vector3) => THREE.Vector3, side: THREE.Vector3, turn: THREE.Quaternion, offs: THREE.Vector3[], lost: boolean[], onLost: () => void): THREE.Vector3 | null {
  let front: THREE.Vector3 | null = null;
  for (let i = 0; i < count; i++) {
    const raider = markers.hookedBy[i];
    if (raider && !raider.alive) markers.hookedBy[i] = null;
    const held = markers.hookedBy[i];
    const off = offs[i];
    if (held) off.addScaledVector(side, DRAG * dt * (laneAt(i, tugNow).sub(held.flight.position).dot(side) > 0 ? -1 : 1));
    else if (lost[i]) off.addScaledVector(side, DRAG * dt * (off.dot(side) < 0 ? -1 : 1));
    else off.multiplyScalar(exp(-dt / TUG_BACK));
    if (!lost[i] && off.length() > TUG_GONE) {
      lost[i] = true;
      onLost();
    }
    laneAt(i, tugNow).add(off);
    markers.iceTugAt(i, tugNow, turn);
    markers.tether(i, held ? held.flight.position : null);
    if (!front && !lost[i] && !held) front = tugNow.clone();
  }
  return front;
}

/**
 * What an escort against the Loose shares (Ice Run, Dose): its keys, no autopilot, the music
 * turning to the fight once they come (a.count), and its start: the hull stopped, no raiders and
 * no props yet, the radiators cold.
 */
const escort = (line: string, arena: ArenaId): Pick<Drill, 'line' | 'keys' | 'arena' | 'autopilot' | 'turn'> => ({ line, keys: ['turn', 'drive', 'fire'], arena, autopilot: false, turn: (_, a) => (a.count > 0 ? 'fight' : undefined) });
function startEscort(ctx: SchoolContext, a: Attempt, markers: Markers) {
  stop(ctx);
  ctx.removeJumpers();
  markers.clear();
  a.count = 0;
  ctx.me.heat = 0;
  ctx.me.overheated = false;
}
/** What an escort keeps when its clone dies (see Drill.keep): the raiders shot down, and how long its ships have flown (s). */
const keepEscort = (ctx: SchoolContext, a: Attempt) => [turnsDown(ctx, a), a.reach + a.seconds];
/** Takes the escort up where a lost clone left it (see keepEscort): the raiders shot down stay down, and a.reach is how long its ships had flown (s; 0 on a new attempt). Called after turnsStart. */
function takeUpEscort(a: Attempt) {
  const [down = 0, flown = 0] = a.kept;
  a.count = a.next = down;
  a.reach = flown;
}
/** The seconds since the attempt's last step (kept in a.lastShot). */
function stepOf(a: Attempt): number {
  const dt = a.seconds - a.lastShot;
  a.lastShot = a.seconds;
  return dt;
}

const iceRun: Drill = {
  ...escort(CAMPAIGN.iceRun, 'callisto'),
  enter(ctx, a, markers) {
    startEscort(ctx, a, markers);
    turnsStart(ctx, a);
    takeUpEscort(a);
    // the tugs as a lost clone left them, one lost gone for good; a new attempt has all of them on their lane
    if (!a.kept.length) {
      convoyLost.length = 0;
      for (let i = 0; i < CONVOY; i++) {
        convoyOff[i].set(0, 0, 0);
        convoyLost.push(false);
      }
    }
    for (let i = 0; i < CONVOY; i++) markers.iceTugAt(i, convoyAt(i, a.reach, tugNow).add(convoyOff[i]), CONVOY_TURN);
  },
  keep: keepEscort,
  done(ctx, a, markers) {
    const dt = stepOf(a);
    const flown = a.reach + a.seconds;
    const front = haul(markers, dt, CONVOY, (i, out) => convoyAt(i, flown, out), CONVOY_SIDE, CONVOY_TURN, convoyOff, convoyLost, () => {
      if (convoyLost.filter(Boolean).length === 1) ctx.say([CAMPAIGN.iceRunTugLost]);
    });
    ctx.moveJumpers(front ?? convoyAt(0, flown, tugNow));
    if (a.seconds >= LOOSE_QUIET) inTurns(ctx, a, ICE_RAIDERS, 1, (count, before) => ctx.spawnJumpers(null, front ?? tugNow, count, ICE_RAIDER_SKILL, LOOSE_NAMES.slice(before), LOOSE_HOLD, false, true));
    const home = CONVOY_LENGTH + (CONVOY - 1) * CONVOY_GAP;
    return a.seconds >= TAKEN_UP && flown * CONVOY_SPEED >= home && convoyLost.filter(Boolean).length <= 1;
  },
  fail: () => (convoyLost.filter(Boolean).length > 1 ? CAMPAIGN.iceRunLost : null),
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: (_, a) => convoyAt(1, a.reach + a.seconds, waypointAt).add(convoyOff[1]),
  mark: () => t('Tugs {n}/{total} · lost {lost}', { n: CONVOY - convoyLost.filter(Boolean).length, total: CONVOY, lost: convoyLost.filter(Boolean).length }),
};

/**
 * The Plume Yacht (10.1): Bellamy Crisp's yacht (see world/yacht) flies its lane across the tiger
 * stripes, YACHT_OVER over Enceladus's plain and through the plumes, at YACHT_SPEED. First the
 * show: ACTORS of Crisp's staged bandits, whose shots fly wide (see SchoolContext.blanks), for
 * STAGED seconds; then real raiders, RAIDERS of RAIDER_SKILL, the first shooting the actors down,
 * go for the yacht one after another, the next once the one before is down (see inTurns). All
 * of them shot down wins; YACHT_HULL of their hits on the yacht fail it, and the attempt starts
 * over. Measured against a Host of middling skill (see src/test/jobsuite): three of 0.65 at once
 * won none of 3 seeds; three of 0.5 in turns, 3 of 4. By the attempt a casual Host wins 3 of 14
 * against 0.5, 3 of 8 against 0.4.
 */
const YACHT_OVER = 8000;
const YACHT_SPEED = 300;
const YACHT_REACH = 55000;
const YACHT_ACROSS = new THREE.Vector3(-STRIPE_WAY.z, 0, STRIPE_WAY.x);
export const YACHT_FROM = YACHT_ACROSS.clone().multiplyScalar(-YACHT_REACH).setY(ENCELADUS_LAND + YACHT_OVER);
export const YACHT_TO = YACHT_ACROSS.clone().multiplyScalar(YACHT_REACH).setY(ENCELADUS_LAND + YACHT_OVER);
const YACHT_TURN = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-1, 0, 0), YACHT_ACROSS);
const STAGED = 30;
const ACTORS = 3;
const ACTOR_SKILL = 0.35;
/** The actors' stage names, and the raiders' (never translated). */
const ACTOR_NAMES = ['Lance Steel', 'Rex Danger', 'Ace Hart'];
const RAIDERS = 3;
const RAIDER_SKILL = 0.4;
const RAIDER_NAMES = ['Spite', 'Hex', 'Cinder'];
const YACHT_HOLD = 8000;
const YACHT_HULL = 400;
const yachtNow = new THREE.Vector3();
/** Where the grey watcher keeps pace beside the yacht while the real raiders come: some 2.3 km off it, high over the plumes. */
const YACHT_WATCH = point(26000, 20000, 26000);

/** Where the yacht is `seconds` after it set out, on its lane, stopped at its end. */
export function yachtAt(seconds: number, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(YACHT_FROM).addScaledVector(YACHT_ACROSS, Math.min(2 * YACHT_REACH, seconds * YACHT_SPEED));
}

const plumeYacht: Drill = {
  ...escort(CAMPAIGN.plumeYacht, 'enceladus'),
  // the show's calm until the raiders come, then the fight
  turn: (_, a) => (a.lit ? 'fight' : undefined),
  enter(ctx, a, markers) {
    startEscort(ctx, a, markers);
    turnsStart(ctx, a);
    markers.bargeAt(yachtAt(0, yachtNow), YACHT_TURN, yacht);
    ctx.spawnJumpers(null, yachtNow, ACTORS, ACTOR_SKILL, ACTOR_NAMES, YACHT_HOLD);
    ctx.blanks();
    // a.lit: the real raiders have come
    a.lit = false;
  },
  done(ctx, a, markers) {
    markers.bargeAt(yachtAt(a.seconds, yachtNow), YACHT_TURN, yacht);
    ctx.moveJumpers(yachtNow);
    if (a.seconds < STAGED) return false;
    inTurns(ctx, a, RAIDERS, 1, (count, before) => {
      if (before === 0) {
        // the first shoots the actors down and takes their place; the actors' blanks never count
        ctx.ambush(count, RAIDER_SKILL, RAIDER_NAMES, YACHT_HOLD);
        ctx.say([CAMPAIGN.plumeYachtReal, CRISP.panic]);
        a.jinks = 0;
        a.next = 0;
        a.lit = true;
      } else ctx.spawnJumpers(null, yachtNow, count, RAIDER_SKILL, RAIDER_NAMES.slice(before), YACHT_HOLD);
    });
    // while the real raiders come, a grey hull without a transponder keeps pace with the yacht at the radar's edge, watching
    if (a.lit) watch(ctx, watcherAt.copy(yachtNow).add(YACHT_WATCH), watcherVelocity.copy(YACHT_ACROSS).multiplyScalar(YACHT_SPEED));
    if (turnsDown(ctx, a) < RAIDERS) return false;
    ctx.say([CAMPAIGN.plumeGrey]);
    return true;
  },
  fail: (ctx, a) => (a.lit && turnsWear(ctx, a) >= YACHT_HULL ? CAMPAIGN.plumeYachtLost : null),
  leave(ctx) {
    ctx.removeJumpers();
    ctx.flock([], WATCHER, stillWatching);
  },
  waypoint: () => yachtNow,
  mark: (ctx, a) => (!a.lit ? t('Yacht · on camera') : t('Raiders {n}/{total} · yacht hull {hull} %', { n: turnsDown(ctx, a), total: RAIDERS, hull: Math.max(0, Math.round(100 * (1 - turnsWear(ctx, a) / YACHT_HULL))) })),
};

/**
 * Last Light (15.3): Patience moored where the Feeder convoy forms up (LAST_BERTH), PICKETS
 * Ministry pickets circling her PICKET_RING off (one round in PICKET_ORBIT seconds), and the
 * Feeders' papers to bring her from LAST_START: within PAPERS_REACH of her they are over, and the
 * job is won without a shot. A hot ship (its drive burning, or fired within SILENT_AFTER) is seen
 * within PICKET_SIGHT of a picket, a silent one only within SILENT_RANGE, so a Host who burns
 * outside, cuts the drive and coasts through a gap between two of them slips in: the gaps lie
 * open a good two fifths of the time. The pickets burn to hold their circle, so the HUD marks them
 * from the start and the Host can time the gap. PICKET_SIGHT reaches past the ring's middle, so no way
 * round, over or under it is flown hot. Seen, the job is not lost but a fight: the pickets go
 * for Patience one after another from where they flew, the nearest first, the next once the one
 * before is down (see inTurns), of PICKET_SKILL, holding PICKET_HOLD off her; all of them down
 * wins, PATIENCE_HULL of their hits on her start it over, and a clone lost in the fight is
 * printed near it (LAST_NEAR), those shot down staying down. Measured (see src/test/jobsuite): a Host of middling
 * skill coasts in unseen on 5 of 5 seeds, within 40 s; a casual one that comes shooting and has
 * to fight wins 5 of 5, in two to five minutes. Six pickets of 0.55 at once won a middling Host
 * none of 3 seeds, four of 0.5 in turns 3 of 5.
 */
const LAST_BERTH = point(20000, -2000, -20000);
export const LAST_START = { at: [-43000, 3000, 43000], toward: [20000, -2000, -20000] } as const;
const LAST_NEAR = point(50000, 0, 30000);
const PICKETS = 3;
const PICKET_SKILL = 0.5;
const PICKET_HOLD = 12000;
const PATIENCE_HULL = 500;
/** How far off Patience the pickets circle (units, 1.8 km), and the seconds of one round (94 m/s). */
const PICKET_RING = 36000;
const PICKET_ORBIT = 120;
/** How far off a picket sees a hot ship (units, 2.1 km). */
export const PICKET_SIGHT = 42000;
/** A hot ship is warned within this many times PICKET_SIGHT: 500 m before it is seen, two seconds at the speed limit, as long as a cut drive takes to run silent (SILENT_AFTER). */
const PICKET_NEAR = 1.25;
const lastStart = new THREE.Vector3(...LAST_START.at);
/** The papers are over this close to Patience (units, 300 m). */
const PAPERS_REACH = 6000;
/** The pickets' names (never translated). */
const PICKET_NAMES = ['Warden 1', 'Warden 2', 'Warden 3'];
const picketsNow = PICKET_NAMES.map(() => new THREE.Vector3());
const picketVelocity = new THREE.Vector3();
const picketRig = new THREE.Vector3();

/** Where the pickets are `seconds` into the attempt: on their ring round Patience, a third of it apart. */
export function picketsAt(seconds: number, out: THREE.Vector3[]) {
  for (let i = 0; i < out.length; i++) {
    const angle = (seconds / PICKET_ORBIT + i / PICKETS) * 2 * Math.PI;
    out[i].set(LAST_BERTH.x + cos(angle) * PICKET_RING, LAST_BERTH.y, LAST_BERTH.z + sin(angle) * PICKET_RING);
  }
}

/** How far the nearest picket is from the own ship. */
function picketOff(ctx: SchoolContext): number {
  let off = Infinity;
  for (const picket of picketsNow) off = Math.min(off, picket.distanceTo(ctx.me.flight.position));
  return off;
}

const lastLight: Drill = {
  ...escort(CAMPAIGN.lastLight, 'pluto'),
  turn: (_, a) => (a.lit ? 'fight' : undefined),
  enter(ctx, a, markers) {
    startEscort(ctx, a, markers);
    markers.hauler(LAST_BERTH);
    markers.zone(LAST_BERTH, PAPERS_REACH);
    turnsStart(ctx, a);
    // a.lit: the pickets have seen the ship, kept with those shot down from a clone lost in the fight
    a.lit = a.kept[0] === 1;
    a.count = a.next = a.kept[1] ?? 0;
    // every attempt from its start, at rest: one begun again beside the pickets would be seen at once
    ctx.me.flight.position.copy(a.lit ? LAST_NEAR : lastStart);
    picketsAt(0, picketsNow);
    // a.points: where the pickets were as they saw it, in the order they come
    a.points = picketsNow.map((picket) => picket.clone());
    ctx.flock(a.lit ? [] : picketsNow, PICKET_NAMES, picketVelocity, true);
  },
  done(ctx, a) {
    if (!a.lit) {
      picketsAt(a.seconds, picketsNow);
      ctx.flock(picketsNow, PICKET_NAMES, picketVelocity, true);
      if (picketOff(ctx) >= (ctx.me.silent(ctx.now) ? SILENT_RANGE : PICKET_SIGHT)) return ctx.me.flight.position.distanceTo(LAST_BERTH) < PAPERS_REACH;
      a.lit = true;
      const at = ctx.me.flight.position;
      a.points = picketsNow.map((picket) => picket.clone()).sort((p, q) => p.distanceTo(at) - q.distanceTo(at));
      ctx.flock([], PICKET_NAMES, picketVelocity);
      ctx.say([CAMPAIGN.lastLightSeen]);
    }
    inTurns(ctx, a, PICKETS, 1, (count, before) => {
      // printed where it flew (see DrillActors.spawnJumpers, which sets a lone raider beside and over its target), then sent for Patience
      picketRig.copy(a.points[before]);
      picketRig.x -= PICKET_HOLD;
      picketRig.y -= PICKET_HOLD / 2;
      ctx.spawnJumpers(null, picketRig, count, PICKET_SKILL, PICKET_NAMES.slice(before), PICKET_HOLD);
      ctx.moveJumpers(LAST_BERTH);
    });
    return a.seconds >= TAKEN_UP && turnsDown(ctx, a) >= PICKETS;
  },
  keep: (ctx, a) => (a.lit ? [1, turnsDown(ctx, a)] : []),
  fail: (ctx, a) => (turnsWear(ctx, a) >= PATIENCE_HULL ? CAMPAIGN.lastLightLost : null),
  leave(ctx) {
    ctx.removeJumpers();
    ctx.flock([], PICKET_NAMES, picketVelocity);
  },
  waypoint: () => LAST_BERTH,
  // hot and not yet seen: how much farther it may fly so
  warn: (ctx, a) => !a.lit && !ctx.me.silent(ctx.now) && picketOff(ctx) < PICKET_SIGHT * PICKET_NEAR,
  mark(ctx, a) {
    if (a.lit) return t('Pickets {n}/{total} · Patience {hull} %', { n: PICKETS - turnsDown(ctx, a), total: PICKETS, hull: Math.max(0, Math.round(100 * (1 - turnsWear(ctx, a) / PATIENCE_HULL))) });
    if (ctx.me.silent(ctx.now)) return t('Patience · running silent');
    return t('Patience · running hot · seen in {m} m', { m: Math.round(Math.max(0, picketOff(ctx) - PICKET_SIGHT) * 0.05) });
  },
};

/**
 * Rung Two (16.2): a tug-of-war over a fuel barge of the depot's (an ice tug's build). It flies
 * from FUEL_FROM for the depot at Eris at FUEL_SPEED, from wherever it is, while nobody holds it;
 * three scavengers who want it whole come one after another, each once the barge has done its
 * share of the way (FUEL_SHARES) and the one before is down. They harpoon it (see
 * SchoolContext.spawnJumpers, `hooks`), and one with his cable on it hauls it off to their den at
 * FUEL_TOW until he is shot down. Docked at the depot it is won, whoever still flies; within
 * DEN_REACH of the den it is gone, and the attempt starts over. A clone lost leaves the barge
 * where it was and those shot down stay down. Measured (see src/test/jobsuite): a Host of middling
 * skill and a casual one both win 5 of 5 seeds, in two and a half to seven minutes, the barge
 * hauled into the den on some of them once.
 */
export const FUEL_FROM = point(48000, 2000, 36000);
export const DEN_AT = point(-10000, 14000, 52000);
/** The barge under its own drive (units/s, 45 m/s: the whole way in some two minutes, a scavenger every half minute of it), and hauled by a scavenger, whose drive has its mass to move (25 m/s). */
const FUEL_SPEED = 900;
const FUEL_TOW = 500;
/** The barge is the scavengers' this close to their den (units, 300 m). */
const DEN_REACH = 6000;
const FUEL_SHARES = [0.08, 0.3, 0.55] as const;
const FUEL_SKILLS = [0.45, 0.5, 0.55] as const;
/** How far off the barge the scavengers hold (units, 250 m): the reach of their harpoons, as the Loose's. */
const FUEL_HOLD = 5000;
/** A new clone has this long (s) before the next scavenger comes for the barge. */
const FUEL_QUIET = 10;
/** The scavengers' names (never translated). */
const FUEL_NAMES = ['Drift', 'Scree', 'Talus'];
const FUEL_TURN = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-1, 0, 0), new THREE.Vector3().subVectors(DEPOT_AT, FUEL_FROM).normalize());

/** Moves `at` towards `to` by at most `step`; whether it is there. */
function haulTo(at: THREE.Vector3, to: THREE.Vector3, step: number): boolean {
  const left = at.distanceTo(to);
  at.lerp(to, left > step ? step / left : 1);
  return left <= step;
}

const rungTwo: Drill = {
  ...escort(CAMPAIGN.rungTwo, 'eris'),
  enter(ctx, a, markers) {
    startEscort(ctx, a, markers);
    turnsStart(ctx, a);
    // a.site: the barge, kept with the scavengers shot down from a clone lost on the way (see keep)
    const [down = 0, x = FUEL_FROM.x, y = FUEL_FROM.y, z = FUEL_FROM.z] = a.kept;
    a.count = a.next = down;
    a.site.set(x, y, z);
    // a.lit: a cable is on the barge now; a.told: Nicole has named the first
    a.lit = false;
    a.lastShot = a.seconds;
    markers.iceTugAt(0, a.site, FUEL_TURN);
    markers.zone(DEN_AT, DEN_REACH);
  },
  done(ctx, a, markers) {
    const dt = stepOf(a);
    if (markers.hookedBy[0] && !markers.hookedBy[0].alive) markers.hookedBy[0] = null;
    const held = markers.hookedBy[0];
    a.lit = !!held;
    if (held && !a.told) a.told = ctx.say([CAMPAIGN.rungTwoHooked]);
    const docked = haulTo(a.site, held ? DEN_AT : DEPOT_AT, (held ? FUEL_TOW : FUEL_SPEED) * dt) && !held;
    markers.iceTugAt(0, a.site, FUEL_TURN);
    markers.tether(0, held ? held.flight.position : null);
    ctx.moveJumpers(a.site);
    const share = 1 - a.site.distanceTo(DEPOT_AT) / FUEL_FROM.distanceTo(DEPOT_AT);
    if (a.seconds >= FUEL_QUIET && share >= (FUEL_SHARES[a.count] ?? 1)) inTurns(ctx, a, FUEL_SKILLS.length, 1, (count, before) => ctx.spawnJumpers(null, a.site, count, FUEL_SKILLS[before], FUEL_NAMES.slice(before), FUEL_HOLD, false, true));
    return a.seconds >= TAKEN_UP && docked;
  },
  keep: (ctx, a) => [turnsDown(ctx, a), a.site.x, a.site.y, a.site.z],
  fail: (_, a) => (a.site.distanceTo(DEN_AT) < DEN_REACH ? CAMPAIGN.rungTwoLost : null),
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: (_, a) => a.site,
  warn: (_, a) => a.lit,
  mark: (ctx, a) => (a.lit ? t('Barge towed · their den in {m} m', { m: Math.round(Math.max(0, a.site.distanceTo(DEN_AT) - DEN_REACH) * 0.05) }) : t('Barge · depot in {m} m · scavengers {n}/{total}', { m: Math.round(a.site.distanceTo(DEPOT_AT) * 0.05), n: turnsDown(ctx, a), total: FUEL_SKILLS.length })),
};

/** Plating I, on for the Flux Tube Race (7.1): plating of the first grade, every hit hurting less (see hullOf), at PLATING_PRICE. */
const fitPlating = (campaign: Campaign) => {
  if (campaign.parts.includes('plating')) return;
  campaign.parts.push('plating');
  buy(campaign, PLATING_PRICE);
};

/**
 * Blackout (7.3): a sulfur freighter of Io's miners flies its lane straight through the flux
 * tube (FREIGHTER_FROM to FREIGHTER_TO) at FREIGHTER_SPEED, the hull escorting it, the link
 * crackling the nearer the tube (see fluxStatic). Where the lane comes nearest the tube's axis,
 * the link cuts (see SchoolContext.linkLost) for LINK_DARK seconds, and the drill ends there: the
 * next lines wake a new clone on Patience. It cannot fail.
 */
const FREIGHTER_SPEED = 400;
const FREIGHTER_FROM = point(-40000, IO_LAND + 5000, -40000);
const FREIGHTER_TO = point(44000, IO_LAND + 6000, 36000);
const FREIGHTER_WAY = new THREE.Vector3().subVectors(FREIGHTER_TO, FREIGHTER_FROM).normalize();
const FREIGHTER_TURN = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-1, 0, 0), FREIGHTER_WAY);
/** The share of its lane where the freighter comes nearest the tube's axis: where the link cuts. */
export const BLACKOUT_AT = (() => {
  const level = new THREE.Vector3(FREIGHTER_WAY.x, 0, FREIGHTER_WAY.z);
  const along = new THREE.Vector3(FLUX_AT.x - FREIGHTER_FROM.x, 0, FLUX_AT.z - FREIGHTER_FROM.z).dot(level) / level.lengthSq();
  return along / FREIGHTER_FROM.distanceTo(FREIGHTER_TO);
})();
const LINK_DARK = 5;
const freighterNow = new THREE.Vector3();
/** The fifth echo begins this long (s) before the link cuts, too short for its words: the cut takes the rest (see blackout). */
const ECHO_LEAD = 4;
const echoAhead = new THREE.Vector3();

/** Where the freighter is `seconds` after it set out (into `out`), and the share of its lane flown. */
export function freighterAt(seconds: number, out: THREE.Vector3): number {
  const share = Math.min(1, (seconds * FREIGHTER_SPEED) / FREIGHTER_FROM.distanceTo(FREIGHTER_TO));
  out.lerpVectors(FREIGHTER_FROM, FREIGHTER_TO, share);
  return share;
}

const blackout: Drill = {
  line: CAMPAIGN.blackout,
  keys: ['turn', 'drive', 'brake'],
  arena: 'io',
  autopilot: false,
  enter(ctx, a, markers) {
    startEscort(ctx, a, markers);
    freighterAt(0, freighterNow);
    markers.iceTugAt(0, freighterNow, FREIGHTER_TURN, sulfurFreighter);
  },
  // the link cut is the end of it: a clone that dies in the white changes nothing (see lamplighter's note on Attempt.armed)
  keep: (_, a) => [Number.isNaN(a.doneAt) && a.kept[0] !== 1 ? 0 : 1],
  done(ctx, a, markers) {
    if (a.kept[0] === 1) return a.jinks++ > 0;
    if (!Number.isNaN(a.doneAt)) return a.seconds >= a.doneAt;
    const share = freighterAt(a.seconds, freighterNow);
    markers.iceTugAt(0, freighterNow, FREIGHTER_TURN, sulfurFreighter);
    ctx.linkStatic(fluxStatic(ctx.me.flight.position));
    // the fifth echo in the static, ECHO_LEAD seconds before the cut: the link cuts it off mid-line
    // for the Host, while the clone it loses hears it to its end (Spare quotes it at Enceladus)
    if (!a.told && freighterAt(a.seconds + ECHO_LEAD, echoAhead) >= BLACKOUT_AT) a.told = ctx.urge(CAMPAIGN.echoFive);
    if (share >= BLACKOUT_AT) {
      ctx.linkLost(LINK_DARK);
      a.doneAt = a.seconds + LINK_DARK;
    }
    return false;
  },
  waypoint: (_, a) => (Number.isNaN(a.doneAt) ? freighterNow : null),
  mark: () => t('Freighter'),
};

/**
 * Hollow Jack (8.1): Lanes Watch's bounty on the chief of the Loose, among the blocks of ice of
 * Ganymede's tug yards: JACK_RAIDERS of his raiders (JACK_RAIDER_SKILL) first, then Jack (skill
 * JACK_SKILL) himself once it is down (see bountyInTurns), fighting every ship they see, Jack
 * with a bot's gear of the Games (the hook and the nanobots) and the broadcast calling his
 * bounty; both down ends it. He is a stray: no Host, no printer, no next clone. Measured against
 * a Host of middling skill (see src/test/jobsuite), the hull worn down from fight to fight: Jack
 * of 0.7 and three of 0.45 at once, Jack's death ending it, won 4 of 6 seeds; the three one after
 * the other, then Jack, 0 of 4; two of 0.3, then Jack of 0.55, 2 of 6; one of 0.3, then Jack of
 * 0.65, 4 of 7, of 0.6, 4 of 4. A casual Host over 20 to 29 flights: Jack of 0.6 won 62 % and
 * took 3.6 clones a flight, of 0.5 78 % and 3.0, of 0.4 95 % and 1.6. By the attempt a casual Host
 * wins 6 of 31 against Jack of 0.4 and a raider of 0.3, 6 of 14 against these two.
 */
const JACK_SKILL = 0.3;
const JACK_RAIDERS = 1;
const JACK_RAIDER_SKILL = 0.2;
const JACK_FIELD = point(-10000, 0, -15000);
const JACK_BAND = [...LOOSE_NAMES.slice(0, JACK_RAIDERS), 'Hollow Jack'];

const jackBounty = bountyInTurns(
  CAMPAIGN.hollowJack,
  'ganymede',
  JACK_FIELD,
  JACK_BAND,
  JACK_BAND.map((name) => (name === 'Hollow Jack' ? JACK_SKILL : JACK_RAIDER_SKILL)),
  1,
  'Hollow Jack',
  (_, __, down, total) => (down < total - 1 ? t('Bounty: {name} · his raiders {n}/{total}', { name: 'Hollow Jack', n: down, total: total - 1 }) : t('Bounty: {name}', { name: 'Hollow Jack' })),
  true,
);
/** A drill as it is, the announcer saying `line` on the broadcast as it begins. */
const announcing = (drill: Drill, line: string): Drill => ({
  ...drill,
  enter(ctx, a, markers) {
    drill.enter?.(ctx, a, markers);
    ctx.announce(line);
  },
});

/**
 * A grey hull without a transponder (no name on the HUD, see ship/tints STRAY_GREY), held at
 * `at` (units) beside a fight, watching it and never firing, a ship no drill counts or targets
 * (see SchoolContext.flock): Spare, before the Host knows him (Hollow Jack, the Plume Yacht).
 * Once the fight is over it leaves along `away` at WATCHER_SPEED (units/s, 120 m/s) and is gone
 * WATCHER_GONE seconds later.
 */
const WATCHER_SPEED = 2400;
const WATCHER_GONE = 40;
const WATCHER: readonly string[] = [''];
const watcherAt = new THREE.Vector3();
/** Where the watcher is, as a flock of one. */
const WATCHER_SPOT = [watcherAt];
const watcherVelocity = new THREE.Vector3();
const stillWatching = new THREE.Vector3();
function watch(ctx: SchoolContext, at: THREE.Vector3, velocity: THREE.Vector3 = stillWatching) {
  WATCHER_SPOT[0] = at;
  ctx.flock(WATCHER_SPOT, WATCHER, velocity);
}
/** The watcher leaving, `seconds` after it began to, from `from` along `away`; gone (out of the flock) after WATCHER_GONE. */
function watcherLeaves(ctx: SchoolContext, from: THREE.Vector3, away: THREE.Vector3, seconds: number) {
  if (seconds > WATCHER_GONE) {
    ctx.flock([], WATCHER, stillWatching);
    return;
  }
  watcherVelocity.copy(away).setLength(WATCHER_SPEED);
  watch(ctx, watcherAt.copy(from).addScaledVector(watcherVelocity, seconds), watcherVelocity);
}

/** Where the grey hull watches Jack's bounty from: some 2.3 km off its field, at the radar's edge, clear of the yards' ice (see missions.test), and the way it leaves once Jack is down. */
export const JACK_WATCH = JACK_FIELD.clone().add(point(30000, 8000, 34000));
const JACK_WATCH_AWAY = new THREE.Vector3(0.6, 0.3, 0.74);

/** The broadcast calls Jack's bounty, and a grey hull watches it from the radar's edge. */
const announced = announcing(jackBounty, ANNOUNCER_BOUNTY);
const hollowJack: Drill = {
  ...announced,
  enter(ctx, a, markers) {
    announced.enter!(ctx, a, markers);
    watch(ctx, JACK_WATCH);
  },
  done(ctx, a, markers) {
    watch(ctx, JACK_WATCH);
    return jackBounty.done(ctx, a, markers);
  },
  leave(ctx) {
    jackBounty.leave?.(ctx);
    ctx.flock([], WATCHER, stillWatching);
  },
};

/**
 * The Harpoon (8.2): the piece of Jack's wreck that holds his harpoon drifts out of the yard,
 * from HARPOON_FROM along HARPOON_WAY at HARPOON_DRIFT; flown through within HARPOON_REACH, it is
 * the Magpie's (the hook, fitted for HOOK_PRICE); drifted out past HARPOON_GONE of the arena,
 * it is gone and the attempt starts over.
 */
const HARPOON_FROM = point(-8000, 0, -14000);
const HARPOON_WAY = new THREE.Vector3(-0.6, 0.1, -0.79).normalize();
const HARPOON_DRIFT = 300;
const HARPOON_REACH = 1000;
const HARPOON_GONE = 0.95;
const harpoonAt = new THREE.Vector3();

const harpoon: Drill = {
  line: CAMPAIGN.harpoon,
  keys: ['turn', 'drive', 'brake'],
  arena: 'ganymede',
  autopilot: true,
  enter(_, a, markers) {
    markers.clear();
    a.site.copy(HARPOON_FROM);
    a.points = [markers.harpoonPiece(HARPOON_FROM).position];
  },
  done(ctx, a) {
    // the grey hull that watched Jack's fight leaves, unhurried (Nicole sees it go, see CAMPAIGN.jackWatched)
    watcherLeaves(ctx, JACK_WATCH, JACK_WATCH_AWAY, a.seconds);
    harpoonAt.copy(a.site).addScaledVector(HARPOON_WAY, HARPOON_DRIFT * a.seconds);
    a.points[0].copy(harpoonAt);
    return ctx.me.flight.position.distanceTo(harpoonAt) < HARPOON_REACH;
  },
  fail: () => (harpoonAt.length() > ARENA_LIMIT * HARPOON_GONE ? CAMPAIGN.harpoonLost : null),
  leave: (ctx) => ctx.flock([], WATCHER, stillWatching),
  waypoint: (_, a) => a.points[0] ?? null,
  mark: () => t('Harpoon'),
};

/** The sixth echo (8.4, Ganymede Echo), out past the tug yards among the fallen blocks of ice, some 1.8 km off the yards' middle and 500 m over Ganymede's ground. */
export const ECHO_SIX = point(-24000, 6000, 26000);

/** Swing Shift (8.3): the tug yard's drill with the new hook, the flight school's (see DRILL.hook), three times: hook a block of ice, swing round it, let go fast enough. */
const swingShift: Drill = { ...DRILL.hook, line: CAMPAIGN.swingShift, praise: undefined, arena: 'ganymede', reps: 3 };

/**
 * After Swing Shift's sponsor night (8.3), on for the Qualifying Heat (9.1): Colateral Cola's mechanics weld the left fin the hull has lacked since the
 * yard (a racer of theirs with one fin is not for their feed), free: two fins, so thick air no
 * longer drags the nose round (see world/air finSpin) before the Circuit's races in Titan's haze
 * and the Cloud Line under Venus's clouds.
 */
const fitFin = (campaign: Campaign) => {
  if (!campaign.parts.includes('fin')) campaign.parts.push('fin');
};

/** Jack's harpoon from The Harpoon, fitted with a tug's winch as the Magpie's hook, on for Swing Shift (8.3), at HOOK_PRICE. */
const fitHook = (campaign: Campaign) => {
  if (campaign.parts.includes('hook')) return;
  campaign.parts.push('hook');
  buy(campaign, HOOK_PRICE);
};

/** The miners' torpedo tube, on for Blackout (7.3) and tried at its start (see torpedoShakedown): the first torpedo tube, one torpedo a clone (see hullOf), at TUBE_PRICE. */
const fitTube = (campaign: Campaign) => {
  if (campaign.parts.includes('tube')) return;
  campaign.parts.push('tube');
  buy(campaign, TUBE_PRICE);
};

/** Main drive I, the miners' tuning, on for Blackout (7.3): the main drive a step past a stock ship's (see hullOf), at DRIVE_ONE_PRICE. */
const fitDriveOne = (campaign: Campaign) => {
  if (campaign.parts.includes('driveOne')) return;
  campaign.parts.push('driveOne');
  buy(campaign, DRIVE_ONE_PRICE);
};

/** Pilot Episode: Nicole installs her radar (see Module). */
const fitRadar = (campaign: Campaign) => {
  if (!campaign.modules.includes('radar')) campaign.modules.push('radar');
};

/** The Parade's end: admission to the Games settles the debt (Quill's "Admission settles it"), whoever holds it. */
const fitAdmitted = (campaign: Campaign) => {
  campaign.bond = 0;
};

/** Blackout's end: the clone whose link cut in the flux tube keeps its number, Spare's from then on, and the clone printed on Patience after it counts one on (see campaign/campaign, cloneNumber). */
const fitSpare = (campaign: Campaign) => {
  if (!campaign.spare) campaign.spare = cloneNumber(campaign);
};

/** Debt Day's end: the benefactor holds the debt, and nobody takes a cut from then on. */
const fitHeld = (campaign: Campaign) => {
  campaign.held = true;
};

/** The prize of the Peak Run, Pim's thruster parts: the thrusters rebuilt to stock, and with them the dodge. */
const fitThrusters = (campaign: Campaign) => {
  if (!campaign.parts.includes('thrusters')) campaign.parts.push('thrusters');
};

/**
 * Practice Log (2.5): before the mouth of a lit tunnel in a cut rock's face (the first claim with
 * one, see world/mining), the ship held within ECHO_REACH (units, 40 m) and slower than ECHO_STILL
 * (units/s, 2 m/s) for ECHO_HOLD seconds, so Nicole can listen to what is there: the first echo.
 */
const ECHO_REACH = 800;
const ECHO_STILL = 40;
const ECHO_HOLD = 3;

const practiceLog: Drill = {
  line: CAMPAIGN.practiceLog,
  keys: ['turn', 'drive', 'brake'],
  arena: 'rheasilvia',
  autopilot: false,
  enter(ctx, a, markers) {
    const tunnel = ctx.claims().find((claim) => claim.tunnel)?.tunnel;
    a.points = tunnel ? [tunnel.clone()] : [];
    markers.clear();
    if (tunnel) markers.zone(tunnel, ECHO_REACH);
  },
  done: (ctx, a) => !!a.points[0] && holdFor(ctx, a, ctx.me.flight.position.distanceTo(a.points[0]) < ECHO_REACH && ctx.me.flight.velocity.length() < ECHO_STILL, ECHO_HOLD),
  waypoint: (_, a) => a.points[0] ?? null,
  mark: () => t('Tunnel'),
};

/**
 * The launch ring (docs/campaign/STORY.md, "The gel of a nobody"): Patience lines up for the
 * ring that throws her to Vesta, and every body aboard gets the gel. The Host chooses: the gel,
 * long past its date, an agony of GEL_PAIN seconds over the link; or the self-destruct's button
 * held for CHOICE_HOLD seconds before the ring, the clone dead and the next printed by Patience's
 * printer after the boost, PRINT_DEBT coins more on the debt. Left alone for GEL_WAIT seconds,
 * it is the gel.
 */
const GEL_WAIT = 20;
const CHOICE_HOLD = 1.5;
const GEL_PAIN = 6;
const PRINT_DEBT = 2000;
/** How long the dead clone's link stays dark before the next one wakes (s). */
const REPRINT_SECONDS = 3;

/** The switch chosen at the launch ring this attempt: its print goes on the debt once the drill counts (see leave), never twice for an attempt flown again. */
let switched = false;

const launchRing: Drill = {
  line: CAMPAIGN.gelChoice,
  keys: ['selfDestruct'],
  arena: 'rheasilvia',
  // the needle or the switch: no music over that choice
  music: null,
  enter(ctx, a) {
    stop(ctx);
    a.doneAt = NaN;
    a.warned = false;
    switched = false;
  },
  done(ctx, a) {
    if (!Number.isNaN(a.doneAt)) return a.seconds >= a.doneAt;
    if (holdFor(ctx, a, ctx.selfDestructing, CHOICE_HOLD)) {
      // a.warned: the clone died for it
      a.warned = true;
      a.doneAt = a.seconds + REPRINT_SECONDS;
      ctx.crash();
      switched = true;
    } else if (a.seconds > GEL_WAIT) {
      a.doneAt = a.seconds + GEL_PAIN;
      ctx.agony(GEL_PAIN);
    }
    return false;
  },
  leave: (ctx) => {
    if (switched) ctx.owe(PRINT_DEBT);
  },
  mark: (_, a) => (Number.isNaN(a.doneAt) ? t('Launch ring in {seconds} s', { seconds: Math.max(0, Math.ceil(GEL_WAIT - a.seconds)) }) : a.warned ? t('Clone lost · printing the next') : t('Gel · boost')),
};

/**
 * Occator (3.0): down to the market terrace and before the mouth of the market's gallery in the
 * wall's first cliff, held within MARKET_REACH (units, 60 m) of its dock (see world/ceres) and
 * slower than MARKET_STILL (units/s, 2 m/s) for MARKET_HOLD seconds, so the dock takes the hull.
 */
const MARKET_REACH = 1200;
const MARKET_STILL = 40;
const MARKET_HOLD = 2;

const marketRun: Drill = {
  line: CAMPAIGN.market,
  keys: ['turn', 'drive', 'brake'],
  arena: 'occator',
  autopilot: true,
  enter(_, __, markers) {
    markers.clear();
    markers.zone(MARKET_DOCK, MARKET_REACH);
  },
  done: (ctx, a) => holdFor(ctx, a, ctx.me.flight.position.distanceTo(MARKET_DOCK) < MARKET_REACH && ctx.me.flight.velocity.length() < MARKET_STILL, MARKET_HOLD),
  waypoint: () => MARKET_DOCK,
  mark: () => t('Market'),
};

/**
 * The Navy surplus laser from Occator's market, on for the Ore Barge (3.2), the Games' own (see hullOf); what
 * the wallet holds of LASER_PRICE is paid, the rest put on the debt; and with it Nicole switches
 * on her targeting.
 */
const fitLaser = (campaign: Campaign) => {
  if (campaign.parts.includes('laser')) return;
  campaign.parts.push('laser');
  buy(campaign, LASER_PRICE);
  if (!campaign.modules.includes('targeting')) campaign.modules.push('targeting');
};

/**
 * Ore Barge (3.2): a Rockborn ore barge (see world/barge) flies its lane out of Occator, from
 * before the market over the terrace and out over the crater floor and up, at BARGE_SPEED (units/s, 20 m/s);
 * BARGE_QUIET seconds after it sets out the scrappers come, one after another (SCRAPPERS a
 * wave), of the skills of SCRAP_SKILL, the next once the one before is down, each holding
 * SCRAP_HOLD (units, 500 m) off the barge and firing at it until a ship comes near. The barge at
 * its lane's end with every scrapper down wins; BARGE_HULL of their hits on it fail it (a raider
 * left alone lands some 1.3 a second, so it sinks the barge in under four minutes), and the
 * attempt starts over. Measured against a Host of middling skill (see src/test/jobsuite): two
 * waves of three at once (0.2, then 0.3) won none of 3 seeds; one after another, 3 of 3. With a
 * shot heard on the sensors (see Ship.silent), three of 0.2, 0.25 and 0.3 one after another won
 * 2 of 5 for a casual Host (see src/test/jobsuite, CASUAL), of 0.1, 0.15 and 0.2 1 of 4, two of
 * 0.1 and 0.15 3 of 4.
 */
export const BARGE_FROM = onPlace(6000, 3600, 0);
export const BARGE_TO = onPlace(-60000, 14000, -20000);
const BARGE_SPEED = 400;
const BARGE_QUIET = 25;
const SCRAPPERS = 1;
const SCRAP_SKILL = [0.1, 0.15];
const SCRAP_HOLD = 10000;
const BARGE_HULL = 300;
/** The scrappers' names, the Rockborn's own (never translated). */
const SCRAP_NAMES = ['Rust', 'Grit', 'Slag'];
/**
 * A barge flown along its lane (`from` to `to`, at `speed`), waves of raiders firing at it: `quiet`
 * seconds after it sets out a wave of `count` of `skills[0]`, and once they are down one of each
 * skill after; each holds `hold` off the barge and fires at it until a ship comes near. The barge
 * at its lane's end with every wave down wins; `hull` of their hits on it fail it (`lost`), and
 * the attempt starts over. `kind` is its build (see world/barge).
 */
interface BargeRun {
  line: string;
  lost: string;
  arena: ArenaId;
  from: THREE.Vector3;
  to: THREE.Vector3;
  speed: number;
  quiet: number;
  count: number;
  skills: readonly number[];
  names: readonly string[];
  hold: number;
  hull: number;
}
const bargeNow = new THREE.Vector3();

/** Where a barge run's barge is `seconds` after it set out, on its lane, stopped at its end. */
function bargeAt(run: BargeRun, seconds: number, out: THREE.Vector3): THREE.Vector3 {
  const length = run.from.distanceTo(run.to);
  return out.lerpVectors(run.from, run.to, Math.min(1, (seconds * run.speed) / length));
}

/** The names wave `wave` of a run's raiders flies under: each wave the next of them. */
function waveNames(run: BargeRun, wave: number): string[] {
  const k = (wave * run.count) % run.names.length;
  return [...run.names.slice(k), ...run.names.slice(0, k)];
}

function bargeRun(run: BargeRun): Drill {
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-1, 0, 0), new THREE.Vector3().subVectors(run.to, run.from).normalize());
  const waves = run.skills.length;
  return {
    line: run.line,
    keys: ['turn', 'drive', 'fire'],
    arena: run.arena,
    autopilot: false,
    // the lane's calm until the raiders come, then the fight
    turn: (_, a) => (a.count > 0 ? 'fight' : undefined),
    enter(ctx, a, markers) {
      stop(ctx);
      ctx.removeJumpers();
      markers.clear();
      // a.reach: the seconds of the barge's way already behind it, a.next: the waves cleared,
      // both kept from a clone lost on the way (see keep): the barge waits where it was
      a.reach = a.kept[0] ?? 0;
      a.next = Math.min(a.kept[1] ?? 0, waves);
      markers.bargeAt(bargeAt(run, a.reach, bargeNow), turn);
      // a.count: the waves sent; a.jinks: the hits of the waves before this one
      a.count = a.next;
      a.jinks = 0;
      ctx.me.heat = 0;
      ctx.me.overheated = false;
    },
    done(ctx, a, markers) {
      bargeAt(run, a.reach + a.seconds, bargeNow);
      markers.bargeAt(bargeNow, turn);
      ctx.moveJumpers(bargeNow);
      if (a.count === a.next && a.count < waves && a.seconds >= run.quiet) {
        ctx.spawnJumpers(null, bargeNow, run.count, run.skills[a.count], waveNames(run, a.count), run.hold);
        a.count++;
      } else if (a.count > a.next && a.count < waves && ctx.jumpersDown >= run.count) {
        a.jinks += ctx.rigWear;
        ctx.spawnJumpers(null, bargeNow, run.count, run.skills[a.count], waveNames(run, a.count), run.hold);
        a.count++;
      }
      // every wave down (those cleared by a clone before this one sent none now)
      const cleared = a.count === a.next || ctx.jumpersDown >= run.count;
      return a.seconds >= TAKEN_UP && a.count >= waves && cleared && bargeNow.distanceTo(run.to) < 1;
    },
    keep: (ctx, a) => [a.reach + a.seconds, a.count > a.next ? a.count - 1 + (ctx.jumpersDown >= run.count ? 1 : 0) : a.next],
    fail: (ctx, a) => (a.jinks + ctx.rigWear >= run.hull ? run.lost : null),
    leave: (ctx) => ctx.removeJumpers(),
    waypoint: () => bargeNow,
    mark: (ctx, a) => t('Wave {n}/{waves} · barge hull {hull} %', { n: Math.max(1, a.count), waves, hull: Math.max(0, Math.round(100 * (1 - (a.jinks + ctx.rigWear) / run.hull))) }),
  };
}

const oreBarge = bargeRun({ line: CAMPAIGN.oreBarge, lost: CAMPAIGN.oreBargeLost, arena: 'occator', from: BARGE_FROM, to: BARGE_TO, speed: BARGE_SPEED, quiet: BARGE_QUIET, count: SCRAPPERS, skills: SCRAP_SKILL, names: SCRAP_NAMES, hold: SCRAP_HOLD, hull: BARGE_HULL });

/**
 * Repo Men (3.3): the Tallymen, who hold the debt, come for the hull. Their tug (see world/barge)
 * lies at TUG_AT over the crater; HARPOON_AFTER seconds in, its harpoon bites the hull and its
 * winch reels it in at REEL (units/s, 12 m/s): the cable is as long as the way was and shortens,
 * and the hull is held on it, whatever its drive does. TALLYMEN guards of TALLY_SKILL fight round
 * the tug. The hull breaks free with WINCH_HITS of its beams on the winch (the cable snaps) or
 * TALLY_DOWN of the guards shot down (they give up); reeled within TUG_CATCH (units, 100 m) of the
 * winch, it is theirs, and the attempt starts over. Measured with a shot heard on the sensors (see
 * Ship.silent): four of 0.25, three of them to shoot down, won 3 of 3 seeds for a Host of
 * middling skill and none of 3 for a casual one (see src/test/jobsuite, CASUAL), whose drive a
 * guard shot from afar as it worked the winch; three of 0.15, two to shoot down, and the cable
 * snapping at 8 hits on the winch instead of 12, 3 of 3 for both.
 */
const TUG_AT = onPlace(-40000, 12000, -26000);
const TUG_TURN = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3().subVectors(onPlace(-30000, 2000, 0), TUG_AT).normalize());
const HARPOON_AFTER = 4;
const REEL = 240;
const TALLYMEN = 3;
const TALLY_SKILL = 0.15;
const TALLY_HOLD = 8000;
const WINCH_HITS = 8;
const TALLY_DOWN = 2;
const TUG_CATCH = 2000;
/** A restart puts a hull reeled in this close (units, 750 m) of the tug back out at this distance, held still, so it never begins caught. */
const TUG_CLEAR = 15000;
/** The Tallymen's names, the firm's own (never translated). */
const TALLY_NAMES = ['Docket', 'Lien', 'Arrears', 'Escrow'];
const winchNow = new THREE.Vector3();
const reeled = new THREE.Vector3();

const repoMen: Drill = {
  line: CAMPAIGN.repoMen,
  keys: ['turn', 'drive', 'fire'],
  arena: 'occator',
  autopilot: false,
  music: 'fight',
  enter(ctx, a, markers) {
    const flight = ctx.me.flight;
    if (flight.position.distanceTo(TUG_AT) < TUG_CLEAR) {
      reeled.subVectors(flight.position, TUG_AT);
      if (reeled.lengthSq() < 1) reeled.set(1, 0, 0);
      flight.position.copy(TUG_AT).addScaledVector(reeled.normalize(), TUG_CLEAR);
      stop(ctx);
    }
    markers.clear();
    markers.tugAt(TUG_AT, TUG_TURN);
    ctx.spawnJumpers(null, TUG_AT, TALLYMEN, TALLY_SKILL, TALLY_NAMES, TALLY_HOLD, true);
    // a.reach: the cable's length (0 while the harpoon has not bitten)
    a.reach = 0;
    ctx.me.heat = 0;
    ctx.me.overheated = false;
  },
  done(ctx, a, markers) {
    // a.count: the Host's beams on the winch so far
    a.count = markers.winchHits;
    if (a.count >= WINCH_HITS || ctx.jumpersDown >= TALLY_DOWN) {
      markers.cable(null);
      return true;
    }
    if (!markers.winchAt(winchNow)) return false;
    const flight = ctx.me.flight;
    if (a.reach === 0 && a.seconds >= HARPOON_AFTER) a.reach = flight.position.distanceTo(winchNow);
    if (a.reach > 0) {
      // the winch reels in; the hull is held on the cable, its way outwards taken off
      a.reach = Math.max(0, a.reach - REEL * ctx.dt);
      reeled.subVectors(flight.position, winchNow);
      const distance = reeled.length();
      if (distance > a.reach && distance > 0) {
        reeled.divideScalar(distance);
        flight.position.copy(winchNow).addScaledVector(reeled, a.reach);
        const outward = flight.velocity.dot(reeled);
        if (outward > -REEL) flight.velocity.addScaledVector(reeled, -REEL - outward);
      }
      markers.cable(flight.position);
    }
    return false;
  },
  fail: (ctx) => (ctx.me.flight.position.distanceTo(winchNow) < TUG_CATCH ? CAMPAIGN.repoMenCaught : null),
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: () => winchNow,
  mark: (ctx, a) => (a.reach > 0 ? t('Winch {hits}/{needed} · down {n}/{down} · cable {meters} m', { hits: a.count, needed: WINCH_HITS, n: ctx.jumpersDown, down: TALLY_DOWN, meters: Math.round(a.reach / 20) }) : t('Tug')),
};

/**
 * Wall Run (3.4): Hedda's barge of Rockborn refugees (the barge of world/barge) follows the
 * hull's way, FOLLOW (units, 400 m) behind it at most at FOLLOW_SPEED (units/s, 25 m/s), from
 * before the Solar Wall over its top edge (see world/wall). The searchlights see it, bow, middle
 * or stern, once their cones have held it SEEN_HOLD seconds, adding up while it is lit and
 * fading at half that pace while it is not; seen SEEN_MAX times fails it. Beyond the wall by
 * WALL_CLEAR (units, 1 km) it is through.
 */
const FOLLOW = 8000;
const FOLLOW_SPEED = 500;
const SEEN_HOLD = 3;
const SEEN_MAX = 2;
const WALL_CLEAR = 20000;
/** The hull's way as the barge follows it: a point every TRAIL_STEP (units, 20 m) it has flown. */
const TRAIL_STEP = 400;
const RUN_FROM = point(-48000, 0, 0);
const runBarge = new THREE.Vector3();
const runWay = new THREE.Vector3();
const runTurn = new THREE.Quaternion();
const BOW = new THREE.Vector3(-1, 0, 0);

const wallRun: Drill = {
  line: CAMPAIGN.wallRun,
  keys: ['turn', 'drive', 'brake'],
  arena: 'wall',
  autopilot: true,
  enter(ctx, a, markers) {
    // every attempt from the place's start, FOLLOW ahead of the barge, so it never cuts a straight
    // line from its start to wherever an attempt before ended (through the Wall, through the lights)
    ctx.me.flight.position.copy(RUN_FROM).addScaledVector(BOW, -FOLLOW);
    stop(ctx);
    markers.clear();
    runBarge.copy(RUN_FROM);
    runWay.set(1, 0, 0);
    runTurn.setFromUnitVectors(BOW, runWay);
    markers.bargeAt(runBarge, runTurn);
    // a.points: the hull's way; a.held: the barge's time in a light; a.count: how often it was seen
    a.points = [ctx.me.flight.position.clone()];
    a.count = 0;
    a.lastShot = 0;
  },
  done(ctx, a, markers) {
    const flight = ctx.me.flight;
    if (flight.position.distanceTo(a.points[a.points.length - 1]) > TRAIL_STEP) a.points.push(flight.position.clone());
    // the barge along the way, never nearer the hull than FOLLOW
    let moved = FOLLOW_SPEED * ctx.dt;
    while (moved > 0 && a.points.length > 1 && runBarge.distanceTo(flight.position) > FOLLOW) {
      const next = a.points[0];
      const gap = runBarge.distanceTo(next);
      if (gap <= moved) {
        runBarge.copy(next);
        a.points.shift();
        moved -= gap;
      } else {
        runWay.subVectors(next, runBarge).normalize();
        runBarge.addScaledVector(runWay, moved);
        runTurn.setFromUnitVectors(BOW, runWay);
        moved = 0;
      }
    }
    markers.bargeAt(runBarge, runTurn);
    // the lights that hold it (bow, middle or stern) long enough see it; then it has a moment to get out of them
    const lit = hullInLight(runBarge, runWay, ctx.field.clock, BARGE_BOW, BARGE_STERN) && a.seconds >= a.lastShot;
    a.held = lit ? a.held + ctx.dt : Math.max(0, a.held - ctx.dt / 2);
    if (a.held >= SEEN_HOLD) {
      a.count++;
      a.held = 0;
      a.lastShot = a.seconds + SEEN_HOLD;
      if (a.count < SEEN_MAX) ctx.say([CAMPAIGN.wallRunSeen]);
    }
    return runBarge.x > WALL_CLEAR;
  },
  fail: (_, a) => (a.count >= SEEN_MAX ? CAMPAIGN.wallRunLost : null),
  waypoint: () => runBarge,
  mark: (_, a) => t('Barge · seen {n}/{max}', { n: a.count, max: SEEN_MAX }),
};

/**
 * Scout Two (3.5): Pim grinds the depot's grey off and the scout's old livery shows under it (see
 * Perks.stripped); then the second echo, from before the wall's second cliff under the neon NO WALL IN
 * SPACE: the hull held before it, within ECHO_REACH and slower than ECHO_STILL for ECHO_HOLD seconds.
 */
export const ECHO_TWO = (({ x, y, z }) => onPlace(x - 1700, y, z))(onFace(2, -7000, 0.7));

/** An echo at a fixed place (`at`, at the place `arena`): Nicole's `call` to it, the hull held there within ECHO_REACH and slower than ECHO_STILL for ECHO_HOLD seconds. */
const echoAt = (call: string, arena: ArenaId, at: THREE.Vector3): Drill => ({
  line: call,
  keys: ['turn', 'drive', 'brake'],
  arena,
  autopilot: true,
  enter(_, __, markers) {
    markers.clear();
    markers.zone(at, ECHO_REACH);
  },
  done: (ctx, a) => holdFor(ctx, a, ctx.me.flight.position.distanceTo(at) < ECHO_REACH && ctx.me.flight.velocity.length() < ECHO_STILL, ECHO_HOLD),
  waypoint: () => at,
  mark: () => t('Signal'),
});

const echoTwo = echoAt(CAMPAIGN.echoTwoCall, 'occator', ECHO_TWO);

/**
 * Geyser Field (14.1): a time trial from the field's south-east to the Memorial Station through
 * GEYSER_COILS coils of the Navy, each beside a geyser on the way, GEYSER_OFF from its axis
 * (units, 200 m: the coil's rim passes just outside the column), GEYSER_OVER over the plain; a
 * geyser's column throws a ship up (see Column); the clock starts at the first coil.
 */
const GEYSER_FROM = point(48000, TRITON_LAND + 3000, 36000);
const GEYSER_OFF = GEYSER_RADIUS + 2400;
const GEYSER_OVER = 3000;
export const GEYSER_TIME = 60;
/** The gold time (s): between a middling bot's 43 s and a sharp one's 38 s (see missions.test.ts). */
export const GEYSER_GOLD = 42;
const GEYSER_WAY = new THREE.Vector3().subVectors(MEMORIAL_AT, GEYSER_FROM).setY(0).normalize();
const GEYSER_SIDE = new THREE.Vector3(-GEYSER_WAY.z, 0, GEYSER_WAY.x);
/** The geysers on the way, in the order the way passes them: those within GEYSER_LANE of its line (units, 1.5 km). */
const GEYSER_LANE = 30000;
const GEYSER_LENGTH = GEYSER_FROM.clone().setY(0).distanceTo(MEMORIAL_AT.clone().setY(0));
export const GEYSER_COURSE = (() => {
  const along = (p: THREE.Vector3) => new THREE.Vector3().subVectors(p, GEYSER_FROM).setY(0).dot(GEYSER_WAY);
  const across = (p: THREE.Vector3) => new THREE.Vector3().subVectors(p, GEYSER_FROM).setY(0).dot(GEYSER_SIDE);
  const passed = GEYSERS_AT.filter((g) => along(g) > 8000 && along(g) < GEYSER_LENGTH - 8000 && Math.abs(across(g)) < GEYSER_LANE).sort((a, b) => along(a) - along(b));
  // each coil on the line's side of its geyser, the column just outside its rim
  const coils = passed.map((g) => g.clone().addScaledVector(GEYSER_SIDE, across(g) > 0 ? -GEYSER_OFF : GEYSER_OFF).setY(TRITON_LAND + GEYSER_OVER));
  // and the last before the station
  coils.push(MEMORIAL_AT.clone().addScaledVector(GEYSER_WAY, -6000).setY(TRITON_LAND + GEYSER_OVER));
  return coils;
})();
export const GEYSER_NORMALS = GEYSER_COURSE.map((coil, i) => coil.clone().sub(i ? GEYSER_COURSE[i - 1] : GEYSER_FROM).setY(0).normalize());
export const GEYSER_START = { at: [GEYSER_FROM.x, GEYSER_FROM.y, GEYSER_FROM.z] as const, toward: [GEYSER_COURSE[0].x, GEYSER_COURSE[0].y, GEYSER_COURSE[0].z] as const };

/** The way out past the Memorial Station after the trial (units, 2 km), while Admiral Vey talks (see arrive). */
const VEY_WAY = 40000;

const geyserField = timeTrial({ line: CAMPAIGN.geyserField, arena: 'triton', points: GEYSER_COURSE, normals: GEYSER_NORMALS, time: GEYSER_TIME, gold: GEYSER_GOLD, missed: CAMPAIGN.geyserFieldMissed, slow: CAMPAIGN.geyserFieldSlow });

/**
 * The Memorial (14.3): the bow's bridge tower (see world/bridgetower), torn off and drifting in the
 * gap before the bow's torn end, off to the side of the keel's girder (see world/arenas), its open
 * bottom at TOWER_AT; into it from below and up through
 * the hatch of every deck in turn (passed once the hull is above it inside the shaft) to the
 * bridge, where the ninth echo is the log (ECHO_NINE), held still there; MEMORIAL_GUARDS of the
 * Navy's guard at MEMORIAL_GUARD_SKILL fight outside, one of them at a time, the next coming out
 * once the one before is down (all four of 0.5 at once won none of 3 seeds against a Host of
 * middling skill, see src/test/jobsuite; with a shot heard on the sensors, see Ship.silent, four
 * in turns 0 of 3, four of 0.35 0 of 3, two of 0.35 3 of 3). Grave Shift (14.4): the other
 * two, GRAVE_GUARDS at GUARD_SKILL, waiting GUARD_HOLD round the tower's foot, from which the Host
 * breaks out towards the arena's edge (EDGE_SHARE of ARENA_LIMIT), a casual Host in 3 of 9
 * attempts, 3 of 25 against guards of 0.5 out to 0.92 of it.
 */
export const TOWER_AT = point(-8000, -2600, -5100);
export const ECHO_NINE = TOWER_AT.clone().add(LOG);
const TOWER_HATCHES = HATCHES.map((hatch) => hatch.clone().add(TOWER_AT));
const TOWER_TURN = new THREE.Quaternion();
/** Grave Shift's guards: those of the four the Host has not met in The Memorial. */
const GRAVE_GUARDS = 2;
const GUARD_SKILL = 0.2;
/** The guards who come out at the tower in The Memorial, one at a time, and their skill. */
const MEMORIAL_GUARDS = 2;
const MEMORIAL_GUARD_SKILL = 0.35;
const GUARD_NAMES = ['Lt. Hale', 'Ens. Dorn', 'Ens. Pike', 'Lt. Wen'];
const EDGE_SHARE = 0.8;
/** Grave Shift begins under the tower's open foot (GRAVE_UNDER below it), the nose away from the wreck. */
const GRAVE_UNDER = 1200;
const GRAVE_FROM = TOWER_AT.clone().add(point(0, -GRAVE_UNDER, 0));
/** How far off the foot the guards wait: posted across the way out they shoot the Host head-on, whose clone then dies up to six times over. */
const GUARD_HOLD = 5000;
export const GRAVE_START = { at: [GRAVE_FROM.x, GRAVE_FROM.y, GRAVE_FROM.z] as const, toward: [3 * GRAVE_FROM.x, 3 * GRAVE_FROM.y, 3 * GRAVE_FROM.z] as const };
const memorialEcho = echoAt(CAMPAIGN.memorial, 'derelict', ECHO_NINE);

/** The tower set out where it drifts (see Markers.iceTugAt). */
const setTower = (markers: Markers) => markers.iceTugAt(0, TOWER_AT, TOWER_TURN, bridgeTower);
/** Whether a point is inside the tower's shaft above a height. */
const inShaftAbove = (at: THREE.Vector3, y: number) => Math.abs(at.x - TOWER_AT.x) < TOWER_HALF && Math.abs(at.z - TOWER_AT.z) < TOWER_HALF && at.y > y;

const theMemorial: Drill = {
  ...memorialEcho,
  keys: ['turn', 'drive', 'brake', 'fire'],
  autopilot: false,
  music: 'fight',
  enter(ctx, a, markers) {
    memorialEcho.enter!(ctx, a, markers);
    setTower(markers);
    // a.next: the hatches climbed through so far; a.count: the guards come out so far
    a.next = 0;
    a.count = 1;
    ctx.spawnJumpers(null, TOWER_AT, 1, MEMORIAL_GUARD_SKILL, GUARD_NAMES, 10000, true);
  },
  done(ctx, a, markers) {
    // one guard at a time: the next comes out once the one before is down
    if (ctx.jumpersDown > 0 && a.count < MEMORIAL_GUARDS) ctx.spawnJumpers(null, TOWER_AT, 1, MEMORIAL_GUARD_SKILL, GUARD_NAMES.slice(a.count++), 10000, true);
    if (a.next < TOWER_HATCHES.length) {
      if (inShaftAbove(ctx.me.flight.position, TOWER_HATCHES[a.next].y)) a.next++;
      return false;
    }
    return memorialEcho.done(ctx, a, markers);
  },
  waypoint: (_, a) => TOWER_HATCHES[a.next] ?? ECHO_NINE,
  mark: (_, a) => (a.next < TOWER_HATCHES.length ? t('Deck {n} of {total}', { n: a.next + 1, total: DECKS }) : t('Signal')),
  leave: (ctx) => ctx.removeJumpers(),
  // the crew's rats float whole round the first hatch: the spacers' proverb, once (see world/bridgetower)
  asides: [...(memorialEcho.asides ?? []), { line: CAMPAIGN.ratProverb, when: (_, a) => a.next >= 1 }],
};
const graveShift: Drill = {
  line: CAMPAIGN.graveShift,
  keys: ['turn', 'drive', 'overdrive'],
  arena: 'derelict',
  autopilot: false,
  music: 'fight',
  enter(ctx, _, markers) {
    setTower(markers);
    ctx.spawnJumpers(null, GRAVE_FROM, GRAVE_GUARDS, GUARD_SKILL, GUARD_NAMES.slice(MEMORIAL_GUARDS), GUARD_HOLD, true);
  },
  done: (ctx) => ctx.me.flight.position.length() > ARENA_LIMIT * EDGE_SHARE,
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: (ctx) => ctx.me.flight.position.clone().setLength(ARENA_LIMIT),
  mark: (ctx) => t('Edge · {meters} m', { meters: Math.max(0, Math.round((ARENA_LIMIT * EDGE_SHARE - ctx.me.flight.position.length()) * 0.05)) }),
};

/** Thrusters III, on for the Heart Run (15.1): the thrusters' third step (see hullOf), at THRUSTERS_THREE_PRICE. */
const fitThrustersThree = (campaign: Campaign) => {
  if (campaign.parts.includes('thrustersThree')) return;
  campaign.parts.push('thrustersThree');
  buy(campaign, THRUSTERS_THREE_PRICE);
};

/**
 * The Ridge (11.1): the eighth echo, from a cache on Iapetus's ridge (see world/iapetus), the hull
 * held ECHO_EIGHT_OVER over the crest at x ECHO_EIGHT_X; WINGMEN_AFTER seconds in, two of Spare's
 * strays (WINGMEN of WINGMAN_SKILL) set out for it from the ridge's far end, fighting a ship that
 * comes near them; one of them there first (within ECHO_REACH) starts it over. They come at the Host as it
 * holds still over the cache: a casual one wins 3 of 9 attempts, 3 of 17 with them out after 8 s.
 */
const ECHO_EIGHT_X = -45000;
const ECHO_EIGHT_OVER = 1000;
export const ECHO_EIGHT = point(ECHO_EIGHT_X, iapetusHeight(ECHO_EIGHT_X, crestZ(ECHO_EIGHT_X)) + ECHO_EIGHT_OVER, crestZ(ECHO_EIGHT_X));
const WINGMEN_AFTER = 26;
const WINGMAN_SKILL = 0.2;
/** Spare's strays (never translated). */
const WINGMEN = ['Fade', 'Mute'];
const WINGMEN_FROM = point(60000, 0, -30000);
const ridgeEcho = echoAt(CAMPAIGN.theRidge, 'iapetus', ECHO_EIGHT);
const theRidge: Drill = {
  ...ridgeEcho,
  keys: ['turn', 'drive', 'brake', 'fire'],
  enter(ctx, a, markers) {
    ridgeEcho.enter!(ctx, a, markers);
    ctx.removeJumpers();
    a.count = 0;
  },
  done(ctx, a, markers) {
    if (a.count === 0 && a.seconds >= WINGMEN_AFTER) {
      ctx.spawnJumpers(null, WINGMEN_FROM, WINGMEN.length, WINGMAN_SKILL, WINGMEN, 2000);
      ctx.standDown(ECHO_EIGHT);
      a.count = 1;
    }
    return ridgeEcho.done!(ctx, a, markers);
  },
  fail: (ctx, a) => (a.count === 1 && ctx.jumperNear(ECHO_EIGHT, ECHO_REACH) ? CAMPAIGN.theRidgeLost : null),
  leave: (ctx) => ctx.removeJumpers(),
};

/**
 * Callisto Echo (5.4): the third echo, from the Navy's old listening post among Valhalla's
 * craters (see world/callisto), the hull held ECHO_THREE_OVER over the dish.
 */
const ECHO_THREE_OVER = 1000;
export const ECHO_THREE = point(POST_AT.x + 560, POST_AT.y + POST_HALF.y + ECHO_THREE_OVER, POST_AT.z);
const echoThree = echoAt(CAMPAIGN.echoThreeCall, 'callisto', ECHO_THREE);

/**
 * Under the Lineae (6.2): down into Europa's Crack, 200 m between its walls, to the science
 * station on its floor 800 m below the plain (see world/europa), the hull held ECHO_FOUR_OVER
 * over its dish: the fourth echo, in which Nicole hears her own name.
 */
const ECHO_FOUR_OVER = 1000;
const STATION = stationPlacement(0, POST_HALF).position;
// the station is turned along the Crack: its dish stands 25 m along +z from its middle
export const ECHO_FOUR = point(STATION.x, STATION.y + POST_HALF.y + ECHO_FOUR_OVER, STATION.z + 500);
const echoFour = echoAt(CAMPAIGN.echoFourCall, 'europa', ECHO_FOUR);

/**
 * Dose (6.1): an ice tanker climbs out of Europa's Crack and away through Jupiter's radiation
 * belt, on its lane (TANKER_LANE) at TANKER_SPEED. The clone takes a dose wherever it flies over
 * the ice, the more the higher: none in the Crack, whose ice shields it, the full rate from
 * BELT_RISE (units, 300 m) over the plain on; DOSE_SECONDS at the full rate fill the dose, and
 * a full dose is more than a clone can take. Once the tanker is out of the Crack, TANKER_RAIDERS
 * of the Loose come for it with their harpoons (see haul), one after another, the next once the
 * one before is down (see inTurns; all three at once, the dose full in 150 s, won none of 3
 * seeds against a Host of middling skill, see src/test/jobsuite; two in turns, the dose full in
 * 240 s, 1 of 4 once a raider's shove spins the hull; one, 3 of 3); dragged off its lane it is lost.
 * A clone lost leaves the tanker where it was (see keepEscort), and the next has taken no dose.
 */
const TANKER_SPEED = 500;
const BELT_RISE = 6000;
const DOSE_SECONDS = 240;
/** At this share of the dose Nicole warns. */
const DOSE_WARN = 0.75;
const TANKER_RAIDERS = 1;
/** The tanker's lane: along the Crack 500 m below the plain, climbing out of it, and away over the ice into the belt. */
const TANKER_LANE: THREE.Vector3[] = [
  ...Array.from({ length: 10 }, (_, k) => point(crackMiddle(30000 - k * 3000), EUROPA_LAND - 10000, 30000 - k * 3000)),
  point(crackMiddle(-3000), EUROPA_LAND - 3000, -3000),
  point(crackMiddle(-6000), EUROPA_LAND + 7000, -6000),
  point(20000, EUROPA_LAND + 10000, -30000),
  point(45000, EUROPA_LAND + 12000, -45000),
];
/** Where the lane leaves the Crack: the Loose come once the tanker is past it. */
const TANKER_OUT = 11;
const laneLengths = TANKER_LANE.map((p, i) => (i === 0 ? 0 : p.distanceTo(TANKER_LANE[i - 1])));
const laneTotal = laneLengths.reduce((sum, length) => sum + length, 0);
const tankerTurn = new THREE.Quaternion();
const tankerSide = new THREE.Vector3();
const tankerOff = [new THREE.Vector3()];
const tankerLost = [false];
/** The seconds since the tanker set out, for its lane (see tankerLane), set every step of the escort. */
const tankerClock = { seconds: 0 };
/** The tanker's lane as haul reads it: where the tanker is now (into `out`); made once, as the escort runs every step. */
const tankerLane = (_: number, out: THREE.Vector3) => {
  tankerAt(tankerClock.seconds, out);
  return out;
};
const noLoss = () => undefined;

/** Where the tanker is `seconds` after it set out, along its lane (into `out`), and the leg it flies (its index into TANKER_LANE's points, from 1). */
export function tankerAt(seconds: number, out: THREE.Vector3): number {
  let along = Math.min(laneTotal, seconds * TANKER_SPEED);
  for (let i = 1; i < TANKER_LANE.length; i++) {
    if (along <= laneLengths[i] || i === TANKER_LANE.length - 1) {
      out.lerpVectors(TANKER_LANE[i - 1], TANKER_LANE[i], Math.min(1, along / laneLengths[i]));
      return i;
    }
    along -= laneLengths[i];
  }
  return TANKER_LANE.length - 1;
}

/** The share of a full dose a clone at `position` takes a second (see Dose). */
export const doseRate = (position: THREE.Vector3) => Math.min(1, Math.max(0, (position.y - EUROPA_LAND) / BELT_RISE)) / DOSE_SECONDS;

const doseRun: Drill = {
  ...escort(CAMPAIGN.dose, 'europa'),
  enter(ctx, a, markers) {
    startEscort(ctx, a, markers);
    turnsStart(ctx, a);
    // the tanker where a lost clone left it; the new clone has taken no dose
    takeUpEscort(a);
    if (!a.kept.length) tankerOff[0].set(0, 0, 0);
    tankerLost[0] = false;
    a.told = false;
    a.warned = false;
  },
  keep: keepEscort,
  done(ctx, a, markers) {
    const dt = stepOf(a);
    const flown = a.reach + a.seconds;
    const leg = tankerAt(flown, tugNow);
    tankerSide.subVectors(TANKER_LANE[leg], TANKER_LANE[leg - 1]).normalize();
    tankerTurn.setFromUnitVectors(BOW, tankerSide);
    tankerSide.set(-tankerSide.z, 0, tankerSide.x).normalize();
    tankerClock.seconds = flown;
    // the Loose go for the tanker where it is, on its cable or not (haul leaves it in tugNow)
    haul(markers, dt, 1, tankerLane, tankerSide, tankerTurn, tankerOff, tankerLost, noLoss);
    ctx.moveJumpers(tugNow);
    if (leg > TANKER_OUT && (a.reach === 0 || a.seconds >= LOOSE_QUIET)) inTurns(ctx, a, TANKER_RAIDERS, 1, (count, before) => ctx.spawnJumpers(null, tugNow, count, LOOSE_SKILL, LOOSE_NAMES.slice(before), LOOSE_HOLD, false, true));
    // the dose, as long as the clone lives; a full one is more than it can take
    if (ctx.me.alive) a.taken = Math.min(1, a.taken + doseRate(ctx.me.flight.position) * dt);
    if (a.taken >= DOSE_WARN && !a.told) {
      a.told = true;
      ctx.say([CAMPAIGN.doseHigh]);
    }
    if (a.taken >= 1 && !a.warned) {
      a.warned = true;
      ctx.agony(3);
    }
    return a.seconds >= TAKEN_UP && !a.warned && !tankerLost[0] && flown * TANKER_SPEED >= laneTotal;
  },
  fail: (_, a) => (a.warned ? CAMPAIGN.doseFull : tankerLost[0] ? CAMPAIGN.doseLost : null),
  leave: (ctx) => ctx.removeJumpers(),
  waypoint: (_, a) => {
    tankerAt(a.reach + a.seconds, waypointAt);
    return waypointAt.add(tankerOff[0]);
  },
  mark: (_, a) => t('Tanker · dose {dose} %', { dose: Math.floor(a.taken * 100) }),
};

/**
 * The Quiet Man (6.3): a raider of the Loose (skill QUIET_SKILL) who fights the hull over the
 * ice and never finishes a clone (see SchoolContext.spareClones). QUIET_DUEL seconds into the
 * fight, or once he has worn the hull down to SPARED (of 100), he turns away and flies off to
 * QUIET_GONE: shot down, he pays the full ratings; once within QUIET_REACH of it he is gone, let
 * go, and the campaign remembers it (Choice 'quietManSpared'), for fewer ratings.
 */
const QUIET_SKILL = 0.5;
const QUIET_DUEL = 40;
const SPARED = 30;
const QUIET_FIELD = point(35000, EUROPA_LAND + 6000, -20000);
const QUIET_GONE = point(-50000, EUROPA_LAND + 8000, 30000);
const QUIET_REACH = 6000;
/** How long the outcome's line has before the drill ends (s). */
const QUIET_AFTER = 4;
const QUIET_RATINGS = 250;
const QUIET_SPARED_RATINGS = 100;

/** The Quiet Man let go this attempt: the story keeps it once the drill counts (see leave), never from an attempt flown again in which he is shot. */
let spared = false;

const quietMan: Drill = {
  line: CAMPAIGN.quietMan,
  keys: ['turn', 'drive', 'fire'],
  arena: 'europa',
  autopilot: false,
  music: 'fight',
  enter(ctx, a) {
    ctx.spawnJumpers(null, QUIET_FIELD, 1, QUIET_SKILL, ['The Quiet Man'], 12000, true);
    ctx.spareClones();
    ctx.me.heat = 0;
    ctx.me.overheated = false;
    // a.count: 0 fighting, 1 turned away; a.doneAt: when the drill ends, its outcome said
    a.count = 0;
    spared = false;
  },
  done(ctx, a) {
    if (!Number.isNaN(a.doneAt)) return a.seconds >= a.doneAt;
    if (ctx.leaderDown) {
      ctx.say([CAMPAIGN.quietManShot]);
      a.doneAt = a.seconds + QUIET_AFTER;
    } else if (a.count === 0 && (a.seconds >= QUIET_DUEL || ctx.me.hull <= SPARED)) {
      a.count = 1;
      ctx.standDown(QUIET_GONE);
      ctx.say([CAMPAIGN.quietManTurns]);
    } else if (a.count === 1 && ctx.jumperNear(QUIET_GONE, QUIET_REACH)) {
      spared = true;
      ctx.removeJumpers();
      ctx.say([CAMPAIGN.quietManGone]);
      a.doneAt = a.seconds + QUIET_AFTER;
    }
    return false;
  },
  leave: (ctx) => {
    ctx.removeJumpers();
    if (spared) ctx.choose('quietManSpared');
  },
  waypoint: () => null,
  mark: (_, a) => (a.count === 0 ? t('The Quiet Man') : t('The Quiet Man · turned away')),
};

/** Dose: Nicole installs her threat warnings (see Module). */
const fitThreat = (campaign: Campaign) => {
  if (!campaign.modules.includes('threat')) campaign.modules.push('threat');
};

/** Pays a part's price from the wallet as far as it holds, the rest put on the debt (the laser, the overhaul). */
const buy = (campaign: Campaign, price: number) => {
  const paid = Math.min(campaign.coins, price);
  campaign.coins -= paid;
  addDebt(campaign, price - paid);
};

/** The drive's overhaul, on for the Stickney Grand (4.1): the drive's cracked bell replaced by one of Rockborn make, the main drive to stock (see hullOf), at OVERHAUL_PRICE. */
const fitDrive = (campaign: Campaign) => {
  if (campaign.parts.includes('drive')) return;
  campaign.parts.push('drive');
  buy(campaign, OVERHAUL_PRICE);
};

/** The Stickney Grand: Nicole installs her racing line (see Module). */
const fitRacingLine = (campaign: Campaign) => {
  if (!campaign.modules.includes('racingLine')) campaign.modules.push('racingLine');
};

/** The armor panels, on for Pilot Episode (5.1): the bare left flank closed (see Perks.bareFlank), at PANELS_PRICE. */
const fitPanels = (campaign: Campaign) => {
  if (campaign.parts.includes('panels')) return;
  campaign.parts.push('panels');
  buy(campaign, PANELS_PRICE);
};

const fitStripped = (campaign: Campaign) => {
  if (!campaign.parts.includes('stripped')) campaign.parts.push('stripped');
};

/** The missions in the order the story runs them. */
/**
 * The Gullet (docs/campaign/STORY.md, "The Gullet"): Kesh's bar in Occator's market, on the job
 * board once Occator is reached and as often as the Host likes (see Mission.bar). The clone climbs
 * out and goes down to it; Kesh greets a stranger once (and keeps that the Host has been there,
 * see Campaign.gullet) and a regular from then on; the clone stays in the bar with its plate shown
 * (`#gullet`, its offers in `#gullet-offers`) until the Host leaves by it, and Kesh sees it off.
 */
const gulletAgain: Drill = { ...inRoom(KESH.again, 'occator'), skip: (ctx) => !ctx.gulletRegular };
const gulletGreet: Drill = { ...inRoom(KESH.greet, 'occator'), skip: (ctx) => ctx.gulletRegular, enter: (ctx) => ctx.visitGullet() };
const atTheBar: Drill = {
  line: msg('The Gullet. Stay as long as you like.'),
  // the mouse is a pointer for the plate here: no keys to show
  keys: [],
  arena: 'occator',
  silent: true,
  enter: (ctx) => ctx.gulletPlate(true),
  done: (ctx) => ctx.gulletLeft,
  leave: (ctx) => ctx.gulletPlate(false),
};
const gullet: Mission = {
  id: 'gullet',
  name: msg('The Gullet'),
  drills: [climbOut('gullet', msg('Patience lies at Occator’s market. Your clone climbs out and goes down the gallery to the Gullet, Kesh’s bar.'), 'occator'), gulletAgain, gulletGreet, atTheBar, inRoom(KESH.leave, 'occator')],
  pay: 0,
  side: 'occator',
  bar: msg('Kesh’s bar in Occator’s market: bets on your time trials, rumors for a drink, and the Pit downstairs.'),
};

/**
 * "Good Night, Ma" (docs/campaign/STORY.md): old Yelka in Occator's old gallery pays with a jar of
 * coins for a battery to be changed in her son's ship. The Wren drifts out in the Belt, far from
 * everybody (WREN_AT), and nothing there fires: the Host only has to come alongside gently, within
 * WREN_REACH (units, 60 m) of her hatch and slower than WREN_SLOW (units/s, 4 m/s), for WREN_HOLD
 * seconds. It decides in her cabin what to do (see campaign/talks, wren), and Yelka hears it as the
 * Host chose. Offered once the Host has been hungry for a while (after The Ridge), and met once.
 */
const WREN_AT = point(9000, 1400, 14000);
/** Her hatch and her name in the sun (the Belt's stands towards -z), the Host coming with it at its back: half a turn about y, then a little askew. */
const WREN_TURN = new THREE.Quaternion(0, 1, 0, 0).multiply(new THREE.Quaternion().setFromUnitVectors(point(-1, 0, 0), point(-0.86, 0.2, -0.47).normalize()));
const WREN_REACH = 1200;
const WREN_SLOW = 80;
const WREN_HOLD = 4;
/** How much room is kept round the ship (units), clear of rock. */
const WREN_ROOM = 1600;
export const WREN_START = { at: [2000, 0, -26000] as const, toward: [WREN_AT.x, WREN_AT.y, WREN_AT.z] as const };
/** A hull to come alongside gently: where it drifts, turned how, the point on it the Host comes to (in its frame), what builds it, and its name for the marker. */
interface Moored {
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  hatch: THREE.Vector3;
  kind: Parameters<Markers['iceTugAt']>[3];
  name: string;
}
/** The way to a moored hull: alongside its hatch, slowly, for WREN_HOLD seconds. */
const comeAlongside = (line: string, arena: ArenaId, { at, turn, hatch, kind, name }: Moored): Drill => ({
  line,
  keys: ['turn', 'drive', 'brake'],
  arena,
  enter(ctx, a, markers) {
    a.points = [clear(ctx, at.clone(), WREN_ROOM)];
    a.points.push(hatch.clone().applyQuaternion(turn).add(a.points[0]));
    markers.iceTugAt(0, a.points[0], turn, kind);
  },
  done(ctx, a, markers) {
    markers.iceTugAt(0, a.points[0], turn, kind);
    return holdFor(ctx, a, ctx.me.flight.position.distanceTo(a.points[1]) < WREN_REACH && ctx.me.flight.velocity.length() < WREN_SLOW, WREN_HOLD);
  },
  waypoint: (_, a) => a.points[1] ?? at,
  mark: (ctx, a) => (a.held > 0 ? t('Alongside: hold still') : t('{name} · {m} m', { name: t(name), m: Math.round(ctx.me.flight.position.distanceTo(a.points[1] ?? at) * 0.05) })),
});
const toTheWren = comeAlongside(CAMPAIGN.wrenAlone, 'belt', { at: WREN_AT, turn: WREN_TURN, hatch: WREN_HATCH, kind: wren, name: msg('The Wren') });
const goodNightMa: Mission = {
  id: 'goodNightMa',
  name: msg('Good Night, Ma'),
  drills: [
    climbOut('hearth', msg('Occator, the old gallery. An old woman has asked for a pilot. Kesh gave her your name.'), 'occator'),
    talking('yelka', msg('Yelka’s room.'), 'occator'),
    climbIn(CAMPAIGN.wrenOut, 'belt'),
    job(toTheWren),
    climbOut('wren', msg('Your clone goes over to the Wren.'), 'belt'),
    talking('wren', msg('The cabin of the Wren.'), 'belt'),
    climbOut('hearth', msg('Occator, the old gallery. It is evening.'), 'occator'),
    talking('supper', msg('Yelka’s room.'), 'occator'),
  ],
  pay: 0,
  side: 'theRidge',
  errand: 'occator',
  start: WREN_START,
};
/**
 * A Perfect Match (docs/campaign/STORY.md): the Host alone in the galley with a dating app, a short
 * flight to Highball, the table for two in the hotel's neck, and the galley again. Nothing to win
 * and nothing to fail; the coins are what the evening costs.
 */
/** The buoy off the hotel's neck, where a shuttle takes the clone in (units). */
const HOTEL_BUOY = new THREE.Vector3(-9000, 3600, 0);
const perfectMatch: Mission = {
  id: 'perfectMatch',
  name: msg('A Perfect Match'),
  drills: [
    climbOut('alone', msg('Patience’s galley, long after midnight. Everybody is asleep but you.'), 'iapetus'),
    talking('app', msg('Patience’s galley, at night.'), 'iapetus'),
    climbIn(CAMPAIGN.matchArrive, 'venus'),
    arrive('venus', HOTEL_BUOY, CAMPAIGN.matchTower),
    climbOut('table', msg('The Bottleneck, in the neck of the hotel. A small table by the window is laid for two.'), 'venus'),
    talking('date', msg('The Bottleneck, a table for two.'), 'venus'),
    climbOut('alone', msg('Patience’s galley. Still nobody up.'), 'iapetus'),
    talking('afterwards', msg('Patience’s galley, at night.'), 'iapetus'),
  ],
  pay: 0,
  side: 'helloHost',
  errand: 'venus',
};
/** Two for One (docs/campaign/STORY.md): Kesh sends for the Host. Met once, nothing to fly for but the way there; a week's tab is what it costs. */
const DOCK_WAY = 16000;
const twoForOne: Mission = {
  id: 'twoForOne',
  name: msg('Two for One'),
  drills: [
    arrive('occator', DOCK_WAY, CAMPAIGN.keshCalls),
    climbOut('double', msg('The Gullet. Kesh is waiting for you, and she is not alone.'), 'occator'),
    talking('double', msg('The Gullet, at the counter.'), 'occator'),
    climbIn(CAMPAIGN.twoForOne, 'occator'),
  ],
  pay: 0,
  side: 'helloHost',
  errand: 'occator',
};
/** Warm Hands (docs/campaign/STORY.md): Kesh knows an address at the tug yards. Met once; nobody wins there, and Hedda has a nose. */
const warmHands: Mission = {
  id: 'warmHands',
  name: 'Warm Hands',
  drills: [
    arrive('ganymede', DOCK_WAY, KESH.address),
    climbOut('hands', msg('A door between two ice tugs. Your clone goes in, and you with it.'), 'ganymede'),
    talking('hands', 'Warm Hands.', 'ganymede'),
    climbOut('oil', msg('Patience’s galley. You wanted to get past Hedda unseen.'), 'ganymede'),
    talking('oil', msg('Patience’s galley.'), 'ganymede'),
  ],
  pay: 0,
  side: 'swingShift',
  errand: 'ganymede',
  // Kesh gives the address unasked, to a Host who looks as if he needed it
  offered: ({ wants }) => wants.lonely,
};
/** Table for Twelve (docs/campaign/STORY.md): an old dock clerk hires a guest for his birthday. Paid the same however long the Host stays. */
const tableForTwelve: Mission = {
  id: 'tableForTwelve',
  name: msg('Table for Twelve'),
  drills: [
    arrive('phobos', DOCK_WAY, CAMPAIGN.partyJob),
    climbOut('party', msg('The old dock office. A long table, laid for twelve.'), 'phobos'),
    talking('party', msg('The old dock office.'), 'phobos'),
  ],
  pay: 3000,
  side: 'grooveShoot',
  errand: 'phobos',
};
/**
 * Automatic Renewal (docs/campaign/STORY.md): BodyPress wants to know why a customer has not
 * answered its survey for three years. Over Miranda its print point stands PRINT_AT, high over the
 * upland, the Host coming to it with Uranus ahead. The clone it prints every morning sits there and
 * waits for a dead man; the Host may take his ship on the line (beside its own, where both see each
 * other) once round the station, over ROUND buoys on a ring ROUND_REACH out, slowly: nothing
 * chases, nothing counts. Whoever flew him is there in the evening for his one question, and may
 * take him to the Loose. Met once.
 */
const PRINT_AT = point(0, VERONA_TOP + 6000, 0);
const PRINT_TURN = new THREE.Quaternion().setFromUnitVectors(point(-1, 0, 0), point(-0.8, 0, 0.6));
const TOWARD_URANUS = URANUS_AT.clone().setY(0).normalize();
export const PRINT_START = { at: PRINT_AT.clone().addScaledVector(TOWARD_URANUS, -24000).toArray() as [number, number, number], toward: PRINT_AT.toArray() as [number, number, number] };
const ROUND = 5;
const ROUND_REACH = 5000;
/** A buoy of the round counts within this (units, 60 m). */
const ROUND_NEAR = 1200;
/** Where his ship hangs beside the Host's (units, in the ship's frame: 46 m to the right, a little below and ahead). */
const BESIDE = point(920, -90, -260);
const flewHim = (ctx: SchoolContext) => ctx.chose('flewHim');
const firstFlight: Drill = {
  line: CAMPAIGN.renewalRound,
  keys: ['turn', 'drive', 'brake'],
  arena: 'miranda',
  autopilot: true,
  talks: true,
  enter(ctx, a, markers) {
    const from = ctx.me.flight.position.clone().sub(PRINT_AT).setY(0).normalize();
    const side = point(-from.z, 0, from.x);
    a.points = Array.from({ length: ROUND }, (_, k) => {
      const angle = ((k + 1) / ROUND) * Math.PI * 2;
      return clear(ctx, PRINT_AT.clone().addScaledVector(from, cos(angle) * ROUND_REACH).addScaledVector(side, sin(angle) * ROUND_REACH), 1600);
    });
    roundMarkers(a, markers, ctx.me);
  },
  done(ctx, a, markers) {
    if (ctx.me.flight.position.distanceTo(a.points[a.next]) > ROUND_NEAR) return false;
    a.next++;
    if (a.next >= a.points.length) return true;
    roundMarkers(a, markers, ctx.me);
    return false;
  },
  waypoint: (_, a) => a.points[a.next] ?? null,
  mark: (_, a) => t('Once round · {n}/{total}', { n: a.next + 1, total: ROUND }),
};
/** The print point, the round's next buoy and his ship on the line, set out anew at each buoy. */
function roundMarkers(a: Attempt, markers: Markers, me: Ship) {
  const at = a.next ? markers.towed() : null;
  markers.clear();
  markers.iceTugAt(0, PRINT_AT, PRINT_TURN, printStation);
  markers.buoy(a.points[a.next], 1.5);
  const his = markers.prop(berthedShip(), at?.position ?? CLAMP.clone().applyQuaternion(PRINT_TURN).add(PRINT_AT));
  his.quaternion.copy(at?.quaternion ?? me.flight.orientation);
  markers.tow(his, me, BESIDE);
}
const automaticRenewal: Mission = {
  id: 'automaticRenewal',
  name: msg('Automatic Renewal'),
  drills: [
    job(comeAlongside(CAMPAIGN.renewalWay, 'miranda', { at: PRINT_AT, turn: PRINT_TURN, hatch: PRINT_LOCK, kind: printStation, name: msg('The print point') }), CAMPAIGN.renewalJob),
    climbOut('printpoint', msg('It is early in the morning at the print point. The printer is running.'), 'miranda'),
    talking('renewal', msg('The print point.'), 'miranda'),
    { ...climbIn(CAMPAIGN.renewalLine, 'miranda'), skip: (ctx) => !flewHim(ctx) },
    { ...job(firstFlight, FRESH.moves, FRESH.big, CAMPAIGN.uranus, FRESH.always, CAMPAIGN.alwaysThere, FRESH.quiet), skip: (ctx) => !flewHim(ctx) },
    { ...climbOut('printpoint', msg('The print point. It is almost evening.'), 'miranda'), skip: (ctx) => !flewHim(ctx) },
    { ...talking('firstQuestion', msg('The print point.'), 'miranda'), skip: (ctx) => !flewHim(ctx) },
    climbIn(CAMPAIGN.survey, 'miranda'),
    ...[CAMPAIGN.writtenOff, SPARE.forDinner].map((line) => ({ ...said(line, 'miranda'), skip: (ctx: SchoolContext) => !ctx.chose('tookHim') })),
  ],
  pay: 1500,
  side: 'theSweep',
  errand: 'miranda',
  start: PRINT_START,
};
/** Soup at Yelka's (see campaign/talks, soup): her door stands open to the Host from then on, at no price. */
const yelkasTable: Mission = {
  id: 'yelkasTable',
  name: msg('Soup at Yelka’s'),
  drills: [climbOut('hearth', msg('Occator, the old gallery. There is light in her window.'), 'occator'), talking('soup', msg('Yelka’s room.'), 'occator')],
  pay: 0,
  side: 'goodNightMa',
  bar: msg('Yelka’s room in Occator’s old gallery. There is always soup, and it costs nothing.'),
};

/**
 * What each job of the story is about, in a line for the star map's card (see Mission.goal):
 * the goal said plainly in the words of whoever gives the job (Rask, Hedda, Lanes Watch, Crisp,
 * Quill, Nicole for her echoes); and what an errand is (see Mission.errand), for the map's card.
 */
const GOALS: Partial<Record<MissionId, string>> = {
  goodNightMa: msg('An old woman in the old gallery asks for a small favor.'),
  perfectMatch: msg('Somebody wants to have dinner with you, high over Venus.'),
  twoForOne: msg('Kesh says you owe her for last week. You weren’t there.'),
  warmHands: msg('You look lonely, says Kesh. She knows an address.'),
  tableForTwelve: msg('An invitation to the old dock. The table is laid for twelve.'),
  automaticRenewal: msg('BodyPress has a customer who has not answered for three years.'),
  coldBoot: msg('Out of the rack and down the lane. Dock at my depot.'),
  lamplighter: msg('Relight six beacons before the shift ends.'),
  liveTarget: msg('Ninety seconds as the tourists’ target. Every hit costs.'),
  canisterSweep: msg('Tow four salvage canisters to the crusher.'),
  firstCut: msg('Blast three rocks open and fly through their ore.'),
  dockingLane: msg('Keep a hauler’s lane clear of drifting hulls.'),
  rheasilvia: msg('Patience takes you to Vesta: the gel, or a fresh clone.'),
  claimSurvey: msg('Fly past Osk’s five buoys in order, before the thieves file his claim.'),
  cutAndHaul: msg('Haul forty loads of ore for Osk. Spare his last rig.'),
  sawBrothers: msg('Shoot two Saw Brothers down before their saw takes Osk’s last rig.'),
  peakRun: msg('Race the kids through the old ore pipes. Two laps, top three.'),
  practiceLog: msg('Find the old signal at a lit tunnel’s mouth, and hold still there.'),
  occator: msg('Fly into Occator’s market under the crater wall. Mind the domes.'),
  oreBarge: msg('Escort an ore barge out to the launch ring. Scrappers will come.'),
  repoMen: msg('The Tallymen reel us in. Shoot their winch, or two of them.'),
  wallRun: msg('Lead forty of ours in a barge over the President’s wall, unseen.'),
  scoutTwo: msg('Find the signal on the old frequency and hold still for Nicole to listen.'),
  stickneyGrand: msg('Three laps down into Stickney crater against Perihelion. Finish in the top three.'),
  debtDay: msg('Ma Tally’s two collectors come for the hull. Shoot both down.'),
  grooveShoot: msg('Low and fast down a groove for thirty seconds, cameras rolling.'),
  pilotEpisode: msg('Our first show: a duel with Red Ledger over Valhalla, live.'),
  iceRun: msg('Get three ice tugs across Valhalla past the Loose. Lose one at most.'),
  valhallaSprint: msg('Through six coils over the ridges, first to last in twenty-six seconds.'),
  callistoEcho: msg('Nicole hears her own voice again, out on Callisto’s ice. Take her there.'),
  dose: msg('Keep the Loose off the ice tanker as it climbs, and stay low.'),
  underTheLineae: msg('Down into the Crack to the old station, and listen to its signal.'),
  quietMan: msg('Bring down the Quiet Man. He shoots drives and never finishes a clone.'),
  fluxTubeRace: msg('Race the sulfur miners twice round the flux tube. Finish in the top two.'),
  blackout: msg('Stay with a sulfur freighter all the way out through the flux tube’s static.'),
  hollowJack: msg('Six thousand for Hollow Jack. His raider first, then the old man himself.'),
  harpoon: msg('Fly through Jack’s drifting wreck and take his harpoon before it is gone.'),
  swingShift: msg('Hook a block of ice, swing round it, and let go fast. Three times.'),
  qualifyingHeat: msg('Three laps of my Circuit down in Titan’s haze! Top three, or you’re out!'),
  pitFight: msg('Three minutes in the pit, every ship for itself! Place in the top three!'),
  hazeDuel: msg('Find Perihelion somewhere in the haze, and wear the Undying down!'),
  circuitFinal: msg('The Circuit Final! Down the Throat of Kraken Mare, and only first place counts!'),
  methaneEcho: msg('Nicole’s voice again, low over the methane sea. The radar finds it.'),
  plumeYacht: msg('Escort my yacht through the plumes, and look brave for the cameras!'),
  helloHost: msg('A grey ship without a transponder is hailing us. Meet it and listen.'),
  tigerStripes: msg('Eight coils down the tiger stripes and back in seventy-five seconds! Go!'),
  theRidge: msg('Two of Spare’s friends race you to a signal on the dark ridge.'),
  lastTallymen: msg('Lanes Watch wants the last of the Tallymen: Ma Tally and her escorts.'),
  trialRace: msg('Trial one: three laps in the Rings. Finish among the first three.'),
  trialDeathmatch: msg('Trial two: five minutes of deathmatch in the Rings. Place in the top two.'),
  trialFlag: msg('Trial three: capture their core, tow it home, and lead at the clock.'),
  trialCarrier: msg('Trial four: sink the President’s battleship before the clock runs out.'),
  veronaDrop: msg('Down the cliff, slow and close, or the Navy’s scanners see you.'),
  theSweep: msg('Three Navy fighters come for the hideout. Hold its mouth for three minutes.'),
  geyserField: msg('Through the coils past Triton’s geysers within a minute. They toss ships about.'),
  theMemorial: msg('Climb the Derelict’s bridge tower deck by deck and take the log.'),
  graveShift: msg('The guard is on our tail. Out to the arena’s edge, no fighting.'),
  heartRun: msg('Two laps over Pluto’s heart against the Feeders’ best. Only first counts.'),
  plutoEcho: msg('Somebody left Nicole a message at the edge of the mountains. Find it.'),
  lastLight: msg('Bring Patience her papers at Pluto’s dock, past three Ministry pickets, silent or shooting.'),
  haumeaRing: msg('Win two laps round Haumea’s ring, and the depot fuels us for free.'),
  rungTwo: msg('Bring a fuel barge to Eris’s depot before scavengers haul it to their den.'),
  theHunter: msg('Perihelion hunts us for the Ministry now, two Navy with him. Wear him down.'),
  granary: msg('Collect three families’ letters, then reach the Ninth’s comet past the tugs’ sensor cones.'),
  granaryEcho: msg('The last recording in Nicole’s voice, between the parked comets. Find it.'),
  rideComet: msg('Hook on to the comet, let it carry you, and dodge its chunks.'),
  theDrain: msg('Learn the hole’s orbit, then find what Nicole’s course was looking for.'),
  feedersComet: msg('They are firing at Scout One. Keep them off her, then tow her clear.'),
  firstDeath: msg('Four Navy fighters, then Perihelion. Shoot them all down. This time nobody runs.'),
  lastOrbit: msg('No printer left. Hook Scout One and put us both into a stable orbit.'),
  theDeal: msg('Fly into the cruiser’s clamps and sign. Or first ask them to free Spare.'),
  parade: msg('Keep your mouth shut in front of the President, then fly the parade.'),
  firstRound: msg('Your first round of the Games, darling. Top four, or the cameras sulk.'),
  ganymedeEcho: msg('Another recording in Nicole’s voice, out past the Tug Yards. Find it.'),
};
/** The jobs with their goal on (see GOALS). */
const withGoals = (missions: readonly Mission[]): Mission[] => missions.map((mission) => (GOALS[mission.id] ? { ...mission, goal: GOALS[mission.id] } : mission));

export const MISSIONS: readonly Mission[] = withGoals([
  {
    // the Host awake for a moment in Rask's cellar, its own eyes; then the first link into the
    // hull in rack 7731, quick to the flying: the yardmaster wakes the Host on credit, Nicole boots, crashes and boots again, and the hull flies out of the rack
    // while Rask calls it up (the approach counts as its words begin), down the lane and into the
    // depot's bay, where Rask tells the deal in two sentences; the rest of what the Host has to
    // learn is told in flight in the first jobs
    id: 'coldBoot',
    name: msg('Cold Boot'),
    drills: [
      awake,
      thrown,
      said(RASK.wake),
      mine('says', msg('Hey! What have you done to me? Why am I in here?')),
      said(RASK.nobody),
      mine('thinks', msg('I’m nobody? Then who am I? What is going on here? And how do I get out of this shit?')),
      said(CAMPAIGN.bootHello),
      crash,
      said(CAMPAIGN.bootThird),
      // a clone lost on the way goes back to the approach: out of the rack, down the lane again (see LANE_AGAIN)
      approach,
      slowDown,
      dock,
      said(RASK.deal),
      mine('says', msg('And my name?')),
      said(RASK.paper),
      said(CAMPAIGN.nameCut),
    ],
    pay: 0,
    fit: fitPatch,
    watch: callBrake,
  },
  // chapter 1, the Boneyard: each job one brief in flight, Rask's why and Nicole's how, the story
  // told while the Host flies (Pim, the link, the missing name, Nicole's restarts)
  { id: 'lamplighter', name: msg('Lamplighter'), drills: [job(lamplighter, RASK.lamplighter, RASK.pim, PIM.meet, { line: CAMPAIGN.bootLink, when: (_, a) => a.next >= 2 }), said(CAMPAIGN.lamplighterDone), said(PIM.games), mine('thinks', msg('Then I’ll be the first. I’m getting out of here.'))], pay: 150, ratings: 10, start: ON_PAD },
  { id: 'liveTarget', name: msg('Live Target'), drills: [job(liveTarget, RASK.liveTarget), said(CAMPAIGN.liveTargetDone), mine('says', msg('They shoot at me, and I pay for it? Are you all insane?'))], pay: TARGET_PAY, ratings: 15, start: ON_PAD },
  { id: 'canisterSweep', name: msg('Canister Sweep'), drills: [job(canisterSweep, RASK.canisterSweep, { line: CAMPAIGN.bootName, when: (_, a) => a.next >= 1 }, { line: CAMPAIGN.bootSorry, when: (_, a) => a.next >= 5 }), retort('blanket', CAMPAIGN.canisterSweepDone)], pay: 200, ratings: 10, start: ON_PAD },
  { id: 'firstCut', name: msg('First Cut'), drills: [job(firstCut, RASK.firstCut), said(CAMPAIGN.firstCutDone), said(PIM.magpie), mine('thinks', msg('She has given the wreck a name. I don’t even have one.'))], pay: 400, ratings: 20, start: ON_PAD },
  // the cutter goes on as the hauler's lane wants it (see Mission.outfit), Rask's sale its brief
  { id: 'dockingLane', name: msg('Docking Lane'), drills: [job(dockingLane, RASK.cutter, PIM.cutter, CAMPAIGN.cutterFitted), climbOut('office', msg("The canopy opens. Your clone climbs out and takes the lift up to Rask's office.")), retort('plant', RASK.dockingLaneDone), felt(CAMPAIGN.handshake), said(HEDDA.meet), mine('says', msg('Does anybody ask me?')), said(HEDDA.no), mine('thinks', msg('She scares me. She’s held up well, though.'))], pay: 600, ratings: 40, start: ON_PAD, outfit: fitCutter },
  // chapter 2, Rheasilvia on Vesta: Patience brings the Host to the Rockborn's claims, and Pim gives Nicole a voice board
  {
    id: 'rheasilvia',
    name: msg('Rheasilvia'),
    // the gel or the switch while Patience lines up for the ring; then the clone climbs up to her galley, where the crew eats
    drills: [
      job(launchRing, HEDDA.launch),
      said(CAMPAIGN.throughRing, 'rheasilvia'),
      climbOut('galley', msg("Patience is parked above Vesta. Your fighter hangs in her workshop, and your clone climbs up to the galley."), 'rheasilvia'),
      inRoom(PIM.galley, 'rheasilvia'),
      inRoom(HEDDA.tally, 'rheasilvia'),
      climbIn(HEDDA.vesta, 'rheasilvia'),
    ],
    pay: 0,
  },
  // Pim fits Nicole's voice board while the Host flies the survey's first leg
  { id: 'claimSurvey', name: msg('Claim Survey'), drills: [job(claimSurvey, HEDDA.claimSurvey, CAMPAIGN.freeDrift, PIM.voice, CAMPAIGN.voiceOne), retort('tin', CAMPAIGN.claimSurveyDone, 'rheasilvia')], pay: 400, ratings: 20 },
  { id: 'cutAndHaul', name: msg('Cut and Haul'), drills: [job(cutAndHaul, HEDDA.cutAndHaul), said(CAMPAIGN.cutAndHaulDone, 'rheasilvia')], pay: HAUL_ORE * ORE_PAY, ratings: 25 },
  { id: 'sawBrothers', name: msg('Saw Brothers'), drills: [job(sawBrothers, HEDDA.sawBrothers, SAW.giggle), retort('benno', SAW.lost, 'rheasilvia'), said(CAMPAIGN.sawBrothersDone, 'rheasilvia'), said(OSK.stillThere, 'rheasilvia')], pay: 1200, ratings: 80 },
  { id: 'peakRun', name: msg('The Peak Run'), drills: [job(peakRun, HEDDA.peakRun), said(CAMPAIGN.peakRunDone, 'rheasilvia')], pay: 800, ratings: 60, fit: fitThrusters, start: PEAK_START },
  // the prize's thruster parts tried at once: the dodge (see shakedown)
  { id: 'practiceLog', name: msg('Practice Log'), drills: [dodgeShakedown, job(practiceLog), said(CAMPAIGN.echoOne, 'rheasilvia'), said(CAMPAIGN.echoOneHeard, 'rheasilvia')], pay: 0, ratings: 20 },
  // chapter 3, Occator on Ceres: the Rockborn's capital, the market and the laser, the debt sold
  { id: 'occator', name: msg('Occator'), drills: [job(marketRun, HEDDA.occator), said(CAMPAIGN.marketReached, 'occator')], pay: 0 },
  // the Navy surplus laser from the market goes on for the barge's escort; Rask calls on the way
  { id: 'oreBarge', name: msg('Ore Barge'), drills: [job(oreBarge, HEDDA.oreBarge, PIM.surplus, RASK.soldDebt, CAMPAIGN.targeting), retort('sofa', CAMPAIGN.oreBargeDone, 'occator')], pay: 2000, ratings: 120, outfit: fitLaser },
  { id: 'repoMen', name: msg('Repo Men'), drills: [job(repoMen, HEDDA.repoMen, TALLY.repo), retort('instalments', CAMPAIGN.repoMenDone, 'occator')], pay: 1500, ratings: 150 },
  { id: 'wallRun', name: msg('Wall Run'), drills: [job(wallRun, HEDDA.wallRun), retort('wallJoke', CAMPAIGN.wallRunDone, 'wall')], pay: 1000, ratings: 200 },
  { id: 'scoutTwo', name: msg('Scout Two'), drills: [said(PIM.grind, 'occator'), said(PIM.paintOld, 'occator'), said(CAMPAIGN.scoutTwo, 'occator'), job(echoTwo, undefined, CAMPAIGN.scoutTwoHull), said(CAMPAIGN.echoTwo, 'occator'), said(CAMPAIGN.echoTwoHeard, 'occator')], pay: 0, ratings: 20, fit: fitStripped },
  // chapter 4, Stickney on Phobos: the Navy town under Mars, the race into the crater, the debt changing hands;
  // the new bell and Nicole's racing line go on for the race (see Mission.outfit)
  { id: 'stickneyGrand', name: msg('Stickney Grand'), drills: [arrive('phobos', GRAND_GRID, HEDDA.phobos, PIM.overhaul), job(stickneyGrand, undefined, CAMPAIGN.goals, PERIHELION.stickney, { line: CAMPAIGN.racingLine, when: (_, a) => a.next >= 1 }), retort('politeLap', CAMPAIGN.stickneyGrandDone, 'phobos')], pay: 2500, ratings: 250, outfit: (campaign) => (fitDrive(campaign), fitRacingLine(campaign)), start: GRAND_APPROACH },
  { id: 'debtDay', name: msg('Debt Day'), drills: [job(debtDay, TALLY.debtDay), said(NAVY.hail, 'phobos'), said(TALLY.closed, 'phobos'), said(CAMPAIGN.debtDayBought, 'phobos')], pay: 2000, ratings: 200, fit: fitHeld },
  { id: 'grooveShoot', name: msg('Groove Shoot'), drills: [job(grooveShoot), retort('lastOne', CAMPAIGN.grooveShootDone, 'phobos')], pay: 1200, ratings: 150 },
  // chapter 5, Valhalla on Callisto: Lanes Watch's bounty show over the craters, under Jupiter; the
  // armor panels from Stickney's Navy yard and Nicole's radar go on for it
  { id: 'pilotEpisode', onAir: true, name: msg('Pilot Episode'), drills: [arrive('callisto', ARRIVE_DISTANCE, HEDDA.callisto, PIM.panels), job(pilotEpisode, undefined, CAMPAIGN.radar), retort('weld', CAMPAIGN.pilotEpisodeDone, 'callisto')], pay: 3000, ratings: 300, outfit: (campaign) => (fitPanels(campaign), fitRadar(campaign)) },
  { id: 'iceRun', name: msg('Ice Run'), drills: [job(iceRun, HEDDA.iceRun), said(CAMPAIGN.iceRunDone, 'callisto'), said(CAMPAIGN.linkLog, 'callisto')], pay: 2500, ratings: 200 },
  { id: 'valhallaSprint', name: msg('Valhalla Sprint'), drills: [job(valhallaSprint), retort('oneMinute', CAMPAIGN.valhallaSprintDone, 'callisto')], pay: 1500, ratings: 150, start: SPRINT_START },
  { id: 'callistoEcho', name: msg('Callisto Echo'), drills: [job(echoThree), said(CAMPAIGN.echoThree, 'callisto'), said(CAMPAIGN.echoThreeHeard, 'callisto')], pay: 0, ratings: 30 },
  // chapter 6, the Lineae on Europa: the Crack in the ice shell and the science station on its floor;
  // the tug yard's radiators and Nicole's threat warnings go on for the tanker
  { id: 'dose', name: msg('Dose'), drills: [arrive('europa', ARRIVE_DISTANCE, HEDDA.dose, PIM.radiators), job(doseRun, undefined, CAMPAIGN.threat), said(CAMPAIGN.doseDone, 'europa')], pay: 3500, ratings: 250, outfit: (campaign) => (fitRadiators(campaign), fitThreat(campaign)) },
  { id: 'underTheLineae', name: msg('Under the Lineae'), drills: [job(echoFour, HEDDA.europa), said(CAMPAIGN.echoFour, 'europa'), said(CAMPAIGN.echoFourHeard, 'europa')], pay: 1000, ratings: 100 },
  { id: 'quietMan', name: msg('The Quiet Man'), drills: [job(quietMan, HEDDA.quietMan)], pay: 2500, ratings: (campaign) => (campaign.choices.includes('quietManSpared') ? QUIET_SPARED_RATINGS : QUIET_RATINGS) },
  // chapter 7, Flux on Io: the sulfur miners' race round the flux tube, the science outfit's plating on for it
  { id: 'fluxTubeRace', name: msg('Flux Tube Race'), drills: [job(fluxTubeRace, HEDDA.io, PIM.plating), retort('stare', CAMPAIGN.fluxTubeRaceDone, 'io')], pay: 4000, ratings: 350, start: FLUX_START, outfit: fitPlating },
  // the miners' torpedo tube and their tuning of the bell, the tube tried at once (see shakedown)
  { id: 'blackout', name: msg('Blackout'), drills: [torpedoShakedown, job(blackout, HEDDA.blackout), said(CAMPAIGN.blackoutBoot, 'io'), said(HEDDA.blackoutLog, 'io'), said(CAMPAIGN.blackoutBlank, 'io')], pay: 2000, ratings: 150, outfit: (campaign) => (fitTube(campaign), fitDriveOne(campaign)), fit: fitSpare },
  // chapter 8, the Tug Yards over Ganymede: the bounty on Hollow Jack, and his harpoon
  { id: 'hollowJack', name: msg('Hollow Jack'), drills: [job(hollowJack, HEDDA.ganymede, JACK.hello)], pay: 6000, ratings: 600 },
  // Jack's last words while the Host flies out to his wreck
  { id: 'harpoon', name: msg('The Harpoon'), drills: [job(harpoon, undefined, JACK.hit, JACK.last, CAMPAIGN.jackNoLink, CAMPAIGN.jackGone, CAMPAIGN.jackWatched)], pay: 0 },
  // the hook goes on for the tug crews' drill; then Colateral Cola's man in the galley (Sponsor Night)
  {
    id: 'swingShift',
    name: msg('Swing Shift'),
    drills: [
      job(swingShift, PIM.hook, CAMPAIGN.hook),
      said(CAMPAIGN.swingShiftDone, 'ganymede'),
      climbOut('sponsor', msg('Patience holds over the tug yards. A shuttle in Colateral Cola’s red has docked; your clone climbs up to the galley, where its man is waiting.'), 'ganymede'),
      retort('airing', HEDDA.guest, 'ganymede'),
      retort('brakeFluid', CRISP.hello, 'ganymede'),
      inRoom(CRISP.deal, 'ganymede'),
      climbIn(CAMPAIGN.sponsored, 'ganymede'),
    ],
    pay: 1000,
    ratings: 100,
    outfit: fitHook,
  },
  // the sixth echo, out past the tug yards, before Patience leaves Ganymede
  { id: 'ganymedeEcho', name: msg('Ganymede Echo'), drills: [job(echoAt(CAMPAIGN.echoSixCall, 'ganymede', ECHO_SIX)), said(CAMPAIGN.echoSix, 'ganymede'), said(CAMPAIGN.echoSixHeard, 'ganymede')], pay: 0, ratings: 40 },
  // chapter 9, the Colateral Cola Circuit over Kraken Mare on Titan, in the haze; Crisp's fin goes on for it
  { id: 'qualifyingHeat', name: msg('Qualifying Heat'), drills: [job(announcing(qualifyingHeat, ANNOUNCER_TITAN), HEDDA.titan, CRISP.fin, CAMPAIGN.finFitted), retort('onACan', CAMPAIGN.qualifyingHeatDone, 'titan')], pay: 4000, ratings: 400, start: HEAT_START, outfit: fitFin },
  { id: 'pitFight', name: msg('Pit Fight'), drills: [job(pitFight), said(CAMPAIGN.pitFightDone, 'titan')], pay: 4000, ratings: 500 },
  { id: 'hazeDuel', name: msg('Haze Duel'), drills: [job(hazeDuel, undefined, CAMPAIGN.hazeDuelIntro), said(CAMPAIGN.hazeDuelDone, 'titan')], pay: 3000, ratings: 400 },
  { id: 'circuitFinal', name: msg('Circuit Final'), drills: [said(CAMPAIGN.circuitFinal, 'titan')], pay: 6000, ratings: 800, trial: { mode: 'race', arena: 'throat', podium: 1, rivals: FINAL_RIVALS, won: CAMPAIGN.circuitFinalDone, lost: CAMPAIGN.circuitFinalLost } },
  { id: 'methaneEcho', name: msg('Methane Echo'), drills: [job(echoAt(CAMPAIGN.echoSevenCall, 'titan', ECHO_SEVEN)), said(CAMPAIGN.echoSeven, 'titan'), said(CAMPAIGN.echoSevenHeard, 'titan')], pay: 0, ratings: 40 },
  // chapter 10, the Plumes at Enceladus: Crisp's show, and the raiders who were not in it; the
  // Circuit's second tube and thruster nozzles go on for it
  { id: 'plumeYacht', name: msg('Plume Yacht'), drills: [job(plumeYacht, HEDDA.enceladus, CRISP.yacht, PIM.secondTube, PIM.thrustersOne), said(CAMPAIGN.plumeYachtDone, 'enceladus'), retort('clown', CRISP.after, 'enceladus')], pay: 5000, ratings: 500, outfit: (campaign) => (fitSecondTube(campaign), fitThrustersOne(campaign)) },
  // Crisp's plating and his yacht's voice board go on before Spare hails: Nicole's own voice for him to hear
  { id: 'helloHost', name: msg('Hello, Host'), drills: [job(helloHost, HEDDA.spare, SPARE.hello, PIM.voiceTwo, CAMPAIGN.voiceTwo, PIM.platingTwo), ...spareBoots, said(SPARE.io, 'enceladus'), said(SPARE.echo, 'enceladus'), said(CAMPAIGN.spareFlight, 'enceladus'), said(SPARE.nicole, 'enceladus'), said(SPARE.stop, 'enceladus')], pay: 0, ratings: 300, outfit: (campaign) => (fitPlatingTwo(campaign), fitVoice(campaign)) },
  { id: 'tigerStripes', name: msg('Tiger Stripes'), drills: [job(tigerStripes, CRISP.tigerStripes), said(CAMPAIGN.tigerStripesDone, 'enceladus')], pay: 2500, ratings: 300, start: TIGER_START },
  // chapter 11, Two Faces on Iapetus: the eighth echo, then the Ministry's visit in the galley (Office Hours), the last of the Tallymen
  {
    id: 'theRidge',
    name: msg('The Ridge'),
    drills: [
      job(theRidge, HEDDA.iapetus),
      said(CAMPAIGN.echoEight, 'iapetus'),
      said(CAMPAIGN.echoEightHeard, 'iapetus'),
      climbOut('visit', msg('Patience holds over Iapetus. A Ministry shuttle has docked; your clone climbs up to the galley, where a guest is waiting.'), 'iapetus'),
      inRoom(QUILL.hello, 'iapetus'),
      retort('ninth', QUILL.body, 'iapetus'),
      inRoom(QUILL.track, 'iapetus'),
      inRoom(HEDDA.quill, 'iapetus'),
      inRoom(QUILL.nothing, 'iapetus'),
      talking('quill', QUILL.offRecord, 'iapetus'),
      climbIn(CAMPAIGN.quillGone, 'iapetus'),
    ],
    pay: 2000,
    ratings: 300,
  },
  { id: 'lastTallymen', name: msg('Last of the Tallymen'), drills: [job(lastTallymen, HEDDA.lastTallymen, TALLY.last, PIM.driveTwo), said(CAMPAIGN.lastTallymenDone, 'iapetus')], pay: 5000, ratings: 500, outfit: fitDriveTwo },
  // chapter 12, the Ring Trials: four rounds of the Games in the Rings of Saturn, broadcast
  { id: 'trialRace', name: msg('Trial I: the Race'), drills: [said(QUILL.trials, RINGS), said(CAMPAIGN.trialRace, RINGS)], pay: 5000, ratings: 1000, trial: { mode: 'race', arena: RINGS, podium: 3 } },
  { id: 'trialDeathmatch', name: msg('Trial II: the Deathmatch'), drills: [said(CAMPAIGN.trialDeathmatch, RINGS)], pay: 5000, ratings: 1200, trial: { mode: 'deathmatch', arena: RINGS, podium: 2 } },
  { id: 'trialFlag', name: msg('Trial III: Capture the Flag'), drills: [said(CAMPAIGN.trialFlag, RINGS)], pay: 5000, ratings: 1200, trial: { mode: 'flag', arena: RINGS, podium: 1 } },
  { id: 'trialCarrier', name: msg('Trial IV: the Battleship'), drills: [said(CAMPAIGN.trialCarrier, RINGS)], pay: 8000, ratings: 1600, trial: { mode: 'fleet', arena: RINGS, podium: 1 } },
  // chapter 13, Verona on Miranda: Quill's invitation and the trials' tube on the way down the cliff
  // to the Loose, their overdrive tried at their door, a Navy sweep
  { id: 'veronaDrop', name: msg('Verona Drop'), drills: [retort('fifthTrial', QUILL.invitation, 'miranda'), job(veronaDrop, CAMPAIGN.invitation, HEDDA.miranda, PIM.tubesOne), said(CAMPAIGN.veronaDone, 'miranda')], pay: 0, ratings: 300, start: DROP_START, outfit: fitTubesOne },
  { id: 'theSweep', name: msg('The Sweep'), drills: [overdriveShakedown, job(theSweep, HEDDA.sweep, SPARE.wing), said(CAMPAIGN.sweepDone, 'miranda'), retort('sameNose', SPARE.after, 'miranda')], pay: 6000, ratings: 500, outfit: fitOverdrive },
  // chapter 14, Memorial: Triton's geysers to the Navy's oldest admiral, who talks while the Host
  // flies out past his station, then the Derelict's bow and its log
  { id: 'geyserField', name: msg('Geyser Field'), drills: [job(geyserField, HEDDA.triton, PIM.thrustersTwo), said(CAMPAIGN.geyserFieldDone, 'triton'), arrive('triton', VEY_WAY, VEY.visitor, VEY.order), retort('medal', VEY.medal, 'triton'), said(CAMPAIGN.veyHeard, 'triton')], pay: 3000, ratings: 300, start: GEYSER_START, outfit: fitThrustersTwo },
  { id: 'theMemorial', name: msg('The Memorial'), drills: [job(theMemorial, HEDDA.memorial), said(CAMPAIGN.echoNine, 'derelict'), said(CAMPAIGN.echoNineHeard, 'derelict')], pay: 4000, ratings: 400 },
  { id: 'graveShift', name: msg('Grave Shift'), drills: [job(graveShift), said(CAMPAIGN.graveShiftDone, 'derelict')], pay: 3000, ratings: 300, start: GRAVE_START },
  // chapter 15, Last Light at Pluto: the Feeders' race, Spare's file in the galley, the tenth echo, the pickets at the last dock
  {
    id: 'heartRun',
    name: msg('Heart Run'),
    drills: [
      job(heartRun, HEDDA.pluto, PIM.thrustersThree),
      said(CAMPAIGN.heartRunDone, 'pluto'),
      climbOut('file', msg('Patience lies at Pluto’s last dock. Spare has come aboard, unarmed; your clone climbs up to the galley.'), 'pluto'),
      inRoom(SPARE.file, 'pluto'),
      inRoom(SPARE.road, 'pluto'),
      inRoom(SPARE.inTheFile, 'pluto'),
      climbIn(CAMPAIGN.fileAnswer, 'pluto'),
    ],
    pay: 5000,
    ratings: 500,
    start: HEART_START,
    outfit: fitThrustersThree,
  },
  { id: 'plutoEcho', name: msg('Pluto Echo'), drills: [job(echoAt(CAMPAIGN.echoTenCall, 'pluto', ECHO_TEN)), said(CAMPAIGN.echoTen, 'pluto'), said(CAMPAIGN.echoTenHeard, 'pluto')], pay: 0, ratings: 40 },
  { id: 'lastLight', name: msg('Last Light'), drills: [job(lastLight, HEDDA.lastLight), said(CAMPAIGN.lastLightDone, 'pluto')], pay: 6000, ratings: 400, start: LAST_START },
  // chapter 16, the Long Ladder: Haumea's ring (the Feeders' plate on), a fuel barge to Eris's depot, Perihelion hunting
  { id: 'haumeaRing', name: msg('Haumea’s Ring'), drills: [job(haumeaRing, HEDDA.haumea, PIM.platingThree), said(CAMPAIGN.haumeaRingDone, 'haumea')], pay: 6000, ratings: 600, start: HAUMEA_START, outfit: fitPlatingThree },
  { id: 'rungTwo', name: msg('The Second Depot'), drills: [job(rungTwo, HEDDA.rungTwo), said(CAMPAIGN.rungTwoDone, 'eris')], pay: 6000, ratings: 400 },
  { id: 'theHunter', name: msg('The Hunter'), drills: [job(hunter, HEDDA.hunter), said(CAMPAIGN.hunterDone, 'eris')], pay: 5000, ratings: 600 },
  // chapter 17, Lantern and Granary: the settlers' letters (the depot's bells on), the Feeders' store, the comet bound for the Ninth
  { id: 'granary', name: msg('Granary'), drills: [job(kiln, HEDDA.lantern, PIM.driveThree), retort('brochure', CAMPAIGN.kilnDone, 'lantern'), job(granaryStealth, HEDDA.granary), said(CAMPAIGN.granaryDone, 'granary')], pay: 0, ratings: 600, outfit: fitDriveThree },
  { id: 'granaryEcho', name: msg('Granary Echo'), drills: [job(echoAt(CAMPAIGN.echoElevenCall, 'granary', ECHO_ELEVEN)), said(CAMPAIGN.echoEleven, 'granary'), said(CAMPAIGN.echoElevenHeard, 'granary')], pay: 0, ratings: 40 },
  { id: 'rideComet', name: msg('Ride the Comet'), drills: [job(rideComet), said(CAMPAIGN.rideCometDone, 'granary')], pay: 0, ratings: 500 },
  // chapter 18, the Ninth: the hole, Nicole's wells learnt in an orbit about it (the Feeders' tubes
  // on), Scout One among the Feeders' ice and the Host come alongside her, Perihelion's first death,
  // the orbit, and the deal signed in the Ministry cruiser's clamps
  { id: 'theDrain', name: msg('The Drain'), drills: [job(wellsOrbit, HEDDA.ninth, PIM.tubesComplete), job(theDrain), said(CAMPAIGN.drainFound, 'hole'), alongside], pay: 0, ratings: 500, outfit: (campaign) => (fitWells(campaign), fitTubes(campaign)) },
  { id: 'feedersComet', name: msg('The Feeders’ Comet'), drills: [job(feedersComet, SPARE.company, PERIHELION.evening), job(towScout), said(CAMPAIGN.feedersCometDone, 'hole')], pay: 0, ratings: 800, start: FEEDERS_START },
  { id: 'firstDeath', name: msg('First Death'), drills: [job(firstDeath), said(PERIHELION.last, 'hole'), announcing(said(CAMPAIGN.firstDeathDone, 'hole'), ANNOUNCER_UNDYING)], pay: 0, ratings: 1500 },
  { id: 'lastOrbit', name: msg('Orbit'), drills: [job(lastOrbit), said(CAMPAIGN.lastOrbitDone, 'hole')], pay: 0, ratings: 2000 },
  // Quill's deal while the Host flies to her cruiser; signed in its clamps, or Spare asked for first; admission settles the debt
  { id: 'theDeal', name: msg('The Deal'), drills: [job(theDeal, QUILL.final, QUILL.conditions, QUILL.benefactor), said(SPARE.cellar, 'hole'), said(CAMPAIGN.dealSigned, 'hole')], pay: 0, start: DEAL_START, fit: fitAdmitted },
  // chapter 19, the Ballroom: the President in person on his floor, Rask's call cut off, the
  // parade over his dome while the Ministry's firmware takes Nicole's aids one by one, the Host
  // waking on its own couch, then the first round of the Games, Spare on its roster
  {
    id: 'parade',
    name: msg('The Parade'),
    drills: [
      climbOut('ballroom', msg('The Ballroom. The clamps hold the hull on the President’s pad under the dome; your clone climbs down onto his floor.'), 'ballroom'),
      retort('canapes', QUILL.ballroom, 'ballroom'),
      inRoom(PRESIDENT.hosts, 'ballroom'),
      retort('neverBetter', PRESIDENT.ship, 'ballroom'),
      inRoom(PRESIDENT.nicole, 'ballroom'),
      talking('applause', msg('The President looks at you. He is waiting.'), 'ballroom'),
      climbIn(RASK.ballroom, 'ballroom'),
      job(parade, HEDDA.cutRask),
      said(CAMPAIGN.certified, 'ballroom'),
      wake,
      retort('cleanSheets', PIM.ugly, 'ballroom'),
      linger,
      relink,
    ],
    pay: 0,
    ratings: 500,
  },
  { id: 'firstRound', name: msg('Your First Round'), drills: [announcing(said(CAMPAIGN.firstRound, 'rings'), ANNOUNCER_ADMITTED)], pay: 0, trial: { mode: 'deathmatch', arena: 'rings', podium: 4, house: true } },
  // Kesh's bar in Occator's market, open once Occator is reached
  gullet,
  // the side trips, from Act II on: Mercury's sun miners and their race, and an echo there
  { id: 'terminatorRun', name: msg('Terminator Run'), drills: [job(terminatorRun, HEDDA.mercury), said(CAMPAIGN.terminatorRunDone, 'mercury')], pay: 4000, ratings: 300, start: TERMINATOR_START, side: 'pilotEpisode' },
  { id: 'mercuryEcho', name: msg('Mercury Echo'), drills: [job(echoAt(CAMPAIGN.echoMercuryCall, 'mercury', ECHO_MERCURY)), said(CAMPAIGN.echoMercury, 'mercury'), said(CAMPAIGN.echoMercuryHeard, 'mercury')], pay: 0, ratings: 40, side: 'terminatorRun' },
  // and once Colateral Cola has signed the Host (Swing Shift's sponsor night): its city over Venus, the Cloud Line through the acid clouds, and an echo there
  { id: 'cloudLine', name: msg('Cloud Line'), drills: [job(cloudLine, HEDDA.venus), said(CAMPAIGN.cloudLineDone, 'venus')], pay: 5000, ratings: 400, start: CLOUD_START, side: 'swingShift', outfit: fitFin },
  { id: 'venusEcho', name: msg('Venus Echo'), drills: [job(echoAt(CAMPAIGN.echoVenusCall, 'venus', ECHO_VENUS)), said(CAMPAIGN.echoVenus, 'venus'), said(CAMPAIGN.echoVenusHeard, 'venus')], pay: 0, ratings: 40, side: 'cloudLine' },
  // the courier runs, one at each place, offered once its first job is done
  ...couriers,
  // and an ambush at each of them
  ...ambushes,
  // and a mining run where loose rock or ice drifts
  ...miningRuns,
  // and under Rask’s counter: three bounties and a smuggling run at each place of the courier runs
  ...bounties,
  ...smugglingRuns,
  // Kesh's pest control at Occator, and Crisp's stunt once Colateral Cola has signed the Host
  pestControlJob,
  keshsCave,
  stuntDouble,
  goodNightMa,
  yelkasTable,
  perfectMatch,
  twoForOne,
  warmHands,
  tableForTwelve,
  automaticRenewal,
  // the Pit under the Gullet
  pit,
]);

/** The story's first job flown at a place (in the order of MISSIONS, side trips included, the side jobs that follow a place's first job left out): done, the place is reached. */
export function firstJobAt(place: ArenaId): Mission | null {
  return MISSIONS.find((mission) => !mission.courier && !mission.ambush && !mission.mining && mission.drills.some((drill) => drill.arena === place)) ?? null;
}

/** How long into a free flight at Occator it is evening (s): Yelka's call to her son is heard on the open band then, and his answer, once his battery is changed. */
const EVENING_AT = 60;
const EVENING_CALL: Aside[] = [YELKA.calling, TOMA.goodNight, YELKA.goodNight].map((line) => ({ line, when: (ctx, a) => ctx.eveningCall && a.seconds > EVENING_AT }));

/**
 * A free flight at a place (docs/campaign/STORY.md, "Something to collect"): one drill that never
 * ends by itself, no clock and nothing to fail; the Host flies where they like and finds what the
 * place hides (see campaign/hunt), and leaves through the pause menu for the star map.
 */
export function freeFlight(place: HuntPlace): Mission {
  const drill: Drill = { line: CAMPAIGN.freeFlight, keys: ['turn', 'drive', 'brake'], arena: place, done: () => false, ...(place === 'occator' && { asides: EVENING_CALL }) };
  return { id: `free:${place}`, name: msg('Free Flight'), drills: [drill], pay: 0, open: true };
}

/** A film (see view/film): nothing to fly, its words said when it comes to them, over once it has run or is cut short. */
const film = (scene: SceneName, line: string, arena: ArenaId, asides: Aside[]): Drill => ({
  line,
  keys: [],
  arena,
  silent: true,
  film: true,
  scene,
  sceneAfter: scene,
  enter(ctx) {
    stop(ctx);
    ctx.stage(scene);
  },
  asides,
  done: (ctx) => ctx.filmOver,
});
/** A film's words at their moment (s of it). */
const says = (seconds: number, line: string): Aside => ({ line, when: (_, a) => a.seconds > seconds });

/** How a chapter begins (docs/campaign/STORY.md): a scene at its place the Host only watches, before the first job there, and again from the star map whenever they like. */
const opening = (place: HuntPlace, name: string, drill: Drill): Mission => ({ id: `scene:${place}`, name, drills: [drill], pay: 0, open: true, opens: place, ...(place === 'boneyard' && { start: ON_PAD }) });

/** The scenes the chapters begin with, by the job each comes before. */
export const OPENINGS: Partial<Record<MissionId, Mission>> = {
  lamplighter: opening('boneyard', msg('Not Important'), film('weld', msg('Bay 3, at night. Pim works on your ship.'), 'boneyard', [says(TURNED + 1, PIM.notImportant), says(SHOWN + 2.6, PIM.iThink)])),
  claimSurvey: opening('rheasilvia', msg('Again'), film('claim', msg('Vesta, claim 11. Osk is having his coffee.'), 'rheasilvia', [says(TURNS + 2.1, OSK.again), says(TURNS + 5.3, OSK.callKroll)])),
  occator: opening('occator', msg('One of Ours'), film('stall', msg('Ceres, the market of Occator. A Navy laser is for sale.'), 'occator', [says(ASKS, NAVY.oneOfOurs), says(CONTENT, NAVY.good), says(PRICE, NAVY.howMuch)])),
  stickneyGrand: opening('phobos', msg('Night Shift'), film('printroom', msg('Phobos, the racers’ print room. One printer for every pilot.'), 'phobos', [])),
  pilotEpisode: opening('callisto', msg('From the Left'), film('holdup', msg('Callisto, the ice of Valhalla. A tug is being robbed.'), 'callisto', [says(AGAIN, LANES.again), says(NEXT_WEEK, LANES.lovely)])),
  dose: opening('europa', msg('The Last Green One'), film('tanker', msg('Europa, the bridge of an ice tanker. While the badge is green, the pilot is healthy.'), 'europa', [says(CALLS, TANKER.howFast)])),
  fluxTubeRace: opening('io', msg('Dinner'), film('dinner', msg('Io, the shore of a lava lake. A sulfur miner is cooking.'), 'io', [])),
  hollowJack: opening('ganymede', msg('Six Thousand'), film('notice', msg('Ganymede, an old hull in the tug yards. The bounty on Hollow Jack has gone up again.'), 'ganymede', [says(SAYS, JACK.sixThousand)])),
  qualifyingHeat: opening('titan', msg('Vacant'), film('vacant', msg('Titan, the Colateral Cola Circuit. One driver is out, so his portrait has to go.'), 'titan', [])),
  plumeYacht: opening('enceladus', msg('Without the Mother'), film('rehearsal', msg('Enceladus, aboard the Colateral Cola yacht. Things fall slowly here. So do actors.'), 'enceladus', [says(MOTHER, BANDIT.mother), says(COLD, BANDIT.cold), says(LOVELY, CRISP.lovely)])),
  theRidge: opening('iapetus', msg('One Page'), film('onepage', msg('Iapetus, aboard the grey ship. The Ministry has a file on everybody.'), 'iapetus', [])),
  trialRace: opening('rings', msg('Sold Out'), film('soldout', msg('Saturn’s rings, grandstand C. The Ring Trials are sold out.'), RINGS, [])),
  veronaDrop: opening('miranda', msg('The Other Boot'), film('otherboot', msg('Miranda. The new man lost a boot up at the cliff’s edge. It is still falling.'), 'miranda', [])),
  geyserField: opening('triton', msg('Roll Call'), film('rollcall', msg('Triton, the Memorial Station. Admiral Vey calls the roll, as every morning.'), 'triton', [says(CALLS_FIRST, VEY.thirtyEighth), says(CALLS_SECOND, VEY.thirtyNinth), says(CALLS_LAST, VEY.fortieth), says(ANSWERS, VEY.present)])),
  heartRun: opening('pluto', msg('No Reply'), film('lastpost', msg('Pluto, the post counter at Last Light. Mail for the Ninth goes out from here.'), 'pluto', [])),
  haumeaRing: opening('haumea', msg('Change of Shift'), film('shift', msg('Haumea, the depot in the ring. The old keeper is off duty. The new one has just been printed.'), 'haumea', [says(0.8, KEEPER.key), says(TAKES_CUP - 0.3, KEEPER.cup), says(ASKS_FUEL, RELIEF.theFuel), says(ONE_LOAD, KEEPER.oneLoad), says(HOW_LONG, RELIEF.howLong), says(THIRTY, KEEPER.thirty)])),
  granary: opening('lantern', msg('Sea View'), film('seaview', msg('Lantern, the waiting room. Two settlers have booked passage to the Ninth.'), 'lantern', [says(HIGHER, ADA.higher), says(THE_SUN, WALT.theSun), says(TELL_THEM - 0.4, ADA.tellThem), says(IS_LOVELY, WALT.lovely)])),
  theDrain: opening('hole', msg('The Sea'), film('ninth', msg('The Ninth. Patience has arrived, and Pim is looking for the sea.'), 'hole', [says(THE_SEA, PIM.theSea), says(NO_SEA, HEDDA.noSea), says(MAIL, PIM.mail)])),
  parade: opening('ballroom', msg('One More for Dinner'), film('cover', msg('The Moon, the President’s Ballroom. The guests come at eight.'), 'ballroom', [])),
};

/** The scene to watch before `mission` begins: its chapter's, unless the Host has seen it. */
export function openingOf(mission: Mission | null, campaign: Campaign): Mission | null {
  const scene = mission && OPENINGS[mission.id];
  return scene && !campaign.opened.includes(scene.opens!) ? scene : null;
}

/** A visit to the Host's own cabin aboard Patience (see campaign/cabin), as open as the galley: he looks at what he has collected as long as he likes. */
export const CABIN_VISIT: Mission = {
  id: 'cabinVisit',
  name: msg('Your Cabin'),
  drills: [climbOut('bunk', msg('Your cabin aboard Patience. It isn’t much, but the door shuts.'), 'rheasilvia'), talking('cabin', PIM.cabin, 'rheasilvia')],
  pay: 0,
  open: true,
};

/** A visit to Patience's galley, whenever the Host likes once it has been there (the job `rheasilvia`): the clone climbs up and talks with Hedda (see campaign/talks), until the pause menu takes it back to the star map; her evening, once it comes to it, and the galley again the morning after. */
export const GALLEY_VISIT: Mission = {
  id: 'galleyVisit',
  name: msg('Patience’s Galley'),
  drills: [
    climbOut('galley', msg('Patience is parked above Vesta. Your clone climbs up to the galley. It smells of food, or of what they call food here.'), 'rheasilvia'),
    talking('galley', HEDDA.toTheWatch, 'rheasilvia'),
    talking('evening', HEDDA.toTheWatch, 'rheasilvia', 'evening'),
    talking('galley', HEDDA.toTheWatch, 'rheasilvia', 'galley'),
  ],
  pay: 0,
  open: true,
};
