import * as THREE from 'three';
import { setFromEuler } from '../detthree';
import { atan2, cos, hypot, sin } from '../detmath';
import { DOOR, EYE, inOffice, office, SPOTS } from '../world/office';
import { CLAIM_HUT_EYES, claimHut, facingInHut, inClaimHut, OSK_HEAD, OSK_SPOT, sipping, TURNS } from '../world/claimhut';
import { COUNTER_TOP, galley, GALLEY_DOOR, GALLEY_EYE, GALLEY_SPOTS, inGalley } from '../world/galley';
import { FLAG_BACK, FLAG_SIDE, CARPET_TOP, hall, HALL_EYE, HALL_EYE_AT, HALL_SPOTS, inHall, QUARTET } from '../world/hall';
import { gullet, GULLET_EYE, GULLET_EYE_AT, GULLET_GUNMAN, GULLET_HALF, GULLET_SPOTS, GULLET_STOOL, GULLET_TABLE_SEAT, inGullet } from '../world/gullet';
import { COUCH_EYE, COUCH_HEAD, COUCH_NEAR, COUCH_SPOTS, couches, inCouches, OWN_BODY, SLEEPERS } from '../world/couches';
import { bunk, BUNK_DOOR, BUNK_EYE, BUNK_NEAR, inBunk } from '../world/bunk';
import { cellar, CELLAR_BODY, CELLAR_EYE, CELLAR_HEAD, CELLAR_NEAR, CELLAR_SLEEPERS, CELLAR_SPOTS, inCellar } from '../world/cellar';
import { hearth, HEARTH_DOOR, HEARTH_EYE, HEARTH_SPOTS, inHearth } from '../world/hearth';
import { CHAIR, GRIPS, HELMET, inCabin, JACK_SEAT, LOOKS, notice, NOTICE_EYES, noticeHand, SAYS, SCREEN_AT, FACED } from '../world/notice';
import { inParty, party, PARTY_EYE, PARTY_SEAT, PARTY_SPOTS } from '../world/party';
import { inPrintpoint, PRINT_EYE, PRINT_SPOTS, printpoint } from '../world/printpoint';
import { DINERS, inRestaurant, restaurant, serve, SEATED_EYE, TABLE_SPOTS, WAITER } from '../world/restaurant';
import { betSpot, dinner, DINNER_EYES, LANDS, MINER, minerFacing, NEXT_TIN, ON_CRATE, onShore, poleAt, THROWN, thrownAt, wristOf } from '../world/dinner';
import { AGAIN_YELLOW, CALLS, DROPPED, inTanker, PICKED, PINNED, SEES, TAKEN, TANKER_EYES, TANKER_PILOT, tanker, wristAt } from '../world/tanker';
import { DRONE, holdup, HOLDUP, HOLDUP_EYES, inHoldup, PILOT, PILOT_HABIT, pilotHands, raiderAt, WAVES } from '../world/holdup';
import { CLEANER, CLEANER_HABIT, cleanerHands, COUNTED, CRADLE, DRAWN, DUSTED, inPrintroom, printroom, PRINTROOM_SECONDS, RACERS, screenOf } from '../world/printroom';
import { inWarmHands, WARM_EYE, WARM_EYE_AT, WARM_SLEEPER, WARM_ALONG, WARM_COUNTER_TOP, WARM_SPOTS, WARM_STOOL, warmHands } from '../world/warmhands';
import { DOORMAN, doormanFacing, doormanHand, NEWCOMER, newcomerHand, onSill, otherboot, SILL_EYES, sillGaze } from '../world/otherboot';
import { ADMIRAL, ADMIRAL_FACES, admiralGaze, admiralHand, admiralHolds, inRollcall, ROLL_EYES, rollcall } from '../world/rollcall';
import { POST_CLERK, postFacing, postGaze, postHand, postHolds, inPost, lastpost, POST_EYES, DROPS, TAKES_STAMP as POST_TAKES_STAMP } from '../world/lastpost';
import { inDepot, KEEPER_AT, keeperGaze, hasCup, keeperHand, keeperLies, RELIEF_AT, reliefGaze, reliefHand, reliefStands, cupGrip, keyGrip, reliefMouth, shift, SHIFT_EYES } from '../world/shift';
import { ADA_SEAT, adaGaze, adaHand, adaHolds, inSeaview, seaview, SEAVIEW_EYES, WALT_SEAT, waltGaze, waltHand, waltHolds } from '../world/seaview';
import { COVER_EYES, coverHall, inCover, STEWARD, stewardGaze, stewardHand, stewardGrip, stewardHolds, stewardStands } from '../world/cover';
import { HEDDA_AT, ninth, NINTH_EYES, ON_BRIDGE, onBridge } from '../world/ninth';
import { AT_TRACK, BITES, inStand, LAST, LOOKS_RIGHT, ROAR, soldout, STAND_EYES, USHER, usherHand, LAYS, LUNCH_GRIP, usherMouth } from '../world/soldout';
import { CLERK, CLERK_FACES, clerkHand, clerkPalm, clerkPinches, COMES_DOWN, inRegistry, onepage, PUTS_BACK, REGISTRY_EYES, STAMPED_AT, stampAt, TAKES_COVER, TAKES_STAMP, TURNS_PAGE } from '../world/onepage';
import { BANDIT, DEAD, DIRECTOR, fallen, inLounge, LANDED, rehearsal, REHEARSAL_EYES, SINKING } from '../world/rehearsal';
import { ASIDE, atWall, brushAt, DOUBTS, LETTERED, LETTERS, lidAt, NEW, OVER, PAINTER, painterFacing, painterHand, POT, printX, rollerAt, TAKES, vacant, VACANT_EYES } from '../world/vacant';
import { ARC_OUT, gripAt, inWeldbay, LAMP, SEAM, SHOWN, TURNED, WELD_SPOTS, WELDBAY, weldbay, welding } from '../world/weldbay';
import { inWren, MACHINE, WREN_DOOR, WREN_EYE, WREN_SEAT, WREN_SEAT_FACING, wrenCabin } from '../world/wren';
import { ASKS, CONTENT, DEALER_HABIT, dealerHands, FILED_ONE, inStall, SHAKES, STALL_EYES, STALL_SECONDS, STALL_SPOTS, stall, WORD } from '../world/stall';
import { Film, type Shot } from '../view/film';
import { type Act, type Extra, type Placement, Stage } from '../view/stage';
import type { Holding } from '../view/grip';
import type { Habit, HeldThing, Hold } from '../view/habits';
import type { Mood } from '../music/radio';

/**
 * The scenes in person (docs/campaign/STORY.md, "Holograms in flight, people in person"): for the
 * moments that count, the clone climbs out of the cockpit and stands among the people in the
 * flesh, seeing through its own eyes, and what it feels there reaches the Host. A mission steps
 * into one (see campaign/missions, `climbOut`) and its lines are then said in the room, not over
 * the comm.
 */
export type SceneName = 'office' | 'galley' | 'evening' | 'visit' | 'sponsor' | 'file' | 'ballroom' | 'gullet' | 'couch' | 'cellar' | 'hearth' | 'wren' | 'table' | 'alone' | 'double' | 'hands' | 'oil' | 'party' | 'printpoint' | 'weld' | 'claim' | 'stall' | 'printroom' | 'holdup' | 'tanker' | 'dinner' | 'notice' | 'vacant' | 'rehearsal' | 'onepage' | 'soldout' | 'otherboot' | 'rollcall' | 'lastpost' | 'shift' | 'seaview' | 'ninth' | 'cover' | 'bunk';

/** The music of a scene in person: none, the room is heard itself (its loop, see sound/places); only Crisp brings music along. */
export const SCENE_MUSIC: Record<SceneName, Mood | null> = { office: null, galley: null, evening: null, visit: null, sponsor: 'bright', file: null, ballroom: null, gullet: null, couch: null, cellar: null, hearth: null, wren: null, table: null, alone: null, double: null, hands: null, oil: null, party: null, printpoint: null, weld: null, claim: null, stall: null, printroom: null, holdup: null, tanker: null, dinner: null, notice: null, vacant: null, rehearsal: null, onepage: null, soldout: null, otherboot: null, rollcall: null, lastpost: null, shift: null, seaview: null, ninth: null, cover: null, bunk: null };

