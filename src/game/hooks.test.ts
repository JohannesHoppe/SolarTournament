import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Online } from '../net/online';
import type { Bot } from '../ship/bots';
import type { Ship } from '../ship/ship';
import { boxLayout } from '../test/field';
import { destroyedLog, recordingCabin, recordingSparks, shipFor, testField, type Call } from '../test/round';
import type { Flags } from './flags';
import { BOT_GEAR, STOCK } from './hangar';
import { BOT_HOOK_HOLD, BOT_HOOK_PAUSE, CABLE_BREAK, flightTime, HOOK_RANGE, HOOK_RECHARGE, type Mark } from './hook';
import { BOT_CORE_CONE, FLING_SECONDS, HookPlay, type HookWorld } from './hooks';
import { Probes, type Probe } from './items';
import { Torpedoes } from './torpedoes';

const NOW = 100;
const DT = 1 / 60;
/** A field with nothing in it, and one with a hull box 100 m long at its middle (see boxLayout). */
const empty = testField();
empty.generate({ ...boxLayout('hooks-empty'), placements: [] });
const boxed = testField();
boxed.generate(boxLayout('hooks-box'));
const torpedoes = new Torpedoes({ puff: () => undefined } as never);

afterEach(() => {
  for (const torpedo of [...torpedoes.list]) torpedoes.remove(torpedo);
  vi.restoreAllMocks();
});

/** A sponsor probe at `position`, as the round's probes keep it. */
function probeAt(id: string, position: THREE.Vector3): Probe {
  return { id, kind: 'shield', luck: null, position: position.clone(), velocity: new THREE.Vector3(), mass: 50, slot: position.clone(), slotVelocity: new THREE.Vector3(), holder: null, astray: false } as unknown as Probe;
}

/** Capture the Flag's sides as the hook meets them: the cores `marks` it may bite, the lead's claims kept, a core in sight unless `blind`. */
function flagsOf(marks: Mark[], blind = false) {
  const claims: [string, number][] = [];
  const flags = { hookable: () => marks, claim: (ship: string, team: number) => void claims.push([ship, team]), inSight: () => !blind } as unknown as Flags;
  return { flags, claims };
}

/**
 * A round with the own ship `me` (a Host's, carrying the hook) far out in `field`, its nose along
 * -z towards the middle; every send, cue and port call kept, the round's time set through `clock`.
 */
function round(options: { field?: typeof empty; flags?: Flags | null; online?: 'lead' | 'follower' | null; lends?: boolean } = {}) {
  const me = shipFor('me', 'human', true);
  me.perks = { ...STOCK, hook: true };
  me.flight.position.set(0, 0, 10000);
  const ships: Ship[] = [me];
  const sent: Call[] = [];
  const braced: number[] = [];
  const { destroyed, deaths } = destroyedLog();
  const probes = new Probes();
  const clock = { now: NOW };
  const online: Pick<Online, 'sendHook' | 'isLead'> | null = options.online
    ? {
        isLead: options.online === 'lead',
        sendHook: (ship, hold, length) => void sent.push(['hook', ship.id, hold && ('target' in hold ? { target: hold.target.id } : 'rock' in hold ? { rock: hold.rock } : hold), length]),
      }
    : null;
  const world: HookWorld & { drone: Ship | null; towDrone: boolean; sparring: Bot | null } = {
    get time() {
      return clock.now;
    },
    me,
    ships,
    field: options.field ?? empty,
    flags: options.flags ?? null,
    probes,
    torpedoes,
    online,
    drone: null,
    towDrone: false,
    sparring: null,
    lendsHook: options.lends ?? false,
    destroyed,
  };
  const sparks = recordingSparks();
  const cabin = recordingCabin();
  const hooks = new HookPlay(world, sparks, cabin, { brace: (amount) => void braced.push(amount) });
  /** A ship of the round `distance` (units) along the own nose. */
  const ahead = (id: string, distance: number) => {
    const ship = shipFor(id);
    ship.flight.position.copy(me.flight.position).addScaledVector(me.flight.forward(new THREE.Vector3()), distance);
    ships.push(ship);
    return ship;
  };
  /** Steps the hooks `seconds` on, the round's time with them, the ships flying on their velocities. */
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) {
      clock.now += DT;
      hooks.updateHooks(DT);
      for (const ship of ships) ship.flight.position.addScaledVector(ship.flight.velocity, DT);
    }
  };
  return { me, ships, sent, braced, deaths, sparks, cabin, hooks, world, probes, clock, ahead, run };
}

