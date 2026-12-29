import * as THREE from 'three';
import { devlog } from '../devlog';
import { t } from '../i18n/i18n';
import type { Online } from '../net/online';
import type { Bot } from '../ship/bots';
import { MAX_SPEED } from '../ship/flight';
import type { Ship } from '../ship/ship';
import type { AsteroidField } from '../world/asteroids';
import { IMMOVABLE, massOf, type Body } from '../world/bodies';
import type { Flags } from './flags';
import { aimHook, anchorPoint, BOT_HOOK_HOLD, BOT_HOOK_MIN, BOT_HOOK_PAUSE, botHooks, CABLE_BREAK, cableEnd, Cables, cablePull, clearOf, flightTime, floorOf, harpoonClosing, harpoonDamage, HOOK_RANGE, HOOK_RECHARGE, keepsHold, newTether, pullOn, type Anchor, type Mark, type Tether } from './hook';
import { PROBE_STEADY, type Probe, type Probes } from './items';
import type { Cabin, Destroyed, Sparks } from './ports';
import { BOOST_PUSH } from './race';
import type { Torpedo, Torpedoes } from './torpedoes';

/**
 * The hook as a round plays it (its physics in game/hook): the own hook fired and let go on its
 * key, a bot's hook at the ship it hunts or at a core of Capture the Flag, the harpoon's flight
 * and bite, every cable pulling the ships this browser runs and snapping past its load, a probe
 * or a torpedo hung on the rope, a core bitten handed to the rules, a ship's hull taking the
 * harpoon's energy, the own ship flung off on letting go, and what other browsers tell of their
 * hooks. What only the game does with it (the camera's kick) goes out through `HookCues`.
 */

/** A bot of Capture the Flag fires its harpoon at a core it may take that lies this close to its nose's line (rad, about 3°; see HookPlay.botHookCore). */
export const BOT_CORE_CONE = 0.05;
/**
 * Let go by its hook, the own ship flies off along its swing, across its nose. For
 * FLING_SECONDS the flight computer turns the nose onto the new course and the autopilot
 * leaves the drift alone, unless the pilot steers more than FLING_STEER (stick deflection).
 */
export const FLING_SECONDS = 1.2;
export const FLING_STEER = 0.1;

/** The round as its hooks read it each time: the round replaces its ships, field, probes, torpedoes and sides. */
export interface HookWorld {
  readonly time: number;
  readonly me: Ship | null;
  readonly ships: readonly Ship[];
  readonly field: AsteroidField;
  readonly flags: Flags | null;
  readonly probes: Pick<Probes, 'list' | 'find' | 'hook' | 'letGo'>;
  readonly torpedoes: Pick<Torpedoes, 'list' | 'find'>;
  readonly online: Pick<Online, 'sendHook' | 'isLead'> | null;
  /** The flight school's target drone, no ship to hook unless `towDrone`. */
  readonly drone: Ship | null;
  /** The drill has the target drone there to be towed (Scout One). */
  readonly towDrone: boolean;
  /** The flight school's sparring bot, which never hooks. */
  readonly sparring: Bot | null;
  /** The flight school lends its training clones a hook (never in a mission of the campaign). */
  readonly lendsHook: boolean;
  readonly destroyed: Destroyed;
}

/** What only the game does with a hook: the camera's kick. */
export interface HookCues {
  /** The camera's kick at least `amount` (see Cabin.jolt, which adds). */
  brace(amount: number): void;
}

/** A rock (or what else a hook holds that is not a ship) as the body at a cable's end. */
const heldBody = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), mass: IMMOVABLE };
function rockBody(mass: number, at: THREE.Vector3, velocity: THREE.Vector3): Body {
  heldBody.mass = mass;
  heldBody.position.copy(at);
  heldBody.velocity.copy(velocity);
  return heldBody;
}
/** A hook's anchor, the owner's nose and the cable's far end this frame. */
const hookPoint = new THREE.Vector3();
const hookBefore = new THREE.Vector3();
const hookNose = new THREE.Vector3();
const hookVelocity = new THREE.Vector3();
const hookEnd = new THREE.Vector3();
/** The line to a core a bot aims at, and the nose's direction of a harpoon that misses. */
const toCore = new THREE.Vector3();
const hookForward = new THREE.Vector3();