/** Who stands where in a scene, where the clone's eyes are and which way they first look (rad about y, 0 towards -z, as a camera looks). */
export interface ScenePlan {
  people: Placement[];
  eye: THREE.Vector3;
  look: number;
  /** The set is a room shut in rock: neither the sun's light nor the sky's reaches in, only its own lamps'. */
  indoors?: boolean;
  /** The share of the sun's direct light that reaches the set through its glass (1 unless it says otherwise). */
  sun?: number;
  /** The share of the sky's light that reaches the set through its windows (1 unless it says otherwise): a room lit by its lamps lets in only what its glass does. */
  sky?: number;
  /** Who else is in the room, silent (see Extra): the Gullet's drinkers, the Ballroom's waiters, guests and parade. */
  extras?: Extra[];
  /** How far the clone turns from where it first looks (rad), where it turns on its feet and not its head alone. */
  turns?: number;
  /** How near the eyes see (units; the game's camera's own unless it says otherwise): a head lying a hand's breadth from a wall. */
  near?: number;
  /** A scene the clone is not in: shot after shot, the camera moving only where the move tells something (see view/film), and what its people do in it. */
  film?: readonly Shot[];
  /** The arena's own field is not drawn: the film is played in the arena, where the rocks would stand in its pictures. */
  empty?: boolean;
  acts?: readonly Act[];
  /** The stadium's crowd on the loudspeakers, from when to when of the film (s). */
  roars?: readonly [number, number];
}

/** The turn about y (rad) that turns a figure (facing +z) from `from` towards `to`. */
const towards = (from: THREE.Vector3, to: THREE.Vector3) => atan2(to.x - from.x, to.z - from.z);

/** How a directed hand is closed (see view/grip): on something thin, round a handle, or laid flat on something. */
const [PINCH, FIST]: readonly Holding[] = [{ how: 'pinch' }, { how: 'fist' }];

/** Rask's office in the cab on the tower: Rask in his chair behind his desk, Hedda Kroll beside it, the clone a few steps before it looking at them, the yard beyond the glass. */
function officePlan(): ScenePlan {
  const eye = inOffice(DOOR).setY(inOffice(DOOR).y + EYE);
  const desk = inOffice(SPOTS.desk);
  const window = inOffice(SPOTS.window);
  return {
    people: [
      { who: 'rask', at: desk, facing: towards(desk, eye), seated: true },
      { who: 'hedda', at: window, facing: towards(window, eye) },
    ],
    eye,
    // a camera looks along -z at no turn: towards the desk
    look: atan2(-(desk.x - eye.x), -(desk.z - eye.z)),
  };
}

/** Before the galley's counter, clear of it. */
function before(eye: THREE.Vector3): Omit<Placement, 'who'> {
  const at = inGalley(GALLEY_SPOTS.counter);
  return { at, facing: towards(at, eye) };
}
/** Leaning on it: half a foot closer, the right hand on its top. */
function atCounter(eye: THREE.Vector3): Omit<Placement, 'who'> {
  const at = inGalley(GALLEY_SPOTS.counter).add(new THREE.Vector3(0, 0, 1));
  return { at, facing: towards(at, eye), leans: { on: 'R', top: COUNTER_TOP, tilt: 0.08 } };
}

/** Patience's galley: Hedda at the head of the table, Pim at the counter, the clone by the door looking down the table to the porthole. */
function galleyPlan(): ScenePlan {
  const eye = inGalley(GALLEY_DOOR).setY(inGalley(GALLEY_DOOR).y + GALLEY_EYE);
  const head = inGalley(GALLEY_SPOTS.head);
  return {
    people: [
      { who: 'hedda', at: head, facing: towards(head, eye) },
      { ...atCounter(eye), who: 'pim' },
    ],
    eye,
    look: atan2(-(head.x - eye.x), -(head.z - eye.z)),
    sky: GALLEY_SKY,
  };
}

/** Where the clone stands for Hedda's evening (units, in the galley's frame): a step and a half from her by the head of the table, clear of the bench. */
const EVENING_AT = new THREE.Vector3(-50, 0, -28);

/** Hedda's evening (see campaign/talks): she alone at the head of her table, the clone close by, the rest of the galley empty; a glass in her hand, or `holds`. */
function eveningPlan(holds: HeldThing = 'drink'): ScenePlan {
  const eye = inGalley(EVENING_AT).setY(inGalley(EVENING_AT).y + GALLEY_EYE);
  const head = inGalley(GALLEY_SPOTS.head);
  return { people: [{ who: 'hedda', at: head, facing: towards(head, eye), holds }], eye, look: atan2(-(head.x - eye.x), -(head.z - eye.z)), sky: GALLEY_SKY };
}

/** Patience's galley at night, everybody asleep: the clone alone at the door with Nicole in its ear. */
const alonePlan = (): ScenePlan => ({ ...galleyPlan(), people: [] });

/** Commissioner Quill's visit to Patience's galley: Hedda at the head of the table, Quill at the counter where Pim stands. */
function visitPlan(): ScenePlan {
  const plan = galleyPlan();
  plan.people[1] = { ...before(plan.eye), who: 'quill' };
  return plan;
}

/** Bellamy Crisp's visit to Patience's galley, with the deal, at the counter where Pim stands. */
function sponsorPlan(): ScenePlan {
  const plan = galleyPlan();
  plan.people[1] = { ...before(plan.eye), who: 'crisp' };
  return plan;
}

/** Spare's visit to Patience's galley, unarmed, at the counter where Pim stands. */
function filePlan(): ScenePlan {
  const plan = galleyPlan();
  plan.people[1] = { ...atCounter(plan.eye), who: 'spare' };
  return plan;
}

/**
 * The share of the sun's direct light that reaches the Ballroom's floor: none. The hall is a
 * rotunda of marble walls under a coffered ceiling, inside the dome's gold-coated glass, and the
 * low sun's light comes in by no window onto the floor (the sun's light shades every surface it
 * faces, wall or no wall, so a share of it would shine on the floor through the walls); the hall
 * is lit by its own chandeliers and torchères and the sky's light through its windows.
 */
const DOME_SUN = 0;
/**
 * The share of the sky's light in the Ballroom: the Moon's sky is black, and what light comes in by
 * its windows is the plain's and Earth's, faint beside the chandeliers, which light the hall (see
 * world/hall).
 */
const DOME_SKY = 0.3;
/** The share of the sky's light in Patience's galley: one porthole in a hull of steel; its lamp lights it. */
const GALLEY_SKY = 0.35;

/** The Ballroom under its dome: the President on his dais, Quill at its foot, the clone on the carpet before it, looking up at him. */
function ballroomPlan(): ScenePlan {
  const eye = inHall(HALL_EYE_AT).setY(inHall(HALL_EYE_AT).y + HALL_EYE);
  const dais = inHall(HALL_SPOTS.dais);
  const foot = inHall(HALL_SPOTS.foot);
  return {
    people: [
      { who: 'president', at: dais, facing: towards(dais, eye) },
      { who: 'quill', at: foot, facing: towards(foot, eye) },
    ],
    eye,
    look: atan2(-(dais.x - eye.x), -(dais.z - eye.z)),
    sun: DOME_SUN,
    sky: DOME_SKY,
    extras: ballroomExtras(eye, dais),
  };
}

/** The guests' figures (see tools/people/extras.py), each tinted guest by guest: no two of one figure in a group. */
const GUESTS = ['gala', 'magnate', 'heiress', 'minister', 'debutante', 'officer', 'elder'] as const;
/** What the guests wear, the elite's colors (sRGB), strong enough to read on dark cloth in the hall's lamps: black, ivory, claret, royal blue, gold, emerald, silver, plum, crimson, midnight, bronze. */
const GALA_TINTS = [0x1c1c24, 0xf4ead2, 0xb02440, 0x2f62d0, 0xe6bd5c, 0x1f9468, 0xaab0bc, 0x8a3cb4, 0xd42438, 0x34488c, 0xb87c34];
/** The guests in groups (units, in the hall's frame: their middle, how many): beside the clone and behind it along the carpet, behind the dais where the clone looks, and among the tables of the inner ring. */
const GROUPS: readonly (readonly [number, number, number])[] = [
  [-200, 170, 4], [215, 250, 4], [-110, 330, 5], [110, 320, 4], [-230, -165, 4], [15, -320, 4], [-140, -250, 5], [140, -280, 4], [-400, 120, 5], [400, -130, 4],
];
/** The dancing couples on the cleared floor right of the dais (units: their middle; how fast the couple turns, rad/s). */
const COUPLES: readonly (readonly [number, number, number])[] = [
  [300, 40, 0.3], [335, 150, -0.25], [350, -65, 0.35], [265, -185, -0.3],
];
/**
 * The President's audience: guests standing round the dais, turned to him, in ranks (units from the
 * dais's middle, 10 and 11.5 m, the lowest step 8 m out), in the knots they came in (AUDIENCE: how
 * many in each, from AUDIENCE_OPEN (rad) on either side of the carpet round the dais's back),
 * shoulder to shoulder within a knot and with floor between two, none where the quartet plays.
 */
