import { djFromWire, djNewRound, djToWire, type DjState } from '../music/dj';
import { ROUND_SECONDS } from '../music/songs';
import type { RoundState } from '../net/session';
import type { Room } from '../net/room';
import type { Ship } from '../ship/ship';
import { arenaById, arenaOfRound, type ArenaId, type ArenaProfile } from '../world/arenas';
import type { AsteroidField, FieldState } from '../world/asteroids';
import type { FieldLink } from './fieldlink';
import type { Flags } from './flags';
import type { Fleet, FleetEvent } from './fleet';
import { modeOfRound, ROUND_MODES, type RoomMode, type RoundMode } from './race';
import type { RoundClock } from './roundclock';

/** Online tournaments show the scoreboard this long before the next round starts (s). */
export const RESULTS_SECONDS = 12;
/** A round the game master cuts short shows its scoreboard this long: long enough to read one's place, short since the Hosts just asked for the next (s). */
export const CUT_RESULTS_SECONDS = 3;

/** The round as the tournament reads it each time: the round replaces its field, sides, battleship and ships. */
export interface TournamentWorld {
  readonly time: number;
  /** Online tournament this browser takes part in, or null offline. */
  readonly online: { readonly isLead: boolean; readonly session: { readonly room: string } } | null;
  /** The tournament this browser is in: its rule of modes follows the lead's. */
  readonly room: Room | null;
  /** The flight school or a job of the campaign: a course of its own, no game master. */
  readonly school: object | null;
  /** A trial of the campaign flown as a round: the campaign decides it. */
  readonly trialOf: object | null;
  readonly field: Pick<AsteroidField, 'layout' | 'snapshot' | 'clock'>;
  readonly flags: Pick<Flags, 'follow' | 'toState'> | null;
  readonly fleet: Pick<Fleet, 'follow' | 'toState'> | null;
  /** The running round's mode. */
  readonly roundMode: RoundMode;
  /** What the radio's DJ has on air. */
  readonly dj: DjState;
  readonly ships: readonly Ship[];
  readonly me: Ship | null;
  readonly drone: Ship | null;
  /** The Host watches: its clone is not printed. */
  readonly spectating: boolean;
}

/** What only the game does as a round of a tournament comes and goes: the scene, the screen, the voices. */
export interface TournamentCues {
  /** What the round before leaves besides the scores: its cues, moments, streaks, wreckage, probes and scoreboard. */
  clearRound(): void;
  /** What every round starts with on screen and in the cockpit: no replay, no old marks, free drift. */
  freshRound(): void;
  /** The round's mode is `mode` and its arena `arena`, its field built anew or from `state` (keeping the wreckage). */
  enter(arena: ArenaProfile, mode: RoundMode, state?: FieldState, keepWreckage?: boolean): void;
  /** Where the round is played and what it is, on the HUD. */
  announceArena(): void;
  /** A round of a known mode begins: its tips and briefing. */
  briefRound(): void;
  /** A fresh clone of a ship this browser runs. */
  respawn(ship: Ship): void;
  /** The own sponsor break ends: the new round prints a clone at once. */
  endSponsorBreak(): void;
  /** What the battleship's state the lead sent did (see Fleet.follow). */
  fleetEvents(events: FleetEvent[]): void;
  /** The radio's DJ has this on air now. */
  dj(dj: DjState): void;
}

/**
 * The rounds of a tournament: which round runs (the lead browser's word, followed by the others),
 * its mode and arena by the room's rule or the game master's choice, the lead counting rounds on
 * once the scoreboard has shown, a newcomer and a browser that started over arriving in the
 * round the lead names, and the round state the lead sends. Alone, the Host is its own game master.
 */
export class Tournament {
  /** Number of the running online round; a new number resets the scores. */
  roundId = 0;
  /** The round this browser was in when it started over in the tournament (see rejoin), until it knows the round again. */
  rejoinedFrom: number | null = null;
  /** The round whose arena the game master chose, instead of the room's order. */
  pickedArena: { round: number; arena: ArenaId } | null = null;
  /** What the game master chose on the plate of a new round; online the lead browser starts it once the scoreboard of the round cut short has been shown. */
  private nextRound: { arena: ArenaId; mode: RoomMode } | null = null;
  /** The game master is cutting the running round short for a new one. */
  roundCut = false;

  constructor(
    private readonly world: TournamentWorld,
    private readonly clock: Pick<RoundClock, 'arrive' | 'restart' | 'early' | 'follow' | 'lead' | 'now' | 'endsAtWall' | 'setEnd'>,
    private readonly fieldLink: Pick<FieldLink, 'followClock'>,
    private readonly cues: TournamentCues,
  ) {}

