import { fieldParts, joinParts, type FieldState, type ShovedState } from '../world/asteroids';
import { SYNC_EVERY, type FieldSlice } from '../world/fieldsync';
import { LASER_COOLDOWN, type ShipState } from '../ship/ship';
import type { WreckState } from '../world/wrecks';
import { CHEATS, type Cheat } from './plausible';
import { ownIdentity } from './identity';
import { receiptFrom, Receipts, type Witness } from './receipt';
import { LocalTransport, MAX_MESSAGE_BYTES, TrysteroTransport, type Transport } from './transport';
import { roomMode } from './room';
import type { RoomMode } from '../game/race';
import { arenaById, type ArenaId } from '../world/arenas';
import type { DjWire } from '../music/dj';
import { HELD_MAX, type ProbeState } from '../game/items';
import { ONLINE_LOAD } from '../game/torpedoes';
import type { FlagsState } from '../game/flags';
import { TORPEDO_HITS, ZONE_HITS, type FleetState } from '../game/fleet';
import { complete, djWire, fieldState, fieldSync, flagsState, headTimes, fleetState, id, ids, int, probeStates, isRecord, MAX_COORDINATE, MAX_COUNT, MAX_FIELD_TIME, MAX_ROUND_FIELD, MAX_SPEED, num, ROUND_LIMIT, shipState, shovedState, UNIT_LENGTH, vec, wreckStates } from './validate';

/** Ship states go out this often (Hz); the receivers predict the motion in between, and take at most three times as many. */
const STATE_RATE = 15;
/**
 * A newcomer waits this long for the peers already in the room before deciding who leads (ms).
 * Over the internet the first WebRTC connections take a few seconds.
 */
const SETTLE_MS = 6000;
/**
 * A peer that has sent nothing for this long cannot lead (ms): a lead browser in a hidden tab
 * runs no frames and sends nothing, so the next one takes over. A peer that speaks again after
 * such a silence counts as live only after as long again, so that it can report first whether
 * it started over (see Session.restart).
 */
const LIVENESS_MS = 2500;
/**
 * A browser that ran no frames or heard none of its peers for this long starts over (ms). It
 * judges itself cut off sooner than the others judge it silent, so the one whose link failed
 * is the one that starts over, not the ones that went on without it.
 */
const CUT_OFF_MS = 2000;
/** A browser whose peers follow a lead it has no link to waits this long for that link (s) before the Host is told; a first link over the relay takes a few seconds. */
const UNREACHABLE_SECONDS = 20;
/** A reported join time this much later than the known one means the peer started over (s); well above network jitter. */
const RESTART_SLACK = 1;
/**
 * A peer first heard after this browser settled joined at most this long before it was first
 * heard (s): the time a WebRTC link takes to form, as long as a newcomer waits for the others.
 */
const LINK_SLACK = SETTLE_MS / 1000;
/**
 * A peer's start over is taken up (the field sent again, see Online) at most once in this long
 * (s): an honest browser is cut off for at least CUT_OFF_MS before it starts over, so it never
 * starts over faster; a stream of them would only cost the lead its bandwidth.
 */
const PEER_RESTART_GAP = 2;
/** How often a browser that got no receipt asks the server for one again (s, see net/receipt): it is behind every browser that has one. */
const RECEIPT_RETRY = 60;
const RECEIPT_FIRST_RETRY = 5;
/** A browser without a receipt ranks this far behind those with one (s), beyond any time in a room: an age nobody witnessed never goes ahead of a witnessed one. */
const UNWITNESSED = 1e9;
/** How often a settled browser checks its election against whom the others follow (s, see Session.reconcile). */
const RECONCILE_SECONDS = 1;

/** A group of the lead election: its lead, how many it is (the lead and its followers), when its lead claims to have joined (s). */
type Group = { id: string; size: number; joined: number };

/**
 * Whether group `a` goes ahead of group `b` when the two meet (see Session.reconcile): the larger
 * one, and of two alike the one whose lead claims to have joined more than RESTART_SLACK before
 * the other's, else the one whose lead has the lower id, as two that joined at once settle it.
 */
function ahead(a: Group, b: Group): boolean {
  if (a.size !== b.size) return a.size > b.size;
  if (Math.abs(a.joined - b.joined) > RESTART_SLACK) return a.joined < b.joined;
  return a.id < b.id;
}

/**
 * Seconds left in a round reported by a lead browser, at the least: the results after a round
 * last 12 s, a clock far below would hold everyone on the scoreboard.
 */
const MIN_ROUND_LEFT = -60;
/** Places per tournament: Hosts and bots together; with bots, the lead browser fills free places. */
export const TOURNAMENT_SIZE = 8;
/** Ships one peer may run: its own and the bots of a lead browser, at most a full tournament. */
const MAX_SHIPS_PER_PEER = TOURNAMENT_SIZE;
/**
 * A nova core of one shooter counts on one part of the battleship once: the
 * same part named again by it within this long (s) is the same blast told twice.
 */
const MIN_BLAST_INTERVAL = 0.07;
/**
 * One shooter's laser hits on one ship (or the battleship) are taken at most as fast as a twin
 * laser fires (LASER_COOLDOWN halved, 0.09 s) in the long run, and in bursts of up to this many:
 * the shooter's frames send a shot due between two of them with the later one (a 30 fps frame
 * sends two shots 0.067 s apart), and the network delivers what was held up by a lost packet or
 * a long frame at once: half a second of shots (a resent packet's wait and a frame's) comes as one
 * burst. Spacing single arrivals would drop such honest hits.
 */
const HIT_BURST = 6;
/** Hits per peer and second, and as many beams: every ship it runs firing as fast as the laser allows, each beam through a few ships. */
const MAX_HITS_PER_SECOND = MAX_SHIPS_PER_PEER * 12;
/** Destructions per peer and second: a nova core can take every ship one browser runs at once, but each dies only once a clone. */
const MAX_DESTRUCTIONS_PER_SECOND = MAX_SHIPS_PER_PEER;
/** Cheat reports per peer and second: a browser reports each cheater once. */
const MAX_CHEAT_REPORTS_PER_SECOND = 2;
/** Pieces of wreckage one peer's ships shoot or ram per second, generous for several ships firing at once. */
const MAX_WRECK_HITS_PER_SECOND = 20;
/** Torpedo launches, hits, torpedoes gone and probes taken, per peer and second: a few of each per clone, eight ships at most. */
const MAX_TORPEDO_EVENTS_PER_SECOND = 12;
/**
 * Pieces of the field the lead's battleship rams aside per second: each contact one message, a
 * piece pushed again for every frame its hull plows on into it, and a shower of fragments
 * meeting it at once.
 */
const MAX_RAMS_PER_SECOND = 60;
/**
 * Motions of the field's pieces after a contact per second (see world/contacts): two for each
 * contact, a few contacts in a round in most arenas, the Satellite Junkyard's crossing junk a
 * contact every few seconds, a rock's fragments meeting its neighbours at once.
 */
const MAX_KNOCKS_PER_SECOND = 40;
/**
 * The strikes of the Satellite Junkyard's junk a browser tells of (message `fj`): one as a hull
 * punches into a piece's sheet or strikes its core, a few a second for the ships it runs even
 * when a pack of bots ploughs through a cloud of junk.
 */
const MAX_STRIKES_PER_SECOND = 20;
/** The lead sends a slice of its field every SYNC_EVERY seconds (see world/fieldsync): twice that rate with room for a burst. */
const MAX_SYNCS_PER_SECOND = 2 / SYNC_EVERY;
/** The parts of a battleship are numbered from zero, far fewer than this (see game/fleet); one message counts a laser's hit, a torpedo's or a nova core's. */
const MAX_FLEET_ZONE = 31;
/** The most hits a part takes (the reactor's): a nova core breaks a part close by outright. */
const MAX_PART_HITS = Math.max(...Object.values(ZONE_HITS));
/**
 * A newcomer's snapshot goes in parts (see sendSync), each at most this much JSON (bytes), the
 * first with the wreckage and probes it carries besides: well under what a message may hold, a
 * family's whole state (some 4 KB at most) far within it. The Rings broken to their last pieces,
 * every one knocked, come in some 20 parts.
 */
const SNAPSHOT_PART_BYTES = (MAX_MESSAGE_BYTES * 3) / 8;
/** A snapshot never comes in more parts than this: every list of a field at the bound of its check (see validate, MAX_ROCKS) fills some 40. */
const MAX_SNAPSHOT_PARTS = 64;
/**
 * A snapshot whose parts still come is taken at most this long after the newcomer joined or
 * started over (s): the most parts there are at a part a second, a link of some 200 kbit/s
 * beside the states; past it the newcomer starts over and the lead sends it a new one.
 */
const MAX_SNAPSHOT_SECONDS = MAX_SNAPSHOT_PARTS;
/** The lead sends a newcomer its field once, again when it starts over; a few at once when several join, each in its parts. */
const MAX_SNAPSHOTS_PER_SECOND = 2 * MAX_SNAPSHOT_PARTS;
/** A browser pings every peer this often (s): the scoreboard's reading is never far stale. */
const PING_INTERVAL = 1;
/** The reading shown is the median of a peer's last this many round trips, so one slow or lost packet does not jump it around. */
const PING_SAMPLES = 5;
/** Pings and pongs a peer may send per second, each: a browser pings once a second, this allows for jitter and a peer that just reconnected. */
const MAX_PING_RATE = 4;