const AUDIENCE_RANKS = [198, 230] as const;
const AUDIENCE = [[3, 2, 4, 1, 3, 5, 2, 3], [2, 4, 1, 3, 2, 5, 3, 2]] as const;
/** From one guest to the next in a knot (units, 70 cm). */
const AUDIENCE_STEP = 14;
const AUDIENCE_OPEN = 0.62;
/** Who dances with whom, and in which of moves.glb's dances. */
const PARTNERS = [['beau', 'belle'], ['swain', 'muse'], ['beau', 'muse'], ['swain', 'belle']] as const;
const DANCES = [['m_dancing_cool', 'f_dancing_affective'], ['m_dancing_neutral', 'f_dancing_neutral']] as const;
/** The waiters with their trays among the guests (units). */
const WAITERS: readonly (readonly [number, number])[] = [
  [-150, 240], [195, 395], [-300, -120], [280, -170], [-60, -420],
];

/**
 * Who else is in the Ballroom (see Extra): the four other new Hosts' clones beside the Host's and
 * on the carpet behind it (Kestrel, Halcyon, Vireo and Jackdaw, in the clones' pressure suits,
 * their visors light and mirrored), facing the dais; the guests in groups of three to six along the carpet and
 * among the tables, turned to each other, flutes in hand, in the elite's colors, and in knots
 * round the dais, turned to the President; couples dancing
 * on the cleared floor beside the dais, each couple turning as it dances; the string quartet on
 * its chairs at the dais's left, bowing; waiters in white jackets and gloves with their trays of
 * flutes among the guests. Nobody between the clone and the dais.
 */
function ballroomExtras(eye: THREE.Vector3, dais: THREE.Vector3): Extra[] {
  const at = (x: number, y: number, z: number) => inHall(new THREE.Vector3(x, y, z));
  const facingDais = (p: THREE.Vector3) => towards(p, dais);
  const parade = [[-36, 0, 188], [36, 0, 188], [-16, CARPET_TOP, 226], [16, CARPET_TOP, 226]].map(([x, y, z], k): Extra => {
    const p = at(x, y, z);
    return { figure: 'clone', cast: 'spare', at: p, facing: facingDais(p), size: [1, 0.98, 1.02, 0.99][k] };
  });
  let worn = 0;
  const guests = GROUPS.flatMap(([x, z, count], g) => {
    const middle = at(x, 0, z);
    return Array.from({ length: count }, (_, k): Extra => {
      // round the group's middle, a little over a meter out, each turned to it
      const angle = (k / count) * Math.PI * 2 + g;
      const p = at(x + sin(angle) * 22, 0, z + cos(angle) * 22);
      return { figure: GUESTS[(g * 3 + k) % GUESTS.length], at: p, facing: towards(p, middle) + ((k % 3) - 1) * 0.25, size: 0.97 + ((g + k) % 4) * 0.02, tint: GALA_TINTS[worn++ % GALA_TINTS.length] };
    });
  });
  const audience = AUDIENCE_RANKS.flatMap((rank, r) => AUDIENCE[r].flatMap((count, g) => {
    const middle = AUDIENCE_OPEN + ((g + 0.35 + 0.3 * ((g * 2 + r) % 2)) / AUDIENCE[r].length) * 2 * (Math.PI - AUDIENCE_OPEN);
    return Array.from({ length: count }, (_, k): Extra | null => {
      // a knot is a shallow bow, its ends nearer the dais and turned a little to the others
      const aside = k - (count - 1) / 2;
      const angle = middle + (aside * AUDIENCE_STEP) / rank;
      const out = rank + ((k * 3 + g + r) % 3) * 3 - Math.abs(aside) * 3;
      const x = sin(angle) * out;
      const z = cos(angle) * out;
      if (QUARTET.some(({ at: chair }) => hypot(chair.x - x, chair.z - z) < 40)) return null;
      // nor in a flag's pole behind the dais
      if (hypot(Math.abs(x) - FLAG_SIDE, z - FLAG_BACK) < 30) return null;
      const p = at(x, 0, z);
      return { figure: GUESTS[(k * 3 + g * 2 + r) % GUESTS.length], at: p, facing: facingDais(p) + aside * 0.16, size: 0.97 + ((k + g + r) % 4) * 0.02, tint: GALA_TINTS[worn++ % GALA_TINTS.length] };
    });
  })).filter((guest) => guest !== null);
  const couples = COUPLES.flatMap(([x, z, rate], c) => {
    const centre = at(x, 0, z);
    return PARTNERS[c].map((figure, k): Extra => {
      const p = at(x + (k ? 8 : -8), 0, z);
      return { figure, motion: DANCES[c % 2][k], orbit: { centre, rate }, at: p, facing: towards(p, centre), tint: GALA_TINTS[(c * 5 + k * 3 + 2) % GALA_TINTS.length] };
    });
  });
  const quartet = (['violin', 'second', 'viola', 'cello'] as const).map((figure, k): Extra => ({ figure, at: inHall(QUARTET[k].at), facing: QUARTET[k].facing, tint: 0x111114 }));
  const waiters = WAITERS.map(([x, z], k): Extra => {
    const p = at(x, 0, z);
    return { figure: k % 2 ? 'waitress' : 'waiter', at: p, facing: towards(p, eye) };
  });
  return [...parade, ...guests, ...audience, ...couples, ...quartet, ...waiters];
}

/** The Gullet, Kesh's bar in Occator's market: Kesh behind her counter, the clone on the guests' side a step behind the stools, looking at her across it; shut in the rock. */
function gulletPlan(): ScenePlan {
  const eye = inGullet(GULLET_EYE_AT).setY(inGullet(GULLET_EYE_AT).y + GULLET_EYE);
  const keeper = inGullet(GULLET_SPOTS.keeper);
  return {
    people: [{ who: 'kesh', at: keeper, facing: towards(keeper, eye) }],
    eye,
    look: atan2(-(keeper.x - eye.x), -(keeper.z - eye.z)),
    indoors: true,
    // it stays as long as it likes: free to turn about
    turns: Math.PI,
    extras: gulletExtras(),
  };
}

/** The Gullet with the clone the Host took for dead on the stool beside him, without a helmet: the face the Host has. */
function doublePlan(): ScenePlan {
  const plan = gulletPlan();
  const at = inGullet(new THREE.Vector3(GULLET_STOOL.x, GULLET_STOOL.seat, -28));
  plan.people.push({ who: 'double', figure: 'bare', at, facing: towards(at, plan.eye), seated: true });
  return plan;
}

/** How far before a wall's face the middle of somebody stands who leans at it (units, 18 cm: his back 21 cm behind him, a little into the rock's hollows; see lean_back in tools/people/extras.py). */
const LEANS_OFF = 3.6;

/**
 * The Gullet's night (see Extra): a miner on a stool at the counter, a regular leaning on it
 * with her glass, a hauler at a table, one slumped over another table, asleep, one lying on
 * the floor by the wall where he went down, and one leaning at the wall beside the Ministry's
 * screen, a sole against it, who carries a gun (see campaign/parlor); silent, minding their drinks.
 */
function gulletExtras(): Extra[] {
  const seat = (figure: string, x: number, y: number, z: number, tx: number, tz: number): Extra => {
    const p = inGullet(new THREE.Vector3(x, y, z));
    return { figure, at: p, facing: towards(p, inGullet(new THREE.Vector3(tx, y, tz))) };
  };
  return [
    seat('miner', GULLET_STOOL.x, GULLET_STOOL.seat, -48, -80, -48),
    seat('regular', GULLET_STOOL.x - 4, 0, 22, -80, 22),
    seat('hauler', 6, GULLET_TABLE_SEAT, -60, 18, -52),
    seat('drunk', 76, GULLET_TABLE_SEAT, -10, 62, -14),
    seat('sleeper', 112, 0, -30, 112, 0),
    // his back at the wall: LEANS_OFF from it, facing straight out into the room
    seat('loafer', 2, 0, LEANS_OFF - GULLET_HALF.z, 2, 0),
    // the same man off the wall, his gun on the clone: he takes the other's place when it comes to that (view/parlor)
    { ...seat('gunman', GULLET_GUNMAN.x, 0, GULLET_GUNMAN.z, GULLET_EYE_AT.x, GULLET_EYE_AT.z), waits: true },
  ];
}

