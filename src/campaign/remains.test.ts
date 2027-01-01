import { ALBUM_ROW_PAY, ALBUM_ROW_RATINGS, ALBUM_ROWS } from './prints';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN, RASK } from '../music/lines';
import { Randomizer } from '../random';
import { recordingCabin } from '../test/round';
import type { Asteroid, AsteroidField } from '../world/asteroids';
import { BOND_MAX } from './bill';
import { type Campaign, freshCampaign } from './campaign';
import type { Kit } from './kit';
import { BODY_RADIUS, BOTTLE_BREAKS, DRONE_DELAY, DRONE_FINE, DRONE_LATE, DRONE_SPEED, droneDelay, fineDrone, LATCH_SECONDS, LOOT_HOLD, LOOT_MATCH, LOOT_REACH, RAM_REACH, Remains, segmentDistance, SNATCH_AFTER, SNATCH_RANGE, snatchDue, TOW_SECONDS } from './remains';

/** A field of nothing but what a test asks for: a piece the body meets, a well that swallows it, a piece across the drone's way. */
function stubField(options: { rock?: (at: THREE.Vector3) => boolean; well?: (at: THREE.Vector3) => boolean; across?: Asteroid; pull?: THREE.Vector3 } = {}): AsteroidField {
  const rock = { id: 'r', radius: 400, object: { position: new THREE.Vector3(0, 0, 4000) } } as unknown as Asteroid;
  return {
    gravity: (_at: THREE.Vector3, out = new THREE.Vector3()) => out.copy(options.pull ?? new THREE.Vector3()),
    overlap: (at: THREE.Vector3) => (options.rock?.(at) ? rock : null),
    resolve: (_rock: Asteroid, at: THREE.Vector3, _radius: number, normal: THREE.Vector3) => {
      at.y = 0;
      return normal.set(0, 1, 0);
    },
    surfaceVelocity: (_rock: Asteroid, _at: THREE.Vector3, out: THREE.Vector3) => out.set(0, 0, 0),
    insideWell: (at: THREE.Vector3) => options.well?.(at) ?? false,
    raycast: () => (options.across ? { asteroid: options.across, distance: 1000, center: new THREE.Vector3() } : null),
  } as unknown as AsteroidField;
}

function setup(field = stubField(), campaign: Campaign = freshCampaign()) {
  const world = { time: 0, field, campaign, keepCampaign: (change: (c: Campaign) => void) => change(campaign) };
  const cabin = recordingCabin();
  let refits = 0;
  const remains = new Remains(world, cabin, () => void refits++);
  const said = () => cabin.calls.filter(([call]) => call === 'say').map(([, line]) => line);
  return { world, cabin, remains, campaign, said, refits: () => refits };
}

const HOME = new THREE.Vector3(-20000, 0, 0);
const still = new THREE.Vector3();

/** Steps the remains for `seconds` in steps of `dt`, the own clone at `me` (moved by nothing). */
function run(s: ReturnType<typeof setup>, seconds: number, me: { position: THREE.Vector3; velocity: THREE.Vector3 } | null = null, dt = 0.1) {
  for (let t = 0; t < seconds; t += dt) {
    s.world.time += dt;
    s.remains.step(dt, me);
  }
}