/**
 * Round clock of the lead browser: which round is running, how many seconds are left, and the
 * field time, so every browser turns and moves the asteroids alike; the room's modes as the lead
 * plays them, so a Host who came by a link or a lobby listing that names others plays the same
 * rounds; in Capture the Flag also the sides and the cores (see game/flags), in the President's
 * Fleet the battleship (see game/fleet).
 */
/**
 * The lead's round: `a` names its arena where the game master chose it, `c` says the game master
 * is cutting it short for a new one, `d` is what the game master as the round's DJ put on air
 * (see music/dj): its step through the programme `o`, a title it typed `t`, and when that song
 * began in seconds into the round `f`; without `d` the radio runs as the programme does.
 */
export type RoundState = { id: number; left: number; field: number; m?: RoomMode; a?: ArenaId; c?: 1; f?: FlagsState; b?: FleetState; d?: DjWire };

export type Vec = number[];

/** What a snapshot's first part carries besides its part of the field: the wreckage in flight, the probes taken this round and those in flight. */
type SnapshotRest = { wrecks: WreckState[]; taken: string[]; probes: ProbeState[] };

/**
 * The peer that runs a ship, read from its id: "p:<peer>" for a Host, "b:<peer>:<n>" for a bot,
 * null for any other. A bot's number is one of the lead's places, 0 to TOURNAMENT_SIZE - 1 without
 * leading zeros (see Roster.setBotCount): a browser can name no more ships than it can run, so nothing it
 * sends makes the others keep a ship, or what they check of one, beyond those.
 */
export function ownerOf(shipId: string): string | null {
  const match = /^(?:p:([A-Za-z0-9]+)|b:([A-Za-z0-9]+):(0|[1-9][0-9]{0,2}))$/.exec(shipId);
  if (!match || (match[3] !== undefined && Number(match[3]) >= TOURNAMENT_SIZE)) return null;
  return match[1] ?? match[2];
}

const seconds = () => performance.now() / 1000;

/** Buckets a Budget keeps before it drops those full again (they hold no more than a new one). */
const MAX_BUCKETS = 1024;

/** A token bucket per key (a peer, a shooter and its target): at most `rate` messages per second, in bursts of up to `burst`. */
class Budget {
  private readonly buckets = new Map<string, { tokens: number; at: number }>();
  constructor(
    private readonly rate: number,
    private readonly burst = rate,
  ) {}

  spend(key: string) {
    const now = seconds();
    const bucket = this.buckets.get(key) ?? { tokens: this.burst, at: now };
    bucket.tokens = Math.min(this.burst, bucket.tokens + (now - bucket.at) * this.rate);
    bucket.at = now;
    this.buckets.set(key, bucket);
    if (this.buckets.size > MAX_BUCKETS) for (const [other, kept] of this.buckets) if (other !== key && kept.tokens + (now - kept.at) * this.rate >= this.burst) this.buckets.delete(other);
    if (bucket.tokens < 1) return false;
    bucket.tokens--;
    return true;
  }

  forget(key: string) {
    this.buckets.delete(key);
  }

  /** Forgets the buckets whose keys `match`. */
  forgetWhere(match: (key: string) => boolean) {
    for (const key of this.buckets.keys()) if (match(key)) this.buckets.delete(key);
  }
}

/**
 * The tournament protocol between peers. Every peer simulates its own ship (and the lead
 * browser its bots) and sends their states. The shooter decides whether a beam hit and tells
 * the owner of the ship it hit; the owner applies the damage and announces a destruction.
 * Wreckage shot or rammed goes to everyone, fragments and the pieces of a wreck are
 * deterministic. The lead browser (the peer
 * longest in the room that is still sending) runs the bots and the round clock and brings
 * newcomers up to date. A browser that lost the others for a while starts over as the newest
 * in the room: the others went on without it, so it takes their round and field. It also pings
 * every peer once a second with a number it echoes back, and times the pong for the scoreboard's
 * reading of the link's delay (see pingTo).
 *
 * Nothing that arrives is trusted: every message is checked (see validate.ts), messages about
 * a ship only count from the peer that runs it, and every kind of message has a rate limit.
 */
export class Session {
  /** Ship states of a peer, with the time it sent them on its own clock (seconds its page has run), or null when it named none. */
  onStates: (states: ShipState[], round: RoundState | null, from: string, sent: number | null) => void = () => {};
  onFire: (shooter: string, from: Vec, to: Vec) => void = () => {};
  onHit: (target: string, origin: Vec, direction: Vec, shooter: string) => void = () => {};
  /** `position` and `velocity` are where the victim broke up, on its owner's screen. */
  onDestroyed: (victim: string, killer: string | null, deaths: number, position: Vec | null, velocity: Vec | null, nova: boolean, blast: boolean, held: number) => void = () => {};
  /** A piece of wreckage was shot or rammed on another browser. */
  onWreck: (id: string) => void = () => {};
  /** A ship of another browser hit a part of the President's battleship in a round (see game/fleet). */
  onFleetHit: (zone: number, round: number, shooter: string, count: number, nova: boolean) => void = () => {};
  /** The lead browser's battleship rammed a piece of the field in a round: the piece's motion since (see game/fleet). */
  onRam: (state: ShovedState, round: number) => void = () => {};
  /** A piece of the field struck another or a ring in a round, as the lead browser decided: its motion since (see world/contacts). */
  onKnock: (state: ShovedState, round: number) => void = () => {};
  /** A ship of another browser struck a piece of the Satellite Junkyard's junk in a round, as its browser decided: the piece's motion since (see ShipContacts.meetJunk). */
  onStrike: (state: ShovedState, round: number, ship: string) => void = () => {};
  /** A slice of the lead browser's field in a round, with the field times its comets' heads broke up (null for one still whole, see world/fieldsync). */
  onFieldSync: (slice: FieldSlice, round: number, heads: (number | null)[]) => void = () => {};
  /** A ship of another browser launched a torpedo, at a target or none. */
  onTorpedo: (id: string, shooter: string, target: string | null, position: Vec, velocity: Vec) => void = () => {};
  /**
   * A torpedo went off or was shot down, where: told by the browser that launched it (`shooter`
   * null), by the browser whose ship `holder` took it on its hook (and decides for it since),
   * or by one whose ship `shooter` shot it down.
   */
  onTorpedoGone: (id: string, position: Vec, shooter: string | null, holder: string | null) => void = () => {};
  /** Another browser's torpedo hit a ship this browser runs. */
  onTorpedoHit: (target: string, shooter: string, torpedo: string) => void = () => {};
  /** A ship of another browser took a probe, in the third of a race its browser names (see placeBucket). */
  onProbe: (probe: string, ship: string, bucket: number) => void = () => {};
  /** A ship of another browser set off its nova core, here. */
  onNova: (ship: string, position: Vec, at: number) => void = () => {};
  /** A ship of another browser blew itself up, here, at field time `at` (see Arsenal.selfDestruct). */
  onSelfDestruct: (ship: string, position: Vec, at: number) => void = () => {};
  /** A ship of another browser dropped a decoy, here, flying so (see game/decoys). */
  onDecoy: (ship: string, position: Vec, velocity: Vec) => void = () => {};
  /** A ship of another browser hooked a rock (a point in the rock's frame), a ship, a core of Capture the Flag (its side), a torpedo or a sponsor probe (by id), with this much cable out; or let go (null). */
  onHook: (ship: string, hold: { rock: string | null; local: Vec | null; target: string | null; core: number | null; torpedo: string | null; probe: string | null; length: number } | null) => void = () => {};
  /** Another browser says a ship cheats (see plausible.ts). */
  onCheat: (ship: string, from: string) => void = () => {};
  /** The lead's field, the wreckage in flight, and the probes taken this round. */
  onSync: (field: FieldState, wrecks: WreckState[], probesTaken: string[], probes: ProbeState[]) => void = () => {};
  onPeerJoin: (id: string) => void = () => {};
  onPeerLeave: (id: string) => void = () => {};
  /** The lead this room follows cannot be reached from here (see heed): no field and no round clock will come. Told once. */
  onUnreachable: () => void = () => {};
  /** This browser started over (see restart): it takes the round and field of the lead browser again. */
  onRestart: () => void = () => {};
  /** Another peer started over and waits for the field. */
  onPeerRestart: (id: string) => void = () => {};

