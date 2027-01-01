import type { Campaign } from '../campaign/campaign';
import { BLACK_SHAKE, BLACK_TREMOR } from '../campaign/campaign';
import { GLOVE_STEADY } from '../campaign/kit';
import { HICCUP_EVERY, SQUINT_SHAKE } from '../campaign/prints';
import { IDLE, type Controls } from '../input/input';
import type { Ship } from '../ship/ship';
import { StrainHand } from '../ship/strainhand';

/** The round as the own clone's hands read it each step. */
export interface HandWorld {
  readonly time: number;
  /** The own ship flies the campaign's hull, so its clone is one of the campaign's prints. */
  readonly campaignHull: boolean;
  readonly campaign: Pick<Campaign, 'quirk' | 'kit'>;
  /** A scene in person: the clone is out of the cockpit, its hands off the stick. */
  readonly stage: object | null;
}

/**
 * The own clone's hands between the Host's stick and the flight computer: a back-room print's
 * tremble for BLACK_TREMOR seconds (gloves steady it), a misprint's squint for its whole life and
 * its hiccups (see campaign/prints), and extreme g, late and unsteady (see ship/strainhand).
 */
export class CloneHands {
  /** The hands of a back-room print tremble until then (game time). */
  private tremorUntil = -Infinity;
  /** A misprinted clone hiccups next at this game time. */
  private hiccupAt = Infinity;
  private readonly strain = new StrainHand();
  /** The stick through trembling hands and through hands under g, each filled anew each step. */
  private readonly trembled: Controls = { ...IDLE };
  private readonly strained: Controls = { ...IDLE };

  constructor(
    private readonly world: HandWorld,
    /** A hiccup's jolt through the link: the picture breaks up and the camera kicks. */
    private readonly hiccup: () => void,
    /** The dice of the tremble, the wobble under g and the time between hiccups. */
    private readonly chance: () => number = Math.random,
  ) {}

  /** A new round: a back-room print's tremble ends with its round. */
  reset() {
    this.tremorUntil = -Infinity;
  }

  /** The own clone came out of the back room's printer: its hands tremble from now on. */
  printedInBackRoom() {
    this.tremorUntil = this.world.time + BLACK_TREMOR;
  }

  /** A clone was printed in a job: its first hiccup, if it has them, comes a full pause from now. */
  printed() {
    this.hiccupAt = this.world.time + HICCUP_EVERY[1];
  }

  /** How far the hands throw the stick off now, as a share of a full deflection. */
  private get shake() {
    const { time, campaign } = this.world;
    const tremor = time < this.tremorUntil ? BLACK_SHAKE * (campaign.kit.includes('gloves') ? GLOVE_STEADY : 1) : 0;
    return tremor + (this.quirk === 'squint' || this.quirk === 'blackEye' ? SQUINT_SHAKE : 0);
  }

  private get quirk() {
    return this.world.campaignHull ? this.world.campaign.quirk : null;
  }

  /** The stick the Host gives (`read`) as the hands of the clone in `me` give it on, over a step of `dt` (s); at rest in a scene in person. */
  step(read: Readonly<Controls>, me: Pick<Ship, 'alive' | 'extreme'>, dt: number): Readonly<Controls> {
    if (this.world.stage) return IDLE;
    if (this.quirk === 'hiccups' && me.alive && this.world.time >= this.hiccupAt) {
      this.hiccupAt = this.world.time + HICCUP_EVERY[0] + this.chance() * (HICCUP_EVERY[1] - HICCUP_EVERY[0]);
      this.hiccup();
    }
    const { shake } = this;
    return this.strain.step(shake > 0 ? this.tremble(read, shake) : read, me.alive ? me.extreme : 0, dt, this.chance, this.strained);
  }

  /** The stick off by up to `amount` of a full deflection, never past one. */
  private tremble(read: Readonly<Controls>, amount: number): Controls {
    const off = (stick: number) => Math.max(-1, Math.min(1, stick + (this.chance() * 2 - 1) * amount));
    const hand = Object.assign(this.trembled, read);
    hand.yaw = off(read.yaw);
    hand.pitch = off(read.pitch);
    return hand;
  }
}