/**
 * The Host deck of the Ministry's ship, through the Host's own eyes: on couch 14, its
 * back raised, looking down its own body under the blanket and across the aisle at the far row,
 * the Hosts asleep under their frosted lids; Pim in the aisle off to the right, out of the first
 * look, there to be turned to; no window, only the deck's lamps.
 */
function couchPlan(): ScenePlan {
  const eye = inCouches(COUCH_HEAD).setY(inCouches(COUCH_HEAD).y + COUCH_EYE);
  const pim = inCouches(COUCH_SPOTS.pim);
  return {
    people: [{ who: 'pim', at: pim, facing: towards(pim, eye) }],
    eye,
    // a camera looks along -z at no turn: the Host looks along +z, down the couch and across the aisle
    look: Math.PI,
    indoors: true,
    near: COUCH_NEAR,
    // lying on their backs, their feet at the aisle's end of the pads, their heads towards the wall behind them
    // and the Host's own body, down which it looks
    extras: [OWN_BODY, ...SLEEPERS].map(({ at, facing, figure }): Extra => ({ figure, at: inCouches(at), facing })),
  };
}

/**
 * Rask's couch cellar, where the campaign begins, through the Host's own eyes: on couch 14, its
 * back raised, looking down itself at the lever's box and the aisle; Rask beside it, far too
 * close, Pim at its foot; no window, only the tube.
 */
function cellarPlan(): ScenePlan {
  const eye = inCellar(CELLAR_HEAD).setY(inCellar(CELLAR_HEAD).y + CELLAR_EYE);
  const [rask, pim] = [inCellar(CELLAR_SPOTS.rask), inCellar(CELLAR_SPOTS.pim)];
  return {
    people: [
      { who: 'rask', at: rask, facing: towards(rask, eye) },
      { who: 'pim', at: pim, facing: towards(pim, eye) },
    ],
    eye,
    look: Math.PI,
    indoors: true,
    near: CELLAR_NEAR,
    extras: [CELLAR_BODY, ...CELLAR_SLEEPERS].map(({ at, facing, figure }): Extra => ({ figure, at: inCellar(at), facing })),
  };
}

/** The Host's own cabin aboard Patience: he alone, a step in from the door, looking down the room to his desk; no window in it. */
function bunkPlan(): ScenePlan {
  const eye = inBunk(BUNK_DOOR).setY(inBunk(BUNK_DOOR).y + BUNK_EYE);
  return { people: [], eye, look: Math.PI / 2, indoors: true, near: BUNK_NEAR, turns: 2.4 };
}

/** Yelka's room in the oldest quarter of Occator: she stands between her stove and her table, the clone a step in from the door; hewn into the rock, lit by her lamp and her fire. */
function hearthPlan(): ScenePlan {
  const eye = inHearth(HEARTH_DOOR).setY(inHearth(HEARTH_DOOR).y + HEARTH_EYE);
  const yelka = inHearth(HEARTH_SPOTS.yelka);
  return {
    people: [{ who: 'yelka', at: yelka, facing: towards(yelka, eye) }],
    eye,
    look: atan2(-(yelka.x - eye.x), -(yelka.z - eye.z)),
    indoors: true,
    // a room to look about in
    turns: Math.PI,
  };
}

/** The Wren's cabin, eleven years adrift: nobody there but Toma in his seat (`toma`), the clone just in from the hatch, looking at him and the machine beside him. */
function wrenPlan(): ScenePlan {
  const eye = inWren(WREN_DOOR).setY(inWren(WREN_DOOR).y + WREN_EYE);
  const between = inWren(WREN_SEAT).lerp(inWren(MACHINE), 0.3);
  return {
    people: [],
    eye,
    look: atan2(-(between.x - eye.x), -(between.z - eye.z)),
    indoors: true,
    turns: Math.PI,
    extras: [{ figure: 'toma', at: inWren(WREN_SEAT), facing: WREN_SEAT_FACING }],
  };
}

/** Who dines in The Bottleneck: couples, each in evening clothes of their own. */
const DINING = ['patron', 'coquette', 'suitor', 'patroness', 'patroness', 'patron', 'coquette', 'suitor', 'patron', 'coquette'] as const;
/** The small table at the glass: Spare across from the clone, in his helmet and, unseen until it is off, without it; couples at the other tables, a waiter who looks elsewhere. */
function tablePlan(): ScenePlan {
  const eye = inRestaurant(TABLE_SPOTS.host).setY(inRestaurant(TABLE_SPOTS.host).y + SEATED_EYE);
  const guest = inRestaurant(TABLE_SPOTS.guest);
  const facing = towards(guest, eye);
  return {
    people: [
      { who: 'spare', at: guest, facing, seated: true },
      { who: 'spare', figure: 'bare', at: guest, facing, seated: true, waits: true },
    ],
    eye,
    look: atan2(-(guest.x - eye.x), -(guest.z - eye.z)),
    turns: 2,
    sun: 0.25,
    sky: 0.35,
    extras: [
      ...DINERS.map(({ at, facing: turned }, k) => ({ figure: DINING[k], at: inRestaurant(at), facing: turned, tint: GALA_TINTS[(k * 5 + 2) % GALA_TINTS.length] })),
      { figure: 'waiter', at: inRestaurant(WAITER), facing: -2.4 },
    ],
  };
}

/** Warm Hands (see world/warmhands): the two hostesses before the clone, Velvet leaning at the counter, their cables behind them, a miner at the counter, one asleep over his table. */
function handsPlan(): ScenePlan {
  const eye = inWarmHands(WARM_EYE_AT).setY(inWarmHands(WARM_EYE_AT).y + WARM_EYE);
  const [velvet, satin] = [inWarmHands(WARM_SPOTS.velvet), inWarmHands(WARM_SPOTS.satin)];
  const [stool, sleeper] = [inWarmHands(new THREE.Vector3(WARM_STOOL.x, WARM_STOOL.seat, WARM_STOOL.z)), inWarmHands(WARM_SLEEPER)];
  return {
    people: [
      // along the counter, her hand on it, her head alone turned to the guest
      { who: 'velvet', at: velvet, facing: towards(velvet, inWarmHands(WARM_ALONG)), leans: { on: 'L', top: WARM_COUNTER_TOP, tilt: 0.08 } },
      { who: 'satin', at: satin, facing: towards(satin, eye) },
    ],
    eye,
    look: Math.PI / 2,
    indoors: true,
    turns: Math.PI,
    extras: [
      { figure: 'miner', at: stool, facing: Math.PI },
      { figure: 'drunk', at: sleeper, facing: atan2(-14, -4) },
    ],
  };
}

/** The old dock office laid for twelve (see world/party): the Host in the guest's seat at the table's end, Abel standing by it, nobody else. */
function partyPlan(): ScenePlan {
  const eye = inParty(PARTY_SEAT).setY(inParty(PARTY_SEAT).y + PARTY_EYE);
  const abel = inParty(PARTY_SPOTS.abel);
  return { people: [{ who: 'abel', at: abel, facing: towards(abel, eye) }], eye, look: Math.PI / 2, indoors: true, turns: 2 };
}

/** BodyPress's print point (see world/printpoint): the clone of the day in his chair at the window, the Host's own standing before him. */
function printPlan(): ScenePlan {
  const eye = inPrintpoint(PRINT_SPOTS.host).setY(inPrintpoint(PRINT_SPOTS.host).y + PRINT_EYE);
  const him = inPrintpoint(PRINT_SPOTS.clone);
  return { people: [{ who: 'fresh', at: him, facing: towards(him, eye), seated: true }], eye, look: atan2(-(him.x - eye.x), -(him.z - eye.z)), indoors: true, turns: 2.4 };
}

/**
 * How chapter 1 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/weldbay): the arc at the hull's stern; Pim on the scaffold, and a cover of the hull
 * drifting off behind her into her lamp; her visor as she turns round and thinks nothing of it; and
 * past her, in the lamp knocked askew, the older paint the cover hid.
 */