  private nextStateAt = 0;
  /** When this peer entered the room, on this browser's clock (s). */
  private readonly joinedAt = seconds();
  /** When this peer joined or last started over, on this browser's clock (s): its place in the election. */
  private startedAt = this.joinedAt;
  private restartedAt = -Infinity;
  /**
   * When each peer joined or last started over, on this browser's clock: its reported time in
   * the room, subtracted from the moment its message arrived. Every peer works it out from the
   * same reports, so all of them elect the same lead. A report can only move it later (the
   * peer started over), never earlier, so no peer can push itself ahead of the others.
   */
  private readonly peerJoinedAt = new Map<string, number>();
  /**
   * Peers that showed up after this browser settled claiming to be older than the lead: lined up
   * behind it (see plausibleJoin), and never close enough to it to make it step back.
   */
  private readonly linedUp = new Set<string>();
  /** Peers first heard after this browser settled: their join time is no earlier than LINK_SLACK before that, and never a tie with the lead (see plausibleJoin). */
  private readonly late = new Set<string>();
  /** The lead each peer says it follows (its states carry it), checked against the own election (see reconcile). */
  private readonly follows = new Map<string, string>();
  /** Peers left out of the election: by age they would lead, but they say they follow another (see heed). */
  private readonly passed = new Set<string>();
  /** The elected peer that follows another, whom it follows, and since when it was so (s; see heed). */
  private deferred: { lead: string; to: string; since: number } | null = null;
  private toldUnreachable = false;
  /** The peers each peer says came before it (its states carry them once a second), vouching for a late peer's join time (see vouch). */
  private readonly elders = new Map<string, Set<string>>();
  /** Late peers whose own join time is believed: the others follow it (reconcile) or vouch for it (vouch). */
  private readonly believed = new Set<string>();
  /** When the own elders next go out with the states (s). */
  private nextEldersAt = 0;
  /** The join time each peer last claimed, on this browser's clock: believed for a peer most others follow (see reconcile). */
  private readonly claimed = new Map<string, number>();
  /** When the own election is next checked against whom the others follow (s). */
  private nextReconcile = 0;
  /** When each peer's start over was last taken up (see PEER_RESTART_GAP). */
  private readonly peerRestartedAt = new Map<string, number>();
  /** The age each peer named last (s, see hear): it only falls when the peer starts over. */
  private readonly heardAge = new Map<string, number>();
  /** The times on the peers' receipts (ms, the server's clock), each checked (see net/receipt). */
  private readonly receipts = new Map<string, number>();
  /** The peers whose receipt is being checked, each with the parts of its field that came meanwhile: whether it leads is known only then. */
  private readonly checking = new Map<string, (() => void)[]>();
  /** The peers with a receipt that started over since, and when (s, this browser's clock). */
  private readonly over = new Map<string, number>();
  /** This browser's clock (s) at the server's zero while it has no receipt of its own: read off the first peer's that showed one. */
  private serverZero: number | null = null;
  private nextReceiptAt = 0;
  private readonly receiptBudget = new Budget(1, 2);
  private readonly snapshotBudget = new Budget(MAX_SNAPSHOTS_PER_SECOND);
  /** When each peer last spoke; kept when its link drops, so its return is noticed. */
  private readonly lastHeard = new Map<string, number>();
  /** When any peer last spoke. */
  private lastHeardAny = -Infinity;
  /** When a peer spoke again after a silence of more than LIVENESS_MS. */
  private readonly backAt = new Map<string, number>();
  /** When this browser last ran a frame. */
  private lastFrameAt = 0;
  /** The lead this browser followed at the last frame. */
  private followed: string | null = null;
  /** When each shooter's blast last hit each part of the battleship ("shooter>@zone", "shooter>*zone"). */
  private readonly lastBlast = new Map<string, number>();
  /** Each shooter's laser hits on each ship ("shooter>target", "shooter>@" for the battleship), see HIT_BURST. */
  private readonly laserHits = new Budget(2 / LASER_COOLDOWN, HIT_BURST);
  /** Each shooter's torpedo blasts on each part of the battleship ("shooter>@zone"): a salvo of a clone's whole load at once, then as often as a reloaded one; that each torpedo counts once is the evidence's to see (see Evidence.fleetHit). */
  private readonly blastHits = new Budget(1, ONLINE_LOAD);
  private readonly hitBudget = new Budget(MAX_HITS_PER_SECOND);
  private readonly destroyBudget = new Budget(MAX_DESTRUCTIONS_PER_SECOND);
  private readonly wreckBudget = new Budget(MAX_WRECK_HITS_PER_SECOND);
  private readonly torpedoBudget = new Budget(MAX_TORPEDO_EVENTS_PER_SECOND);
  private readonly cheatBudget = new Budget(MAX_CHEAT_REPORTS_PER_SECOND);
  private readonly ramBudget = new Budget(MAX_RAMS_PER_SECOND);
  private readonly knockBudget = new Budget(MAX_KNOCKS_PER_SECOND);
  private readonly strikeBudget = new Budget(MAX_STRIKES_PER_SECOND);
  private readonly syncBudget = new Budget(MAX_SYNCS_PER_SECOND);
  private readonly stateBudget = new Budget(STATE_RATE * 3);
  private readonly beamBudget = new Budget(MAX_HITS_PER_SECOND);
  private readonly pingBudget = new Budget(MAX_PING_RATE);
  private readonly pongBudget = new Budget(MAX_PING_RATE);
  /** When every peer is next pinged (see tick). */
  private nextPingAt = 0;
  /** How long to the next asking for a missing receipt (s): soon at first, since a lead without one loses its round to the first newcomer that has one. */
  private receiptWait = RECEIPT_FIRST_RETRY;
  /** The number of the ping outstanding to each peer: a pong naming any other is stale and ignored. */
  private readonly pingSeq = new Map<string, number>();
  /** When the outstanding ping to each peer went out, on this browser's clock (s). */
  private readonly pingSentAt = new Map<string, number>();
  /** Each peer's last few round trips (ms, see PING_SAMPLES), for the median pingTo reads. */
  private readonly pingSamples = new Map<string, number[]>();
  /**
   * The snapshot on its way to each peer (see sendSync): its parts wait for the peer to take
   * them, and a new one gives up what of the last still waits, so a peer that starts over again
   * and again makes this browser hold no more than one snapshot for it.
   */
  private readonly syncing = new Map<string, AbortController>();
  private synced = false;
  /** The parts of the lead's snapshot taken so far (see sendSync): whose, how many it comes in, its layout's key and field time, when its last part came, each part by its place, and the wreckage and probes the first carries. */
  private parts: { from: string; count: number; k: string; t: number; at: number; of: Map<number, FieldState>; rest: SnapshotRest | null } | null = null;
  private left = false;

