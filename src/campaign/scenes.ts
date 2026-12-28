import * as THREE from 'three';
import { atan2, cos, hypot, sin } from '../detmath';
import { DOOR, EYE, inOffice, office, SPOTS } from '../world/office';
import { galley, GALLEY_DOOR, GALLEY_EYE, GALLEY_SPOTS, inGalley } from '../world/galley';
import { FLAG_BACK, FLAG_SIDE, CARPET_TOP, hall, HALL_EYE, HALL_EYE_AT, HALL_SPOTS, inHall, QUARTET } from '../world/hall';
import { gullet, GULLET_EYE, GULLET_EYE_AT, GULLET_SPOTS, GULLET_STOOL, GULLET_TABLE_SEAT, inGullet } from '../world/gullet';
import { COUCH_EYE, COUCH_HEAD, COUCH_NEAR, COUCH_SPOTS, couches, inCouches, OWN_BODY, SLEEPERS } from '../world/couches';
import { cellar, CELLAR_BODY, CELLAR_EYE, CELLAR_HEAD, CELLAR_NEAR, CELLAR_SLEEPERS, CELLAR_SPOTS, inCellar } from '../world/cellar';
import { type Extra, type Placement, Stage } from '../view/stage';
import type { Mood } from '../music/radio';

/**
 * The scenes in person (docs/campaign/STORY.md, "Holograms in flight, people in person"): for the
 * moments that count, the clone climbs out of the cockpit and stands among the people in the
 * flesh, seeing through its own eyes, and what it feels there reaches the Host. A mission steps
 * into one (see campaign/missions, `climbOut`) and its lines are then said in the room, not over
 * the comm.
 */
export type SceneName = 'office' | 'galley' | 'evening' | 'visit' | 'sponsor' | 'file' | 'ballroom' | 'gullet' | 'couch' | 'cellar';

/** The music of a scene in person: none, the room is heard itself (its loop, see sound/places); only Crisp brings music along. */
export const SCENE_MUSIC: Record<SceneName, Mood | null> = { office: null, galley: null, evening: null, visit: null, sponsor: 'bright', file: null, ballroom: null, gullet: null, couch: null, cellar: null };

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
}

/** The turn about y (rad) that turns a figure (facing +z) from `from` towards `to`. */
const towards = (from: THREE.Vector3, to: THREE.Vector3) => atan2(to.x - from.x, to.z - from.z);

/** Rask's office in the cab on the tower: Rask behind his desk, Hedda Kroll beside it, the clone a few steps before it looking at them, the yard beyond the glass. */
function officePlan(): ScenePlan {
  const eye = inOffice(DOOR).setY(inOffice(DOOR).y + EYE);
  const desk = inOffice(SPOTS.desk);
  const window = inOffice(SPOTS.window);
  return {
    people: [
      { who: 'rask', at: desk, facing: towards(desk, eye) },
      { who: 'hedda', at: window, facing: towards(window, eye) },
    ],
    eye,
    // a camera looks along -z at no turn: towards the desk
    look: atan2(-(desk.x - eye.x), -(desk.z - eye.z)),
  };
}

/** Patience's galley: Hedda at the head of the table, Pim at the counter, the clone by the door looking down the table to the porthole. */
function galleyPlan(): ScenePlan {
  const eye = inGalley(GALLEY_DOOR).setY(inGalley(GALLEY_DOOR).y + GALLEY_EYE);
  const head = inGalley(GALLEY_SPOTS.head);
  const counter = inGalley(GALLEY_SPOTS.counter);
  return {
    people: [
      { who: 'hedda', at: head, facing: towards(head, eye) },
      { who: 'pim', at: counter, facing: towards(counter, eye) },
    ],
    eye,
    look: atan2(-(head.x - eye.x), -(head.z - eye.z)),
    sky: GALLEY_SKY,
  };
}

/** Where the clone stands for Hedda's evening (units, in the galley's frame): a step and a half from her by the head of the table, clear of the bench. */
const EVENING_AT = new THREE.Vector3(-50, 0, -28);

/** Hedda's evening (see campaign/talks): she alone at the head of her table, the clone close by, the rest of the galley empty. */
function eveningPlan(): ScenePlan {
  const eye = inGalley(EVENING_AT).setY(inGalley(EVENING_AT).y + GALLEY_EYE);
  const head = inGalley(GALLEY_SPOTS.head);
  return { people: [{ who: 'hedda', at: head, facing: towards(head, eye) }], eye, look: atan2(-(head.x - eye.x), -(head.z - eye.z)), sky: GALLEY_SKY };
}