export class HookPlay {
  /** The hooks out, by the ship that fired them, and their cables (see game/hook). */
  readonly tethers = new Map<Ship, Tether>();
  /** When each ship's harpoon last bit a ship this browser runs (game time, s; see harpooned). */
  private readonly harpoonedAt = new Map<Ship, number>();
  /** The cables' lines on screen. */
  readonly cables = new Cables();
  /** When the own hook is ready again (game time, s). */
  readyAt = 0;
  /** Whether the own hook's key was held last frame. */
  private held = false;
  /** The own ship was let go by its hook: until then the flight computer turns it onto its new course (see FLING_SECONDS). */
  flungUntil = 0;

  constructor(
    private readonly world: HookWorld,
    private readonly effects: Pick<Sparks, 'sparks'>,
    private readonly cabin: Pick<Cabin, 'flash' | 'damaged' | 'linkHit' | 'play' | 'beep'>,
    private readonly cues: HookCues,
  ) {}

  /** A ship has the hook: gear bought in the hangar, or lent by the flight school for its drills (never in a mission of the campaign, whose ship has what it was fitted with). */
  carried(ship: Ship): boolean {
    return ship.perks.hook || this.world.lendsHook;
  }

  /**
   * V, the right mouse button: pressed, the own hook fires along the nose, and the winch reels
   * in while it holds; pressed again, it lets go (see game/hook). A toggle, so the hands stay
   * free for every other maneuver on the cable. `held` is the key while the own clone may use
   * it (never in the clamps of a round's opening).
   */
  hookOwn(now: number, held: boolean) {
    const pressed = held && !this.held;
    this.held = held;
    if (pressed) this.press(now);
  }

  /** The own hook's key pressed: the hook fires, or lets go of what it holds. */
  press(now: number) {
    const me = this.world.me!;
    if (this.tethers.has(me)) this.unhook(me);
    // the hook is gear bought in the hangar; the flight school lends its training clones one
    else if (now >= this.readyAt && this.carried(me)) this.fireHook(me);
  }

  /**
   * A bot's hook: now and then it hooks the ship it hunts, dead ahead within reach, reels it in
   * for a moment and lets go (see BOT_HOOK_RATE); never the flight school's bots, never racing.
   */
  botHook(bot: Bot, dt: number, now: number) {
    const ship = bot.ship;
    // the hook is gear: a round's bots carry it (BOT_GEAR), the flight school's sparring bot not
    if (!ship.perks.hook) return;
    const target = bot.target;
    const tether = this.tethers.get(ship);
    if (tether) {
      // the ship it hooked, whichever it hunts now
      const hooked = tether.anchor?.ship;
      if (now >= bot.hookUntil || (hooked && !hooked.alive)) this.unhook(ship);
      return;
    }
    if (this.world.flags && bot.waypoint && now >= bot.hookReadyAt && this.botHookCore(bot, this.world.flags, now)) return;
    if (!target || bot === this.world.sparring || bot.waypoint || now < bot.hookReadyAt) return;
    const distance = target.flight.position.distanceTo(ship.flight.position);
    if (!botHooks(bot.skills.daring, bot.ease, distance, dt) || aimHook(ship, this.world.field, this.world.ships)?.anchor.ship !== target) return;
    this.fireHook(ship);
    devlog?.add({ kind: 'act', t: now, ship: ship.name, act: 'hook', detail: target.name });
    bot.hookUntil = now + flightTime(distance) + BOT_HOOK_HOLD;
    bot.hookReadyAt = bot.hookUntil + BOT_HOOK_PAUSE;
  }

  /**
   * A bot of Capture the Flag flying for a core it may take (the other side's, or its own
   * adrift) fires its harpoon at it once the core lies within BOT_CORE_CONE of its nose,
   * between BOT_HOOK_MIN and nine tenths of the hook's reach, with nothing in between: a raider
   * need not dive through the guards to the core. True when it fired.
   */
  private botHookCore(bot: Bot, flags: Flags, now: number): boolean {
    const ship = bot.ship;
    const marks = flags.hookable(ship);
    for (const mark of marks) {
      const line = toCore.subVectors(mark.position, ship.flight.position);
      const distance = line.length();
      if (distance < BOT_HOOK_MIN || distance > HOOK_RANGE * 0.9 || ship.flight.noseAngleTo(line) > BOT_CORE_CONE) continue;
      if (aimHook(ship, this.world.field, this.world.ships, marks)?.anchor.mark?.team !== mark.team) return false;
      this.fireHook(ship);
      bot.hookUntil = now + flightTime(distance) + 0.1;
      bot.hookReadyAt = bot.hookUntil + BOT_HOOK_PAUSE;
      return true;
    }
    return false;
  }

