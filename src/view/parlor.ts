import * as THREE from 'three';
import { bottleStands, type Happening, Parlor, type ThingId, THINGS } from '../campaign/parlor';
import type { CampaignRun } from '../campaign/run';
import { t } from '../i18n/i18n';
import { CAST_COLORS, CAST_NAMES, castOf } from '../music/lines';
import type { Sound } from '../sound/audio';
import type { Speaker } from '../sound/speaker';
import { GULLET_THINGS, gulletLoose, inGullet } from '../world/gullet';
import type { Loose } from '../world/loose';
import { type FramePoint, toFrame, viewport } from './screen';
import type { Stage } from './stage';

const $ = (id: string) => document.getElementById(id)!;

/** How long the picture stays black for the night (s), and how long Kesh's word before it stands at least where no voice says it. */
const NIGHT_SECONDS = 4;
const NIGHT_AFTER = 3;
/** How much of half the screen a thing's name keeps to: off it, it is not shown. */
const IN_VIEW = 0.92;

export interface ParlorWorld {
  readonly camera: THREE.Camera;
  readonly run: CampaignRun;
  readonly speaker: Speaker;
  readonly sound: Sound;
}

/** How near a name comes to the screen's side (px). */
const MARGIN = 6;

/** A thing's name on screen, half its width there (px, measured once it is shown), and where its foot stands in the world: over the thing, never on it. */
interface Mark {
  button: HTMLButtonElement;
  half: number;
  at: THREE.Vector3;
}

/**
 * The bar as the Host plays it (see campaign/parlor, which decides everything): the answers as
 * buttons at the lower left (the keys 1 to 3 too), what was said back above them, every thing the
 * clone can touch named where it stands, two arrows at the screen's edges turning its head, and
 * the night at Kesh's as a black picture. A thing out of reach is walked to, a bottle on its way
 * to the floor is watched. It writes the page and moves the stage; Node has neither.
 */
export class ParlorView {
  private stage: Stage | null = null;
  private loose: Loose | null = null;
  private parlor: Parlor | null = null;
  private readonly marks: Mark[] = [];
  /** What is done once the clone stands where it went. */
  private then: (() => void) | null = null;
  private busy = false;
  private turning = 0;
  /** Seconds into the night, from Kesh's word on; null by day. */
  private night: number | null = null;
  private dark = false;
  private readonly gaze = new THREE.Vector3();
  private readonly seen = new THREE.Vector3();
  private readonly frame: FramePoint = { x: 0, y: 0, offscreen: false, angle: 0 };