const said = (calls: readonly Call[], name: string) => calls.filter((call) => call[0] === name);

describe('the hook as a round plays it', () => {
  it('fires on the key pressed, never again while it is held, and lets go on the next press', () => {
    const { me, hooks, cabin } = round();
    hooks.hookOwn(NOW, true);
    expect(hooks.tethers.has(me)).toBe(true);
    expect(said(cabin.calls, 'play')).toEqual([['play', 'laser', { volume: 0.7, rate: 0.3 }]]);
    hooks.hookOwn(NOW, true);
    expect(hooks.tethers.has(me)).toBe(true);
    hooks.hookOwn(NOW, false);
    hooks.hookOwn(NOW, true);
    expect(hooks.tethers.has(me)).toBe(false);
    // ready again only after the cable is reeled back
    expect(hooks.readyAt).toBe(NOW + HOOK_RECHARGE);
    hooks.hookOwn(NOW, false);
    hooks.hookOwn(NOW + 0.5, true);
    expect(hooks.tethers.has(me)).toBe(false);
  });

  it('fires only for a ship that carries it, or one the flight school lends it to', () => {
    const stock = round();
    stock.me.perks = STOCK;
    stock.hooks.press(NOW);
    expect(stock.hooks.tethers.size).toBe(0);
    expect(stock.hooks.carried(stock.me)).toBe(false);
    const lent = round({ lends: true });
    lent.me.perks = STOCK;
    lent.hooks.press(NOW);
    expect(lent.hooks.tethers.size).toBe(1);
  });

  it('reels a harpoon that bit nothing back after its flight, and the own ship is not flung', () => {
    const { me, hooks, run, sent } = round({ online: 'lead' });
    hooks.press(NOW);
    const tether = hooks.tethers.get(me)!;
    expect(tether.anchor).toBeNull();
    expect(tether.flying).toBeCloseTo(flightTime(HOOK_RANGE), 6);
    run(flightTime(HOOK_RANGE) + 0.05);
    expect(hooks.tethers.has(me)).toBe(false);
    // nothing held: nothing to tell, nothing to fling
    expect(sent).toEqual([]);
    expect(hooks.flungUntil).toBe(0);
  });

  it('bites a ship within reach, hurts its hull by the harpoon, and the own pilot feels it', () => {
    const { me, hooks, run, sent, sparks, cabin, braced, ahead } = round({ online: 'lead' });
    const prey = ahead('prey', HOOK_RANGE / 2);
    const hull = prey.hull;
    hooks.press(NOW);
    expect(hooks.tethers.get(me)!.anchor?.ship).toBe(prey);
    run(flightTime(HOOK_RANGE / 2) + 0.02);
    expect(sent).toContainEqual(['hook', 'me', { target: 'prey' }, expect.any(Number)]);
    expect(prey.hull).toBeLessThan(hull);
    expect(said(sparks.calls, 'sparks')).toHaveLength(1);
    expect(said(cabin.calls, 'flash').map((call) => call[2])).toContain('Hooked prey');
    expect(braced).toEqual([0.8]);
  });

  it('bites a ship again only after the hook was reeled back, and puts a kill down to the hooker', () => {
    const { hooks, deaths, ahead } = round();
    const prey = ahead('prey', HOOK_RANGE / 2);
    const hull = prey.hull;
    // another browser's word of two bites in quick succession: the second deals nothing
    const other = shipFor('other');
    hooks.remoteHook(other, null, null, prey, 1000);
    const once = prey.hull;
    expect(once).toBeLessThan(hull);
    hooks.remoteHook(other, null, null, prey, 1000);
    expect(prey.hull).toBe(once);
    prey.hull = 0.1;
    hooks.forget(other);
    hooks.remoteHook(other, null, null, prey, 1000);
    expect(deaths).toEqual([{ victim: prey, killer: other, cause: null, what: 'harpoon', impact: undefined, note: undefined }]);
  });

  it('hooks the hull box, pulls the own ship on it, and flings it off on letting go', () => {
    const { me, hooks, run, sent, cabin } = round({ field: boxed, online: 'lead' });
    hooks.press(NOW);
    const tether = hooks.tethers.get(me)!;
    expect(tether.anchor?.rock).toBeTruthy();
    run(tether.flying + 0.02);
    expect(sent[0]).toEqual(['hook', 'me', { rock: tether.anchor!.rock!.id }, expect.any(Number)]);
    expect(said(cabin.calls, 'flash').map((call) => call[2])).toContain('Hooked');
    const before = me.flight.position.z;
    run(0.5);
    // the winch reels the ship in towards the box
    expect(me.flight.position.z).toBeLessThan(before);
    hooks.press(NOW + 1);
    expect(sent.at(-1)).toEqual(['hook', 'me', null, undefined]);
    expect(hooks.flungUntil).toBeCloseTo(NOW + 0.5 + tether.flying + FLING_SECONDS, 0);
  });

  it('snaps the cable past its breaking load, and the own pilot hears it snap', () => {
    const { me, hooks, run, cabin, braced } = round({ field: boxed });
    hooks.press(NOW);
    run(hooks.tethers.get(me)!.flying + 0.02);
    const tether = hooks.tethers.get(me)!;
    tether.pull = CABLE_BREAK * 2;
    // a yank the cable cannot take: flying off the rock at many times the speed limit
    me.flight.velocity.set(0, 0, 1e6);
    run(DT);
    expect(hooks.tethers.has(me)).toBe(false);
    expect(said(cabin.calls, 'flash').map((call) => call[2])).toContain('Cable snapped');
    expect(braced).toContain(0.5);
  });

  it('lets go of a hook whose owner died, and of every cable on a clone printed anew', () => {
    const { me, hooks, run, ahead } = round();
    const prey = ahead('prey', HOOK_RANGE / 2);
    const hunter = ahead('hunter', HOOK_RANGE / 4);
    hooks.remoteHook(hunter, null, null, prey, 1000);
    hooks.press(NOW);
    hooks.dropCables(prey);
    expect(hooks.tethers.has(hunter)).toBe(false);
    expect(hooks.tethers.has(me)).toBe(true);
    me.alive = false;
    run(DT);
    expect(hooks.tethers.size).toBe(0);
    hooks.press(NOW);
    hooks.clearHooks();
    expect(hooks.tethers.size).toBe(0);
  });

  it('hangs a probe ahead on the rope, and another browser\'s lower id keeps one both bit', () => {
    const { me, hooks, run, probes, sent, cabin } = round({ online: 'follower' });
    const probe = probeAt('r1.0', me.flight.position.clone().add(new THREE.Vector3(0, 0, -5000)));
    probes.list.push(probe);
    expect(hooks.probeAt('r1.0')).toBe(probe.position);
    expect(hooks.probeAt('none')).toBeNull();
    hooks.press(NOW);
    run(hooks.tethers.get(me)!.flying + 0.02);
    expect(probe.holder).toBe(me);
    expect(sent).toContainEqual(['hook', 'me', { probe: 'r1.0' }, expect.any(Number)]);
    expect(said(cabin.calls, 'flash').map((call) => call[2])).toContain('PROBE ON THE LINE');
    // 'a' sorts before 'me': its hook keeps the probe
    const rival = shipFor('a');
    hooks.remoteProbeHook(rival, 'r1.0', 2000);
    expect(probe.holder).toBe(rival);
    expect(hooks.tethers.has(me)).toBe(false);
    // 'z' after it: its word changes nothing
    hooks.remoteProbeHook(shipFor('z'), 'r1.0', 2000);
    expect(probe.holder).toBe(rival);
    hooks.remoteProbeHook(rival, 'gone', 2000);
    // taken by the rival's ship: nothing left on its line
    probes.list.length = 0;
    run(DT);
    expect(hooks.tethers.has(rival)).toBe(false);
  });

  it('takes a torpedo ahead on the rope, and lets it fly on as the flinger\'s', () => {
    const { me, hooks, run, sent, clock } = round({ online: 'lead' });
    const shooter = shipFor('shooter');
    torpedoes.launch('t1', shooter, me, me.flight.position.clone().add(new THREE.Vector3(0, 0, -4000)), new THREE.Vector3(), NOW, false);
    const torpedo = torpedoes.find('t1')!;
    hooks.press(NOW);
    run(hooks.tethers.get(me)!.flying + 0.02);
    expect(torpedo.holder).toBe(me);
    expect(torpedo.own).toBe(true);
    expect(sent).toContainEqual(['hook', 'me', { torpedo: 't1' }, expect.any(Number)]);
    hooks.press(clock.now);
    expect(torpedo.holder).toBeNull();
    expect(torpedo.flinger).toBe(me);
    expect(torpedo.releasedAt).toBe(clock.now);
    // another browser's hook on it: the lower id is in charge
    hooks.remoteTorpedoHook(shipFor('z'), 't1', 1000);
    expect(torpedo.holder?.id).toBe('z');
    expect(torpedo.own).toBe(false);
    hooks.remoteTorpedoHook(shipFor('a'), 't1', 1000);
    expect(torpedo.holder?.id).toBe('a');
    hooks.remoteTorpedoHook(shipFor('b'), 't1', 1000);
    expect(torpedo.holder?.id).toBe('a');
    hooks.remoteTorpedoHook(shipFor('b'), 'none', 1000);
    // gone off: nothing left on the line
    torpedoes.remove(torpedo);
    run(DT);
    expect(hooks.tethers.size).toBe(0);
  });

  it('hands a core bitten to the lead\'s rules, or tells the lead', () => {
    const core = { team: 1, position: new THREE.Vector3(0, 0, 5000) };
    const alone = flagsOf([core]);
    const solo = round({ flags: alone.flags });
    solo.hooks.press(NOW);
    solo.run(solo.hooks.tethers.get(solo.me)!.flying + 0.02);
    expect(alone.claims).toEqual([['me', 1]]);
    expect(solo.hooks.tethers.size).toBe(0);
    // a core handed on: nothing held, nothing to fling
    expect(solo.hooks.flungUntil).toBe(0);
    const told = flagsOf([core]);
    const follower = round({ flags: told.flags, online: 'follower' });
    follower.hooks.press(NOW);
    follower.run(follower.hooks.tethers.get(follower.me)!.flying + 0.02);
    expect(told.claims).toEqual([]);
    expect(follower.sent).toEqual([['hook', 'me', { core: 1 }, undefined]]);
  });

  it('takes another browser\'s word of a core bitten only on the lead, for a core in sight', () => {
    const seen = flagsOf([]);
    round({ flags: seen.flags, online: 'lead' }).hooks.remoteCoreHook(shipFor('a'), 0);
    expect(seen.claims).toEqual([['a', 0]]);
    const blind = flagsOf([], true);
    round({ flags: blind.flags, online: 'lead' }).hooks.remoteCoreHook(shipFor('a'), 0);
    const follower = flagsOf([]);
    round({ flags: follower.flags, online: 'follower' }).hooks.remoteCoreHook(shipFor('a'), 0);
    expect([...blind.claims, ...follower.claims]).toEqual([]);
  });

  it('shows another browser\'s hook on a rock or on the own ship, which feels it', () => {
    const { me, hooks, cabin } = round({ field: boxed });
    const other = shipFor('other');
    const rock = [...boxed.asteroids.keys()][0];
    hooks.remoteHook(other, rock, new THREE.Vector3(), null, 2000);
    expect(hooks.tethers.get(other)?.anchor?.rock?.id).toBe(rock);
    hooks.remoteHook(other, 'none', new THREE.Vector3(), null, 2000);
    expect(hooks.tethers.has(other)).toBe(false);
    hooks.remoteHook(other, null, null, me, 2000);
    expect(said(cabin.calls, 'flash').map((call) => call[2])).toContain('Hooked by other');
    expect(said(cabin.calls, 'linkHit')).toEqual([['linkHit', 0.3, 0.2]]);
    hooks.remoteUnhook(other);
    expect(hooks.tethers.size).toBe(0);
  });

  describe('a bot', () => {
    /** A bot of daring 1 flying `ship` after `target`. */
    const botOf = (ship: Ship, target: Ship | null, waypoint: THREE.Vector3 | null = null) => {
      ship.perks = BOT_GEAR;
      return { ship, target, waypoint, hookReadyAt: 0, hookUntil: 0, skills: { daring: 1 }, ease: 0 } as unknown as Bot;
    };

    it('hooks the ship it hunts dead ahead, holds it a moment and lets go', () => {
      const { me, hooks, ships } = round();
      const hunter = shipFor('hunter');
      hunter.flight.position.copy(me.flight.position).addScaledVector(me.flight.forward(new THREE.Vector3()), -HOOK_RANGE / 2);
      ships.push(hunter);
      const bot = botOf(hunter, me);
      vi.spyOn(Math, 'random').mockReturnValue(0);
      hooks.botHook(bot, DT, NOW);
      expect(hooks.tethers.get(hunter)?.anchor?.ship).toBe(me);
      expect(bot.hookUntil).toBeCloseTo(NOW + flightTime(HOOK_RANGE / 2) + BOT_HOOK_HOLD, 6);
      expect(bot.hookReadyAt).toBe(bot.hookUntil + BOT_HOOK_PAUSE);
      hooks.botHook(bot, DT, NOW + 0.1);
      expect(hooks.tethers.has(hunter)).toBe(true);
      hooks.botHook(bot, DT, bot.hookUntil);
      expect(hooks.tethers.has(hunter)).toBe(false);
      // its hook not ready yet
      hooks.botHook(bot, DT, bot.hookUntil + 1);
      expect(hooks.tethers.has(hunter)).toBe(false);
    });

    it('never hooks without the gear, as the sparring bot, or a ship it does not hunt', () => {
      const { me, hooks, ships, world } = round();
      const hunter = shipFor('hunter');
      hunter.flight.position.copy(me.flight.position).addScaledVector(me.flight.forward(new THREE.Vector3()), -HOOK_RANGE / 2);
      ships.push(hunter);
      vi.spyOn(Math, 'random').mockReturnValue(0);
      const bare = botOf(hunter, me);
      hunter.perks = STOCK;
      hooks.botHook(bare, DT, NOW);
      const sparring = botOf(hunter, me);
      world.sparring = sparring;
      hooks.botHook(sparring, DT, NOW);
      world.sparring = null;
      hooks.botHook(botOf(hunter, null), DT, NOW);
      // its prey dead: a hook out lets go
      expect(hooks.tethers.size).toBe(0);
      const bot = botOf(hunter, me);
      hooks.botHook(bot, DT, NOW);
      me.alive = false;
      hooks.botHook(bot, DT, NOW + 0.1);
      expect(hooks.tethers.size).toBe(0);
    });

    it('fires at a core it flies for within the cone, and not with a ship in between', () => {
      const ahead = new THREE.Vector3(0, 0, 0);
      const core = { team: 0, position: ahead };
      const { flags } = flagsOf([core]);
      const { me, hooks, ships } = round({ flags });
      // the own ship well off the raider's line
      me.flight.position.set(HOOK_RANGE * 2, 0, 0);
      const raider = shipFor('raider');
      raider.flight.position.set(0, 0, HOOK_RANGE * 0.5);
      ships.push(raider);
      const bot = botOf(raider, null, ahead);
      hooks.botHook(bot, DT, NOW);
      expect(hooks.tethers.get(raider)?.anchor?.mark).toBe(core);
      expect(bot.hookUntil).toBeCloseTo(NOW + flightTime(HOOK_RANGE * 0.5) + 0.1, 6);
      // out of the cone, or another ship on the line: it flies on
      const off = round({ flags });
      const aside = shipFor('aside');
      aside.flight.position.set(HOOK_RANGE * 0.5 * BOT_CORE_CONE * 2, 0, HOOK_RANGE * 0.5);
      off.hooks.botHook(botOf(aside, null, ahead), DT, NOW);
      expect(off.hooks.tethers.size).toBe(0);
      const blocked = round({ flags });
      const behind = shipFor('behind');
      behind.flight.position.set(0, 0, HOOK_RANGE * 0.5);
      blocked.ships.push(behind, blocked.me);
      blocked.me.flight.position.set(0, 0, HOOK_RANGE * 0.25);
      blocked.hooks.botHook(botOf(behind, null, ahead), DT, NOW);
      expect(blocked.hooks.tethers.size).toBe(0);
    });
  });

  it('lets a remote ship\'s hook on the own ship pull only the end this browser runs', () => {
    const { me, hooks, run, ahead } = round();
    const other = ahead('other', HOOK_RANGE / 4);
    other.owner = 'peer';
    hooks.remoteHook(other, null, null, me, 1000);
    const before = me.flight.position.clone();
    run(0.5);
    // the own ship is reeled towards the other's nose
    expect(me.flight.position.distanceTo(other.flight.position)).toBeLessThan(before.distanceTo(other.flight.position));
  });
});