  /** The harpoon leaves the nose: it bites what lies ahead within reach (in Capture the Flag a core it may take too), or flies out and is reeled back. */
  fireHook(ship: Ship) {
    const world = this.world;
    const marks: Mark[] = [];
    for (const probe of world.probes.list) if (!probe.holder) marks.push({ team: -1, probe, position: probe.position });
    for (const torpedo of world.torpedoes.list) if (!torpedo.holder) marks.push({ team: -1, torpedo, position: torpedo.position });
    if (world.flags) marks.push(...world.flags.hookable(ship));
    const aim = aimHook(
      ship,
      world.field,
      // a target drone is no ship to hook, unless the drill has it there to be towed (Scout One)
      world.ships.filter((other) => other !== world.drone || world.towDrone),
      marks,
    );
    const end = aim ? aim.at : ship.nose(new THREE.Vector3()).addScaledVector(ship.flight.forward(hookForward), HOOK_RANGE);
    this.tethers.set(ship, newTether(ship, aim?.anchor ?? null, flightTime(aim?.distance ?? HOOK_RANGE), end, 0, this.cables.take()));
    if (ship === world.me) this.cabin.play('laser', { volume: 0.7, rate: 0.3 });
  }

  /** A hook lets go: the cable is reeled back. The own hook is ready again after HOOK_RECHARGE; a hook this browser fired and that held is told to the others. */
  unhook(ship: Ship) {
    const tether = this.tethers.get(ship);
    if (!tether) return;
    this.tethers.delete(ship);
    this.cables.give(tether.line);
    // a torpedo let go flies on from the string, still the flinger's for a moment (see FLING_CREDIT)
    const torpedo = tether.flying <= 0 ? tether.anchor?.mark?.torpedo : undefined;
    if (torpedo?.holder === ship) {
      torpedo.holder = null;
      torpedo.flinger = ship;
      torpedo.releasedAt = this.world.time;
    }
    // a probe let go before it arrived flies back to its slot (see PROBE_THRUST)
    const probe = tether.flying <= 0 ? tether.anchor?.mark?.probe : undefined;
    if (probe) this.world.probes.letGo(probe, ship);
    // a core bitten was handed on to the rules: nothing held, nothing to fling; a probe is too
    // light to fling a ship
    const held = !!tether.anchor && (!tether.anchor.mark || !!torpedo || !!probe) && tether.flying <= 0;
    if (ship.owner === null && held) this.world.online?.sendHook(ship, null);
    if (ship !== this.world.me) return;
    this.readyAt = this.world.time + HOOK_RECHARGE;
    if (held && !probe && ship.alive) this.flungUntil = this.world.time + FLING_SECONDS;
  }

  /** Every hook lets go. */
  clearHooks() {
    for (const ship of [...this.tethers.keys()]) this.unhook(ship);
  }

  /**
   * A ship's clone is printed afresh where it was not: no cable survives it, its own nor one
   * hooked on its hull. Each browser lets go of what it has; one that runs a hook tells the
   * others (see unhook), so every browser that learns of the reprint (the holder's own, or all
   * of them for a nova or a side given) is enough.
   */
  dropCables(ship: Ship) {
    this.unhook(ship);
    for (const tether of [...this.tethers.values()]) if (tether.anchor?.ship === ship) this.unhook(tether.owner);
  }

  /** What the round keeps of a ship by the ship itself goes with it, so a ship gone is not held. */
  forget(ship: Ship) {
    this.harpoonedAt.delete(ship);
  }

