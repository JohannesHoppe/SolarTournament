import { debtScale, HOLDER_NAMES, type Payday, type Star } from '../campaign/debt';
import { GOAL_NAMES } from '../campaign/campaign';
import { rankShare, STAR_NAMES } from '../campaign/boardrows';
import { coinText, rankText } from '../campaign/texts';
import { t } from '../i18n/i18n';
import { CONFIRM_LOCK_MS } from '../input/input';

/** How long the payday card counts its figures (s), after a breath (s), and when it goes on by itself (s). */
export const PAYDAY_COUNT = 3;
const PAYDAY_BREATH = 0.4;
export const PAYDAY_SECONDS = 6;
/** How often a counting figure ticks (s). */
const TICK_EVERY = 0.08;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** What the card hands back: a figure ticking, the debt burning to zero, and the way on (Continue, or the star map). */
export interface PaydayCues {
  tick(): void;
  burn(): void;
  next(board: boolean): void;
}

/**
 * The payday card after a job is paid (docs/campaign/STORY.md, "Payday"): what it paid, what the
 * debt's holder kept and what the debt is now, the wallet counting up, the debt's bar shrinking
 * (frozen once it is held, burning to zero at admission), the rank's bar, the stars of the medal,
 * the gold time and the master's run (open ones the next goal), and the next job, with Continue
 * (Enter, a gamepad's A) and the board. It goes on by itself after PAYDAY_SECONDS. DOM only.
 */
export class PaydayCard {
  open = false;
  private card: Payday | null = null;
  private elapsed = 0;
  /** When the card opened (ms). */
  private since = -Infinity;
  private ticked = 0;
  private burnt = false;

  constructor(private readonly cues: PaydayCues) {}

  bind() {
    $('payday-continue').addEventListener('click', () => this.next(false));
    $('payday-board').addEventListener('click', () => this.next(true));
    // Space fires in flight: it never presses the button that has the focus
    window.addEventListener('keyup', (event) => void (this.open && !$('payday').hidden && event.code === 'Space' && event.preventDefault()), true);
    // Enter goes on at once, or to the board if that has the focus, before the round's own keys hear it
    window.addEventListener(
      'keydown',
      (event) => {
        if (!this.open || $('payday').hidden || event.key !== 'Enter') return;
        event.preventDefault();
        event.stopImmediatePropagation();
        // a key still held from the flight skips nothing
        if (!event.repeat) this.confirm();
      },
      true,
    );
  }

  show(card: Payday) {
    this.card = card;
    this.open = true;
    this.elapsed = 0;
    this.since = performance.now();
    this.ticked = 0;
    this.burnt = false;
    $('payday').hidden = false;
    $('payday').classList.toggle('held', card.holder === 'held' && !card.burnt);
    $('payday').classList.remove('burning');
    $('payday-title').textContent = t('{mission} done', { mission: t(card.mission) });
    const bond = coinText(card.bond[1]);
    const line = card.burnt
      ? t('Admission settles the debt: {bond} ☉ burnt.', { bond: coinText(card.bond[0]) })
      : card.paid === 0
        ? card.holder === 'held'
          ? t('Debt {bond} ☉ · on hold', { bond })
          : t('Debt {bond} ☉', { bond })
        : card.cut > 0
          ? t('Paid {paid} ☉ · {holder} keeps {cut} ☉ · Debt {bond} ☉', { paid: coinText(card.paid), holder: HOLDER_NAMES[card.holder], cut: coinText(card.cut), bond })
          : card.holder === 'held'
            ? t('Paid {paid} ☉ · nobody takes a cut · Debt {bond} ☉ on hold', { paid: coinText(card.paid), bond })
            : t('Paid {paid} ☉ · Debt {bond} ☉', { paid: coinText(card.paid), bond });
    $('payday-line').textContent = line;
    $('payday-holder').textContent = card.burnt ? t('Debt') : t('You owe this to: {holder}', { holder: card.holder === 'rask' || card.holder === 'tally' ? HOLDER_NAMES[card.holder] : t(HOLDER_NAMES[card.holder]) });
    $('payday-stars').replaceChildren(
      ...(['medal', 'gold', 'master'] as const)
        .filter((kind) => card[kind] !== null)
        .map((kind) => {
          const star = card[kind] as Exclude<Star, null>;
          return Object.assign(document.createElement('span'), { className: `payday-star ${star}`, textContent: `${star === 'open' ? '☆' : '★'} ${t(STAR_NAMES[kind])}` });
        }),
    );
    $('payday-notes').replaceChildren(...[...card.met.map((goal) => `✓ ${t(GOAL_NAMES[goal])}`), ...card.notes].map((text) => Object.assign(document.createElement('p'), { textContent: text })));
    $('payday-next').textContent = card.next ? t('Next: {job}', { job: t(card.next) }) : t('Next: the star map');
    this.render(0);
    $('payday-continue').focus();
  }

  /** Enter or a gamepad's A: on to what the marked button says; pressed as the card opens, it skips nothing. */
  confirm() {
    if (this.open && performance.now() - this.since >= CONFIRM_LOCK_MS) this.next(document.activeElement === $('payday-board'));
  }

  hide() {
    this.open = false;
    this.card = null;
    $('payday').hidden = true;
  }

  /** One frame of `dt` seconds: the card stands over the round while it is flown (the pause menu hides it, and its clock stands), its figures counted, and the way on once its time is up. */
  tick(dt: number, playing: boolean) {
    const hidden = !this.open || !playing;
    if ($('payday').hidden !== hidden) $('payday').hidden = hidden;
    if (hidden || !this.card) return;
    this.elapsed += dt;
    const k = Math.min(1, Math.max(0, (this.elapsed - PAYDAY_BREATH) / PAYDAY_COUNT));
    if (k > 0 && k < 1 && this.elapsed - this.ticked >= TICK_EVERY) {
      this.ticked = this.elapsed;
      this.cues.tick();
    }
    if (this.card.burnt && k > 0 && !this.burnt) {
      this.burnt = true;
      $('payday').classList.add('burning');
      this.cues.burn();
    }
    this.render(k);
    if (this.elapsed >= PAYDAY_SECONDS) this.next(false);
  }

  private next(board: boolean) {
    if (!this.open) return;
    this.hide();
    this.cues.next(board);
  }

  /** The figures at `k` of the way from before the job to after it, eased out. */
  private render(k: number) {
    const card = this.card!;
    const eased = 1 - (1 - k) * (1 - k);
    const at = ([from, to]: readonly [number, number]) => Math.round(from + (to - from) * eased);
    $('payday-coins').textContent = t('{coins} ☉', { coins: coinText(at(card.coins)) });
    const bond = at(card.bond);
    $('payday-bond').textContent = t('{bond} ☉', { bond: coinText(Math.max(0, bond)) });
    $<HTMLElement>('payday-debt').querySelector('i')!.style.width = `${(100 * Math.max(0, bond)) / debtScale(card.bond[0])}%`;
    const ratings = at(card.ratings);
    $('payday-rank').textContent = rankText(ratings);
    $<HTMLElement>('payday-rank-bar').querySelector('i')!.style.width = `${100 * rankShare(ratings)}%`;
  }
}