  constructor(private readonly world: ParlorWorld) {
    for (const thing of Object.keys(THINGS) as ThingId[]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = `parlor-${thing}`;
      button.className = 'parlor-mark';
      button.addEventListener('click', () => this.touch(thing));
      $('parlor-marks').append(button);
      const { at, rise } = GULLET_THINGS[thing];
      this.marks.push({ button, half: 0, at: inGullet(at.clone().setY(at.y + rise)) });
    }
    for (const [id, way] of [['parlor-left', -1], ['parlor-right', 1]] as const) {
      const button = $(id);
      button.addEventListener('pointerdown', () => (this.turning = way));
      for (const end of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(end, () => (this.turning = 0));
    }
    window.addEventListener('keydown', (event) => {
      const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(event.code);
      if (this.parlor && n >= 0 && !event.repeat) ($('parlor-answers').children[n] as HTMLElement | undefined)?.click();
    });
  }

  /** The clone comes into a room, or leaves it (null): the Gullet as this visit finds it. */
  enter(stage: Stage | null) {
    this.close();
    this.stage = stage;
    this.loose = null;
    if (!stage) return;
    this.loose = gulletLoose((what, hard) => this.world.sound.play(what === 'break' ? 'shatter' : 'clink', { volume: 0.3 + 0.7 * hard, room: true }));
    this.loose.set(this.world.run.campaign.bar.knocked, bottleStands(this.world.run.campaign));
  }

  /** The talk and the things, once Kesh has greeted the clone. */
  open() {
    const { world } = this;
    if (!this.stage) return;
    this.parlor = new Parlor({
      get campaign() {
        return world.run.campaign;
      },
      keep: (change) => {
        world.run.keep(change);
        // the hull with what its clone carries
        world.run.refit();
      },
      say: (lines) => this.say(lines),
      happen: (what) => this.happen(what),
    });
    const names = Object.values(THINGS);
    this.marks.forEach(({ button }, i) => (button.textContent = t(names[i])));
    $('parlor-said').textContent = '';
    $('parlor').hidden = false;
    for (const mark of this.marks) {
      mark.button.hidden = false;
      mark.half = mark.button.offsetWidth / 2;
    }
    this.showAnswers();
  }

  close() {
    this.parlor = null;
    this.then = null;
    this.busy = false;
    this.turning = 0;
    this.night = null;
    this.dim(false);
    $('parlor').hidden = true;
    this.stage?.watch(null);
    this.stage?.walk(null);
  }

  /** One frame (`dt`, s): the head turned by the arrows, the clone on its way, the names over their things. */
  step(dt: number) {
    const { stage, loose } = this;
    if (!stage || !loose || !this.parlor) return;
    if (this.turning) stage.turnHead(this.turning, 0, dt);
    if (this.then && stage.arrived) {
      const then = this.then;
      this.then = null;
      then();
    } else if (this.busy && !this.then && !loose.moving) this.back();
    if (loose.moving) inGullet(loose.moving.position, this.gaze);
    this.stepNight(dt);
    for (const mark of this.marks) this.place(mark);
  }

  private place({ button, half, at }: Mark) {
    const behind = this.seen.copy(at).applyMatrix4(this.world.camera.matrixWorldInverse).z > 0;
    this.seen.copy(at).project(this.world.camera);
    const { x, y, offscreen } = toFrame(this.seen.x, this.seen.y, behind, IN_VIEW, IN_VIEW, viewport.width, viewport.height, this.frame);
    button.hidden = offscreen || this.busy || this.night !== null;
    if (button.hidden) return;
    const middle = Math.min(Math.max(x, half + MARGIN), viewport.width - half - MARGIN);
    button.style.transform = `translate(${middle.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }

  private touch(thing: ThingId) {
    if (this.busy || this.night !== null) return;
    this.parlor?.touch(thing);
    this.showAnswers();
  }

  /** What is said back: spoken, and written over the answers under the name of who says it; whatever was still being said is cut off by the Host's word. */
  private say(lines: string[]) {
    this.world.speaker.stop();
    this.world.speaker.say(lines, 'lesson');
    const who = castOf(lines[0]);
    const name = Object.assign(document.createElement('b'), { textContent: who ? CAST_NAMES[who] : 'Nicole' });
    name.style.color = who ? CAST_COLORS[who] : '';
    $('parlor-said').replaceChildren(name, lines.map((line) => t(line)).join(' '));
  }

  /** The answers to Kesh; none in the night, and none while the clone is away from her at a thing. */
  private showAnswers() {
    const { parlor } = this;
    if (!parlor) return;
    $('parlor-answers').replaceChildren(
      ...(this.night === null && !this.busy ? parlor.answers() : []).map((answer, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.append(Object.assign(document.createElement('kbd'), { textContent: `${i + 1}` }), t(answer.text));
        button.addEventListener('click', () => {
          parlor.pick(answer);
          this.showAnswers();
        });
        return button;
      }),
    );
  }

  private happen(what: Happening) {
    const { stage, loose } = this;
    if (!stage || !loose) return;
    if (what === 'night') {
      this.night = 0;
      return;
    }
    const last = this.world.run.campaign.bar.knocked - 1;
    this.goTo(what === 'take' ? 'drunk' : 'bottle', () => {
      if (what === 'take') loose.take();
      else if (what === 'throw') loose.hurl(last);
      else loose.push(last);
    });
  }

  /** The clone steps over to a thing, its eyes on it, and does what it came for. */
  private goTo(thing: ThingId, act: () => void) {
    const { at, from } = GULLET_THINGS[thing];
    this.busy = true;
    this.then = act;
    this.stage!.watch(inGullet(at, this.gaze));
    if (from) this.stage!.walk(inGullet(from).setY(this.stage!.eyeHeight));
  }

  private back() {
    this.busy = false;
    this.stage!.watch(null);
    this.stage!.walk(null);
    this.showAnswers();
  }

  private stepNight(dt: number) {
    if (this.night === null) return;
    if (!this.dark) {
      this.night += dt;
      if (this.night < NIGHT_AFTER || this.world.speaker.speaking) return;
      this.dim(true);
      this.night = 0;
      return;
    }
    this.night += dt;
    if (this.night < NIGHT_SECONDS) return;
    this.night = null;
    this.dim(false);
    this.parlor!.wake();
    this.showAnswers();
  }

  private dim(on: boolean) {
    this.dark = on;
    $('parlor-night').classList.toggle('dark', on);
  }
}