  /**
   * Every hook out: a harpoon on its way bites when it arrives, a cable pulls the ships this
   * browser runs (the owner, and a hooked ship), and every cable is drawn from its owner's
   * nose. A hook whose owner, rock or ship is gone lets go, and so does a cable that snaps.
   */
  updateHooks(dt: number) {
    const world = this.world;
    for (const tether of this.tethers.values()) {
      const owner = tether.owner;
      if (!owner.alive) {
        this.unhook(owner);
        continue;
      }
      let bit = false;
      if (tether.flying > 0) {
        tether.flying -= dt;
        if (tether.flying <= 0) {
          bit = true;
          // a miss is reeled back; so is a harpoon whose rock broke or whose ship died on the way
          const at = tether.anchor ? anchorPoint(tether.anchor, hookPoint) : null;
          if (!at || !tether.anchor) {
            // it held nothing (see unhook)
            tether.anchor = null;
            this.unhook(owner);
            continue;
          }
          // as much cable out as the way to the bite over what the cable lies on already (a rock
          // come across it while the harpoon flew): the rope starts slack, never with a jerk by
          // the way round the rock
          tether.cable.follow(world.field, at, owner.flight.position, false);
          tether.length = tether.cable.length(at, owner.flight.position);
          // a core bitten goes to the rules, its cable the tow cable from then on; a torpedo or
          // a probe hangs on the rope (see hookedTorpedo, hookedProbe)
          const mark = tether.anchor.mark;
          if (mark?.torpedo || mark?.probe) {
            if (!(mark.torpedo ? this.hookedTorpedo(owner, mark.torpedo, tether.length) : this.hookedProbe(owner, mark.probe!, tether.length))) {
              this.unhook(owner);
              continue;
            }
          } else if (mark) {
            this.hookedCore(owner, mark.team);
            this.unhook(owner);
            continue;
          } else this.hooked(owner, tether.anchor, tether.length);
        }
      }
      const nose = owner.nose(hookNose);
      if (tether.flying > 0 || !tether.anchor) {
        Cables.draw(tether.line, nose, cableEnd(tether, nose, hookEnd));
        continue;
      }
      const at = anchorPoint(tether.anchor, hookPoint);
      // a torpedo gone off, or a probe taken (by the hooker on arrival, or by a ship that
      // touched it first on the way): nothing left on the line
      const torpedo = tether.anchor.mark?.torpedo;
      const probe = tether.anchor.mark?.probe;
      const held = torpedo ?? probe;
      if (!at || (torpedo && !world.torpedoes.list.includes(torpedo)) || (probe && (!world.probes.list.includes(probe) || probe.holder !== owner))) {
        this.unhook(owner);
        continue;
      }
      // the cable lies on whatever comes across it, every browser following it for itself (see
      // game/cable); it snaps where wrapping is no answer on the browser that runs the hook (the
      // others are told it let go), never in the step it bit, which lays it as the ship moved
      // while the harpoon flew
      const owns = owner.owner === null;
      // (nor for the jump of another browser's ship on it, set right as this browser predicts it)
      if (!tether.cable.follow(world.field, at, owner.flight.position, owns && !bit, tether.anchor.ship?.corrected ?? 0)) {
        this.cableSnapped(owner);
        continue;
      }
      Cables.draw(tether.line, nose, at, tether.cable);
      // a ship hooked to a ship: one rope between two bodies of the same mass, each end pulled
      // on the browser that runs it (both at once where one browser runs both); a torpedo or a
      // probe, which every browser has, pulled everywhere (another browser's ship as it last
      // told of it); hooked to a rock, the rock is the anchor, far too heavy to move, and so is a
      // piece of junk, which no browser moves for a cable (its sheets would tear before it came).
      // Each end pulls along its own stretch, the winch keeping it clear of the piece it lies on.
      const target = tether.anchor.ship;
      let length: number | null = tether.length;
      const rock = tether.anchor.rock;
      const anchor = target ? target.body : held ? held : rockBody(rock && !rock.junk ? massOf(rock) : IMMOVABLE, at, rock ? world.field.surfaceVelocity(rock, at, hookVelocity) : hookVelocity.set(0, 0, 0));
      const runsAnchor = held ? true : target?.owner === null;
      const path = owns || runsAnchor ? tether.cable.path(owns) : null;
      const farFloor = path ? clearOf(owner, path.farRock) : 0;
      const floor = path ? clearOf(owner, path.nearRock) : floorOf(owner, tether.anchor);
      // the winch yanks as hard as a coil throws: up to the limit plus a coil's push; a probe's
      // thrusters burn against its swing (see PROBE_STEADY)
      const limit = MAX_SPEED + BOOST_PUSH;
      const steady = probe ? PROBE_STEADY : 0;
      if (owns) {
        hookBefore.copy(owner.flight.velocity);
        length = pullOn(owner.body, anchor, length, true, floor, limit, dt, runsAnchor ? 'moved' : target ? 'elsewhere' : 'fixed', path, farFloor, steady, tether);
        // past its breaking load the cable snaps (see CABLE_BREAK), on the browser that runs the hook
        tether.pull = cablePull(tether.pull, hookBefore, owner.flight.velocity, owner.body.mass, dt);
        if (tether.pull > CABLE_BREAK) length = null;
      } else if (runsAnchor && (target || held)) length = pullOn(anchor, owner.body, length, true, floor, limit, dt, 'elsewhere', path, farFloor, steady, tether);
      if (length === null) {
        this.cableSnapped(owner);
        continue;
      }
      tether.length = length;
    }
  }