function weldPlan(): ScenePlan {
  const at = (x: number, y: number, z: number) => inWeldbay(new THREE.Vector3(x, y, z));
  const pim = inWeldbay(WELD_SPOTS.pim);
  const seam = inWeldbay(SEAM);
  const lamp = inWeldbay(LAMP);
  const film: Shot[] = [
    // still while things happen: the arc under her hands; the cover lifting off behind her; her at work, the cover filling the dark at her back; the lamp struck; her face; and then past her to what she did not look at
    { seconds: 2.4, from: at(254, 24, 134), at: at(214, 17, 116) },
    { seconds: 3, from: at(290, 32, 210), at: at(182, 32, 138) },
    { seconds: 2.4, from: at(248, 16, 114), at: at(196, 30, 158) },
    { seconds: TURNED - 7.8, from: at(290, 32, 210), at: at(182, 32, 138) },
    { seconds: SHOWN - TURNED, from: at(206, 23, 142), at: at(219, 20.5, 129) },
    { seconds: 5.4, from: at(240, 32, 180), to: at(196, 108, 116), at: at(219, 21, 129), atTo: at(168, 58, 44) },
  ];
  const held = new THREE.Vector3();
  const acts: Act[] = [
    {
      who: 'pim',
      gaze: (t) => (t < TURNED ? seam : lamp),
      hand: (t) => ({ at: gripAt(Math.min(t, ARC_OUT), held).add(WELDBAY), share: welding(t) }),
      holds: () => FIST,
      facing: (t) => towards(pim, t < TURNED ? seam : lamp),
    },
  ];
  return { people: [{ who: 'pim', figure: 'welder', at: pim, facing: towards(pim, seam) }], eye: film[0].from, look: 0, sun: 0, sky: 0.6, film, acts };
}

/**
 * How chapter 2 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/claimhut): a leg of his derrick cut through under somebody's ship; inside, Osk with his
 * coffee and his back to it all; the rig torn off; then, from the window, his face as he turns round.
 */
function claimPlan(): ScenePlan {
  const at = (x: number, y: number, z: number) => inClaimHut(new THREE.Vector3(x, y, z));
  const film: Shot[] = CLAIM_HUT_EYES.map(({ seconds, from, to, at: aim, atTo }) => ({ seconds, from: at(...from), to: to && at(...to), at: at(...aim), atTo: atTo && at(...atTo) }));
  const [head, room, window] = [inClaimHut(OSK_HEAD), at(-6, 30, 60), at(24, 22, -300)];
  const turn = (t: number) => facingInHut(Math.PI * Math.min(1, Math.max(0, (t - TURNS - 0.6) / 1.1)));
  const acts: Act[] = [
    {
      who: 'osk',
      gaze: (t) => (t < TURNS + 0.6 ? room : window),
      facing: turn,
      gesture: (t) => (sipping(t) ? { R: { at: [0.115, 0.595, 0.16], fingers: [-0.85, 0.1, 0.5], elbow: [1, -0.5, -0.2], palm: [-0.5, 0, -0.85], grip: 0.65, talking: 1 } } : null),
    },
  ];
  return { people: [{ who: 'osk', at: inClaimHut(OSK_SPOT), facing: turn(0) }], eye: film[0].from, look: atan2(head.x, head.z), sky: 0.7, film, acts };
}

/**
 * How chapter 3 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/stall): a file taking the digits off a laser until somebody stands in the light; over
 * the word that is left, a Navy officer; the dealer shaking his head at him; and, past the two, the
 * rack of all the others with their numbers gone.
 */
function stallPlan(): ScenePlan {
  const at = (x: number, y: number, z: number) => inStall(new THREE.Vector3(x, y, z));
  const [dealer, officer, word] = [STALL_SPOTS.dealer, STALL_SPOTS.officer, WORD].map(inStall);
  const eyesOf = (spot: THREE.Vector3) => spot.clone().setY(spot.y + STALL_EYES);
  const [his, theirs] = [eyesOf(dealer), eyesOf(officer)];
  const cut = [ASKS - 0.7, SHAKES - 0.8, CONTENT - 0.5, CONTENT + 1.1];
  const film: Shot[] = [
    { seconds: cut[0], from: at(24, 37, -20), at: at(0, 23, -3) },
    { seconds: cut[1] - cut[0], from: at(18, 29, -22), at: at(5, 29, 6) },
    { seconds: cut[2] - cut[1], from: at(20, 35, 26), at: at(-1, 30.5, -17) },
    { seconds: cut[3] - cut[2], from: at(18, 29, -22), at: at(5, 29, 6) },
    // one gun with its number gone, and then all of them
    { seconds: STALL_SECONDS - cut[3], from: at(40, 42, -24), to: at(44, 43, 48), at: inStall(FILED_ONE), atTo: at(-4, 27, -24) },
  ];
  const look = new THREE.Vector3();
  const acts: Act[] = [
    {
      who: 'osk',
      gesture: dealerHands,
      gaze: (t) => {
        if (t < ASKS - 1 || t > CONTENT + 4.4) return word;
        // up at him, down at the word, up again, and no
        if (t > SHAKES - 1 && t < SHAKES - 0.35) return word;
        const no = t > SHAKES && t < SHAKES + 1.7 ? sin((t - SHAKES) * 2 * Math.PI * 1.2) * 13 : 0;
        return look.copy(theirs).setX(theirs.x + no);
      },
    },
    { who: 'navy', gaze: (t) => (t < ASKS + 0.6 || (t > SHAKES - 0.6 && t < SHAKES) ? word : his) },
  ];
  const people: Placement[] = [
    { who: 'osk', figure: 'dealer', habit: DEALER_HABIT, at: dealer, facing: 0 },
    { who: 'navy', at: officer, facing: Math.PI },
  ];
  return { people, eye: film[0].from, look: 0, indoors: true, film, acts };
}

/**
 * How chapter 4 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/printroom): the racers' printers in a row, all at work but the last; one of them
 * counting another clone; the cleaner drawing the sheet off the last; and what its screen says.
 */
function printroomPlan(): ScenePlan {
  const at = (x: number, y: number, z: number) => inPrintroom(new THREE.Vector3(x, y, z));
  const [, moth, , , unused] = RACERS;
  const [counting, never] = [screenOf(moth), screenOf(unused)];
  const cut = [COUNTED - 1.4, COUNTED + 1.2, DUSTED[0] + 0.7];
  const film: Shot[] = [
    { seconds: cut[0], from: at(24, 36, 108), at: at(-22, 22, -20) },
    { seconds: cut[1] - cut[0], from: at(counting.x + 24, 31, counting.z + 7), at: at(counting.x, 28.5, counting.z - 7) },
    { seconds: cut[2] - cut[1], from: at(16, 33, -44), at: at(-26, 25, unused.z + 2) },
    { seconds: PRINTROOM_SECONDS - cut[2], from: at(never.x + 21, 31.5, never.z + 13), at: at(never.x, 29.5, never.z - 3) },
  ];
  const [sheet, screen] = [at(-28, 30, unused.z), inPrintroom(never)];
  const acts: Act[] = [{ who: 'hedda', gaze: (t) => (t < DRAWN ? sheet : screen), gesture: cleanerHands }];
  // whoever is being printed, behind the misted glass, each as far as its ring has come
  const extras: Extra[] = RACERS.filter(({ prints }) => prints).map(({ z, done }) => ({ figure: 'fresh', cast: 'fresh', at: at(-39.5, CRADLE.floor, z), facing: Math.PI / 2, size: CRADLE.size, ...(done < 1.6 && { printed: done }) }));
  return { people: [{ who: 'hedda', figure: 'cleaner', habit: CLEANER_HABIT, at: inPrintroom(CLEANER), facing: -Math.PI / 2 }], extras, eye: film[0].from, look: 0, indoors: true, film, acts };
}

/**
 * How chapter 5 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/holdup): a raider holding up an ice tug, as somebody's camera sees it; the drone that
 * camera belongs to, asking for it once more; the same again from the left; the tug's pilot waving
 * at it; and the drone, pleased, which has somebody else for next week.
 */
