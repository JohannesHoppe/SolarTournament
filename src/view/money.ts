import { coinText } from '../campaign/texts';
import { debtScale } from '../campaign/debt';
import { t } from '../i18n/i18n';

/** How long a change of the wallet or the debt counts on screen (s), and how often the count down ticks (s). */
export const COUNT_SECONDS = 1.2;
const TICK_EVERY = 0.07;

/** What a readout shows: the wallet, the debt and whether it is held. */
export interface Money {
  readonly coins: number;
  readonly bond: number;
  readonly held: boolean;
}

/** The sounds of a readout: the debt growing (a print, a fine, a crate), and the tick of a sum counting down. */
export interface MoneySounds {
  rise(): void;
  tick(): void;
}

/**
 * The wallet and the debt as the campaign shows them, always (the HUD while a job is flown, the job
 * board): each change counted on screen over COUNT_SECONDS; the debt growing ticks up in red with a
 * jolt, the sum it grew by beside it and a sound; the debt shrinking counts down tick by tick. The
 * bar (on the board) is the debt against the bond as signed (see debtScale). DOM only.
 */
export class MoneyReadout {
  private shown: { coins: number; bond: number } | null = null;
  private from = { coins: 0, bond: 0 };
  private to = { coins: 0, bond: 0 };
  private held = false;
  private elapsed = COUNT_SECONDS;
  private ticked = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly sounds: MoneySounds,
  ) {}

  /** Hides the readout, and the next one shown starts at its figures without counting. */
  hide() {
    // written only when it changes: this runs every frame outside the campaign
    if (!this.root.hidden) this.root.hidden = true;
    this.shown = null;
  }

  /** One frame of `dt` seconds with the campaign's figures now. */
  step(money: Money, dt: number) {
    if (this.root.hidden) this.root.hidden = false;
    const coins = Math.round(money.coins);
    const bond = Math.round(money.bond);
    if (!this.shown) {
      this.shown = { coins, bond };
      this.from = { coins, bond };
      this.to = { coins, bond };
      this.held = money.held;
      this.render(coins, bond);
      return;
    }
    if (coins !== this.to.coins || bond !== this.to.bond || money.held !== this.held) {
      const grew = bond - this.to.bond;
      this.from = { ...this.shown };
      this.to = { coins, bond };
      this.held = money.held;
      this.elapsed = 0;
      this.ticked = 0;
      if (grew > 0) {
        this.flag('rise', `+${coinText(grew)}`);
        this.sounds.rise();
      } else if (grew < 0) this.flag('fall', `−${coinText(-grew)}`);
    }
    if (this.elapsed >= COUNT_SECONDS) return;
    this.elapsed = Math.min(COUNT_SECONDS, this.elapsed + dt);
    const k = this.elapsed / COUNT_SECONDS;
    // eased out: fast at first, settling onto the sum
    const eased = 1 - (1 - k) * (1 - k);
    this.shown = { coins: Math.round(this.from.coins + (this.to.coins - this.from.coins) * eased), bond: Math.round(this.from.bond + (this.to.bond - this.from.bond) * eased) };
    if (this.to.bond < this.from.bond && this.elapsed - this.ticked >= TICK_EVERY && k < 1) {
      this.ticked = this.elapsed;
      this.sounds.tick();
    }
    this.render(this.shown.coins, this.shown.bond);
  }

  /** The debt's change marked: red and jolting as it grows, bright as it shrinks, the sum beside it. */
  private flag(kind: 'rise' | 'fall', delta: string) {
    const debt = this.root.querySelector<HTMLElement>('.money-debt')!;
    debt.classList.remove('rise', 'fall');
    // a new change restarts the animation
    void debt.offsetWidth;
    debt.classList.add(kind);
    const badge = this.root.querySelector<HTMLElement>('.money-delta');
    if (badge) {
      badge.textContent = delta;
      badge.className = `money-delta ${kind}`;
    }
  }

  private render(coins: number, bond: number) {
    this.root.querySelector('.money-coins')!.textContent = t('{coins} ☉', { coins: coinText(coins) });
    this.root.querySelector('.money-debt')!.textContent = bond <= 0 ? t('No debt') : this.held ? t('Debt {bond} ☉ · on hold', { bond: coinText(bond) }) : t('Debt {bond} ☉', { bond: coinText(bond) });
    const bar = this.root.querySelector<HTMLElement>('.money-bar i');
    if (bar) bar.style.width = `${(100 * Math.max(0, bond)) / debtScale(bond)}%`;
    this.root.classList.toggle('held', this.held);
  }
}
