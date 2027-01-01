import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cos, hypot, sin } from '../detmath';
import { planOf, type SceneName } from './scenes';
import { MISSIONS, OPENINGS } from './missions';
import { FlightSchool } from '../game/school';
import { CAB, ROOM } from '../world/office';
import { GALLEY } from '../world/galley';
import { GULLET } from '../world/gullet';
import { HEARTH } from '../world/hearth';
import { COUCHES } from '../world/couches';
import { CAB_RADIUS } from '../world/yard';
import { DOME_RADIUS } from '../world/moon';
import { TURNS } from '../world/claimhut';
import { SEAM, TURNED, WELD_SPOTS, inWeldbay } from '../world/weldbay';

/**
 * A scene's plan: the clone and everyone inside its room, the people close enough to talk (2 to
 * 6 m, 40 to 120 units) and facing the clone, the clone's first look on `first`.
 */
function expectPlan(scene: SceneName, inside: (point: THREE.Vector3) => boolean, first: string, nearest = 40) {
  const { people, eye, look } = planOf(scene);
  expect(inside(eye)).toBe(true);
  for (const { who, at, facing } of people) {
    expect(inside(at), who).toBe(true);
    const apart = hypot(at.x - eye.x, at.z - eye.z);
    expect(apart, who).toBeGreaterThan(nearest);
    expect(apart, who).toBeLessThan(120);
    // a figure faces +z; turned by `facing` it looks at the clone
    const face = new THREE.Vector3(sin(facing), 0, cos(facing));
    const toEye = new THREE.Vector3(eye.x - at.x, 0, eye.z - at.z).normalize();
    expect(face.dot(toEye), who).toBeGreaterThan(0.99);
  }
  // the camera's first look (along -z, turned by `look`) goes to `first`
  const view = new THREE.Vector3(-sin(look), 0, -cos(look));
  const person = people.find((p) => p.who === first)!;
  expect(view.dot(new THREE.Vector3(person.at.x - eye.x, 0, person.at.z - eye.z).normalize())).toBeGreaterThan(0.99);
}

