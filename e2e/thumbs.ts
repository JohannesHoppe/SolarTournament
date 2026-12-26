import type { CDPSession, Page } from '@playwright/test';

/** The turn stick's reach from its middle (px): half its size in input/touch.ts, STICK_LOOK. */
const REACH = 60;
/** A finger rests and slides this unsteadily (px). */
const TREMBLE = 1.5;

type Finger = { x: number; y: number };

/**
 * Two thumbs on a phone's glass: real touches through the DevTools protocol, so the page gets
 * the touch and pointer events a phone's browser sends, both fingers down at once. The left one
 * holds the turn stick, the right one the buttons.
 */
export class Thumbs {
  private readonly down = new Map<number, Finger>();
  private stick: Finger = { x: 0, y: 0 };
  private tremble = TREMBLE;

  /** `answer`: the stick's share of the full turn for a finger 0, 1, … 100 % of the way out. */
  private constructor(
    private readonly page: Page,
    private readonly cdp: CDPSession,
    private readonly answer: number[],
  ) {}

  static async on(page: Page): Promise<Thumbs> {
    const answer = await page.evaluate(async (module: string) => {
      const { turnShape } = (await import(module)) as typeof import('../src/input/touch');
      return Array.from({ length: 101 }, (_, i) => turnShape({ x: i / 100, y: 0 }).x);
    }, '/src/input/touch.ts');
    return new Thumbs(page, await page.context().newCDPSession(page), answer);
  }

  /** A touch as the protocol wants it: laid down or moved, every finger on the glass; lifted, only the one that goes. */
  private send(type: 'touchStart' | 'touchMove' | 'touchEnd', fingers = [...this.down]) {
    return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map(([id, at]) => ({ id, ...at })) });
  }

  /** The middle of what a finger aims at. */
  private async middle(selector: string): Promise<Finger> {
    const box = await this.page.locator(selector).boundingBox();
    if (!box) throw new Error(`nothing to touch at ${selector}`);
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  /** The left thumb laid on the turn stick's middle. */
  async takeStick() {
    this.stick = await this.middle('#touch-turn');
    this.down.set(0, this.stick);
    await this.send('touchStart');
  }

  /** The left thumb pushed so the ship turns by this share of its full rate (to the right and nose up positive, at most 1 together). */
  async turn(yaw: number, pitch: number) {
    const wanted = Math.sqrt(yaw * yaw + pitch * pitch);
    const share = Math.min(1, wanted);
    const out = share === 0 ? 0 : (this.answer.findIndex((turned) => turned >= share - 1e-6) / 100) * REACH;
    const scale = wanted === 0 ? 0 : out / wanted;
    this.tremble = -this.tremble;
    this.down.set(0, { x: this.stick.x + yaw * scale + this.tremble, y: this.stick.y - pitch * scale });
    await this.send('touchMove');
  }

  /** The right thumb laid on a button, or lifted off the glass. */
  async press(selector: string | null) {
    const lifted = this.down.get(1);
    if (lifted) {
      this.down.delete(1);
      await this.send('touchEnd', [[1, lifted]]);
    }
    if (!selector) return;
    this.down.set(1, await this.middle(selector));
    await this.send('touchStart');
  }

  /** A short tap with the right thumb. */
  async tap(selector: string) {
    await this.press(selector);
    await this.page.waitForTimeout(80);
    await this.press(null);
  }
}