  private constructor(
    private readonly transport: Transport,
    readonly room: string,
    /** Checks who has been here since when; none between the tabs of one browser. */
    private readonly witness: Witness | null = null,
  ) {
    this.nextReceiptAt = this.joinedAt + this.receiptWait;
    transport.on('rc', (d, from) => {
      const receipt = receiptFrom(d);
      if (!receipt || !this.witness || this.receipts.has(from) || this.checking.has(from) || !this.receiptBudget.spend(from)) return;
      this.checking.set(from, []);
      this.witness.check(from, receipt, (time) => {
        const held = this.checking.get(from) ?? [];
        this.checking.delete(from);
        this.guard(() => {
          if (time !== null) this.receipted(from, time);
          for (const take of held) take();
        });
      });
    });
    transport.on('s', (d, from) => this.receiveStates(d, from));
    transport.on('f', (d, from) => {
      const shooter = id(d?.i);
      const a = vec(d?.a, 3, MAX_COORDINATE);
      const b = vec(d?.b, 3, MAX_COORDINATE);
      if (shooter && a && b && ownerOf(shooter) === from && this.beamBudget.spend(from)) this.guard(() => this.onFire(shooter, a, b));
    });
    transport.on('h', (d, from) => {
      const target = id(d?.t);
      const shooter = id(d?.i);
      const origin = vec(d?.o, 3, MAX_COORDINATE);
      const direction = vec(d?.d, 3, UNIT_LENGTH);
      if (!target || !shooter || !origin || !direction || ownerOf(shooter) !== from || !this.hitBudget.spend(from)) return;
      // one hit per shot and ship at most: the laser has a cooldown
      if (this.laserHits.spend(`${shooter}>${target}`)) this.guard(() => this.onHit(target, origin, direction, shooter));
    });
    transport.on('x', (d, from) => {
      const victim = id(d?.v);
      // no killer (null), or a killer's id; anything else is refused
      const killer = d?.k === null ? null : (id(d?.k) ?? undefined);
      const deaths = int(d?.de, 0, MAX_COUNT);
      const position = vec(d?.p, 3, MAX_COORDINATE);
      const velocity = vec(d?.u, 3, MAX_SPEED);
      // what its clone held when it died (twin laser, plating, nova core: see packItems), which flies out as probes
      const held = int(d?.it, 0, HELD_MAX);
      if (!victim || killer === undefined || deaths === null || held === null || ownerOf(victim) !== from || !this.destroyBudget.spend(from)) return;
      this.guard(() => this.onDestroyed(victim, killer, deaths, position, velocity, d?.n === 1, d?.b === 1, held));
    });
    transport.on('w', (d, from) => {
      const wreck = id(d?.i);
      if (wreck && this.wreckBudget.spend(from)) this.guard(() => this.onWreck(wreck));
    });
    transport.on('bh', (d, from) => {
      const shooter = id(d?.i);
      const zone = int(d?.z, 0, MAX_FLEET_ZONE);
      const round = int(d?.n, 0, MAX_COUNT);
      // a nova core's hits on a part are at most all the part takes, a torpedo's TORPEDO_HITS
      const nova = d?.v === 1;
      const count = int(d?.c, 1, nova ? MAX_PART_HITS : TORPEDO_HITS);
      if (!shooter || zone === null || round === null || count === null || ownerOf(shooter) !== from || !this.hitBudget.spend(from)) return;
      // a laser hits one part a shot, as often as it fires; a torpedo's blast each part once, a salvo's all together; a nova each part once
      if (!(nova ? this.spaced(`${shooter}>*${zone}`) : count > 1 ? this.blastHits.spend(`${shooter}>@${zone}`) : this.laserHits.spend(`${shooter}>@`))) return;
      this.guard(() => this.onFleetHit(zone, round, shooter, count, nova));
    });
    transport.on('br', (d, from) => {
      // only the lead flies the battleship, so only the lead rams with it
      const state = shovedState(d?.m);
      const round = int(d?.n, 0, MAX_COUNT);
      if (!state || round === null || from !== this.leadId || !this.ramBudget.spend(from)) return;
      this.guard(() => this.onRam(state, round));
    });
    transport.on('fk', (d, from) => {
      // the lead decides the contacts of the field's pieces, so only the lead sends them
      const state = shovedState(d?.m);
      const round = int(d?.n, 0, MAX_COUNT);
      if (!state || round === null || from !== this.leadId || !this.knockBudget.spend(from)) return;
      this.guard(() => this.onKnock(state, round));
    });
    transport.on('fj', (d, from) => {
      // the browser that runs a ship decides what it strikes, so only that browser tells of it
      const state = shovedState(d?.m);
      const round = int(d?.n, 0, MAX_COUNT);
      const ship = id(d?.s);
      if (!state || round === null || !ship || ownerOf(ship) !== from || !this.strikeBudget.spend(from)) return;
      this.guard(() => this.onStrike(state, round, ship));
    });
    transport.on('fs', (d, from) => {
      // the lead's field is the one every browser sets its own to, so only the lead sends it
      const slice = fieldSync(d?.s);
      const round = int(d?.n, 0, MAX_COUNT);
      const heads = headTimes(d?.h);
      if (!slice || round === null || !heads || from !== this.leadId || !this.syncBudget.spend(from)) return;
      this.guard(() => this.onFieldSync(slice, round, heads));
    });
    transport.on('tl', (d, from) => {
      const torpedo = id(d?.i);
      const shooter = id(d?.s);
      const target = d?.t === null ? null : id(d?.t);
      const position = vec(d?.p, 3, MAX_COORDINATE);
      const velocity = vec(d?.v, 3, MAX_SPEED);
      if (!torpedo || !shooter || target === undefined || !position || !velocity || ownerOf(shooter) !== from || !this.torpedoBudget.spend(from)) return;
      this.guard(() => this.onTorpedo(torpedo, shooter, target, position, velocity));
    });
    transport.on('tg', (d, from) => {
      const torpedo = id(d?.i);
      const position = vec(d?.p, 3, MAX_COORDINATE);
      if (!torpedo || !position || !this.torpedoBudget.spend(from)) return;
      // the browser that launched it says where it went off, or the one of a ship of its own that
      // took it on its hook (the game checks that it did); any other only for a ship of its own
      // that shot it down (a torpedo's id is its shooter's and a number, see game.fireTorpedo)
      const holder = d?.h === undefined ? null : id(d.h);
      if (holder && ownerOf(holder) === from) this.guard(() => this.onTorpedoGone(torpedo, position, null, holder));
      else if (ownerOf(torpedo.slice(0, torpedo.lastIndexOf('.'))) === from) this.guard(() => this.onTorpedoGone(torpedo, position, null, null));
      else {
        const shooter = id(d?.s);
        if (shooter && ownerOf(shooter) === from) this.guard(() => this.onTorpedoGone(torpedo, position, shooter, null));
      }
    });
    transport.on('ic', (d, from) => {
      const probe = id(d?.c);
      const ship = id(d?.s);
      // a browser that names no third took it in the middle
      const bucket = d?.b === undefined ? 1 : int(d.b, 0, 2);
      if (probe && ship && bucket !== null && ownerOf(ship) === from && this.torpedoBudget.spend(from)) this.guard(() => this.onProbe(probe, ship, bucket));
    });
    transport.on('hk', (d, from) => {
      const ship = id(d?.s);
      if (!ship || ownerOf(ship) !== from || !this.torpedoBudget.spend(from)) return;
      if (d?.x) {
        this.guard(() => this.onHook(ship, null));
        return;
      }
      // a rock with a point on it, a ship, a core, a torpedo or a probe; and the cable out
      const rock = d?.r === undefined ? null : id(d.r);
      const local = d?.l === undefined ? null : vec(d.l, 3, MAX_COORDINATE);
      const target = d?.t === undefined ? null : id(d.t);
      const core = d?.c === undefined ? null : int(d.c, 0, 1);
      const torpedo = d?.o === undefined ? null : id(d.o);
      const probe = d?.p === undefined ? null : id(d.p);
      const length = num(d?.n, 0, MAX_COORDINATE);
      if (length === null || [rock, target, core, torpedo, probe].filter((hold) => hold !== null).length !== 1 || (rock !== null) !== (local !== null)) return;
      this.guard(() => this.onHook(ship, { rock, local, target, core, torpedo, probe, length }));
    });
    transport.on('nv', (d, from) => {
      const ship = id(d?.s);
      const position = vec(d?.p, 3, MAX_COORDINATE);
      const at = num(d?.t, 0, MAX_FIELD_TIME);
      if (ship && position && at !== null && ownerOf(ship) === from && this.torpedoBudget.spend(from)) this.guard(() => this.onNova(ship, position, at));
    });
    transport.on('dc', (d, from) => {
      const ship = id(d?.s);
      const position = vec(d?.p, 3, MAX_COORDINATE);
      const velocity = vec(d?.v, 3, MAX_SPEED);
      if (ship && position && velocity && ownerOf(ship) === from && this.torpedoBudget.spend(from)) this.guard(() => this.onDecoy(ship, position, velocity));
    });
    transport.on('sd', (d, from) => {
      const ship = id(d?.s);
      const position = vec(d?.p, 3, MAX_COORDINATE);
      const at = num(d?.t, 0, MAX_FIELD_TIME);
      if (ship && position && at !== null && ownerOf(ship) === from && this.torpedoBudget.spend(from)) this.guard(() => this.onSelfDestruct(ship, position, at));
    });
    transport.on('ch', (d, from) => {
      const ship = id(d?.s);
      if (ship && CHEATS.includes(d?.r) && this.cheatBudget.spend(from)) this.guard(() => this.onCheat(ship, from));
    });
    transport.on('tk', (d, from) => {
      const target = id(d?.t);
      const shooter = id(d?.s);
      const torpedo = id(d?.i);
      if (target && shooter && torpedo && ownerOf(shooter) === from && this.torpedoBudget.spend(from)) this.guard(() => this.onTorpedoHit(target, shooter, torpedo));
    });
    transport.on('pi', (d, from) => {
      const seq = int(d?.n, 0, MAX_COUNT);
      if (seq === null || !this.pingBudget.spend(from)) return;
      this.transport.send('po', { n: seq }, from);
    });
    transport.on('po', (d, from) => {
      const seq = int(d?.n, 0, MAX_COUNT);
      if (seq === null || !this.pongBudget.spend(from) || seq !== this.pingSeq.get(from)) return;
      const sentAt = this.pingSentAt.get(from);
      if (sentAt === undefined) return;
      this.pingSentAt.delete(from);
      const samples = this.pingSamples.get(from) ?? [];
      samples.push((seconds() - sentAt) * 1000);
      if (samples.length > PING_SAMPLES) samples.shift();
      this.pingSamples.set(from, samples);
    });
    transport.on('y', (d, from) => {
      // only a browser that just joined or started over takes a field, once, and only from the
      // lead it elects, a peer that was here before it; the field is read only then
      const age = num(d?.g, 0, MAX_FIELD_TIME);
      if (age === null || !this.snapshotBudget.spend(from)) return;
      // its parts wait their turn and carry the age they were queued at, while its states overtake them
      this.hear(from, Math.max(age, this.heardAge.get(from) ?? 0));
      const held = this.checking.get(from);
      if (held) held.push(() => this.takePart(d, from));
      else this.takePart(d, from);
    });
    transport.onPeerJoin((peer) => {
      this.showReceipt(peer);
      if (!this.left) this.guard(() => this.onPeerJoin(peer));
    });
    transport.onPeerLeave((peer) => {
      // join time and last word stay: a link that comes back belongs to the same peer
      this.backAt.delete(peer);
      // whatever comes over its next link was sent over that link: an age lower than its join time asks for is a start over, never a late message
      this.heardAge.set(peer, Infinity);
      for (const budget of [this.hitBudget, this.destroyBudget, this.wreckBudget, this.torpedoBudget, this.cheatBudget, this.ramBudget, this.knockBudget, this.strikeBudget, this.syncBudget, this.stateBudget, this.beamBudget, this.receiptBudget, this.pingBudget, this.pongBudget, this.snapshotBudget]) budget.forget(peer);
      const shotBy = (key: string) => ownerOf(key.slice(0, key.indexOf('>'))) === peer;
      for (const key of this.lastBlast.keys()) if (shotBy(key)) this.lastBlast.delete(key);
      this.laserHits.forgetWhere(shotBy);
      this.blastHits.forgetWhere(shotBy);
      this.pingSeq.delete(peer);
      this.pingSentAt.delete(peer);
      this.pingSamples.delete(peer);
      // a snapshot still on its way to the peer has nobody to take it
      this.syncing.get(peer)?.abort();
      this.syncing.delete(peer);
      if (!this.left) this.guard(() => this.onPeerLeave(peer));
    });
  }

