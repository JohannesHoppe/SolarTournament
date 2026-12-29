import * as THREE from 'three';
import { hypot } from '../detmath';
import { devlog } from '../devlog';
import type { Online } from '../net/online';
import { knockShare, ramReach, ramShare, strikeShare, syncShare } from '../net/plausible';
import type { Ship } from '../ship/ship';
import { arenaByKey, type ArenaProfile } from '../world/arenas';
import type { Asteroid, AsteroidField, FieldState, ShovedState } from '../world/asteroids';
import { share } from '../world/bodies';
import type { FieldContacts } from '../world/contacts';
import { fieldSlice, SYNC_EVERY, SYNC_GRACE, SYNC_SLICES, syncField, type FieldSlice } from '../world/fieldsync';
import type { Comet, Shower } from './comet';
import { SCRAPE_COLOR } from './contacts';
import type { Fleet } from './fleet';
import type { Sparks } from './ports';
import type { WeaponCues } from './weapons';

/**
 * The field between the browsers: the lead browser (or a solo round) decides how the field's
 * pieces meet each other and sends each motion and a slice of its field in turn; every browser
 * takes the motions the lead, its battleship's rams and the ships of other browsers gave a piece,
 * each only within the bounds of net/plausible, and follows the lead's field time. What it shows
 * of a ram (the battleship's armor grinding on rock) goes out through the Sparks port and
 * `FieldLinkCues`.
 */

/** A motion the lead gave a piece counts as older than the piece's own beyond this much field time (s): the field times travel to the millisecond. */
export const STALE_MOTION = 0.002;
/** Online, the asteroids jump to the lead browser's field time when they are this far off (s), and otherwise glide towards it. */
export const FIELD_SNAP = 0.5;
/** A piece's motion from the lead, in its sync of the field or a snapshot, is taken only within the bounds of syncShare. */
export const takeMotion = (state: ShovedState) => syncShare(hypot(state.v[0], state.v[1], state.v[2]), state.s[3]) <= 1;

/** Where a piece lay before a motion another browser gave it, and where the hull meets a piece rammed. */
const scratch = new THREE.Vector3();
/** How fast a struck piece's center flies in the world, by the message and as this browser had it. */
const struckTo = new THREE.Vector3();
const struckFrom = new THREE.Vector3();
/** Where the lead's battleship pushed a piece it rammed (see remoteRam). */
const rammedTo = new THREE.Vector3();

/** The round as the field's link reads it each time: the round replaces its field, battleship and comets. */
export interface FieldLinkWorld {
  readonly time: number;
  readonly field: AsteroidField;
  readonly fleet: Pick<Fleet, 'position' | 'reach' | 'ray' | 'rams'> | null;
  readonly online: Pick<Online, 'isLead' | 'sendKnock' | 'sendFieldSync' | 'sendRam'> | null;
  readonly roundId: number;
  readonly comets: readonly Comet[];
  readonly shower: Pick<Shower, 'comet'> | null;
  /** The field's pieces meeting each other and the rings (see world/contacts). */
  readonly fieldContacts: FieldContacts;
}

/** What only the game does with the field's link: debris heard, a comet's head breaking up, an arena entered. */
export interface FieldLinkCues extends Pick<WeaponCues, 'hearDebris'> {
  /** A comet's head broke up on the battleship (see CometPlay.headBroke). */
  headBroke(comet: Comet): void;
  /** Builds the arena from the lead's field (see Game.enterArena). */
  enterArena(arena: ArenaProfile, state: FieldState): void;
}

export class FieldLink {
  /** The next slice of the lead's field it sends (see world/fieldsync), and the field time it is due. */
  private syncSlice = 0;
  private syncDue = 0;

  constructor(
    private readonly world: FieldLinkWorld,
    private readonly effects: Sparks,
    private readonly cues: FieldLinkCues,
  ) {}

