import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { exp } from '../detmath';
import type { BroadcastState } from '../game/broadcast';
import { INTRO_HOLD, INTRO_SECONDS } from '../game/opening';
import { MAX_SPEED } from '../ship/flight';
import type { Ship } from '../ship/ship';
import { testField } from '../test/field';
import { emptyField, groundPlace, overGround, shipFor } from '../test/round';
import { ARENAS, DEFAULT_ARENA, FIGHT_WORLDS, PLACES, type ArenaId, type ArenaProfile } from '../world/arenas';
import { BAY_BACK, BAY_MOUTH, PAD } from '../world/yard';
import { BOOST_FADE, BOOST_FOV, CameraRig, CINEMA_DISTANCE, KICK_FADE, NEAR_FOV, SPEED_FOV, WALL_FOV, WALL_NEAREST, type CameraCues, type CameraWorld } from './camera';
import { CAMERA_FOV, CHASE_DISTANCE, CHASE_HEIGHT } from './chase';

const STEP = 1 / 60;
const goal = new THREE.Vector3();

/** The camera over a round the test sets: the own clone at the default arena's center, unturned and at rest; the cues it gave in order. */
function rig(arena: ArenaProfile = DEFAULT_ARENA) {
  const me = shipFor('me', 'human', true);
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 10, 1e6);
  const world = {
    time: 0,
    me: me as Ship | null,
    state: 'playing' as BroadcastState,
    field: emptyField(arena),
    venue: arena,
    roundSeconds: 0,
    cockpit: false as boolean,
    introFlying: false as boolean,
    wideShot: false as boolean,
    lastGlide: -Infinity,
    choosingSolo: false as boolean,
    soloArena: null as ArenaId | null,
    reducedMotion: false as boolean,
    kick: 0,
  } satisfies CameraWorld;
  const calls: unknown[][] = [];
  const shown = { subject: me as Ship };
  let draws = 0;
  const cues: CameraCues = {
    subject: () => shown.subject,
    ground: (rush, speed, grind) => void calls.push(['ground', rush, speed, grind]),
    viewport: (fov) => void calls.push(['viewport', fov]),
    aspect: () => 2,
    canvas: () => ({ width: 1000, height: 500 }),
    enterArena: (to) => {
      calls.push(['enterArena', to.id]);
      world.venue = to;
    },
    cinema: (on) => void calls.push(['cinema', on]),
  };
  const chance = () => (draws++, 0.25);
  return { me, camera, world, calls, shown, rig: new CameraRig(camera, world, cues, chance), draws: () => draws };
}

/** `seconds` of frames of the camera, the clock running. */
function fly(setup: ReturnType<typeof rig>, seconds: number) {
  for (let t = 0; t < seconds; t += STEP) {
    setup.world.time += STEP;
    setup.rig.updateCamera(STEP);
  }
}

describe('the chase camera', () => {
  it('hangs above and behind the ship, looking along its nose', () => {
    const setup = rig();
    fly(setup, 2);
    const { me, camera } = setup;
    me.flight.toWorld(goal.set(0, me.radius * CHASE_HEIGHT, me.radius * CHASE_DISTANCE), goal);
    expect(camera.position.distanceTo(goal)).toBeLessThan(1e-3);
    expect(camera.quaternion.angleTo(me.flight.orientation)).toBeLessThan(1e-6);
    expect(setup.rig.riding).toBe(me.flight.velocity);
    expect(camera.fov).toBeCloseTo(CAMERA_FOV, 6);
  });

  it("stays in the hall before its back wall, not behind it, and hangs at its distance again out in the lane", () => {
    const yard = PLACES.find((place) => place.id === 'boneyard')!;
    const setup = rig(yard);
    setup.world.field.generate(yard.layout);
    const { me, camera } = setup;
    // on the pad, nose out of the door (-x)
    me.flight.position.copy(PAD).setY(PAD.y + me.radius + 100);
    me.flight.orientation.setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0));
    fly(setup, 2);
    expect(camera.position.x).toBeLessThan(BAY_BACK - 20);
    expect(camera.position.x).toBeGreaterThan(PAD.x + me.radius * WALL_NEAREST * 0.9);
    // its tail close to the wall, the camera as near as it comes: the view widens
    me.flight.position.x = BAY_BACK - me.radius * 1.1;
    fly(setup, 2);
    expect(camera.fov).toBeGreaterThan(CAMERA_FOV + 12);
    expect(camera.fov).toBeLessThan(CAMERA_FOV + WALL_FOV);
    me.flight.position.x = BAY_MOUTH - 6000;
    fly(setup, 2);
    me.flight.toWorld(goal.set(0, me.radius * CHASE_HEIGHT, me.radius * CHASE_DISTANCE), goal);
    expect(camera.position.distanceTo(goal)).toBeLessThan(1);
    expect(camera.fov).toBeCloseTo(CAMERA_FOV, 0);
  });

  it('hangs back by more in cinema mode, which the page is told of', () => {
    const setup = rig();
    setup.rig.setCinema(true);
    expect(setup.rig.cinema).toBe(true);
    expect(setup.calls).toEqual([['cinema', true]]);
    fly(setup, 10);
    const r = setup.me.radius;
    const behind = setup.camera.position.z;
    expect(behind).toBeGreaterThan(r * (CHASE_DISTANCE + CINEMA_DISTANCE) * 0.9);
  });

  it('sits in the cockpit at the nose, turned as the ship', () => {
    const setup = rig();
    setup.world.cockpit = true;
    setup.me.flight.orientation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5);
    setup.rig.updateCamera(STEP);
    const { me, camera } = setup;
    expect(camera.position.distanceTo(me.flight.forward(goal).multiplyScalar(me.radius * 0.3))).toBeLessThan(1e-9);
    expect(camera.quaternion.equals(me.flight.orientation)).toBe(true);
  });

  it("the director's wide shot of another pilot looks at it from the side", () => {
    const setup = rig();
    const pilot = shipFor('pilot');
    setup.shown.subject = pilot;
    setup.world.wideShot = true;
    fly(setup, 3);
    const r = pilot.radius;
    expect(setup.camera.position.distanceTo(goal.set(r * 6, r * 2.5, r * 5))).toBeLessThan(1);
    // the own ship is no wide shot's: the chase camera hangs behind it
    setup.shown.subject = setup.me;
    fly(setup, 3);
    expect(setup.camera.position.x).toBeCloseTo(0, 3);
  });

  it('rides with no ship once the pilot shown is dead', () => {
    const setup = rig();
    setup.me.alive = false;
    setup.rig.updateCamera(STEP);
    expect(setup.rig.riding).toBeNull();
  });
});

