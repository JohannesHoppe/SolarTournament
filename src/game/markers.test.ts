import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { COURSES, FlightSchool, Markers, SCHOOL_COURSES } from './school';
import { RASK } from '../music/lines';
import { testField } from '../test/field';
import { WINCH, WINCH_REACH } from '../world/barge';
import type { Ship } from '../ship/ship';

const turned = new THREE.Quaternion();
const lines = (markers: Markers) => markers.root.children.filter((child) => child instanceof THREE.Line).length;
/** A ship as the props see it: where it is, its nose along -z. */
const ship = (position: THREE.Vector3) => ({ flight: { position, forward: (out: THREE.Vector3) => out.set(0, 0, -1) } }) as unknown as Ship;

describe('the flight school as the game reads it', () => {
  it("names the course, the drill's place in it, its line and the keys of the Host's device, and who says it", () => {
    const school = new FlightSchool('racer', 1);
    const status = school.status('keyboard');
    expect(status.step).toBe(`Racer 2/${FlightSchool.drillsOf('racer')}`);
    expect(status.text).toBe(COURSES.racer[1].line);
    expect(status.keys.length).toBeGreaterThan(0);
    // the same object while nothing changes, a new reading for another device
    expect(school.status('keyboard')).toBe(status);
    expect(school.status('touch').keys).not.toEqual(status.keys);
    expect(school.caller).toBeNull();
    // a mission's drill said by one of its people: named beside the line, their hologram calls in
    const rask = { line: RASK[Object.keys(RASK)[0] as keyof typeof RASK], keys: [], done: () => false, music: 'calm' as const, lastClone: true, arena: 'boneyard' as const };
    const job = new FlightSchool(null, 0, { name: 'Cold Boot', drills: [rask] });
    expect(job.caller).toBe('rask');
    // nobody has told the Host his name yet (see STRANGERS)
    expect(job.status('keyboard').text).toBe(`The fat man: ${rask.line}`);
    expect(job.status('keyboard').step).toBe('Cold Boot 1/1');
    expect(job.music).toBe('calm');
    expect(job.lastClone).toBe(true);
    expect(job.arena).toBe('boneyard');
    expect(school.lastClone).toBe(false);
    expect(school.music).toBeUndefined();
  });

  it('keeps a drill by its name and finds it again by it, and shows no course before an attempt counts', () => {
    for (const course of SCHOOL_COURSES) {
      for (let index = 0; index < FlightSchool.drillsOf(course); index++) expect(FlightSchool.reached(course, FlightSchool.keep(course, index))).toBe(index);
    }
    const school = new FlightSchool('racer', 0);
    expect(school.track).toBeNull();
    expect(school.nextRing).toBeNull();
    expect(school.nextOpening).toBeNull();
    expect(school.rings).toEqual([]);
    expect(school.root).toBeInstanceOf(THREE.Object3D);
    // a beam or a raider's harpoon with no prop of the drill to meet meets nothing
    school.struck(new THREE.Vector3());
    expect(school.harpoonAlong(new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 1000, ship(new THREE.Vector3()))).toBe(false);
    expect(school.bargeRay(new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 1000)).toBeNull();
    school.dispose();
  });
});