  /** Takes a part of the lead's field (see sendSync), and the field once every part is there. */
  private takePart(d: any, from: string) {
    if (this.synced || !this.takingSnapshot(seconds())) return;
    if (from !== this.leadId || this.joinedTime(from) >= this.joinedTime(this.selfId)) return;
    const part = fieldState(d?.f);
    const count = int(d?.n, 1, MAX_SNAPSHOT_PARTS);
    const index = int(d?.i, 0, MAX_SNAPSHOT_PARTS - 1);
    if (!part || count === null || index === null || index >= count) return;
    // the first part carries the wreckage and the probes besides
    const rest = index === 0 ? complete<SnapshotRest>({ wrecks: wreckStates(d?.w), taken: ids(d?.p), probes: probeStates(d?.q) }) : null;
    if (index === 0 && !rest) return;
    // a part of another snapshot (the lead sent it again, of a later field time) starts the parts over
    let parts = this.parts;
    if (!parts || parts.from !== from || parts.count !== count || parts.k !== part.k || parts.t !== part.t) parts = this.parts = { from, count, k: part.k, t: part.t, at: 0, of: new Map(), rest: null };
    parts.at = seconds();
    parts.of.set(index, part);
    if (rest) parts.rest = rest;
    if (!parts.rest || parts.of.size < count) return;
    // joined, the field still keeps every bound of one
    const field = fieldState(joinParts([...parts.of.entries()].sort(([a], [b]) => a - b).map(([, p]) => p)));
    const { wrecks, taken, probes } = parts.rest;
    this.parts = null;
    if (!field) return;
    this.synced = true;
    // building the field cuts the pieces of its broken rocks (seconds on a slow device): that
    // work is no gap in the frames, only the time before the next one
    const began = seconds();
    this.guard(() => this.onSync(field, wrecks, taken, probes));
    if (this.lastFrameAt) this.lastFrameAt += seconds() - began;
  }

  /** Joins a tournament room; `local` connects tabs of this browser instead of the internet. */
  static async join(room: string, local: boolean): Promise<Session> {
    if (local) return new Session(new LocalTransport(room), room);
    // the receipt is asked for while the transport loads, so it costs hardly any time of its own; the
    // room opens once it is there, since a peer shows its receipt and hands its field out only once
    const receipts = new Receipts(room, (await ownIdentity()).id);
    return new Session(await TrysteroTransport.join(room, receipts.ask()), room, receipts);
  }

  get selfId() {
    return this.transport.selfId;
  }

  get peers() {
    return this.transport.peers();
  }

  get relayOff() {
    return this.transport.relayOff;
  }

  /**
   * The peer that has been in the room longest (without starting over) and is still sending
   * leads (ties: lower id), so a newcomer never takes over a running tournament. Every peer
   * comes to the same answer on its own. Over the internet the server's receipts say since when
   * (see joinedTime), so neither a claimed age nor a number of ids moves the lead.
   */
  get isLead() {
    // a browser that has just started over waits to hear the others first (see isLive)
    const waits = this.startedOver(seconds()) && this.peers.length > 0;
    return !this.justJoined && !waits && this.leadId === this.selfId;
  }

  get leadId(): string {
    let lead = this.selfId;
    let leadJoined = this.joinedTime(lead);
    for (const peer of this.peers) {
      if (!this.isLive(peer) || this.passed.has(peer)) continue;
      // peers that have not reported yet count as newer
      const joined = this.joinedTime(peer);
      if (joined < leadJoined || (joined === leadJoined && peer < lead)) {
        lead = peer;
        leadJoined = joined;
      }
    }
    return lead;
  }

  /**
   * A peer is live while it sends: heard within LIVENESS_MS, and not just back from a silence
   * (see LIVENESS_MS). A browser that has just started over itself was the one that was gone:
   * the others count as live as soon as it hears them, so it does not lead in the meantime.
   */
  private isLive(peer: string) {
    const now = seconds();
    const heard = now - (this.lastHeard.get(peer) ?? -Infinity) <= LIVENESS_MS / 1000;
    return heard && (this.startedOver(now) || now - (this.backAt.get(peer) ?? -Infinity) >= LIVENESS_MS / 1000);
  }

  /** This browser started over within the last two LIVENESS_MS: it was the one that was gone. */
  private startedOver(now: number) {
    return now - this.restartedAt < (2 * LIVENESS_MS) / 1000;
  }

  /** Whether a peer has gone quiet: nothing heard from it for LIVENESS_MS. */
  isSilent(peer: string) {
    return seconds() - (this.lastHeard.get(peer) ?? -Infinity) > LIVENESS_MS / 1000;
  }

  /**
   * The link's delay to a peer (ms): the median of its last few round trips (see PING_SAMPLES),
   * so one slow or lost ping does not jump the reading around; null before the first pong.
   */
  pingTo(peer: string): number | null {
    const samples = this.pingSamples.get(peer);
    if (!samples?.length) return null;
    const sorted = [...samples].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }

  /**
   * How many peers joined before this one: 0 for the first in the room. While it settles, a
   * newcomer cannot know yet who came first and counts every peer it is connected to.
   */
  rank() {
    if (this.justJoined) return this.peers.length;
    let earlier = 0;
    for (const peer of this.peers) if (this.joinedTime(peer) < this.joinedTime(this.selfId)) earlier++;
    return earlier;
  }

  /**
   * Whether a peer (or this browser) holds one of the tournament's places: fewer than
   * TOURNAMENT_SIZE of the peers here joined before it. Only they fly, and only they vote on a
   * cheater (see Online.accuse): a browser cannot buy itself a place by saying it flies.
   */
  seated(peer: string): boolean {
    const joined = this.joinedTime(peer);
    if (joined === Infinity) return false;
    let earlier = peer !== this.selfId && this.joinedTime(this.selfId) < joined ? 1 : 0;
    for (const other of this.peers) if (other !== peer && this.joinedTime(other) < joined) earlier++;
    return earlier < TOURNAMENT_SIZE;
  }

  /**
   * When a peer (or this browser) joined or last started over, on this browser's clock (s);
   * Infinity for one not heard of. With a receipt (see net/receipt) it is the server's time on it,
   * the same distance apart on every browser, or the peer's later start over; nothing else a peer
   * claims counts. In a room where anyone has a receipt, those without one stand behind all others.
   */
  joinedTime(peer: string | null): number {
    if (peer === null) return Infinity;
    const own = this.witness?.own;
    if (peer === this.selfId) return own ? Math.max(own.at, this.restartedAt) : this.startedAt + this.behind();
    const time = this.receipts.get(peer);
    if (time !== undefined) return this.over.get(peer) ?? this.localTime(time);
    return (this.peerJoinedAt.get(peer) ?? Infinity) + this.behind();
  }

  /** How far one without a receipt stands behind: not at all where nobody here has one (between tabs, or while the server gives none). */
  private behind(): number {
    return this.witness?.own || this.peers.some((peer) => this.receipts.has(peer)) ? UNWITNESSED : 0;
  }

  private witnessed(peer: string): boolean {
    return peer === this.selfId ? !!this.witness?.own : this.receipts.has(peer);
  }

  /** A time of the server's (ms) on this browser's clock (s), set by its own receipt. */
  private localTime(time: number): number {
    const own = this.witness?.own;
    return own ? own.at + (time - own.t) / 1000 : (this.serverZero ?? 0) + time / 1000;
  }

  /** Shows the own receipt to a peer, or to everyone. */
  private showReceipt(to?: string) {
    const own = this.witness?.own;
    if (own) this.transport.send('rc', { t: own.t, s: own.s }, to);
  }

  /** A peer's receipt holds: from now on its time counts. */
  private receipted(peer: string, time: number) {
    this.serverZero ??= (this.claimed.get(peer) ?? seconds()) - time / 1000;
    this.receipts.set(peer, time);
    this.noteStartOver(peer);
  }

  /**
   * A peer with a receipt that names a clearly younger age than its receipt's has started over since.
   * The earliest moment its messages name is the one the network delayed least; an age beyond the
   * receipt's counts for nothing.
   */
  private noteStartOver(peer: string, anew = false) {
    const time = this.receipts.get(peer);
    const claim = this.claimed.get(peer);
    if (time === undefined || claim === undefined) return;
    const known = anew ? Infinity : (this.over.get(peer) ?? Infinity);
    if (claim <= this.localTime(time) + RESTART_SLACK) this.over.delete(peer);
    else this.over.set(peer, Math.min(known, claim));
  }

  /** This peer only just entered the room and does not know the others yet. */
  get justJoined() {
    return seconds() - this.joinedAt < SETTLE_MS / 1000;
  }