describe('the field of view', () => {
  it('widens with speed by SPEED_FOV in free space', () => {
    const setup = rig();
    setup.me.flight.velocity.set(0, 0, -MAX_SPEED);
    fly(setup, 3);
    // the view is set anew only for a change over a hundredth of a degree, so it settles within about a tenth
    expect(Math.abs(setup.camera.fov - (CAMERA_FOV + SPEED_FOV))).toBeLessThan(0.15);
    expect(setup.calls.filter((call) => call[0] === 'viewport').at(-1)?.[1]).toBe(setup.camera.fov);
  });

  it('widens by NEAR_FOV more low over a world, whose ground the hull hears', () => {
    const setup = rig(groundPlace());
    const { me, world } = setup;
    const height = overGround(world.field, me.flight.position, goal)!;
    expect(height).not.toBeNull();
    me.flight.position.y -= height - me.radius * 1.5;
    me.flight.velocity.set(0, 0, -MAX_SPEED);
    fly(setup, 3);
    expect(setup.rig.near).toBeGreaterThan(0.99);
    expect(Math.abs(setup.camera.fov - (CAMERA_FOV + SPEED_FOV + NEAR_FOV))).toBeLessThan(0.15);
    const ground = setup.calls.filter((call) => call[0] === 'ground').at(-1)!;
    expect(ground[1]).toBeGreaterThan(0.9);
    expect(ground[2]).toBe(1);
    // the menu's camera hears no ground
    world.state = 'menu';
    setup.rig.updateCamera(STEP);
    expect(setup.calls.at(-1)).toEqual(['ground', 0, 0, 0]);
  });

  it("a coil's boost widens it for a moment, fading at BOOST_FADE", () => {
    const setup = rig();
    setup.rig.boostKick = 1;
    setup.rig.updateCamera(STEP);
    expect(setup.rig.boostKick).toBeCloseTo(exp(-BOOST_FADE * STEP), 12);
    expect(setup.camera.fov).toBeGreaterThan(CAMERA_FOV + BOOST_FOV * 0.05);
  });

  it('the menu brings it back to CAMERA_FOV at once', () => {
    const setup = rig();
    setup.camera.fov = 90;
    setup.world.state = 'menu';
    setup.rig.updateMenuCamera();
    expect(setup.camera.fov).toBe(CAMERA_FOV);
    expect(setup.calls).toEqual([['viewport', CAMERA_FOV]]);
  });
});