  /** A round starts from the menu: online the round is unknown until the lead tells it (round -1, see sync), alone it is round 0; nothing chosen, nothing cut. */
  reset(online: boolean) {
    this.roundId = online ? -1 : 0;
    this.nextRound = this.pickedArena = null;
    this.roundCut = false;
  }

  /** This browser's Host decides what is played: online the Host of the lead browser, alone the Host itself; the flight school has its own course. */
  get gameMaster() {
    const world = this.world;
    return !world.school && !world.trialOf && (!world.online || world.online.isLead);
  }

  /** The arena of the running online round, from the room and the round number. */
  arena(): ArenaProfile {
    const round = Math.max(0, this.roundId);
    const picked = this.pickedArena?.round === round ? arenaById(this.pickedArena.arena) : undefined;
    return picked ?? this.rotation(round);
  }

  /** The arena the room's rotation gives round `round` (see arenaOfRound): a deathmatch's place among the room's deathmatches is every round's in a room of them, every fifth's in a mixed one. */
  rotation(round: number): ArenaProfile {
    const mode = this.world.room?.mode ?? 'deathmatch';
    return arenaOfRound(this.world.online!.session.room, round, modeOfRound(mode, round), mode === 'mixed' ? Math.floor(round / ROUND_MODES.length) : round);
  }

  /** What an online round is, by the room's rule and the round number. */
  mode(): RoundMode {
    return modeOfRound(this.world.room?.mode ?? 'deathmatch', Math.max(0, this.roundId));
  }

  /** The round the radio's programme plays: a browser that started over plays on the round it was in until it hears the round again. */
  get programmeRound() {
    return this.roundId < 0 ? (this.rejoinedFrom ?? 0) : this.roundId;
  }

  /**
   * The game master chose the next round on the plate: the lead browser ends the running round for
   * everyone with a short scoreboard, by its clock as a round decided early does, so every
   * browser pays out its points; the next round then starts as any next round does. The job of
   * the lead browser may have gone to another while the plate was open: then nothing happens.
   */
  choose(next: { arena: ArenaId; mode: RoomMode }) {
    if (!this.world.online?.isLead) return;
    this.nextRound = next;
    this.roundCut = true;
    this.clock.setEnd(Math.min(this.clock.endsAtWall - this.clock.now(), CUT_RESULTS_SECONDS - RESULTS_SECONDS));
  }

  /** This browser started over in the tournament: it waits for the lead's round (see sync). */
  rejoin() {
    if (this.roundId >= 0) this.rejoinedFrom = this.roundId;
    this.roundId = -1;
    // the lead's clock may differ from the one this browser ran alone: its start comes with it
    this.clock.restart();
  }

  /** The lead browser's round state, as another browser follows it. */
  sync(round: RoundState) {
    const world = this.world;
    // the room's modes are the lead's: a link or a lobby listing may have named others
    if (round.m && world.room && round.m !== world.room.mode) world.room.mode = round.m;
    // so is the choice of the game master, known before the arena is entered
    if (round.a && round.id >= this.roundId) this.pickedArena = { round: round.id, arena: round.a };
    if (round.id === this.roundId) this.roundCut = round.c === 1;
    // the first round state a newcomer hears only tells it which round runs: its field is the
    // lead's snapshot already (see Online's onSync), not a fresh one. A browser that started
    // over in another round than its own leaves its own behind.
    if (this.roundId < 0) {
      if (this.rejoinedFrom !== null && this.rejoinedFrom !== round.id) this.clearRound();
      // a newcomer's clone was printed before it knew the round's arena; one back in a newer
      // round starts it afresh, wherever its clones flew in the old one
      const fresh = this.rejoinedFrom !== round.id;
      this.roundId = round.id;
      this.rejoinedFrom = null;
      this.arrive(fresh);
    } else if (round.id > this.roundId) {
      // a new round only once the running one is over; a lead that counts rounds up before
      // has nothing to say about this one, unless its game master chose the new round
      if (!round.a && this.clock.early) return;
      this.roundId = round.id;
      this.startNext();
    } else if (round.id < this.roundId) return;
    // the radio plays what the lead's game master as DJ put on air
    this.cues.dj(djFromWire(round.d));
    // the asteroids follow the lead browser's field time (see game/fieldlink)
    this.fieldLink.followClock(round.field);
    // the sides and cores of Capture the Flag are the lead's, and so is the President's
    // battleship: followed before the clock, so a round the lead ends early (a side won, the
    // battleship went down) is decided here too when its shortened clock arrives
    if (round.f && world.flags) world.flags.follow(round.f, world.time);
    if (round.b && world.fleet) this.cues.fleetEvents(world.fleet.follow(round.b));
    // the radio plays on this clock, so it follows the lead browser closely the same way
    this.clock.follow(round.left);
  }