function holdupPlan(): ScenePlan {
  const film: Shot[] = HOLDUP_EYES.map(({ seconds, from, at }) => ({ seconds, from: inHoldup(new THREE.Vector3(...from)), at: inHoldup(new THREE.Vector3(...at)) }));
  const [pilot, raider, drone, aim] = [inHoldup(PILOT), new THREE.Vector3(), inHoldup(DRONE), new THREE.Vector3()];
  const acts: Act[] = [{ who: 'hedda', gaze: (t) => (t < WAVES - 0.5 ? raiderAt(t, raider, aim).at.add(HOLDUP) : drone), gesture: pilotHands }];
  return { people: [{ who: 'hedda', figure: 'tugger', habit: PILOT_HABIT, at: pilot, facing: towards(pilot, drone) }], eye: film[0].from, look: Math.PI / 2, film, acts };
}

/**
 * How chapter 6 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/tanker): the badge on the tanker pilot's chest going from green to red; the red one
 * thrown to the others, the last green one out of its carton; that one going yellow too; and him
 * before Jupiter in his window, asking for somebody quick.
 */
function tankerPlan(): ScenePlan {
  const film: Shot[] = TANKER_EYES.map(({ seconds, from, at }) => ({ seconds, from: inTanker(from), at: inTanker(at) }));
  const at = (x: number, y: number, z: number) => inTanker(new THREE.Vector3(x, y, z));
  const [ahead, badge, bucket, carton, jupiter] = [at(60, 33, 8), at(16, 14, 1), at(16, 14, 17), at(9, 12, 16), at(80, 58, 58)];
  const gaze = (t: number) => (t < SEES ? ahead : t < TAKEN + 0.4 ? badge : t < DROPPED + 0.3 ? bucket : t < PICKED + 0.4 ? carton : t < PINNED + 0.4 ? badge : t < AGAIN_YELLOW + 0.4 ? ahead : t < CALLS - 0.6 ? badge : jupiter);
  const acts: Act[] = [{ who: 'tanker', gaze, hand: (t) => { const { at: wrist, share } = wristAt(t); return { at: inTanker(wrist), share }; } }];
  const pilot = inTanker(TANKER_PILOT);
  return { people: [{ who: 'tanker', at: pilot, facing: towards(pilot, ahead) }], eye: film[0].from, look: Math.PI / 2, near: 1.5, film, acts };
}

/**
 * How chapter 7 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/dinner): a miner's dinner on a long pole over Io's lava; the tin opened, black; the
 * heap it lands on, and the board of the race behind it; his last coin laid beside the Host's name;
 * and the next tin out over the lava.
 */
function dinnerPlan(): ScenePlan {
  const film: Shot[] = DINNER_EYES.map(({ seconds, from, at }) => ({ seconds, from: onShore(from), at: onShore(at) }));
  const at = (x: number, y: number, z: number) => onShore(new THREE.Vector3(x, y, z));
  const [tin, bets, sky] = [at(-14, 4, -8), onShore(betSpot(5)), at(-80, 50, -20)];
  const gaze = (t: number) => (t < ON_CRATE ? onShore(poleAt(t).tip) : t < THROWN ? tin : t < LANDS + 0.4 ? onShore(thrownAt(t)) : t < NEXT_TIN ? bets : t < NEXT_TIN + 2.4 ? onShore(poleAt(t).tip) : sky);
  const acts: Act[] = [{ who: 'osk', gaze, facing: minerFacing, hand: (t) => { const { at: wrist, share } = wristOf(t); return { at: onShore(wrist), share }; }, holds: (t) => (t < ON_CRATE || t >= NEXT_TIN ? FIST : PINCH) }];
  return { people: [{ who: 'osk', figure: 'sulfur', at: onShore(MINER), facing: minerFacing(0) }], eye: film[0].from, look: Math.PI / 2, sun: 0, sky: 0.5, near: 1.5, film, acts };
}

/**
 * How chapter 8 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/notice): an old man before his own wanted notice as its sum goes up; nobody there to
 * show it to; and his helmet, which he turns until it can see it too.
 */
function noticePlan(): ScenePlan {
  const film: Shot[] = NOTICE_EYES.map(({ seconds, from, to, at }) => ({ seconds, from: inCabin(from), to: to && inCabin(to), at: inCabin(at) }));
  const at = (x: number, y: number, z: number) => inCabin(new THREE.Vector3(x, y, z));
  const [screen, chair, door, worn] = [inCabin(SCREEN_AT), at(CHAIR.x, 22, CHAIR.z), at(30, 24, 10), at(HELMET.x, HELMET.y + 3, HELMET.z)];
  // his palm lies on it, wherever it is turned
  const crown = at(HELMET.x, HELMET.y + 6.45, HELMET.z);
  const gaze = (t: number) => (t < LOOKS - 0.6 ? screen : t < LOOKS + 0.4 ? door : t < GRIPS - 1.2 ? chair : t < FACED ? worn : t < FACED + 0.9 ? screen : t < SAYS + 3.4 ? worn : screen);
  const acts: Act[] = [{ who: 'jack', gaze, hand: (t) => { const { at: wrist, share } = noticeHand(t); return { at: inCabin(wrist), share }; }, holds: () => ({ how: 'open', points: new THREE.Vector3(-0.35, -0.1, 1), palm: new THREE.Vector3(0, -1, 0), thick: 1.1, at: crown }) }];
  return { people: [{ who: 'jack', at: inCabin(JACK_SEAT), facing: 0, seated: true }], eye: film[0].from, look: 0, indoors: true, near: 1.5, film, acts };
}

/**
 * How chapter 9 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/vacant): a driver's face going under white at the Circuit's wall; the word on it; the
 * new name beside it, still running; and the pot of white, which the painter leaves open.
 */
function vacantPlan(): ScenePlan {
  const film: Shot[] = VACANT_EYES.map(({ seconds, from, to, at, atTo }) => ({ seconds, from: atWall(from), to: to && atWall(to), at: atWall(at), atTo: atTo && atWall(atTo) }));
  const portrait = atWall(new THREE.Vector3(printX(NEW), 32, 0));
  const gaze = (t: number) => (t < LETTERS - 0.6 ? atWall(rollerAt(t)) : t < LETTERED + 0.5 ? atWall(brushAt(t)) : t < TAKES - 0.9 ? portrait : t < OVER ? atWall(POT) : t < DOUBTS + 0.3 ? portrait : t < ASIDE ? atWall(lidAt(t)) : portrait);
  const acts: Act[] = [{ who: 'hedda', gaze, facing: painterFacing, hand: (t) => ({ at: atWall(painterHand(t)), share: 1 }), holds: (t) => (t < LETTERS - 0.6 ? FIST : PINCH) }];
  return { people: [{ who: 'hedda', figure: 'painter', at: atWall(PAINTER), facing: painterFacing(0) }], eye: film[0].from, look: 0, indoors: true, near: 1.5, film, acts };
}

/**
 * How chapter 10 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/rehearsal): a hired bandit dying for the director, slowly, as everything falls here;
 * the other one, dead already, looking at his watch; what the director thinks of it; and the call
 * sheet, which has the Host on it.
 */
function rehearsalPlan(): ScenePlan {
  const film: Shot[] = REHEARSAL_EYES.map(({ seconds, from, at }) => ({ seconds, from: inLounge(from), at: inLounge(at) }));
  const at = (x: number, y: number, z: number) => inLounge(new THREE.Vector3(x, y, z));
  const [heaven, director, fellow] = [at(-14, 80, 20), at(DIRECTOR.x, 32, DIRECTOR.z), at(-13, 6, -34)];
  // a hand on his heart, the other reaching for whoever comes to fetch him, until it drops
  const heart: Hold = { at: [0.02, 0.36, 0.17], fingers: [-0.9, 0.35, 0.1], elbow: [1, -0.4, -0.1], palm: [0, 0, -1], grip: 0.25, talking: 1 };
  const reaching: Hold = { at: [0.22, 0.6, 0.42], fingers: [0, 0.7, 0.7], elbow: [1, -0.6, 0], palm: [-0.6, 0.5, 0.3], grip: 0.15, talking: 1 };
  const dropped: Hold = { at: [0.5, 0.2, -0.04], fingers: [0.9, -0.3, 0], elbow: [0.3, -0.5, -0.6], palm: [0, 0, 1], grip: 0.4, talking: 1 };
  const acts: Act[] = [
    // up to heaven; done, he looks whether it was good
    { who: 'bandit', gaze: (t) => (t < LANDED + 0.6 ? heaven : director), gesture: (t) => ({ R: heart, L: t < SINKING - 1.4 || t > LANDED - 0.7 ? dropped : reaching }), body: (t) => { const { at: heels, turn } = fallen(t); return { at: inLounge(heels), turn }; } },
    { who: 'crisp', gaze: () => fellow },
  ];
  const [bandit, crisp] = [inLounge(BANDIT), inLounge(DIRECTOR)];
  return {
    people: [{ who: 'bandit', at: bandit, facing: 0, habit: { R: heart, L: dropped } }, { who: 'crisp', at: crisp, facing: towards(crisp, bandit) }],
    extras: [{ figure: 'corpse', at: inLounge(DEAD), facing: 0 }], eye: film[0].from, look: Math.PI / 2, sun: 0, sky: 0.35, near: 1.5, film, acts,
  };
}

