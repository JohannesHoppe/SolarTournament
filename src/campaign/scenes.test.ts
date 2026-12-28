import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cos, hypot, sin } from '../detmath';
import { planOf, type SceneName } from './scenes';
import { MISSIONS } from './missions';
import { FlightSchool } from '../game/school';
import { CAB, ROOM } from '../world/office';
import { GALLEY } from '../world/galley';
import { GULLET } from '../world/gullet';
import { COUCHES } from '../world/couches';
import { CAB_RADIUS } from '../world/yard';
import { DOME_RADIUS } from '../world/moon';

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
      expect(planOf(scene).people[1].at.toArray()).toEqual(planOf('galley').people[1].at.toArray());
    }
  });

  it('the Gullet: everyone inside the cave, Kesh behind her counter facing the clone, the clone looking at her; shut in the rock', () => {
    // the room: 14 m long, 9 m wide round its middle
    expectPlan('gullet', (point) => Math.abs(point.x - GULLET.x) < 140 && Math.abs(point.z - GULLET.z) < 90, 'kesh');
    expect(planOf('gullet').indoors).toBe(true);
    expect(planOf('galley').indoors).toBeFalsy();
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