  /**
   * The field's pieces meet each other and the rings (see world/contacts): the lead browser, or
   * a solo round, decides on the grid of field time and sends each motion it gave; the others
   * take the lead's (see remoteKnock) and start afresh should they become the lead.
   */
  knock() {
    if (this.world.online && !this.world.online.isLead) {
      this.world.fieldContacts.reset();
      return;
    }
    for (const state of this.world.fieldContacts.run(this.world.field)) this.world.online?.sendKnock(state, this.world.roundId);
    this.sendFieldSync();
  }

  /** The lead browser sends a slice of its field every SYNC_EVERY seconds of field time, the slices in turn, with when the round's comets' heads broke up. */
  private sendFieldSync() {
    const online = this.world.online;
    const clock = this.world.field.clock;
    if (!online || this.world.roundId < 0) return;
    // a new round's field starts its clock over
    if (this.syncDue - clock > SYNC_EVERY) this.syncDue = clock;
    if (clock < this.syncDue) return;
    this.syncDue = clock + SYNC_EVERY;
    online.sendFieldSync(fieldSlice(this.world.field, this.syncSlice), this.world.roundId, this.world.comets.map((comet) => (comet.broken === Infinity ? null : comet.broken)));
    this.syncSlice = (this.syncSlice + 1) % SYNC_SLICES;
  }

  /**
   * A slice of the lead's field (see world/fieldsync): this browser sets its own to it, every
   * motion within the bounds of syncShare, and its comets' heads to where the lead's broke up
   * (one the lead has whole, broken here longer than SYNC_GRACE ago, flies on).
   */
  syncField(slice: FieldSlice, round: number, heads: (number | null)[]) {
    if (this.world.online?.isLead || (this.world.roundId >= 0 && round !== this.world.roundId)) return;
    const result = syncField(this.world.field, slice, takeMotion);
    if (result.rebuilt || result.eased || result.set) devlog?.add({ kind: 'sync', t: this.world.time, slice: slice.i, ...result });
    heads.forEach((at, i) => {
      const comet = this.world.comets[i];
      if (!comet) return;
      if (at === null) {
        if (comet.broken < slice.t - SYNC_GRACE) comet.broken = Infinity;
      } else if (Math.abs(comet.broken - at) > 1e-3) {
        const whole = comet.broken === Infinity;
        // the clock here only just comes there, or is behind: this browser strikes the piece itself (see comet runDown)
        if (whole && at > this.world.field.clock - SYNC_GRACE) return;
        comet.broken = at;
        if (whole && this.world.shower?.comet === comet) this.cues.headBroke(comet);
      }
    });
  }

  /** A piece of the field struck another or a ring as the lead decided: it takes the motion the lead gave it, if that lies close to where this browser has it (see knockShare). */
  remoteKnock(state: ShovedState, round: number) {
    const piece = this.world.field.asteroids.get(state.id);
    if (!piece || !this.fieldMotion(piece, state, round)) return;
    const before = this.world.field.positionOf(piece, state.b, scratch);
    const age = state.b - this.world.field.clock;
    // the cheap bounds first, the search for what it struck only for a blow they pass
    if (knockShare(before, rammedTo.fromArray(state.p), hypot(state.v[0], state.v[1], state.v[2]), age, 0) > 1) return;
    if (knockShare(before, rammedTo, 0, age, this.world.fieldContacts.gap(this.world.field, piece, state.b)) > 1) return;
    this.world.field.move(state);
  }