/**
 * How chapter 11 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/onepage): the grey ship from inside, and whose it is; the Host's file, the thinnest
 * of all; its one page, its empty back; and what the Commissioner stamps on it.
 */
function onepagePlan(): ScenePlan {
  // her fingertips on the desk, the wrist a little up, while her hand has nothing to do
  const LAID: Holding = { how: 'open', points: new THREE.Vector3(-1, -0.38, 0.15), palm: new THREE.Vector3(-0.35, -1, 0) };
  const film: Shot[] = REGISTRY_EYES.map(({ seconds, from, at }) => ({ seconds, from: inRegistry(from), at: inRegistry(at) }));
  const [ridge, paper, back] = [inRegistry(new THREE.Vector3(-400, -40, 0)), inRegistry(new THREE.Vector3(-31.5, 20.5, 0)), inRegistry(STAMPED_AT)];
  const gaze = (t: number) => (t < TAKES_COVER - 1.2 ? ridge : t < TURNS_PAGE + 0.6 ? paper : t < TAKES_STAMP - 1 ? back : t < COMES_DOWN + 0.6 ? inRegistry(stampAt(t)) : t < PUTS_BACK + 0.4 ? back : ridge);
  const pinches = (t: number): Holding => {
    const at = clerkPinches(t);
    return at ? { how: 'sheet', thick: 0.05, points: new THREE.Vector3(-1, -0.15, 0), palm: clerkPalm(t), at: inRegistry(at) } : LAID;
  };
  const acts: Act[] = [{ who: 'quill', gaze, hand: (t) => ({ at: inRegistry(clerkHand(t)), share: 1 }), holds: (t) => (t < TAKES_STAMP - 0.9 ? pinches(t) : t < PUTS_BACK + 0.2 ? { how: 'fist', points: new THREE.Vector3(-1, -0.25, 0.2), palm: new THREE.Vector3(0, 0, 1), thick: 0.6, at: inRegistry(stampAt(t).setY(stampAt(t).y + 2.6)) } : LAID) }];
  return { people: [{ who: 'quill', at: inRegistry(CLERK), facing: CLERK_FACES }], eye: film[0].from, look: Math.PI / 2, sky: 0.5, near: 1.5, film, acts };
}

/** The left hand of somebody who sits, on their own thigh. */
const ON_THIGH: Habit = { L: { at: [0.13, 0.12, 0.3], fingers: [-0.1, -0.15, 1], elbow: [0.9, 0, -0.5], palm: [0, -1, -0.15], grip: 0.16, talking: 1 } };

/**
 * How chapter 12 begins (docs/campaign/STORY.md, "How a chapter begins"; the set and what happens
 * when: world/soldout): a full stand, roaring; one of them eating; from behind, what the others
 * are; and the last one, with the Host's number on its sign, turned to the track.
 */
function soldoutPlan(): ScenePlan {
  const film: Shot[] = STAND_EYES.map(({ seconds, from, at }) => ({ seconds, from: inStand(from), at: inStand(at) }));
  const [track, lunch, sign] = [new THREE.Vector3(-400, 10, 0), new THREE.Vector3(-30, 20, -2), LAST.clone().setY(24)].map(inStand);
  const gaze = (t: number) => (t < BITES + 1.2 ? track : t < BITES + 3 ? lunch : t < LOOKS_RIGHT ? track : t < AT_TRACK + 1.6 ? sign : track);
  const acts: Act[] = [{ who: 'osk', gaze, hand: (t) => ({ at: inStand(usherHand(t)), share: 1 }), holds: (t) => (t < LAYS + 0.4 ? LUNCH_GRIP : PINCH), mouth: usherMouth }];
  return { people: [{ who: 'osk', figure: 'usher', habit: ON_THIGH, at: inStand(USHER), facing: -Math.PI / 2, seated: true }], eye: film[0].from, look: Math.PI / 2, sun: 0.25, sky: 0.4, near: 1.5, film, acts, roars: ROAR };
}

/**
 * How chapter 13 begins (docs/campaign/STORY.md, "How a chapter begins"; what happens when:
 * world/otherboot): the door in the cliff and two on its sill; what they wait for, gone by; how far
 * down it goes; the foot it belongs to; the rack; and the two again, before the next one falls.
 */
function otherbootPlan(): ScenePlan {
  const film: Shot[] = SILL_EYES.map(({ seconds, from, at }) => ({ seconds, from: onSill(from), at: onSill(at) }));
  const hand = (reach: (t: number) => { at: THREE.Vector3; share: number }) => (t: number) => {
    const { at, share } = reach(t);
    return { at: onSill(at), share };
  };
  const acts: Act[] = [
    { who: 'osk', gaze: (t) => onSill(sillGaze(t, true)), facing: doormanFacing, hand: hand(doormanHand), holds: () => FIST },
    { who: 'spare', gaze: (t) => onSill(sillGaze(t, false)), hand: hand(newcomerHand), holds: () => FIST },
  ];
  return {
    people: [
      { who: 'osk', figure: 'doorman', at: onSill(DOORMAN), facing: 0 },
      { who: 'spare', figure: 'newcomer', at: onSill(NEWCOMER), facing: 0, seated: true },
    ],
    eye: film[0].from, look: 0, near: 1.5, film, acts,
  };
}

/** A set's cameras, given in the set's own frame, as the film's shots in the world. */
const shots = (eyes: readonly Shot[], into: (at: THREE.Vector3) => THREE.Vector3): Shot[] =>
  eyes.map(({ seconds, from, to, at, atTo }) => ({ seconds, from: into(from), at: into(at), ...(to && { to: into(to) }), ...(atTo && { atTo: into(atTo) }) }));

/** The admiral's left hand while he reads the roll: flat on the lectern. */
const LECTERN_HAND: Habit = { L: { at: [0.2, 0.09, 0.24], fingers: [-0.15, -0.3, 0.95], elbow: [0.8, 0, -0.5], palm: [0, -0.95, -0.3], grip: 0.08, talking: 1 } };

/**
 * How chapter 14 begins (docs/campaign/STORY.md, "How a chapter begins"; what happens when:
 * world/rollcall): one old man before a hall of chairs; the names he calls, and who is on the
 * cards; the book he ticks them off in; and the last name, that answers.
 */
function rollcallPlan(): ScenePlan {
  const film: Shot[] = shots(ROLL_EYES, inRollcall);
  const acts: Act[] = [{ who: 'vey', gaze: (t) => inRollcall(admiralGaze(t)), hand: (t) => ({ at: inRollcall(admiralHand(t)), share: 1 }), holds: (t) => ({ how: 'pinch', thick: 0.3, at: inRollcall(admiralHolds(t)) }) }];
  return { people: [{ who: 'vey', habit: LECTERN_HAND, at: inRollcall(ADMIRAL), facing: ADMIRAL_FACES }], eye: film[0].from, look: -Math.PI / 2, indoors: true, near: 1.5, film, acts };
}

/** The clerk's left hand: flat on whatever she stands before, the counter or the cabinet behind it. */
const CLERK_HAND: Habit = { L: { at: [0.17, 0.1, 0.33], fingers: [-0.25, -0.2, 0.95], elbow: [0.8, 0, -0.5], palm: [0, -1, -0.15], grip: 0.06, talking: 1 } };

/**
 * How chapter 15 begins (docs/campaign/STORY.md, "How a chapter begins"; what happens when:
 * world/lastpost): the counter; a letter stamped for the Ninth; the sack without a bottom, and the
 * heap; the pigeonhole nothing has ever come into; and she small beside it all, stamping the next.
 */
