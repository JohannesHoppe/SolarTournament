import * as THREE from 'three';
import { atan2 } from '../detmath';
import { DOOR, EYE, inOffice, office, SPOTS } from '../world/office';
import { galley, GALLEY_DOOR, GALLEY_EYE, GALLEY_SPOTS, inGalley } from '../world/galley';
import { hall, HALL_EYE, HALL_EYE_AT, HALL_SPOTS, inHall } from '../world/hall';
import { gullet, GULLET_EYE, GULLET_EYE_AT, GULLET_SPOTS, inGullet } from '../world/gullet';
import { type Placement, Stage } from '../view/stage';
import type { Mood } from '../music/radio';

/**
 * The scenes in person (docs/campaign/STORY.md, "Holograms in flight, people in person"): for the
 * moments that count, the clone climbs out of the cockpit and stands among the people in the
 * flesh, seeing through its own eyes, and what it feels there reaches the Host. A mission steps
 * into one (see campaign/missions, `climbOut`) and its lines are then said in the room, not over
 * the comm.
 */
export type SceneName = 'office' | 'galley' | 'visit' | 'sponsor' | 'file' | 'ballroom' | 'gullet';

/** The music of a scene in person: Rask's office is quiet but for his voice; Pim's galley is the crew's good hour, and Crisp brings his own; Quill's visit to it and Spare's are quiet; the Ballroom has its ball; the Gullet's box plays the place's night (Occator's calm, the chords of a city at night). */
export const SCENE_MUSIC: Record<SceneName, Mood | null> = { office: null, galley: 'bright', visit: null, sponsor: 'bright', file: null, ballroom: 'bright', gullet: 'calm' };

/** Who stands where in a scene, where the clone's eyes are and which way they first look (rad about y, 0 towards -z, as a camera looks). */
export interface ScenePlan {
  people: Placement[];
  eye: THREE.Vector3;
  look: number;
  /** The set is a room shut in rock: neither the sun's light nor the sky's reaches in, only its own lamps'. */
  indoors?: boolean;
  /** The share of the sun's direct light that reaches the set through its glass (1 unless it says otherwise). */
  sun?: number;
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
  };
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
  };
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
  };
}

const PLANS: Record<SceneName, () => ScenePlan> = { office: officePlan, galley: galleyPlan, visit: visitPlan, sponsor: sponsorPlan, file: filePlan, ballroom: ballroomPlan, gullet: gulletPlan };
/** The sets: the galley's four scenes where Patience lies at the time (its rota says so, its porthole shows the place). */
const SETS: Record<SceneName, () => THREE.Object3D> = { office, galley: () => galley('rheasilvia'), sponsor: () => galley('ganymede'), visit: () => galley('iapetus'), file: () => galley('pluto'), ballroom: hall, gullet };

/** A scene's plan. */
export const planOf = (name: SceneName) => PLANS[name]();

/** A scene's stage, built anew around its set (the set and the figures are kept between scenes). */
export function stageOf(name: SceneName): Stage {
  const { people, eye, look, indoors, sun } = planOf(name);
  return new Stage(SETS[name](), people, eye, look, indoors, sun);
}