  /** The lead browser's round goes on, the next one started once the scoreboard has shown; returns the round state it sends. */
  lead(): RoundState {
    const world = this.world;
    // the first lead browser of a room starts the clock; a new one continues the synced clock,
    // and one that started over without hearing another lead continues its own round
    if (this.roundId < 0) {
      this.roundId = this.rejoinedFrom ?? 0;
      this.arrive(false);
    }
    this.rejoinedFrom = null;
    if (!Number.isFinite(this.clock.endsAtWall)) this.clock.setEnd(ROUND_SECONDS);
    // the lead browser starts the next round once the scoreboard has been shown
    if (this.clock.now() >= this.clock.endsAtWall + RESULTS_SECONDS) {
      this.roundId++;
      // the DJ's programme goes on from the new round's start
      this.cues.dj(djNewRound(world.dj));
      // what the game master chose: the mode stays the room's rule from here on, the arena is this round's
      if (this.nextRound) {
        if (world.room) world.room.mode = this.nextRound.mode;
        this.pickedArena = { round: this.roundId, arena: this.nextRound.arena };
        this.nextRound = null;
      }
      this.startNext();
      this.clock.setEnd(ROUND_SECONDS);
    }
    const left = this.clock.lead();
    const round: RoundState = { id: this.roundId, left: +left.toFixed(3), field: +world.field.clock.toFixed(3), ...(world.room ? { m: world.room.mode } : {}), ...(this.pickedArena?.round === this.roundId ? { a: this.pickedArena.arena } : {}), ...(this.roundCut ? { c: 1 as const } : {}) };
    if (world.flags) round.f = world.flags.toState();
    if (world.fleet) round.b = world.fleet.toState();
    const dj = djToWire(world.dj);
    if (dj) round.d = dj;
    return round;
  }

  /**
   * Online: scores of the own ships start from zero, the scoreboard closes, the field and its
   * wreckage come back fresh, as in a solo round.
   */
  private startNext() {
    this.clock.arrive();
    this.clearRound();
    this.cues.freshRound();
    this.cues.enter(this.arena(), this.mode());
    this.reprintOwn();
    // the round's opening presents arena and field, and the announcer opens the broadcast
    this.cues.briefRound();
    // the new round's start comes with its first clock (see RoundClock.followStart)
    this.clock.restart();
  }

  /**
   * Online, the round's arena is known: a browser whose field is another one moves there,
   * and its ships with it, freshly printed, since where they flew may be rock in the new one.
   * A newcomer's ships were printed before it knew the arena (`reprint`): they are printed
   * again in it, on the grid in a race.
   */
  private arrive(reprint: boolean) {
    this.clock.arrive();
    const field = this.world.field;
    const arena = this.arena();
    const mode = this.mode();
    const sameField = field.layout?.key === arena.layout.key;
    if (reprint) this.cues.freshRound();
    if (!sameField) {
      this.cues.enter(arena, mode);
      this.cues.announceArena();
    } else if (mode !== this.world.roundMode) {
      // the field is right (a snapshot built it, with the wreckage restored alongside); only the
      // round's mode, and with it the course, changes
      this.cues.enter(arena, mode, field.snapshot(), true);
    }
    if (!sameField || reprint) this.reprintOwn();
    this.cues.briefRound();
  }

  /** Every ship this browser runs starts the arena with a fresh clone on its edge; a sponsor break in progress ends. */
  private reprintOwn() {
    const world = this.world;
    for (const ship of world.ships) {
      if (ship.owner !== null || ship === world.drone || (world.spectating && ship === world.me)) continue;
      if (ship === world.me) this.cues.endSponsorBreak();
      this.cues.respawn(ship);
    }
  }

  /** Online: scores of the own ships start from zero, the scoreboard closes, the wreckage goes. */
  private clearRound() {
    // the own clone too while it watches: it starts the round it flies with nothing
    for (const ship of this.world.ships) {
      if (ship.owner !== null) continue;
      ship.score = ship.kills = ship.deaths = ship.gates = ship.ways = 0;
      ship.finish = ship.skipLap = -1;
    }
    // nothing of the round before runs on in this one (a battleship's sinking blast, the crowd)
    this.cues.clearRound();
    this.roundCut = false;
  }
}