function lastpostPlan(): ScenePlan {
  const film: Shot[] = shots(POST_EYES, inPost);
  const acts: Act[] = [{ who: 'hedda', gaze: (t) => inPost(postGaze(t)), facing: postFacing, hand: (t) => ({ at: inPost(postHand(t)), share: 1 }), holds: (t) => (t < DROPS + 0.5 || t >= POST_TAKES_STAMP ? { how: 'pinch', thick: 0.1, at: inPost(postHolds(t)) } : PINCH) }];
  return { people: [{ who: 'hedda', figure: 'clerk', habit: CLERK_HAND, at: inPost(POST_CLERK), facing: 0 }], eye: film[0].from, look: 0, indoors: true, near: 1.5, film, acts };
}

/**
 * How chapter 16 begins (docs/campaign/STORY.md, "How a chapter begins"; what happens when:
 * world/shift): one man twice; the cup; the young one's question; the gauge; the bed, and the ring
 * over it; and the young one where the old one stood.
 */
function shiftPlan(): ScenePlan {
  const film = shots(SHIFT_EYES, inDepot);
  const hand = (reach: (t: number) => { at: THREE.Vector3; share: number }) => (t: number) => ({ ...reach(t), at: inDepot(reach(t).at) });
  const acts: Act[] = [
    { who: 'keeper', gaze: (t) => inDepot(keeperGaze(t)), hand: hand(keeperHand), holds: (t) => (hasCup('keeper', t) ? cupGrip(Math.PI / 2) : keyGrip(Math.PI / 2)), body: (t) => { const { at, turn } = keeperLies(t); return { at: inDepot(at), turn }; } },
    { who: 'relief', gaze: (t) => inDepot(reliefGaze(t)), hand: hand(reliefHand), holds: (t) => (hasCup('relief', t) ? cupGrip(reliefStands(t).yaw) : keyGrip(reliefStands(t).yaw)), mouth: reliefMouth, body: (t) => { const { at, yaw } = reliefStands(t); return { at: inDepot(at), turn: setFromEuler(new THREE.Quaternion(), 0, yaw, 0) }; } },
  ];
  return {
    people: [{ who: 'keeper', at: inDepot(KEEPER_AT), facing: Math.PI / 2 }, { who: 'relief', at: inDepot(RELIEF_AT), facing: -Math.PI / 2 }],
    eye: film[0].from, look: 0, indoors: true, near: 1.5, film, acts,
  };
}

/**
 * How chapter 17 begins (docs/campaign/STORY.md, "How a chapter begins"; what happens when:
 * world/seaview): two old people before a black window; the rented sun on their faces; what she
 * writes home; and the two from behind, among the empty chairs, until the coin is used up.
 */
function seaviewPlan(): ScenePlan {
  const film = shots(SEAVIEW_EYES, inSeaview);
  const act = (who: 'walt' | 'ada', gaze: (t: number) => THREE.Vector3, hand: (t: number) => { at: THREE.Vector3; share: number }, holds: (t: number) => THREE.Vector3): Act => ({ who, holds: (t) => ({ how: 'pinch', thick: 0.15, at: inSeaview(holds(t)) }), gaze: (t) => inSeaview(gaze(t)), hand: (t) => ({ ...hand(t), at: inSeaview(hand(t).at) }) });
  return {
    people: [{ who: 'walt', habit: ON_THIGH, at: inSeaview(WALT_SEAT), facing: Math.PI, seated: true }, { who: 'ada', habit: ON_THIGH, at: inSeaview(ADA_SEAT), facing: Math.PI, seated: true }],
    eye: film[0].from, look: 0, indoors: true, near: 1.5, film, acts: [act('walt', waltGaze, waltHand, waltHolds), act('ada', adaGaze, adaHand, adaHolds)],
  };
}

/** How chapter 18 begins (docs/campaign/STORY.md, "How a chapter begins"; what happens when: world/ninth): Patience over the disk, Hedda at the window of her bridge. */
function ninthPlan(): ScenePlan {
  const acts: Act[] = [{ who: 'hedda', gaze: (t) => onBridge(120, 22, -30 + 5 * (t - ON_BRIDGE)) }];
  return { people: [{ who: 'hedda', at: HEDDA_AT, facing: -Math.PI / 2 }], eye: NINTH_EYES[0].from, look: 0, near: 1.5, empty: true, film: [...NINTH_EYES], acts };
}

/** The waiter's left hand: behind his back, as he was taught. */
const BEHIND_HIM: Habit = { L: { at: [0.02, 0.06, -0.17], fingers: [-0.95, 0, -0.1], elbow: [1, -0.1, -0.5], palm: [0, 0, -1], grip: 0.4, talking: 1 } };
/**
 * How chapter 19 begins (docs/campaign/STORY.md, "How a chapter begins"; what happens when:
 * world/cover): the empty hall; a rule on the cloth; a card worn by other evenings; the ninth cover.
 */
function coverPlan(): ScenePlan {
  const film = shots(COVER_EYES, inCover);
  const acts: Act[] = [{ who: 'osk', gaze: (t) => inCover(stewardGaze(t)), hand: (t) => ({ at: inCover(stewardHand(t).at), share: 1 }), holds: (t) => ({ how: 'pinch', thick: 0.05, at: inCover(stewardHolds(t)), ...stewardGrip(t) }), body: (t) => ({ at: inCover(stewardStands(t).at), turn: stewardStands(t).turn }) }];
  return { people: [{ who: 'osk', figure: 'steward', habit: BEHIND_HIM, at: inCover(STEWARD), facing: Math.PI }], eye: film[0].from, look: 0, sun: DOME_SUN, sky: DOME_SKY, near: 1.5, film, acts };
}

const PLANS: Record<SceneName, () => ScenePlan> = { office: officePlan, galley: galleyPlan, evening: () => eveningPlan(), visit: visitPlan, sponsor: sponsorPlan, file: filePlan, ballroom: ballroomPlan, gullet: gulletPlan, couch: couchPlan, cellar: cellarPlan, hearth: hearthPlan, wren: wrenPlan, table: tablePlan, alone: alonePlan, double: doublePlan, hands: handsPlan, oil: () => eveningPlan('mug'), party: partyPlan, printpoint: printPlan, weld: weldPlan, claim: claimPlan, stall: stallPlan, printroom: printroomPlan, holdup: holdupPlan, tanker: tankerPlan, dinner: dinnerPlan, notice: noticePlan, vacant: vacantPlan, rehearsal: rehearsalPlan, onepage: onepagePlan, soldout: soldoutPlan, otherboot: otherbootPlan, rollcall: rollcallPlan, lastpost: lastpostPlan, shift: shiftPlan, seaview: seaviewPlan, ninth: ninthPlan, cover: coverPlan, bunk: bunkPlan };
/** The sets: the galley's four scenes where Patience lies at the time (its rota says so, its porthole shows the place). */
const SETS: Record<SceneName, () => THREE.Object3D> = { office, galley: () => galley('rheasilvia'), evening: () => galley('rheasilvia', true), sponsor: () => galley('ganymede'), visit: () => galley('iapetus'), file: () => galley('pluto'), ballroom: hall, gullet, couch: couches, cellar, hearth, wren: wrenCabin, table: () => (serve(false), restaurant()), alone: () => galley('iapetus'), double: gullet, hands: warmHands, oil: () => galley('ganymede'), party, printpoint, weld: weldbay, claim: claimHut, stall, printroom, holdup, tanker, dinner, notice, vacant, rehearsal, onepage, soldout, otherboot, rollcall, lastpost, shift, seaview, ninth, cover: coverHall, bunk };

/** A scene's plan. */
export const planOf = (name: SceneName) => PLANS[name]();

/** How near the eyes see in a room that says nothing else (units, 10 cm): a wall at the clone's shoulder is seen whole, never cut open by the picture's edge. */
const ROOM_NEAR = 2;
/** A scene's stage, built anew around its set (the set and the figures are kept between scenes). */
export function stageOf(name: SceneName): Stage {
  const { people, eye, look, indoors, sun, sky, extras, near, turns, film, acts, roars, empty } = planOf(name);
  const stage = new Stage(SETS[name](), people, eye, look, indoors, sun, extras, sky, near ?? ROOM_NEAR);
  if (turns) stage.yawLimit = turns;
  if (film) stage.film = new Film(film);
  if (acts) stage.acts = acts;
  stage.roar = roars ?? null;
  stage.empty = !!empty;
  return stage;
}