describe('the scenes in person', () => {
  it("Rask's office: everyone inside its room, the room inside the cab, the people a few meters off and facing the clone, the clone looking at Rask", () => {
    expectPlan('office', (point) => point.x - CAB.x > ROOM.front && point.x - CAB.x < ROOM.back && Math.abs(point.z - CAB.z) < ROOM.side, 'rask');
    // the room's corners inside the cab's glass
    expect(hypot(ROOM.front, ROOM.side)).toBeLessThan(CAB_RADIUS - 6);
  });

  it('Patience’s galley: everyone inside the room, the people a few meters off and facing the clone, the clone looking at Hedda', () => {
    // the room: 9 m long, 6 m wide round its middle
    expectPlan('galley', (point) => Math.abs(point.x - GALLEY.x) < 90 && Math.abs(point.z - GALLEY.z) < 60, 'hedda');
  });

  it('Hedda’s evening: she alone in her galley, the clone closer than on any other visit, facing each other', () => {
    // a meter and a quarter at least: close, her whole face still in the picture
    expectPlan('evening', (point) => Math.abs(point.x - GALLEY.x) < 90 && Math.abs(point.z - GALLEY.z) < 60, 'hedda', 25);
    const { people, eye } = planOf('evening');
    expect(people.map((person) => person.who)).toEqual(['hedda']);
    const apart = (scene: SceneName) => hypot(planOf(scene).people[0].at.x - planOf(scene).eye.x, planOf(scene).people[0].at.z - planOf(scene).eye.z);
    expect(eye.y).toBe(planOf('galley').eye.y);
    expect(apart('evening')).toBeLessThan(apart('galley') / 2);
  });

  it('Bellamy Crisp’s visit: in Patience’s galley, Crisp at the counter, the clone looking at Hedda', () => {
    expectPlan('sponsor', (point) => Math.abs(point.x - GALLEY.x) < 90 && Math.abs(point.z - GALLEY.z) < 60, 'hedda');
    expect(planOf('sponsor').people.map((person) => person.who)).toEqual(['hedda', 'crisp']);
  });

  it('Commissioner Quill’s and Spare’s visits: in Patience’s galley, each at the counter where Pim stands, the clone looking at Hedda', () => {
    for (const [scene, guest] of [['visit', 'quill'], ['file', 'spare']] as const) {
      expectPlan(scene, (point) => Math.abs(point.x - GALLEY.x) < 90 && Math.abs(point.z - GALLEY.z) < 60, 'hedda');
      expect(planOf(scene).people.map((person) => person.who)).toEqual(['hedda', guest]);
      expect(planOf(scene).people[1].at.distanceTo(planOf('galley').people[1].at)).toBeLessThan(2);
      // Spare leans on it as Pim does, the Commissioner leans on nothing
      expect(!!planOf(scene).people[1].leans).toBe(guest === 'spare');
    }
  });

  it('the Gullet: everyone inside the cave, Kesh behind her counter facing the clone, the clone looking at her; shut in the rock', () => {
    // the room: 14 m long, 9 m wide round its middle
    expectPlan('gullet', (point) => Math.abs(point.x - GULLET.x) < 140 && Math.abs(point.z - GULLET.z) < 90, 'kesh');
    expect(planOf('gullet').indoors).toBe(true);
    expect(planOf('galley').indoors).toBeFalsy();
  });

  it('Yelka’s room: a small one, she between her stove and her table facing the clone at the door; hewn into the rock', () => {
    // 4.4 by 3.6 m round its middle
    expectPlan('hearth', (point) => Math.abs(point.x - HEARTH.x) < 44 && Math.abs(point.z - HEARTH.z) < 36, 'yelka');
    expect(planOf('hearth').indoors).toBe(true);
  });

  it('the Ballroom: everyone under the dome, the President and Quill a few meters off and facing the clone, the clone looking up at the President', () => {
    expectPlan('ballroom', (point) => hypot(point.x, point.z) < DOME_RADIUS, 'president');
    // the President stands on his dais, above the clone's floor
    const { people, eye } = planOf('ballroom');
    expect(people[0].at.y).toBeGreaterThan(eye.y - 34);
    // the rotunda's walls and ceiling let none of the sun's direct light onto its floor; every other set takes the sun as it is
    expect(planOf('ballroom').sun).toBe(0);
    for (const scene of ['office', 'galley', 'gullet'] as const) expect(planOf(scene).sun).toBeUndefined();
  });

  it('the Host deck: through the Host’s own eyes on couch 14, Pim in the aisle a few meters off and facing it, out of its first look; shut, no window', () => {
    const { people, eye, look, indoors, extras } = planOf('couch');
    const inside = (point: THREE.Vector3) => Math.abs(point.x - COUCHES.x) < 160 && Math.abs(point.z - COUCHES.z) < 80;
    expect(inside(eye)).toBe(true);
    expect(indoors).toBe(true);
    const [pim] = people;
    expect(pim.who).toBe('pim');
    expect(inside(pim.at)).toBe(true);
    const apart = hypot(pim.at.x - eye.x, pim.at.z - eye.z);
    expect(apart).toBeGreaterThan(40);
    expect(apart).toBeLessThan(120);
    expect(new THREE.Vector3(sin(pim.facing), 0, cos(pim.facing)).dot(new THREE.Vector3(eye.x - pim.at.x, 0, eye.z - pim.at.z).normalize())).toBeGreaterThan(0.99);
    // the first look runs down the couch and across the aisle; Pim stands more than 40° off it
    const view = new THREE.Vector3(-sin(look), 0, -cos(look));
    expect(view.dot(new THREE.Vector3(pim.at.x - eye.x, 0, pim.at.z - eye.z).normalize())).toBeLessThan(cos(0.7));
    // a Host asleep in every couch but the Host's own, on its back, in the figures of the sleeping Hosts; in that one its own body, down which it looks
    expect(extras!.length).toBe(10);
    expect(new Set(extras!.map(({ figure }) => figure))).toEqual(new Set(['host', 'hostess', 'own']));
    const own = extras!.find(({ figure }) => figure === 'own')!;
    expect(view.dot(own.at.clone().sub(eye).setY(0).normalize())).toBeGreaterThan(0.99);
  });

  it('Rask’s cellar: through the Host’s own eyes on couch 14, Rask within an arm’s length or two and Pim at its foot, both in its first look and facing it; shut, a Host asleep on every bunk but two', () => {
    const { people, eye, look, near, indoors, extras } = planOf('cellar');
    expect(indoors).toBe(true);
    expect(near).toBeLessThan(5);
    const view = new THREE.Vector3(-sin(look), 0, -cos(look));
    const off = people.map(({ at, facing }) => {
      const way = new THREE.Vector3(at.x - eye.x, 0, at.z - eye.z);
      expect(new THREE.Vector3(sin(facing), 0, cos(facing)).dot(way.clone().normalize())).toBeLessThan(-0.99);
      expect(view.dot(way.clone().normalize())).toBeGreaterThan(cos(0.9));
      return way.length();
    });
    expect(people.map(({ who }) => who)).toEqual(['rask', 'pim']);
    expect(off[0]).toBeLessThan(35);
    expect(off[1]).toBeLessThan(60);
    expect(extras!.filter(({ figure }) => figure !== 'own')).toHaveLength(6);
  });

  it('lets in of the sky’s light what the windows do: the office all of it through its wall of glass, the galley and the Ballroom a share', () => {
    expect(planOf('office').sky).toBeUndefined();
    for (const scene of ['galley', 'visit', 'sponsor', 'file', 'ballroom'] as const) {
      expect(planOf(scene).sky).toBeGreaterThan(0);
      expect(planOf(scene).sky).toBeLessThan(1);
    }
  });
});