describe("a drill's props", () => {
  it("counts the Host's beams on the tug's winch alone, and draws the harpoon's cable from it while there is one", () => {
    const markers = new Markers();
    const end = new THREE.Vector3();
    // no tug yet: no winch, nothing counted, no cable
    expect(markers.winchAt(end)).toBeNull();
    markers.struck(end);
    markers.cable(new THREE.Vector3(1, 2, 3));
    expect(markers.winchHits).toBe(0);
    expect(lines(markers)).toBe(0);
    markers.tugAt(new THREE.Vector3(5000, 0, 0), turned);
    const winch = markers.winchAt(new THREE.Vector3())!;
    expect(winch.toArray()).toEqual(WINCH.clone().add(new THREE.Vector3(5000, 0, 0)).toArray());
    markers.struck(winch.clone().add(new THREE.Vector3(0, WINCH_REACH * 0.5, 0)));
    markers.struck(winch.clone().add(new THREE.Vector3(0, WINCH_REACH * 2, 0)));
    expect(markers.winchHits).toBe(1);
    markers.cable(new THREE.Vector3(0, 0, -2000));
    markers.cable(new THREE.Vector3(0, 0, -3000));
    expect(lines(markers)).toBe(1);
    markers.cable(null);
    expect(lines(markers)).toBe(0);
    // a beam along the tug meets it; its winch whole again for a tug set out anew
    expect(markers.hullRay(new THREE.Vector3(5000, 0, -10000), new THREE.Vector3(0, 0, 1), 20000)).not.toBeNull();
    markers.clear();
    markers.tugAt(new THREE.Vector3(), turned);
    expect(markers.winchHits).toBe(0);
  });

  it("lets each raider's harpoon hold one ice tug of a convoy, and each tug be held by one harpoon", () => {
    const markers = new Markers();
    markers.iceTugAt(0, new THREE.Vector3(0, 0, 0), turned);
    markers.iceTugAt(1, new THREE.Vector3(0, 10000, 0), turned);
    const [a, b] = [ship(new THREE.Vector3()), ship(new THREE.Vector3())];
    markers.hook(0, a);
    markers.hook(0, b);
    markers.hook(1, a);
    expect(markers.hookedBy).toEqual([a, null]);
    markers.hook(1, b);
    expect(markers.hookedBy).toEqual([a, b]);
    // the tug a beam meets first
    const down = new THREE.Vector3(0, -1, 0);
    expect(markers.convoyRay(new THREE.Vector3(0, 20000, 0), down, 40000)?.index).toBe(1);
    expect(markers.convoyRay(new THREE.Vector3(0, 5000, 0), down, 40000)?.index).toBe(0);
    expect(markers.convoyRay(new THREE.Vector3(0, 5000, 0), down, 1)).toBeNull();
    // the harpoon's cable shows while a raider holds the tug
    markers.tether(1, new THREE.Vector3(0, 12000, 0));
    markers.tether(1, new THREE.Vector3(0, 13000, 0));
    expect(lines(markers)).toBe(1);
    markers.tether(1, null);
    expect(lines(markers)).toBe(0);
    markers.tether(7, new THREE.Vector3());
    expect(lines(markers)).toBe(0);
    markers.clear();
    expect(markers.hookedBy).toEqual([]);
  });

  it('meets a beam on the escorted barge before the rest, and on nothing without one', () => {
    const markers = new Markers();
    const across = new THREE.Vector3(0, -1, 0);
    expect(markers.bargeRay(new THREE.Vector3(0, 10000, 0), across, 20000)).toBeNull();
    expect(markers.hullRay(new THREE.Vector3(0, 10000, 0), across, 20000)).toBeNull();
    markers.bargeAt(new THREE.Vector3(), turned);
    const hit = markers.bargeRay(new THREE.Vector3(0, 10000, 0), across, 20000);
    expect(hit).not.toBeNull();
    expect(markers.hullRay(new THREE.Vector3(0, 10000, 0), across, 20000)).toBe(hit);
    // a hull nearer along the beam stops it first
    markers.tugAt(new THREE.Vector3(0, 5000, 0), turned);
    expect(markers.hullRay(new THREE.Vector3(0, 10000, 0), across, 20000)!).toBeLessThan(hit!);
    const normal = new THREE.Vector3();
    expect(markers.touchesHull(new THREE.Vector3(0, 0, 0), 100, normal)).toBe(true);
    expect(markers.touchesHull(new THREE.Vector3(0, -30000, 0), 100, normal)).toBe(false);
  });

  it('lets glints of ore drift on until taken away, and tows a prop on its cable behind the ship', () => {
    const markers = new Markers();
    const field = testField();
    const glint = markers.glint(new THREE.Vector3(0, 30000, 0), new THREE.Vector3(100, 0, 0));
    markers.update(2, field);
    expect(glint.x).toBeCloseTo(200, 6);
    markers.remove(glint);
    markers.update(2, field);
    expect(glint.x).toBeCloseTo(200, 6);
    expect(markers.root.children.some((child) => child.position === glint)).toBe(false);
    // a prop in tow hangs behind the ship and a little below it, the cable between them
    const prop = new THREE.Object3D();
    markers.root.add(prop);
    const towing = ship(new THREE.Vector3(0, 30000, 0));
    markers.tow(prop, towing);
    for (let k = 0; k < 600; k++) markers.update(1 / 60, field);
    expect(prop.position.z).toBeGreaterThan(towing.flight.position.z + 200);
    expect(prop.position.y).toBeLessThan(towing.flight.position.y);
    expect(prop.position.distanceTo(towing.flight.position)).toBeLessThan(400);
    expect(lines(markers)).toBe(1);
    markers.clear();
    expect(markers.root.children).toEqual([]);
    markers.dispose();
  });

  it('tows a hull beside the ship where its pilot sees it, turned as the ship is', () => {
    const markers = new Markers();
    const towing = ship(new THREE.Vector3(0, 30000, 0));
    Object.assign(towing.flight, { orientation: new THREE.Quaternion(0, 1, 0, 0) });
    const hull = markers.prop(new THREE.Object3D(), new THREE.Vector3(3000, 30000, 0));
    expect([hull.position.x, markers.towed()]).toEqual([3000, null]);
    markers.tow(hull, towing, new THREE.Vector3(900, -90, -260));
    const field = testField();
    for (let k = 0; k < 600; k++) markers.update(1 / 60, field);
    // half a turn about: to the ship's right is towards -x now, ahead towards +z
    expect(hull.position.distanceTo(new THREE.Vector3(-900, 29910, 260))).toBeLessThan(1);
    expect(Math.abs(hull.quaternion.dot(towing.flight.orientation))).toBeCloseTo(1, 6);
    expect(markers.towed()).toBe(hull);
    markers.clear();
    expect(markers.towed()).toBeNull();
    markers.dispose();
  });
});