  /** Called every frame, before anything is sent: notices when this browser has to start over (see restart). */
  tick() {
    const now = seconds();
    // no frames ran for a while (a hidden tab, a sleeping device): the others went on without it
    if (this.lastFrameAt && now - this.lastFrameAt > CUT_OFF_MS / 1000 && this.peers.length > 0) this.restart();
    this.lastFrameAt = now;
    this.heed(now);
    if (!this.justJoined && now >= this.nextReconcile) {
      this.nextReconcile = now + RECONCILE_SECONDS;
      this.reconcile();
      this.vouch();
      this.resync(now);
    }
    if (now >= this.nextReceiptAt) {
      this.receiptWait = Math.min(RECEIPT_RETRY, this.receiptWait * 2);
      this.nextReceiptAt = now + this.receiptWait;
      this.witness?.again(() => this.guard(() => this.showReceipt()));
    }
    if (now >= this.nextPingAt) {
      this.nextPingAt = now + PING_INTERVAL;
      for (const peer of this.peers) this.sendPing(peer);
    }
    // the lead changed to a peer this browser could not hear for a while: two groups that lost
    // each other meet again, and the one whose lead is not the oldest takes the other's world
    const lead = this.leadId;
    if (lead === this.followed) return;
    const back = this.backAt.get(lead);
    const merge = this.followed !== null && lead !== this.selfId && back !== undefined && now - back < (2 * LIVENESS_MS) / 1000;
    if ((merge || this.metOlder(lead)) && now - this.restartedAt > (2 * LIVENESS_MS) / 1000) this.restart();
    this.followed = this.leadId;
  }

  /**
   * A lead follows itself. A peer elected here that has said for longer than LIVENESS_MS that it
   * follows another hands out neither field nor round clock (it started over before this browser
   * came, or knows an older one): it is left out of the election while it follows a peer this
   * browser hears, so that the next in age is elected, and the room comes to one lead. Where this
   * browser has no link to the one followed, leaving it out would make a second lead of the next in
   * age: the election stays as it is, and after UNREACHABLE_SECONDS the Host is told.
   */
  private heed(now: number) {
    for (const peer of this.passed) {
      const to = this.follows.get(peer);
      if (to === undefined || to === peer || to === this.selfId || !this.hears(to)) this.passed.delete(peer);
    }
    const lead = this.leadId;
    const to = this.follows.get(lead);
    if (this.justJoined || lead === this.selfId || to === undefined || to === lead || to === this.selfId) {
      this.deferred = null;
      return;
    }
    if (this.deferred?.lead !== lead || this.deferred.to !== to) this.deferred = { lead, to, since: now };
    const waited = now - this.deferred.since;
    if (this.hears(to)) {
      if (waited > LIVENESS_MS / 1000) this.passed.add(lead);
    } else if (waited > UNREACHABLE_SECONDS && !this.toldUnreachable) {
      this.toldUnreachable = true;
      this.guard(() => this.onUnreachable());
    }
  }

  /** Whether a peer is linked to this browser and live. */
  private hears(peer: string): boolean {
    return this.peers.includes(peer) && this.isLive(peer);
  }

  /**
   * Whether the lead changed because this browser's link to an older room formed late: the lead it
   * followed is still here and has not started over, and the new one, with a receipt, was first
   * heard only after this browser settled. The two groups played in worlds of their own until now,
   * and this browser takes the older one's.
   */
  private metOlder(lead: string): boolean {
    const { followed } = this;
    if (this.justJoined || followed === null || lead === this.selfId || !this.witnessed(lead) || !this.late.has(lead)) return false;
    return followed === this.selfId || (this.peers.includes(followed) && this.isLive(followed) && !this.over.has(followed));
  }

  /** Whether the own states are due now; the caller builds them only then. */
  statesDue(now: number) {
    return now >= this.nextStateAt;
  }

  /** Sends the states of the own ships (see statesDue), with the time they go out on this page's clock (see SenderClock). */
  sendStates(now: number, states: ShipState[], round: RoundState | null) {
    this.nextStateAt = now + 1 / STATE_RATE;
    // once a second the peers it knows came before it, as it heard them come (see vouch)
    const elders = now >= this.nextEldersAt ? this.peers.filter((peer) => this.joinedTime(peer) < this.joinedTime(this.selfId) && (!this.late.has(peer) || this.believed.has(peer))) : null;
    if (elders) this.nextEldersAt = now + RECONCILE_SECONDS;
    this.transport.send('s', { s: states, r: round, g: this.age(), l: this.leadId, c: +seconds().toFixed(3), ...(elders ? { o: elders } : {}) });
  }

  sendFire(shooter: string, from: Vec, to: Vec) {
    this.transport.send('f', { i: shooter, a: from, b: to });
  }

  sendHit(owner: string, target: string, origin: Vec, direction: Vec, shooter: string) {
    this.transport.send('h', { t: target, o: origin, d: direction, i: shooter }, owner);
  }

  /**
   * `deaths` is the victim's death count with this death, so every peer seeds the same wreckage,
   * where the victim broke up; `n: 1` when the killer's nova core did it (it counts double);
   * `held` what its clone held as it died (see packItems), so every peer drops the same probes,
   * whatever its last state told it.
   */
  sendDestroyed(victim: string, killer: string | null, deaths: number, position: Vec, velocity: Vec, nova: boolean, blast = false, held = 0) {
    this.transport.send('x', { v: victim, k: killer, de: deaths, p: position, u: velocity, it: held, ...(nova ? { n: 1 } : {}), ...(blast ? { b: 1 } : {}) });
  }

  sendWreck(wreck: string) {
    this.transport.send('w', { i: wreck });
  }

  /** A ship of this browser hit a part of the battleship `count` times; `v: 1` when its nova core did it. */
  sendFleetHit(zone: number, round: number, shooter: string, count: number, nova: boolean) {
    this.transport.send('bh', { z: zone, n: round, i: shooter, c: count, ...(nova ? { v: 1 } : {}) });
  }

  sendTorpedo(torpedo: string, shooter: string, target: string | null, position: Vec, velocity: Vec) {
    this.transport.send('tl', { i: torpedo, s: shooter, t: target, p: position, v: velocity });
  }

  /** A ship of this browser hooked a rock, a ship, a core or a torpedo, or let go (null). */
  sendHook(ship: string, hold: { rock: string; local: Vec } | { target: string } | { core: number } | { torpedo: string } | { probe: string } | null, length = 0) {
    if (!hold) this.transport.send('hk', { s: ship, x: 1 });
    else if ('rock' in hold) this.transport.send('hk', { s: ship, r: hold.rock, l: hold.local, n: length });
    else if ('core' in hold) this.transport.send('hk', { s: ship, c: hold.core, n: length });
    else if ('torpedo' in hold) this.transport.send('hk', { s: ship, o: hold.torpedo, n: length });
    else if ('probe' in hold) this.transport.send('hk', { s: ship, p: hold.probe, n: length });
    else this.transport.send('hk', { s: ship, t: hold.target, n: length });
  }

  /** A nova core went off at `position` at field time `at` (s): every browser breaks a comet's head and the rock in its blast at that field time (see comet.ts, breakHead; game/blasts). */
  sendNova(ship: string, position: Vec, at: number) {
    this.transport.send('nv', { s: ship, p: position, t: +at.toFixed(3) });
  }

  /** Tells everyone that a ship this browser runs dropped a decoy (see game/weapons, Weapons.dropDecoy). */
  sendDecoy(ship: string, position: Vec, velocity: Vec) {
    this.transport.send('dc', { s: ship, p: position, v: velocity });
  }

  /** Tells everyone that a ship this browser runs blew itself up where it is, at field time `at` (s): every browser breaks the rock in its blast at that field time (see Arsenal.selfDestruct, game/blasts). */
  sendSelfDestruct(ship: string, position: Vec, at: number) {
    this.transport.send('sd', { s: ship, p: position, t: +at.toFixed(3) });
  }

  /** Tells everyone that a ship of another browser did something no honest browser reports. */
  sendCheat(ship: string, cheat: Cheat) {
    this.transport.send('ch', { s: ship, r: cheat });
  }

  /** The tournament has named a peer a cheater: it is cast out (see Transport.block). */
  castOut(peer: string) {
    this.transport.block(peer);
  }

  isCastOut(peer: string) {
    return this.transport.isBlocked(peer);
  }

  sendProbe(probe: string, ship: string, bucket: number) {
    this.transport.send('ic', { c: probe, s: ship, b: bucket });
  }

  /** A torpedo went off where it was (told by the browser that launched it, or that of `holder`, whose hook took it), or the own ship `shooter` shot it down there. */
  sendTorpedoGone(torpedo: string, position: Vec, shooter: string | null, holder: string | null = null) {
    this.transport.send('tg', { i: torpedo, p: position, ...(shooter ? { s: shooter } : {}), ...(holder ? { h: holder } : {}) });
  }

  /** Tells the browser that runs `target` that the own torpedo `torpedo` of `shooter` hit it. */
  sendTorpedoHit(owner: string, target: string, shooter: string, torpedo: string) {
    this.transport.send('tk', { t: target, s: shooter, i: torpedo }, owner);
  }

  /** The lead's battleship rammed a piece of the field in `round`: its motion since (see game/fleet, Fleet.ram). */
  sendRam(state: ShovedState, round: number) {
    this.transport.send('br', { m: state, n: round });
  }

  /** A piece of the field struck another or a ring in `round`, as the lead decided: its motion since (see world/contacts). */
  sendKnock(state: ShovedState, round: number) {
    this.transport.send('fk', { m: state, n: round });
  }

  /** The own `ship` struck a piece of junk in `round`: the piece's motion since (see ShipContacts.meetJunk). */
  sendStrike(state: ShovedState, round: number, ship: string) {
    this.transport.send('fj', { m: state, n: round, s: ship });
  }

  /** A slice of the own field in `round` (the lead's, see world/fieldsync), with the field times the round's comets' heads broke up (null while whole). */
  sendFieldSync(slice: FieldSlice, round: number, heads: (number | null)[]) {
    this.transport.send('fs', { s: slice, n: round, h: heads });
  }

