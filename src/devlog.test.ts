import { describe, expect, it } from 'vitest';
import { DevLog, type FleetEvent } from './devlog';

/** The development log as the balance runs read it: a round's events kept in order, and summed up. */

const hit = (t: number, of: Partial<FleetEvent>): FleetEvent => ({ kind: 'fleet', t, event: 'hit', ship: 'Kessler', part: 'battery', zone: 2, weapon: 'laser', count: 1, ...of });

describe('the development log', () => {
  it('logs a bot’s decision only when it changes, and links a death to what both had decided in the seconds before', () => {
    const log = new DevLog();
    log.begin('deathmatch', 'belt');
    log.decide(1, 'Kessler', 0.52, 'attack', 'near');
    log.decide(1.2, 'Kessler', 0.52, 'attack', 'near');
    log.decide(5, 'Kessler', 0.52, 'flee', 'hull');
    log.decide(5.04, 'Vostok', 0.7, 'attack', 'near');
    log.decide(6, 'Mira', 0.7, 'roam', 'nobody');
    expect(log.filter('decision')).toHaveLength(4);
    expect(log.doing('Kessler')).toBe('flee');
    expect(log.doing('nobody')).toBeNull();
    log.death({ t: 6.5, ship: 'Kessler', skill: 0.5, cause: 'laser', into: null, killer: 'Vostok', range: 300, position: [0, 0, 0], speed: 80, impact: 0, note: null });
    const [death] = log.filter('death');
    // the attack of second 1 lies too far back, and Mira had no part in it
    expect(death).toMatchObject({ doing: 'flee', decisions: [{ ship: 'Kessler', decision: 'flee', skill: 0.5 }, { ship: 'Vostok', decision: 'attack', t: 5 }] });
  });

  it('sums a round up: deaths by cause, ship and decision, contacts, shoves, torpedoes and strain', () => {
    const log = new DevLog();
    log.begin('deathmatch', 'rings');
    log.decide(1, 'Kessler', 0.5, 'attack', 'near');
    const died = { skill: null, into: null, range: null, position: [0, 0, 0] as [number, number, number], speed: 0, impact: 0, note: null };
    log.death({ ...died, t: 2, ship: 'Kessler', cause: 'knockout', killer: 'Vostok', into: 'rock' });
    // a name another browser may send
    log.death({ ...died, t: 3, ship: '__proto__', cause: 'rock', killer: null });
    log.add({ kind: 'contact', t: 2, a: 'Kessler', b: 'Vostok', closing: 40, impulse: 20, outcome: 'shove', hullA: 0, hullB: 0 });
    log.add({ kind: 'shove', t: 2, by: 'Vostok', ship: 'Kessler', closing: 40 });
    log.add({ kind: 'act', t: 2, ship: 'Vostok', act: 'torpedo', detail: 'Kessler' });
    log.add({ kind: 'act', t: 4, ship: 'Vostok', act: 'torpedo gone', detail: 'rock' });
    log.strain('Kessler', 0.2, 1);
    log.strain('Kessler', 0.8, 1);
    log.strain('Vostok', 0, 2);
    const sum = log.summary();
    expect(sum).toMatchObject({ mode: 'deathmatch', arena: 'rings', deaths: { knockout: 1, rock: 1 }, whileDoing: { attack: 1, none: 1 }, afterDecision: { 'victim: attack': 1 }, contacts: { shove: 1 }, shoves: 1, knockouts: 1, torpedoes: { launched: 1, rock: 1 } });
    expect(Object.keys(sum.byShip)).toEqual(['Kessler', '__proto__']);
    expect(sum.fleet).toBeUndefined();
    expect(sum.strain).toMatchObject({ mean: 0.25, over: 0.25, most: 0.8 });
    expect(sum.strain.byShip.Kessler).toEqual({ mean: 0.5, over: 0.5, most: 0.8 });
    expect(JSON.parse(log.json())).toMatchObject({ arena: 'rings', events: expect.any(Array) });
  });

  it('tells a battleship that drifted out of the arena from one that was sunk', () => {
    const log = new DevLog();
    log.begin('fleet', 'belt');
    log.add(hit(1, { count: 3 }));
    log.add(hit(2, { count: 2 }));
    log.add(hit(3, { event: 'broken' }));
    log.add(hit(3, { event: 'shot', ship: 'sun', count: 4 }));
    log.add(hit(90, { event: 'strayed', ship: null }));
    expect(log.summary().fleet).toEqual({ hits: { 'battery laser': 5 }, shots: { sun: 4 }, broken: ['battery 2 at 3'], sunk: null, strayed: 90 });
    log.add(hit(95, { event: 'sunk', ship: null }));
    expect(log.summary().fleet?.sunk).toBe(95);
  });

  it('keeps the newest events once it is full, oldest first, and starts every round empty', () => {
    const log = new DevLog();
    log.begin('race', 'belt');
    for (let t = 0; t < 20003; t++) log.add({ kind: 'shove', t, by: 'a', ship: 'b', closing: 1 });
    const events = log.events();
    expect([events.length, events[0].t, events.at(-1)?.t]).toEqual([20000, 3, 20002]);
    expect(log.filter((e) => e.t > 20000)).toHaveLength(2);
    log.begin('race', 'rings');
    expect(log.events()).toEqual([]);
    expect(log.summary().strain).toEqual({ mean: 0, over: 0, most: 0, byShip: {} });
  });
});
