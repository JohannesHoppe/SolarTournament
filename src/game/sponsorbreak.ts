import type { AdProvider } from './sponsors';
import { SatireAds } from './satire-show';
import { t } from '../i18n/i18n';

/** The boot button appears after this long at the latest (ms), whatever the ad does. */
const AD_TIMEOUT_MS = 20000;
/** An ad blocker hides the slot by its name a moment after it shows (ms); then the check looks. */
const BLOCKER_CHECK_MS = 600;

const $ = (id: string) => document.getElementById(id)!;

/**
 * The sponsor break on screen (see game/sponsors): the ad in its slot, how the clone died, the
 * round so far, and the button that boots the next clone once the ad has run.
 */
export class SponsorBreak {
  private readonly root = $('sponsor');
  private readonly slot = $('ad-slot');
  private readonly status = $('sponsor-status');
  private readonly cause = $('sponsor-cause');
  private readonly report = $('sponsor-report');
  private readonly boot = $('sponsor-boot') as HTMLButtonElement;
  /** Named so no blocker list knows it: it scolds the Host whose blocker hid even the satire. */
  private readonly conscience = $('conscience');
  private onDone: (() => void) | null = null;
  /** Counts breaks, so a late-finishing ad cannot unlock a newer break. */
  private generation = 0;

  constructor(private readonly ads: AdProvider = new SatireAds()) {
    this.boot.addEventListener('click', () => this.finish());
  }

  get visible() {
    return !this.root.hidden;
  }

  /**
   * Shows an ad; onDone runs when the Host boots the next clone after the ad has run. `cause`
   * names what killed the clone, `report` sums up the round so far.
   */
  show(cause: string | (string | Node)[], report: string, onDone: () => void) {
    const generation = ++this.generation;
    this.onDone = onDone;
    this.cause.replaceChildren(...(typeof cause === 'string' ? [cause] : cause));
    this.report.textContent = report;
    this.boot.hidden = true;
    this.status.textContent = t('Your next clone is being printed during this message');
    this.root.hidden = false;
    this.conscience.hidden = true;
    setTimeout(() => {
      if (generation === this.generation && this.visible) this.conscience.hidden = !this.adHidden();
    }, BLOCKER_CHECK_MS);
    // an ad that fails or never finishes must not keep the Host from the next clone
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, AD_TIMEOUT_MS));
    void Promise.race([this.ads.render(this.slot), timeout])
      .catch((error) => console.warn('Ad failed', error))
      .then(() => {
        if (generation !== this.generation || !this.visible) return;
        this.status.textContent = t('The sponsor is happy');
        this.boot.hidden = false;
        this.boot.focus();
      });
  }

  /**
   * Whether a blocker took the ad away: blockers hide the slot or the ad inside it by their
   * names (`display: none`) or remove them, and either way nothing of the ad has a size.
   */
  private adHidden() {
    const ad = this.slot.firstElementChild as HTMLElement | null;
    return !this.slot.isConnected || this.slot.offsetHeight === 0 || !ad || ad.offsetHeight === 0;
  }

  hide() {
    // no break shown: the hologram may be a caller's (see view/board)
    if (!this.visible) return;
    this.generation++;
    this.root.hidden = true;
    this.onDone = null;
    this.ads.stop?.();
  }

  /** Boots the clone from keyboard or gamepad, once the ad has run. */
  confirm() {
    if (!this.boot.hidden) this.finish();
  }

  private finish() {
    const done = this.onDone;
    if (!done) return;
    this.hide();
    done();
  }
}