describe('the camera shake', () => {
  it("a laser's hit jolts the camera and fades at KICK_FADE", () => {
    const setup = rig();
    fly(setup, 2);
    const still = setup.camera.position.clone();
    setup.world.kick = 1;
    setup.rig.updateCamera(STEP);
    expect(setup.draws()).toBeGreaterThan(0);
    expect(setup.camera.position.distanceTo(still)).toBeGreaterThan(setup.me.radius * 0.01);
    expect(setup.world.kick).toBeCloseTo(exp(-KICK_FADE * STEP), 12);
  });

  it('a full burn trembles the camera', () => {
    const setup = rig();
    setup.me.flight.throttle = 1;
    setup.rig.updateCamera(STEP);
    expect(setup.draws()).toBeGreaterThan(0);
  });

  it('none for a Host who asks for less motion, nor in the cockpit', () => {
    for (const quiet of ['reducedMotion', 'cockpit'] as const) {
      const setup = rig();
      setup.world[quiet] = true;
      setup.world.kick = 2;
      setup.me.flight.throttle = 1;
      fly(setup, 1);
      expect(setup.draws()).toBe(0);
      expect(setup.world.kick).toBeLessThan(2);
    }
  });
});

describe("the round's intro", () => {
  const arena = ARENAS.find((a) => a.preview?.at)!;

  it('holds on the landmark first, then sweeps onto the chase pose', () => {
    const setup = rig(arena);
    const { me, world, camera } = setup;
    world.introFlying = true;
    world.roundSeconds = 0;
    setup.rig.updateCamera(STEP);
    const at = new THREE.Vector3().fromArray(arena.preview!.at!);
    const start = camera.position.clone();
    expect(start.distanceTo(at)).toBeCloseTo(new THREE.Vector3().fromArray(arena.preview!.from).distanceTo(at), 3);
    // within the hold it stays out by the landmark
    world.roundSeconds = INTRO_SECONDS * INTRO_HOLD * 0.99;
    setup.rig.updateCamera(STEP);
    expect(camera.position.distanceTo(at)).toBeCloseTo(start.distanceTo(at), 3);
    // at its end it is where the chase camera hangs
    world.roundSeconds = INTRO_SECONDS;
    setup.rig.updateCamera(STEP);
    me.flight.toWorld(goal.set(0, me.radius * CHASE_HEIGHT, me.radius * CHASE_DISTANCE), goal);
    expect(camera.position.distanceTo(goal)).toBeLessThan(1e-6);
  });

  it('flies over what stands in its way: over Valhalla never through the wreck of the Steadfast nor its spires, wherever the clone is printed', () => {
    const venue = FIGHT_WORLDS.find(({ id }) => id === 'valhalla')!;
    const field = testField();
    field.generate(venue.layout);
    for (const pad of venue.pads!) {
      const setup = rig(venue);
      Object.assign(setup.world, { field, introFlying: true });
      setup.me.flight.position.copy(pad).y += setup.me.radius + 200;
      for (let i = 0; i <= 200; i++) {
        setup.world.roundSeconds = (INTRO_SECONDS * i) / 200;
        setup.rig.updateCamera(STEP);
        const { position } = setup.camera;
        if (position.distanceTo(setup.me.flight.position) > 1500) expect(field.overlap(position, 20)?.id ?? null).toBeNull();
      }
    }
  });

  it("is the own clone's only: a dead or another pilot gets the chase camera", () => {
    const setup = rig(arena);
    setup.world.introFlying = true;
    setup.me.alive = false;
    fly(setup, 2);
    expect(setup.camera.position.length()).toBeLessThan(setup.me.radius * 10);
  });
});

describe("the menu's camera", () => {
  const chosen = ARENAS.find((a) => a.id !== DEFAULT_ARENA.id && a.preview)!;

  it("drifts round the solo plate's arena beside the plate, and goes home once it closes", () => {
    const setup = rig();
    const { world, camera, calls } = setup;
    world.state = 'menu';
    world.choosingSolo = true;
    world.soloArena = chosen.id;
    setup.rig.updateMenuCamera();
    expect(calls).toEqual([['enterArena', chosen.id]]);
    expect(camera.view?.enabled).toBe(true);
    expect(camera.view?.fullWidth).toBe(1000 + 2 * 300);
    expect(setup.rig.riding).toBeNull();
    world.choosingSolo = false;
    setup.rig.updateMenuCamera();
    expect(calls.at(-1)).toEqual(['enterArena', DEFAULT_ARENA.id]);
    expect(camera.view?.enabled).toBe(false);
    expect(camera.aspect).toBe(2);
    expect(camera.position.length()).toBe(0);
    // a second frame stays home
    setup.rig.updateMenuCamera();
    expect(calls.filter((call) => call[0] === 'enterArena')).toHaveLength(2);
  });

  it('by chance it looks round the default arena from its center', () => {
    const setup = rig();
    setup.world.state = 'menu';
    setup.world.choosingSolo = true;
    setup.rig.updateMenuCamera();
    expect(setup.calls).toEqual([]);
    expect(setup.camera.position.length()).toBe(0);
    setup.rig.endPreview();
    expect(setup.camera.aspect).toBe(1);
  });
});