  /**
   * Another browser's `ship` struck a piece of junk (see ShipContacts.meetJunk): the piece takes the motion
   * that browser gave it, if a ship of that mass could have given it there (see strikeShare); a
   * blow beyond is not taken, and the lead's sync of the field keeps the piece where the lead has it.
   */
  remoteStrike(state: ShovedState, round: number, ship: Ship) {
    const piece = this.world.field.asteroids.get(state.id);
    if (!piece?.junk || !this.fieldMotion(piece, state, round)) return;
    const before = this.world.field.positionOf(piece, state.b, scratch);
    const gap = Math.max(0, ship.flight.position.distanceTo(before) - piece.radius - ship.radius);
    // how fast its center flew before the blow and after it, in the world: its orbit turns its drift on
    struckTo.copy(piece.orbitAxis).multiplyScalar(piece.orbitRate).cross(piece.object.position);
    struckTo.x += state.v[0];
    struckTo.y += state.v[1];
    struckTo.z += state.v[2];
    const change = struckTo.distanceTo(this.world.field.surfaceVelocity(piece, piece.object.position, struckFrom, state.b));
    if (strikeShare(before, rammedTo.fromArray(state.p), change, share(this.world.field.bodyMass(piece), ship.body.mass), gap, state.b - this.world.field.clock) > 1) return;
    this.world.field.move(state);
  }

  /**
   * Whether a motion the lead gave a piece belongs to this browser's field: of its round (a
   * newcomer that does not know the round yet takes it for the field it has, as a rock's break),
   * and no older than the motion the piece has (a knock and a ram arriving out of order, or
   * after a comet's shove here). What the order loses, the lead's sync of the field sets right
   * (see syncField).
   */
  private fieldMotion(piece: Asteroid, state: ShovedState, round: number): boolean {
    return (this.world.roundId < 0 || round === this.world.roundId) && state.b >= piece.born - STALE_MOTION;
  }

  /** The lead's battleship rammed a piece of the field: it takes the motion the lead gave it, if it lay at the hull as this browser sees them (see ramShare). */
  remoteRam(state: ShovedState, round: number) {
    const fleet = this.world.fleet;
    const piece = this.world.field.asteroids.get(state.id);
    if (!fleet || !piece || !this.fieldMotion(piece, state, round)) return;
    const before = this.world.field.positionOf(piece, state.b, scratch);
    if (ramShare(before, rammedTo.fromArray(state.p), hypot(state.v[0], state.v[1], state.v[2]), fleet.position, ramReach(this.world.field, piece, state.b, before, fleet.position, fleet.reach), state.b - this.world.field.clock) > 1) return;
    this.world.field.move(state);
    this.scrape(fleet, state.id);
  }

  /** What the battleship's hull rammed aside this step (see Fleet.rams), for the other browsers, and its armor grinding on each. */
  rams(fleet: Pick<Fleet, 'position' | 'ray' | 'rams'>) {
    for (const state of fleet.rams) {
      this.world.online?.sendRam(state, this.world.roundId);
      this.scrape(fleet, state.id);
    }
    fleet.rams.length = 0;
  }

  /** The battleship's armor grinds against a piece it rams: sparks and grit where the hull meets it on the way from the piece to its center, heard as debris is. */
  private scrape(fleet: Pick<Fleet, 'position' | 'ray'>, id: string) {
    const piece = this.world.field.asteroids.get(id);
    if (!piece) return;
    const center = piece.object.position;
    rammedTo.subVectors(fleet.position, center);
    const way = rammedTo.length();
    if (way < 1) return;
    rammedTo.divideScalar(way);
    const hull = fleet.ray(center, rammedTo, way) ?? piece.meanRadius;
    scratch.copy(center).addScaledVector(rammedTo, hull);
    // as large as the piece, up to a big chunk's (100 m)
    const size = Math.min(piece.meanRadius, 2000);
    this.effects.sparks(scratch, SCRAPE_COLOR, size * 0.5);
    this.effects.debris(scratch, rammedTo.negate(), size * 0.4);
    this.cues.hearDebris(scratch, size);
  }

  /** The lead browser's field: built in the arena it names, which a joining browser may not know to be in yet. */
  restoreField(state: FieldState) {
    const arena = arenaByKey(state.k);
    if (arena) this.cues.enterArena(arena, state);
  }

  /** The asteroids follow the lead browser's field time `lead`: jump when far off, otherwise smooth out the jitter of the network. */
  followClock(lead: number) {
    const field = this.world.field;
    const drift = lead - field.clock;
    field.setClock(Math.abs(drift) > FIELD_SNAP ? lead : field.clock + drift * 0.1);
  }
}