  /**
   * Brings a newcomer up to date: the field in parts of whole families (see fieldParts), each a
   * message of its own well under what one may hold, the first with the wreckage and the probes.
   * The newcomer takes the field once every part came; while one is missing it has none, and
   * starts over once the time to take one is over (see resync), which has the lead send it again.
   */
  sendSync(to: string, field: FieldState, wrecks: WreckState[], probesTaken: string[], probes: ProbeState[]) {
    // one snapshot on its way to a peer: the newer one stands, what of the last still waits is given up
    this.syncing.get(to)?.abort();
    const sending = new AbortController();
    this.syncing.set(to, sending);
    const rest = { w: wrecks, p: probesTaken, q: probes };
    const parts = fieldParts(field, SNAPSHOT_PART_BYTES, SNAPSHOT_PART_BYTES - JSON.stringify(rest).length);
    parts.forEach((part, i) => this.transport.send('y', { f: part, i, n: parts.length, g: this.age(), ...(i === 0 ? rest : {}) }, to, sending.signal));
  }

  leave() {
    if (this.left) return;
    this.left = true;
    this.transport.leave();
  }

  /** Seconds since this peer joined or last started over, reported to the others for the lead election. */
  private age() {
    // with a receipt from when it asked for it, never after the time on it (see noteStartOver)
    const since = this.restartedAt === -Infinity ? Math.min(this.startedAt, this.witness?.own?.asked ?? Infinity) : this.startedAt;
    return +(seconds() - since).toFixed(3);
  }

  /** Pings a peer once (see tick): its pong times the round trip (see pingTo). A stale pong (an older number) is ignored, so only the latest ping in flight to it counts. */
  private sendPing(peer: string) {
    const seq = (this.pingSeq.get(peer) ?? 0) + 1;
    this.pingSeq.set(peer, seq);
    this.pingSentAt.set(peer, seconds());
    this.transport.send('pi', { n: seq }, peer);
  }

  /**
   * Starts over as the newest peer in the room: this browser lost the others for a while, and
   * they went on without it. It gives up the lead (and with it the bots, which the next lead
   * adopts), takes its place behind all others, and takes round and field from the lead again.
   */
  private restart() {
    const now = seconds();
    this.startedAt = this.restartedAt = now;
    this.synced = false;
    this.parts = null;
    this.guard(() => this.onRestart());
  }

  /**
   * The join time of a peer heard for the first time. A peer that shows up after this browser
   * has settled was not in the room before it: a claim to have been here longer than the
   * current lead is a lie (it would take the lead and the places of everyone), so it lines up
   * behind the lead instead, clearly behind, so it can never make the lead step back as one of
   * two that joined at once (see receiveStates).
   */
  private plausibleJoin(peer: string, joined: number): number {
    if (this.justJoined) return joined;
    // nor can it have come much before this browser first heard it: its link forms within
    // LINK_SLACK, so a claim to be older is moved up to then (a peer that really was here longer
    // is believed once most of the others follow it, see reconcile), and it never ties with the
    // lead (see receiveStates)
    this.late.add(peer);
    joined = Math.max(joined, seconds() - LINK_SLACK);
    const lead = this.leadId;
    const leadJoined = lead === this.selfId ? this.startedAt : (this.peerJoinedAt.get(lead) ?? this.startedAt);
    if (joined >= leadJoined || peer === lead) return joined;
    this.linedUp.add(peer);
    return leadJoined + 2 * RESTART_SLACK;
  }

  /**
   * Checks the own election against whom the others follow (their states say), once settled and
   * every RECONCILE_SECONDS from then on. A newcomer believed every join time it heard while it
   * settled, so a peer that lied about its age might lead it alone; and a browser that reached the
   * others only after it settled lined them up behind its own lead (see plausibleJoin), so it
   * might lead alone itself. Only the votes of peers whose own join this browser trusts (heard
   * while it settled, or believed since) can move its election: when most of those that follow
   * another follow one peer, and not the one this browser elects, that one's own claim is
   * believed and the one it would have elected lines up behind it. A peer first heard after this
   * browser settled has no say in it, so any number of peers that show up later cannot vote one
   * of their own ahead of the lead the room follows, whatever age it claims; and a peer's vote
   * for itself does not count, so a single liar never gets a majority either.
   *
   * A browser that leads compares its group with those of the other leads it first heard only after
   * it settled and does not believe (one whose join it knows it elects by that, so two groups that
   * lost each other and meet again follow the oldest): a group is a lead (a live peer that leads
   * itself) and the live peers this browser hears follow it. The larger group leads; of two alike,
   * the one whose lead claims to have joined more than RESTART_SLACK before the other's, else the
   * one whose lead has the lower id (see ahead). When another group goes ahead of its own, it starts
   * over behind that group's lead, which goes ahead of every peer it knows without believing the age
   * it claims, and its followers, who trust its join, follow its vote there. Every follower's states
   * go to everyone, so once the links between two groups have formed, both leads count both groups
   * alike and read the same two claims: exactly one of them gives way, and two groups that met late
   * (a partial mesh whose links between them formed only after both had settled, or a browser that
   * settled alone and reached a running room later) play on in one world. While those links still
   * form, a lead counts its own group whole and another only as far as it hears it, so it gives way
   * only to a group truly no smaller than its own, and that group's lead never gives way to it. A
   * lone lead is a group of one: two that reached each other only after settling settle it by their
   * claims, then by their ids.
   *
   * All of this is for a room without receipts (see net/receipt), where a claim is all there is:
   * a lead with one is elected by the server's time alone, and no votes move it. Two groups that met late look to each of them as a room
   * and an attacker's late ids look to it, and a join time and the number of ids are both free to
   * forge. Late ids voting for another never move an election by votes, however many; but ids
   * that follow a late lead are a group: an attacker with more ids than the room has members (its
   * lead and the followers its lead hears), or as many with a claimed join older than the room
   * lead's, takes the lead of any room, its lead stepping behind the attacker's and its Hosts
   * following their lead.
   */
  private reconcile() {
    const votes = new Map<string, number>();
    const trustedVotes = new Map<string, number>();
    let trustedReporters = 0;
    const rivals: string[] = [];
    for (const peer of this.peers) {
      const followed = this.follows.get(peer);
      if (!this.isLive(peer) || followed === undefined) continue;
      // another browser that leads by itself: the lead of another group
      if (followed === peer) {
        rivals.push(peer);
        continue;
      }
      votes.set(followed, (votes.get(followed) ?? 0) + 1);
      if (this.late.has(peer) && !this.believed.has(peer)) continue;
      trustedReporters++;
      trustedVotes.set(followed, (trustedVotes.get(followed) ?? 0) + 1);
    }
    const lead = this.leadId;
    if (this.witnessed(lead)) return;
    if (lead === this.selfId) {
      // two groups that met late: the larger leads, the other's lead starts over behind it
      const larger = this.largerGroup(votes, rivals);
      if (larger !== null) {
        this.stepBehind(larger);
        return;
      }
    }
    const best = this.majority(trustedVotes, trustedReporters);
    if (best === null || best === lead || best === this.selfId || !this.peers.includes(best) || !this.isLive(best)) return;
    const claim = Math.min(this.claimed.get(best) ?? Infinity, this.peerJoinedAt.get(best) ?? Infinity);
    if (!Number.isFinite(claim)) return;
    this.linedUp.delete(best);
    this.believed.add(best);
    this.peerJoinedAt.set(best, claim);
    if (lead === this.selfId) {
      this.restart();
      return;
    }
    if ((this.peerJoinedAt.get(lead) ?? Infinity) <= claim) {
      this.peerJoinedAt.set(lead, claim + 2 * RESTART_SLACK);
      this.linedUp.add(lead);
    }
  }

  /**
   * The lead of another group that goes ahead of the own (see reconcile), or null: of the leads this
   * browser first heard only after it settled and does not believe. A group is a lead and the live
   * peers this browser hears follow it (`votes`); of two, the larger goes ahead, and of two alike
   * the one whose lead claims to have joined more than RESTART_SLACK before the other's, else the
   * one whose lead has the lower id. Of several ahead of the own, the one ahead of the others.
   */
  private largerGroup(votes: Map<string, number>, rivals: string[]): string | null {
    const own: Group = { id: this.selfId, size: 1 + (votes.get(this.selfId) ?? 0), joined: this.startedAt };
    let larger: Group | null = null;
    for (const rival of rivals) {
      // a lead whose join this browser knows is elected by it (see leadId): two groups that lost
      // each other and meet again follow the oldest. A late lead whose claim the room's votes made
      // it believe still meets this group as a group: leading itself, it claims a younger join than
      // this browser's, and skipping it would leave the room split between the two
      if (!this.late.has(rival)) continue;
      // a peer that names whom it follows has named its age with it (see receiveStates)
      const group = { id: rival, size: 1 + (votes.get(rival) ?? 0), joined: this.claimed.get(rival) ?? Infinity };
      if (ahead(group, own) && (larger === null || ahead(group, larger))) larger = group;
    }
    return larger?.id ?? null;
  }