  /** A hook's cable snapped: it lets go, and the own pilot feels the jerk and hears it. */
  private cableSnapped(owner: Ship) {
    this.unhook(owner);
    if (owner === this.world.me) this.snapCue();
  }

  /** The cue of a cable that snapped under the own ship: a word, and a crack through the hull. */
  snapCue() {
    this.cabin.flash(this.world.time, t('Cable snapped'), 1.5);
    this.cabin.play('explosion', { volume: 0.4, rate: 3 });
    this.cues.brace(0.5);
  }

  /**
   * A harpoon of this browser bit a core of Capture the Flag: the lead's rules decide whether it
   * is taken (see Flags.claim); another browser's lead is told. The own pilot hears it bite.
   */
  private hookedCore(owner: Ship, team: number) {
    const world = this.world;
    if (owner.owner !== null || !world.flags) return;
    if (!world.online || world.online.isLead) world.flags.claim(owner.id, team);
    else world.online.sendHook(owner, { core: team });
    if (owner !== world.me) return;
    this.cabin.play('explosion', { volume: 0.5, rate: 2.4 });
    this.cabin.beep(523, 0.08, 0.12);
  }

  /**
   * A harpoon of this browser bit a sponsor probe: it hangs on the rope, and the winch reels it
   * in to the ship, which takes it when it arrives (see items). Until then it is anyone's who
   * touches it first. The others are told, and pull it on the same cable from the ship's
   * states. False when it is gone or another hook holds it already.
   */
  private hookedProbe(owner: Ship, probe: Probe, length: number): boolean {
    const world = this.world;
    if (owner.owner !== null || probe.holder || !world.probes.list.includes(probe)) return false;
    world.probes.hook(probe, owner);
    world.online?.sendHook(owner, { probe: probe.id }, length);
    if (owner === world.me) {
      this.cabin.play('explosion', { volume: 0.5, rate: 2.4 });
      this.cabin.flash(world.time, t('PROBE ON THE LINE'), 2);
    }
    return true;
  }

  /**
   * A ship of another browser hooked a probe (checked against the hook's reach where it
   * arrives): it hangs on that ship's rope here too, pulled from that ship's states. Two hooks
   * that bit the same probe at once: the ship with the lower id keeps it, on every browser.
   */
  remoteProbeHook(owner: Ship, id: string, length: number) {
    const probe = this.world.probes.find(id);
    if (!probe || (probe.holder && probe.holder !== owner && keepsHold(probe.holder.id, owner.id))) return;
    if (probe.holder && probe.holder !== owner) this.unhook(probe.holder);
    this.unhook(owner);
    this.world.probes.hook(probe, owner);
    this.tethers.set(owner, newTether(owner, { rock: null, local: null, ship: null, mark: { team: -1, probe, position: probe.position } }, 0, new THREE.Vector3(), length, this.cables.take()));
  }

  /** Where a probe is now, as this browser has it, or null. */
  probeAt(id: string): THREE.Vector3 | null {
    return this.world.probes.find(id)?.position ?? null;
  }

  /**
   * A harpoon of this browser bit a torpedo (see FLING_CREDIT): it hangs on the rope, its motor
   * still pushing for its target, and this browser decides from now on where it goes off; the
   * others are told, its shooter's browser lets go of it. False when it is gone or someone else
   * holds it already.
   */
  private hookedTorpedo(owner: Ship, torpedo: Torpedo, length: number): boolean {
    const world = this.world;
    if (owner.owner !== null || torpedo.holder || !world.torpedoes.list.includes(torpedo)) return false;
    torpedo.holder = owner;
    torpedo.own = true;
    world.online?.sendHook(owner, { torpedo: torpedo.id }, length);
    if (owner === world.me) {
      this.cabin.play('explosion', { volume: 0.5, rate: 2.4 });
      this.cabin.flash(world.time, t('TORPEDO ON THE LINE'), 2);
    }
    return true;
  }