/** Commissioner Quill's visit to Patience's galley: Hedda at the head of the table, Quill at the counter where Pim stands. */
function visitPlan(): ScenePlan {
  const plan = galleyPlan();
  plan.people[1] = { ...plan.people[1], who: 'quill' };
  return plan;
}

/** Bellamy Crisp's visit to Patience's galley, with the deal, at the counter where Pim stands. */
function sponsorPlan(): ScenePlan {
  const plan = galleyPlan();
  plan.people[1] = { ...plan.people[1], who: 'crisp' };
  return plan;
}

/** Spare's visit to Patience's galley, unarmed, at the counter where Pim stands. */
function filePlan(): ScenePlan {
  const plan = galleyPlan();
  plan.people[1] = { ...plan.people[1], who: 'spare' };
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
/** What the guests wear, the elite's colors (sRGB): black, midnight, claret, emerald, charcoal, ivory, gold, plum, royal blue, crimson, bronze. */
const GALA_TINTS = [0x15151c, 0x1c2848, 0x6a1424, 0x145a40, 0x38383f, 0xf0e6cc, 0xd8b35a, 0x4a1e66, 0x1d44a0, 0xa01428, 0x7a5424];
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
 * dais's middle, 10 and 11.5 m, the lowest step 8 m out), loosely and with gaps: AUDIENCE places a
 * rank, from AUDIENCE_OPEN (rad) on either side of the carpet round the dais's back, none where the
 * quartet plays.
 */
const AUDIENCE_RANKS = [198, 230] as const;
const AUDIENCE = 22;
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
 * among the tables, turned to each other, flutes in hand, in the elite's colors, and in ranks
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
  const audience = AUDIENCE_RANKS.flatMap((rank, r) => Array.from({ length: AUDIENCE }, (_, k): Extra | null => {
    // each a little out of the even spacing and out of line, every fifth place empty
    const loose = ((k * 7 + r * 3) % 5) - 2;
    const angle = AUDIENCE_OPEN + ((k + 0.5 * r + loose * 0.1) / AUDIENCE) * 2 * (Math.PI - AUDIENCE_OPEN);
    const out = rank + loose * 3;
    const x = sin(angle) * out;
    const z = cos(angle) * out;
    if ((k + 2 * r) % 5 === 4 || QUARTET.some(({ at: chair }) => hypot(chair.x - x, chair.z - z) < 40)) return null;
    // nor in a flag's pole behind the dais
    if (hypot(Math.abs(x) - FLAG_SIDE, z - FLAG_BACK) < 30) return null;
    const p = at(x, 0, z);
    return { figure: GUESTS[(k * 3 + r * 2) % GUESTS.length], at: p, facing: facingDais(p) + loose * 0.06, size: 0.97 + ((k + r) % 4) * 0.02, tint: GALA_TINTS[worn++ % GALA_TINTS.length] };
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

/**
 * The Gullet's night (see Extra): a miner on a stool at the counter, a regular leaning on it
 * with her glass, a hauler at a table, one slumped over another table, asleep, and one lying on
 * the floor by the wall where he went down; silent, minding their drinks.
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

const PLANS: Record<SceneName, () => ScenePlan> = { office: officePlan, galley: galleyPlan, evening: eveningPlan, visit: visitPlan, sponsor: sponsorPlan, file: filePlan, ballroom: ballroomPlan, gullet: gulletPlan, couch: couchPlan, cellar: cellarPlan };
/** The sets: the galley's four scenes where Patience lies at the time (its rota says so, its porthole shows the place). */
const SETS: Record<SceneName, () => THREE.Object3D> = { office, galley: () => galley('rheasilvia'), evening: () => galley('rheasilvia', true), sponsor: () => galley('ganymede'), visit: () => galley('iapetus'), file: () => galley('pluto'), ballroom: hall, gullet, couch: couches, cellar };

/** A scene's plan. */
export const planOf = (name: SceneName) => PLANS[name]();

/** A scene's stage, built anew around its set (the set and the figures are kept between scenes). */
export function stageOf(name: SceneName): Stage {
  const { people, eye, look, indoors, sun, sky, extras, near, turns } = planOf(name);
  const stage = new Stage(SETS[name](), people, eye, look, indoors, sun, extras, sky, near);
  if (turns) stage.yawLimit = turns;
  return stage;
}