describe('the scenes the chapters begin with', () => {
  it.each(Object.values(OPENINGS).filter((mission) => !!mission).map((mission) => [mission.drills[0].scene!, mission] as const))('%s: played from its first moment to its last, every line said while it runs, no camera in anybody’s head', (scene, mission) => {
    const { people, film, acts = [], extras = [] } = planOf(scene);
    const seconds = film!.reduce((sum, shot) => sum + shot.seconds, 0);
    expect(seconds).toBeGreaterThan(8);
    expect(seconds).toBeLessThan(40);
    const [{ asides = [] }] = mission.drills;
    type When = NonNullable<(typeof asides)[number]['when']>;
    const due = (t: number) => asides.filter(({ when }) => when!({} as Parameters<When>[0], { seconds: t } as Parameters<When>[1])).length;
    expect(due(0)).toBe(0);
    expect(due(seconds - 1)).toBe(asides.length);
    const finite = (at: THREE.Vector3) => at.toArray().every(Number.isFinite);
    for (let t = 0; t < seconds; t += 0.1) {
      for (const { who, gaze, hand, gesture, facing, body } of acts) {
        expect(finite(gaze(t)), `${who} looks at ${t}`).toBe(true);
        const reach = hand?.(t);
        if (reach) {
          expect(finite(reach.at), `${who} reaches at ${t}`).toBe(true);
          expect(reach.share).toBeGreaterThanOrEqual(0);
          expect(reach.share).toBeLessThanOrEqual(1);
        }
        gesture?.(t);
        if (facing) expect(facing(t), `${who} turns at ${t}`).not.toBeNaN();
        const lies = body?.(t);
        if (lies) expect(finite(lies.at) && lies.turn.length()).toBeCloseTo(1, 3);
      }
    }
    // a head is some 1.6 m over the feet, 0.75 m over a seat: the eye at least a quarter of a meter from its middle
    for (const { from } of film!) for (const { who, at, seated } of people) expect(from.distanceTo(at.clone().add(new THREE.Vector3(0, seated ? 15 : 32, 0))), who).toBeGreaterThan(5);
    expect(extras.every(({ at }) => finite(at))).toBe(true);
  });

  const facingAt = (yaw: number) => new THREE.Vector3(sin(yaw), 0, cos(yaw));

  it('has Osk drink with his back to the window while his rig goes, turn to it once it is gone, and drink again', () => {
    const { people, film, acts } = planOf('claim');
    const [osk] = acts!;
    const outside = osk.gaze(TURNS + 3).clone().sub(people[0].at).setY(0).normalize();
    for (let t = 0; t < TURNS; t += 0.5) expect(facingAt(osk.facing!(t)).dot(outside), `at ${t} s`).toBeLessThan(-0.7);
    expect(facingAt(osk.facing!(TURNS + 3)).dot(outside)).toBeGreaterThan(0.7);
    expect(osk.gaze(0).equals(osk.gaze(TURNS + 3))).toBe(false);
    const seconds = film!.reduce((sum, shot) => sum + shot.seconds, 0);
    expect(osk.gesture!(5)?.R).toBeDefined();
    expect(osk.gesture!(TURNS)).toBeNull();
    expect(osk.gesture!(TURNS + 4)?.R).toBeDefined();
    // the mug is down again as he calls
    expect(osk.gesture!(seconds - 0.1)).toBeNull();
  });

  it('has Pim weld at the seam, then turn from it to the lamp that went out', () => {
    const [pim] = planOf('weld').acts!;
    const spot = inWeldbay(WELD_SPOTS.pim);
    const seam = inWeldbay(SEAM);
    const toSeam = seam.clone().sub(spot).setY(0).normalize();
    expect(pim.gaze(1).distanceTo(seam)).toBe(0);
    expect(facingAt(pim.facing!(1)).dot(toSeam)).toBeGreaterThan(0.99);
    expect(pim.hand!(3)!.at.distanceTo(seam)).toBeLessThan(40);
    expect(pim.gaze(TURNED + 1).distanceTo(seam)).toBeGreaterThan(0);
    expect(facingAt(pim.facing!(TURNED + 1)).dot(toSeam)).toBeLessThan(0.99);
  });
});

describe('a mission resumed in a scene in person', () => {
  it('starts in the room the clone climbed out into, and in the cockpit once it climbed back in', () => {
    let staged = 0;
    for (const mission of MISSIONS) {
      let inside: SceneName | null = null;
      mission.drills.forEach((drill, i) => {
        // a drill that plays in a scene of its own opens there (Rask's cellar, the campaign's first)
        expect(new FlightSchool(null, i, mission).startsStaged).toBe(drill.scene ?? inside);
        if (drill.sceneAfter !== undefined) inside = drill.sceneAfter;
        if (inside) staged++;
      });
    }
    expect(staged).toBeGreaterThan(0);
  });
});