  /**
   * A ship of another browser hooked a torpedo (checked against the hook's reach where it
   * arrives): it hangs on that ship's rope here too, and that browser decides where it goes off.
   * Two hooks that bit the same torpedo at once: the ship with the lower id keeps it, on every
   * browser, so exactly one browser is in charge of it.
   */
  remoteTorpedoHook(owner: Ship, id: string, length: number) {
    const torpedo = this.world.torpedoes.find(id);
    if (!torpedo || (torpedo.holder && torpedo.holder !== owner && keepsHold(torpedo.holder.id, owner.id))) return;
    if (torpedo.holder && torpedo.holder !== owner) this.unhook(torpedo.holder);
    this.unhook(owner);
    torpedo.holder = owner;
    torpedo.own = false;
    this.tethers.set(owner, newTether(owner, { rock: null, local: null, ship: null, mark: { team: -1, torpedo, position: torpedo.position } }, 0, new THREE.Vector3(), length, this.cables.take()));
  }

  /** A ship of another browser says its harpoon bit a core: the lead's rules decide (see Flags.claim). */
  remoteCoreHook(owner: Ship, team: number) {
    const flags = this.world.flags;
    if (flags && this.world.online?.isLead && flags.inSight(owner.flight.position, team)) flags.claim(owner.id, team);
  }

  /** A hook of this browser bit: the others are told, and the own pilot feels and hears it. */
  private hooked(owner: Ship, anchor: Anchor, length: number) {
    if (owner.owner !== null || anchor.mark) return;
    this.world.online?.sendHook(owner, anchor.rock ? { rock: anchor.rock.id, local: anchor.local } : { target: anchor.ship }, length);
    if (anchor.ship) this.harpooned(owner, anchor.ship);
    if (owner !== this.world.me) return;
    this.cabin.play('explosion', { volume: 0.5, rate: 2.4 });
    this.cabin.beep(523, 0.08, 0.12);
    this.cabin.flash(this.world.time, anchor.ship ? t('Hooked {name}', { name: anchor.ship.name }) : t('Hooked'), 1.2);
    if (anchor.ship) this.cues.brace(0.8);
  }

  /** A ship of another browser hooked a rock or a ship: its cable shows here, and pulls a ship this browser runs. */
  remoteHook(owner: Ship, rock: string | null, local: THREE.Vector3 | null, target: Ship | null, length: number) {
    this.unhook(owner);
    const asteroid = rock ? this.world.field.asteroids.get(rock) : undefined;
    const anchor: Anchor | null = asteroid && local ? { rock: asteroid, local: local.clone(), ship: null, mark: null } : target ? { rock: null, local: null, ship: target, mark: null } : null;
    if (!anchor) return;
    this.tethers.set(owner, newTether(owner, anchor, 0, new THREE.Vector3(), length, this.cables.take()));
    if (target === this.world.me) {
      this.cabin.flash(this.world.time, t('Hooked by {name}', { name: owner.name }), 2);
      this.cabin.linkHit(0.3, 0.2);
    }
    if (target) this.harpooned(owner, target);
  }

  /**
   * A harpoon bit a ship: on the browser that runs that ship, the hull takes its kinetic energy
   * (see harpoonDamage), whichever side the hooker is on; a ship it kills is the hooker's kill.
   */
  private harpooned(owner: Ship, target: Ship) {
    if (target.owner !== null || !target.alive) return;
    const now = this.world.time;
    // a hook bites again only after it was reeled back (HOOK_RECHARGE); a browser that says so
    // faster, even by half, deals no damage with it (the messages' lag bunches a few)
    const last = this.harpoonedAt.get(owner) ?? -Infinity;
    if (now - last < HOOK_RECHARGE / 2) return;
    this.harpoonedAt.set(owner, now);
    const status = target.structural(harpoonDamage(harpoonClosing(owner, target)), now);
    if (status === 'protected') return;
    this.effects.sparks(target.flight.position, owner.color, 80);
    if (target.isLocal) this.cabin.damaged();
    if (status === 'destroyed') this.world.destroyed(target, owner, null, 'harpoon');
  }

  /** A ship of another browser let go of its hook. */
  remoteUnhook(owner: Ship) {
    this.unhook(owner);
  }
}