describe('the own clone’s body and BodyPress’s reclamation drone', () => {
  it('leaves no body for a nova, a self-destruct or a well; a body drifts on at the hull’s velocity with a push out of the cockpit', () => {
    const s = setup(stubField({ well: (at) => at.x > 50000 }));
    s.remains.drop(new THREE.Vector3(), still, ['boots'], 'nova', HOME, 'a');
    expect(s.remains.body).toBeNull();
    s.remains.drop(new THREE.Vector3(60000, 0, 0), still, ['boots'], 'rock', HOME, 'a');
    expect(s.remains.body).toBeNull();
    s.remains.drop(new THREE.Vector3(), new THREE.Vector3(1000, 0, 0), ['boots', 'suit'], 'air', HOME, 'a');
    const body = s.remains.body!;
    expect(body.kit).toEqual(['boots', 'suit']);
    expect(body.suited).toBe(true);
    expect(body.velocity.x).toBeGreaterThan(1000 - 61);
    run(s, 1);
    expect(body.position.x).toBeGreaterThan(900);
    // drifting into the well, it is gone
    run(s, 60);
    expect(s.remains.body).toBeNull();
  });

  it('launches the drone from the place’s printer after a seeded delay, mostly soon, now and then late', () => {
    const delays = Array.from({ length: 400 }, (_, seed) => droneDelay(new Randomizer(seed + 1)));
    expect(delays.every((delay) => (delay >= DRONE_DELAY[0] && delay <= DRONE_DELAY[1]) || (delay >= DRONE_LATE[0] && delay <= DRONE_LATE[1]))).toBe(true);
    const late = delays.filter((delay) => delay >= DRONE_LATE[0]).length;
    expect(late).toBeGreaterThan(50);
    expect(late).toBeLessThan(150);
    // the same death, the same drone
    expect(droneDelay(new Randomizer(7))).toBe(droneDelay(new Randomizer(7)));
  });

  it('marks the body, the drone’s ETA once it comes, latches on, tows it home with what it still wore, and is gone', () => {
    const s = setup();
    s.remains.drop(new THREE.Vector3(), still, ['gloves', 'suit'], 'air', HOME, 'tow');
    run(s, 1);
    expect(s.remains.references.map((mark) => mark.label)).toEqual(['Your last clone']);
    expect(s.remains.eta()).toBeNull();
    run(s, DRONE_LATE[1]);
    expect(s.said()).toContain(CAMPAIGN.droneComing);
    // it latched on, towed the body home, and the kit went with it
    expect(s.remains.body).toBeNull();
    expect(s.said()).toContain(CAMPAIGN.droneTookKit);
    expect(s.cabin.calls.some(([call, , text]) => call === 'flash' && String(text).startsWith('BodyPress:'))).toBe(true);
    expect(s.remains.drone.phase).toBe('gone');
  });

  /** A body with a bottle towed off by the drone, the bottle left adrift. */
  function towed(field?: AsteroidField) {
    const s = setup(field);
    s.campaign.snatches = 2;
    s.campaign.kit = [];
    s.remains.drop(new THREE.Vector3(), still, ['gloves', 'bottle'], 'air', HOME, 'tow');
    for (let i = 0; i < 20000 && !s.remains.bottle; i++) run(s, 0.05);
    expect(s.remains.bottle).not.toBeNull();
    expect(s.said()).toContain(CAMPAIGN.droneLeftBottle);
    return s;
  }

  it('has the drone leave the bottle adrift, marked, for a Host who holds beside it, even once the body is gone', () => {
    const s = towed();
    run(s, TOW_SECONDS + 60);
    expect(s.remains.body).toBeNull();
    const bottle = s.remains.bottle!;
    const me = { position: bottle.position.clone().add(new THREE.Vector3(LOOT_REACH * 3, 0, 0)), velocity: bottle.velocity.clone() };
    s.remains.step(0.1, me);
    expect(s.remains.references.map((mark) => mark.label)).toContain('Your bottle');
    me.position.copy(bottle.position);
    me.velocity.copy(bottle.velocity).add(new THREE.Vector3(LOOT_MATCH * 2, 0, 0));
    s.remains.step(0.1, me);
    expect(s.remains.bottle).not.toBeNull();
    for (let i = 0; i < 200 && s.remains.bottle; i++) {
      me.position.copy(s.remains.bottle.position);
      me.velocity.copy(s.remains.bottle.velocity);
      s.remains.step(0.1, me);
    }
    expect(s.remains.bottle).toBeNull();
    expect(s.campaign.kit).toEqual(['bottle']);
  });

  it('bursts the bottle on rock it meets hard, bounces it off softly, and loses it in a well or with the place', () => {
    let rock = false;
    const field = stubField({ rock: () => rock });
    const hard = towed(field);
    hard.remains.bottle!.velocity.set(0, -BOTTLE_BREAKS * 0.5, 0);
    rock = true;
    run(hard, 0.1);
    expect(hard.remains.bottle).not.toBeNull();
    hard.remains.bottle!.velocity.set(0, -BOTTLE_BREAKS * 1.5, 0);
    run(hard, 0.1);
    expect(hard.remains.bottle).toBeNull();
    expect(hard.said()).toContain(CAMPAIGN.bottleBurst);
    let well = false;
    const lost = towed(stubField({ well: () => well }));
    well = true;
    run(lost, 0.1);
    expect(lost.remains.bottle).toBeNull();
    const left = towed();
    left.remains.clear();
    expect(left.remains.bottle).toBeNull();
  });

  it('shows the drone on its way and the seconds until it reaches the body', () => {
    const s = setup();
    s.remains.drop(new THREE.Vector3(), still, ['gloves'], 'air', new THREE.Vector3(-DRONE_SPEED * 30, 0, 0), 'eta');
    let seen = false;
    for (let t = 0; t < DRONE_LATE[1] && !seen; t += 0.5) {
      s.world.time += 0.5;
      s.remains.step(0.5, null);
      const eta = s.remains.eta();
      if (eta !== null) {
        seen = true;
        expect(eta).toBeGreaterThan(20);
        expect(s.remains.references[0].label).toMatch(/drone in \d+ s/);
        expect(s.remains.references.map((mark) => mark.label)).toContain('BodyPress drone');
      }
    }
    expect(seen).toBe(true);
  });

  it('is stripped by a Host who comes within reach and matches its drift: the kit back on, the spares sold, the body left for the drone', () => {
    const s = setup();
    // past both scripted snatches
    s.campaign.snatches = 2;
    s.campaign.kit = ['boots'];
    s.remains.drop(new THREE.Vector3(), still, ['boots', 'gloves'], 'air', HOME, 'strip');
    s.campaign.kit = ['boots'];
    const body = s.remains.body!;
    const me = { position: new THREE.Vector3(LOOT_REACH * 2, 0, 0), velocity: body.velocity.clone() };
    run(s, LOOT_HOLD + 1, me);
    expect(body.kit.length).toBe(2);
    // too fast past it, nothing
    me.position.copy(body.position);
    me.velocity.copy(body.velocity).add(new THREE.Vector3(LOOT_MATCH * 2, 0, 0));
    s.remains.step(0.1, me);
    expect(s.remains.looting).toBe(0);
    // alongside it, matched
    for (let t = 0; t < LOOT_HOLD + 0.5; t += 0.1) {
      me.position.copy(body.position);
      me.velocity.copy(body.velocity);
      s.world.time += 0.1;
      s.remains.step(0.1, me);
      if (t < LOOT_HOLD - 0.2) expect(s.remains.references[0].label).toMatch(/stripping \d+ %/);
    }
    expect(body.kit).toEqual([]);
    expect(s.campaign.kit).toEqual(['boots', 'gloves']);
    expect(s.campaign.coins).toBe(60);
    expect(s.campaign.stripped).toBe(1);
    expect(s.refits()).toBe(1);
    expect(s.said()).toContain(RASK.wasteNot);
    expect(s.remains.body).not.toBeNull();
  });

  it('says the Host wears its own shoes again when the boots come back', () => {
    const s = setup();
    s.campaign.snatches = 2;
    s.remains.drop(new THREE.Vector3(), still, ['boots'], 'air', HOME, 'shoes');
    const body = s.remains.body!;
    const me = { position: body.position, velocity: body.velocity };
    run(s, LOOT_HOLD + 0.5, me);
    expect(s.said()).toContain(CAMPAIGN.ownShoes);
  });

  it('snatches the first body left in its boots in front of the Host’s nose, whatever it does, and once SNATCH_AFTER bodies were stripped again; never more', () => {
    expect(snatchDue({ snatches: 0, stripped: 0 }, ['boots'])).toBe(true);
    expect(snatchDue({ snatches: 0, stripped: 9 }, ['gloves'])).toBe(false);
    expect(snatchDue({ snatches: 1, stripped: SNATCH_AFTER - 1 }, ['boots'])).toBe(false);
    expect(snatchDue({ snatches: 1, stripped: SNATCH_AFTER }, [])).toBe(true);
    expect(snatchDue({ snatches: 2, stripped: 99 }, ['boots'])).toBe(false);
    const s = setup();
    s.remains.drop(new THREE.Vector3(), still, ['boots'], 'air', HOME, 'snatch');
    const body = s.remains.body!;
    // the Host comes in fast and matches: the drone darts in from its hiding place first, and nothing is stripped
    const me = { position: new THREE.Vector3(SNATCH_RANGE * 1.5, 0, 0), velocity: new THREE.Vector3(-1000, 0, 0) };
    for (let t = 0; t < 30 && s.remains.body; t += 0.1) {
      if (me.position.distanceTo(body.position) < LOOT_REACH / 2) me.velocity.copy(body.velocity);
      else me.position.addScaledVector(me.velocity, 0.1);
      s.world.time += 0.1;
      s.remains.step(0.1, me);
    }
    expect(s.said()).toContain(CAMPAIGN.droneSnatch);
    expect(s.said()).toContain(RASK.snatched);
    expect(s.campaign.kit).toEqual([]);
    expect(s.campaign.snatches).toBe(1);
  });

  it('snatches all the same where the Host never comes near: the body goes with the drone at its time', () => {
    const s = setup();
    s.remains.drop(new THREE.Vector3(), still, ['boots'], 'air', HOME, 'away');
    run(s, DRONE_LATE[1] + TOW_SECONDS);
    expect(s.campaign.snatches).toBe(1);
  });

  it('fines a beam at the drone or a ram at it once a visit: on the debt while a holder takes a cut, from the wallet after; a card in the album', () => {
    const campaign = freshCampaign();
    expect(fineDrone(campaign)).toBe(DRONE_FINE);
    expect(campaign.bond).toBe(25000 + DRONE_FINE);
    campaign.held = true;
    campaign.coins = 200;
    expect(fineDrone(campaign)).toBe(200);
    expect(campaign.coins).toBe(0);
    const s = setup();
    s.remains.drop(new THREE.Vector3(), still, ['gloves'], 'air', HOME, 'fine');
    // no drone out yet: nothing to hit
    expect(s.remains.beam(new THREE.Vector3(-100, 0, 0), new THREE.Vector3(100, 0, 0))).toBe(false);
    while (s.remains.drone.phase === 'waiting') run(s, 1);
    const drone = s.remains.drone.position.clone();
    expect(s.remains.beam(drone.clone().add(new THREE.Vector3(0, 0, -1000)), drone.clone().add(new THREE.Vector3(0, 0, 1000)))).toBe(true);
    expect(s.remains.beam(drone.clone().add(new THREE.Vector3(0, 0, -1000)), drone.clone().add(new THREE.Vector3(0, 0, 1000)))).toBe(true);
    expect(s.campaign.bond).toBe(25000 + DRONE_FINE);
    expect(s.campaign.album).toEqual(['drone']);
    expect(s.said()).toContain(RASK.droneFury);
    expect(s.remains.beam(drone.clone().add(new THREE.Vector3(0, 1000, -1000)), drone.clone().add(new THREE.Vector3(0, 1000, 1000)))).toBe(false);
  });

  it('pays the album’s row its card fills, and never takes the debt past its cap', () => {
    const s = setup();
    s.campaign.album = ALBUM_ROWS.find((row) => row.includes('drone'))!.filter((card) => card !== 'drone');
    s.campaign.bond = BOND_MAX - 1;
    const { coins, ratings } = s.campaign;
    s.remains.drop(new THREE.Vector3(), still, ['gloves'], 'air', HOME, 'row');
    while (s.remains.drone.phase === 'waiting') run(s, 1);
    const at = s.remains.drone.position;
    s.remains.beam(at.clone().add(new THREE.Vector3(0, 0, -1000)), at.clone().add(new THREE.Vector3(0, 0, 1000)));
    expect([s.campaign.coins - coins, s.campaign.ratings - ratings, s.campaign.bond]).toEqual([ALBUM_ROW_PAY, ALBUM_ROW_RATINGS, BOND_MAX]);
  });

  it('dodges a hull rammed at it, and books the fine', () => {
    const s = setup();
    s.remains.drop(new THREE.Vector3(), still, ['gloves'], 'air', HOME, 'ram');
    while (s.remains.drone.phase === 'waiting') run(s, 1);
    const at = s.remains.drone.position.clone();
    const me = { position: at.clone().add(new THREE.Vector3(0, RAM_REACH / 2, 0)), velocity: new THREE.Vector3(0, -2000, 0) };
    s.remains.step(0.01, me);
    expect(s.campaign.bond).toBe(25000 + DRONE_FINE);
    expect(s.remains.drone.position.distanceTo(at)).toBeGreaterThan(RAM_REACH / 2);
  });

  it('fines no hull that holds still beside its body while the drone comes in fast', () => {
    const s = setup();
    s.remains.drop(new THREE.Vector3(), still, ['gloves'], 'air', HOME, 'still');
    while (s.remains.drone.phase === 'waiting') run(s, 1);
    const drone = s.remains.drone;
    drone.velocity.set(0, 2000, 0);
    s.remains.step(0.01, { position: drone.position.clone().add(new THREE.Vector3(0, RAM_REACH / 2, 0)), velocity: new THREE.Vector3() });
    expect(s.campaign.bond).toBe(25000);
  });

  it('bounces softly off rock, falls in the place’s pull, and the drone goes round a piece across its way', () => {
    const s = setup(stubField({ rock: (at) => at.y < 0, pull: new THREE.Vector3(0, -100, 0), across: { id: 'x', radius: 3000, object: { position: new THREE.Vector3(-10000, 0, 0) } } as unknown as Asteroid }));
    s.remains.drop(new THREE.Vector3(0, 40, 0), new THREE.Vector3(0, -500, 0), ['gloves'], 'air', HOME, 'bounce');
    run(s, 2);
    const body = s.remains.body!;
    expect(body.position.y).toBeGreaterThanOrEqual(-BODY_RADIUS);
    expect(Math.abs(body.velocity.y)).toBeLessThan(500);
    run(s, DRONE_LATE[1] + LATCH_SECONDS + TOW_SECONDS);
    expect(s.remains.body).toBeNull();
  });

  it('measures how near a beam passes', () => {
    const a = new THREE.Vector3(0, 0, 0);
    const b = new THREE.Vector3(10, 0, 0);
    expect(segmentDistance(new THREE.Vector3(5, 3, 0), a, b)).toBeCloseTo(3);
    expect(segmentDistance(new THREE.Vector3(-4, 3, 0), a, b)).toBeCloseTo(5);
    expect(segmentDistance(new THREE.Vector3(1, 1, 0), a, a)).toBeCloseTo(Math.SQRT2);
  });

  it('clears with the place', () => {
    const s = setup();
    s.remains.drop(new THREE.Vector3(), still, ['gloves'] as Kit[], 'air', HOME, 'clear');
    s.remains.clear();
    expect([s.remains.body, s.remains.drone.phase, s.remains.references.length]).toEqual([null, 'gone', 0]);
  });
});