  /**
   * Starts over behind the lead of the room this browser reached late: that lead goes ahead of
   * every peer this browser knows (its first-heard times can put a follower first), never at the
   * age it claims, and this browser behind them all.
   */
  private stepBehind(lead: string) {
    let first = this.peerJoinedAt.get(lead) ?? Infinity;
    for (const peer of this.peers) if (peer !== lead) first = Math.min(first, (this.peerJoinedAt.get(peer) ?? Infinity) - 2 * RESTART_SLACK);
    if (!Number.isFinite(first)) return;
    this.linedUp.delete(lead);
    this.peerJoinedAt.set(lead, first);
    this.restart();
  }

  /** The peer more than half of `voters` follow, or null. */
  private majority(votes: Map<string, number>, voters: number): string | null {
    for (const [peer, count] of votes) if (count * 2 > voters) return peer;
    return null;
  }

  /**
   * A peer first heard after this browser settled has its join time moved up to then (see
   * plausibleJoin), though it may have been here long before: its link to this browser formed
   * late. Its own claim is believed once most of the live peers this browser heard while it
   * settled, and knows to have come after that claim, count it among those that came before them
   * (their states say so once a second, from what they heard as it came), so this browser ranks
   * it, seats it and orders the tints as they do. A liar claiming to be older finds none of them
   * vouching; it lines up behind the lead all the same, as the lead is elected by reconcile alone.
   */
  private vouch() {
    const lead = this.leadId;
    for (const peer of this.late) {
      const claim = this.claimed.get(peer);
      const known = this.peerJoinedAt.get(peer);
      if (peer === lead || claim === undefined || known === undefined || claim >= known) continue;
      let asked = 0;
      let vouched = 0;
      for (const other of this.peers) {
        const elders = this.elders.get(other);
        if (other === peer || !elders || this.late.has(other) || !this.isLive(other) || this.joinedTime(other) <= claim) continue;
        asked++;
        if (elders.has(peer)) vouched++;
      }
      if (vouched * 2 <= asked) continue;
      const joined = Math.max(claim, this.joinedTime(lead) + 2 * RESTART_SLACK);
      if (joined >= known) continue;
      this.peerJoinedAt.set(peer, joined);
      this.believed.add(peer);
    }
  }

  /**
   * A browser that has not taken a field from the lead it follows now, a peer that was here
   * before it, once the time to take one is over, starts over: the lead hands a browser that
   * started over the field again (see Online), which a lead sends once otherwise. That field went
   * out while this browser elected another (the others' votes moved it since, see reconcile), or
   * a part of it was lost (see sendSync). Not from one that follows another itself: it has none
   * to hand out (see heed).
   */
  private resync(now: number) {
    const lead = this.leadId;
    if (this.deferred) return;
    if (this.synced || lead === this.selfId || this.takingSnapshot(now) || this.joinedTime(lead) >= this.joinedTime(this.selfId)) return;
    this.restart();
  }

  /**
   * Whether the time to take a snapshot still runs: SETTLE_MS since this browser joined or
   * started over, and as long again after each part of it that came, so a slow but steady
   * snapshot is taken whole; a lost part ends it SETTLE_MS later. Never longer than
   * MAX_SNAPSHOT_SECONDS.
   */
  private takingSnapshot(now: number) {
    const last = Math.max(this.startedAt, this.parts?.at ?? -Infinity);
    return now - last < SETTLE_MS / 1000 && now - this.startedAt < MAX_SNAPSHOT_SECONDS;
  }

  /** A peer spoke: notes when, and when it joined or started over. */
  private hear(peer: string, age: number) {
    const now = seconds();
    const last = this.lastHeard.get(peer);
    const silent = this.lastHeardAny;
    const cutOff = now - silent > CUT_OFF_MS / 1000;
    this.lastHeardAny = now;
    if (last !== undefined && now - last > LIVENESS_MS / 1000) this.backAt.set(peer, now);
    this.lastHeard.set(peer, now);
    const joined = now - age;
    this.claimed.set(peer, joined);
    const known = this.peerJoinedAt.get(peer);
    // a peer's age only grows while it stays (its messages come in order): a message that comes
    // late after a stall looks like a later join, but only an age that fell is a start over
    const before = this.heardAge.get(peer) ?? -Infinity;
    this.heardAge.set(peer, age);
    if (known === undefined || this.over.has(peer)) this.noteStartOver(peer);
    if (known === undefined) this.peerJoinedAt.set(peer, this.plausibleJoin(peer, joined));
    else if (joined > known + RESTART_SLACK && age < before) {
      this.noteStartOver(peer, true);
      // the peer started over: it was the one that was gone
      this.peerJoinedAt.set(peer, joined);
      if (now - (this.peerRestartedAt.get(peer) ?? -Infinity) >= PEER_RESTART_GAP) {
        this.peerRestartedAt.set(peer, now);
        this.guard(() => this.onPeerRestart(peer));
      }
    } else if (last !== undefined && cutOff && !(this.alone(peer, silent) && this.joinedTime(this.selfId) < this.joinedTime(peer))) {
      // a peer this browser knew speaks again after it heard nobody for a while: its own link was
      // down. With that peer the only one there was before it, silence cannot tell whose link
      // failed: the older of the two (the lead, whose world counts) goes on, and the younger starts over by its own
      // silence when it was the one cut off
      this.restart();
    }
  }

  /** Whether `peer` was the only one this browser still heard as everyone fell silent at `silent` (s). Links come back one by one, so who is connected now says nothing. */
  private alone(peer: string, silent: number): boolean {
    for (const [other, heard] of this.lastHeard) if (other !== peer && heard >= silent - LIVENESS_MS / 1000) return false;
    return true;
  }

  private receiveStates(d: unknown, from: string) {
    if (this.left || !isRecord(d) || !this.stateBudget.spend(from)) return;
    const age = num(d.g, 0, MAX_FIELD_TIME);
    if (age === null || !Array.isArray(d.s) || d.s.length > MAX_SHIPS_PER_PEER) return;
    const states = d.s.map(shipState);
    // a peer only reports the ships it runs
    if (states.some((state) => state === null || ownerOf(state.id) !== from)) return;
    this.hear(from, age);
    const followed = d.l === undefined ? null : id(d.l);
    if (followed) this.follows.set(from, followed);
    const elders = d.o === undefined ? null : ids(d.o);
    if (elders) this.elders.set(from, new Set(elders));
    const round = d.r === null ? null : this.roundState(d.r);
    if (round === undefined) return;
    // two browsers lead at once because their join times lie too close to tell apart over the
    // network: the one with the higher id steps back (a peer that came clearly later, or was
    // lined up behind the lead, cannot make the lead step back by sending a round clock)
    // where both have receipts, their times tell them apart, unless both started over at once: each
    // then takes the other's start over for the later one
    const told = this.witnessed(from) && this.witnessed(this.selfId) && !this.over.has(from);
    const tie = !told && !this.linedUp.has(from) && !this.late.has(from) && Math.abs((this.peerJoinedAt.get(from) ?? Infinity) - this.startedAt) <= RESTART_SLACK;
    const both = this.over.has(from) && this.restartedAt > -Infinity && Math.abs(this.joinedTime(from) - this.startedAt) <= RESTART_SLACK;
    if (round && (tie || both) && this.isLead && this.isLive(from) && from < this.selfId) this.restart();
    const sent = d.c === undefined ? null : num(d.c, 0, MAX_FIELD_TIME);
    if (sent === null && d.c !== undefined) return;
    this.guard(() => this.onStates(states as ShipState[], round, from, sent));
  }

  private roundState(x: unknown): RoundState | undefined {
    if (!isRecord(x)) return undefined;
    const round = { id: int(x.id, 0, MAX_COUNT), left: num(x.left, MIN_ROUND_LEFT, ROUND_LIMIT), field: num(x.field, 0, MAX_ROUND_FIELD) };
    if (round.id === null || round.left === null || round.field === null) return undefined;
    const state = round as RoundState;
    if (x.m !== undefined) {
      const mode = roomMode(x.m);
      if (mode !== x.m) return undefined;
      state.m = mode;
    }
    if (x.a !== undefined) {
      const arena = typeof x.a === 'string' ? arenaById(x.a) : undefined;
      if (!arena) return undefined;
      state.a = arena.id;
    }
    if (x.c !== undefined) {
      if (x.c !== 1) return undefined;
      state.c = 1;
    }
    if (x.f !== undefined) {
      const flags = flagsState(x.f);
      if (!flags) return undefined;
      state.f = flags;
    }
    if (x.b !== undefined) {
      const fleet = fleetState(x.b);
      if (!fleet) return undefined;
      state.b = fleet;
    }
    if (x.d !== undefined) {
      const dj = djWire(x.d);
      if (!dj) return undefined;
      state.d = dj;
    }
    return state;
  }

  /** Whether a blast `pair` ("shooter>*zone") comes at least MIN_BLAST_INTERVAL after the last; notes it. */
  private spaced(pair: string): boolean {
    const now = seconds();
    if (now - (this.lastBlast.get(pair) ?? -Infinity) < MIN_BLAST_INTERVAL) return false;
    this.lastBlast.set(pair, now);
    if (this.lastBlast.size > MAX_BUCKETS) for (const [key, at] of this.lastBlast) if (now - at > 1) this.lastBlast.delete(key);
    return true;
  }

  /** Runs a handler unless this peer has left the room. */
  private guard(handler: () => void) {
    if (!this.left) handler();
  }
}

