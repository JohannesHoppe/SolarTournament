import * as THREE from 'three';
import type { Campaign } from '../campaign/campaign';
import { bottleStands, type Happening, Parlor, type Talk, type ThingId, THINGS } from '../campaign/parlor';
import type { CampaignRun } from '../campaign/run';
import { Cabin } from '../campaign/cabin';
import { Conversation, type VisitId } from '../campaign/talks';
import { t } from '../i18n/i18n';
import type { Action, Device } from '../input/input';
import { CAST_COLORS, castOf, speakerOf } from '../music/lines';
import type { Sound } from '../sound/audio';
import type { Speaker } from '../sound/speaker';
import { GULLET_GUNMAN, GULLET_THINGS, gulletLoose, inGullet } from '../world/gullet';
import { inCellar, LEVER, throwLever } from '../world/cellar';
import type { Loose } from '../world/loose';
import { HELMET_AT, inRestaurant, serve, TABLE_SPOTS } from '../world/restaurant';
import { CabinView } from './cabin';
import { type FramePoint, toFrame, viewport } from './screen';
import type { Stage } from './stage';

const $ = (id: string) => document.getElementById(id)!;

/** How long the picture stays black for the night (s), and how long Kesh's word before it stands at least where no voice says it. */
const NIGHT_SECONDS = 4;
const NIGHT_AFTER = 3;
/** Once the man at the wall is insulted he has his gun up before the clone's eyes have turned to him; he cocks it at COCKS and fires at DRAWS (s); where his head is (the Gullet's frame). */
const COCKS = 1.2;
const DRAWS = 2;
const GUNMAN = GULLET_GUNMAN.clone().setY(31);
/** A guest told to take his helmet off: it is off after HELMET_OFF, the clone looking out of the window at AWAY (the restaurant's frame) until then, and the talk goes on at LOOKED_BACK (s). */
const HELMET_OFF = 2.6;
const LOOKED_BACK = 4;
const AWAY = new THREE.Vector3(-400, 10, -40);
/** How much of half the screen a thing's name keeps to: off it, it is not shown. */
const IN_VIEW = 0.92;
/** How long a talk's last word stands before the scene goes on, where no voice says it: a moment, and more by its length (s, s a letter). */
const READ_SECONDS = 2;
const READ_LETTER = 0.05;

export interface ParlorWorld {
  readonly camera: THREE.Camera;
  readonly run: CampaignRun;
  readonly speaker: Speaker;
  readonly sound: Sound;
}

/** The Host waking in Rask's cellar: its heart's beat (s) with its eyes shut, how long into the first words they open, how long they wait at the most for the voices and the figures, and how long they take (s, the animation lids in style.css). */
const HEART_BEAT = 0.95;
const LISTEN_SECONDS = 2.6;
const WAKE_PATIENCE = 12;
const OPENING_SECONDS = 2.2;
/** The lever's throw (s), once Rask's last word is said. */
const THROW_SECONDS = 0.3;

/** How near a name comes to the screen's side (px). */
const MARGIN = 6;

/** A thing's name on screen, half its width there (px, measured once it is shown), and where its foot stands in the world: over the thing, never on it. */
interface Mark {
  button: HTMLButtonElement;
  half: number;
  at: THREE.Vector3;
}

/**
 * A talk in person as the Host plays it, the bar's or a guest's in the galley (see campaign/parlor
 * and campaign/talks, which decide everything): the answers as
 * buttons at the lower left (the keys 1 to 3 too), what was said back above them, every thing the
 * clone can touch named where it stands, two arrows at the screen's edges turning its head, and
 * the night at Kesh's as a black picture. A thing out of reach is walked to, a bottle on its way
 * to the floor is watched. It writes the page and moves the stage; Node has neither.
 */
export class ParlorView {
  private stage: Stage | null = null;
  private loose: Loose | null = null;
  private parlor: Talk | null = null;
  /** The bar's own talk, whose things can be touched; null in a guest's. */
  private bar: Parlor | null = null;
  /** The answer a gamepad's A or Enter gives (an index into them). */
  private chosen = 0;
  /** Seconds the last word still stands for reading. */
  private reading = 0;
  private readonly marks: Mark[] = [];
  /** What is done once the clone stands where it went. */
  private then: (() => void) | null = null;
  private busy = false;
  /** The Host's own cabin: its things on the screen, and what is read about them. */
  private readonly cabin: CabinView;
  private turning = 0;
  /** Seconds into the night, from Kesh's word on; null by day. */
  private night: number | null = null;
  /** How long ago a guest was told to take his helmet off (s), the clone's eyes on the window meanwhile; null else. */
  private unmasking: number | null = null;
  /** Seconds until the shot falls, once a regular has heard enough; null else. */
  private drawing: number | null = null;
  private dark = false;
  /** The eyes still shut (Rask's cellar): seconds since the clone lay there, and since the first word was said (null: not yet). */
  private asleep: { since: number; heard: number | null; beat: number } | null = null;
  /** The eyes opening: seconds until the Host can answer. */
  private opening = 0;
  /** Seconds into the lever's throw, negative while Rask's word is said; null where nobody throws it. */
  private lever: number | null = null;
  private voiced = false;
  private readonly gaze = new THREE.Vector3();
  private readonly seen = new THREE.Vector3();
  private readonly frame: FramePoint = { x: 0, y: 0, offscreen: false, angle: 0 };

  constructor(private readonly world: ParlorWorld) {
    this.cabin = new CabinView(world.camera, () => this.showAnswers());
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
      if (this.parlor && !$('parlor').hidden && n >= 0 && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) ($('parlor-answers').children[n] as HTMLElement | undefined)?.click();
    });
  }

  /** The clone comes into a room, or leaves it (null); the Gullet (`bar`) as this visit finds it, Rask's cellar with its eyes still shut (`asleep`). */
  enter(stage: Stage | null, bar: boolean, asleep = false) {
    this.close();
    this.stage = stage;
    this.loose = null;
    this.asleep = stage && asleep ? { since: 0, heard: null, beat: 0 } : null;
    this.opening = 0;
    $('lids').className = this.asleep ? 'shut' : '';
    if (asleep) throwLever(0);
    if (!stage || !bar) return;
    this.loose = gulletLoose((what, hard) => this.world.sound.play(what === 'break' ? 'shatter' : 'clink', { volume: 0.3 + 0.7 * hard, room: true }));
    this.loose.set(this.world.run.campaign.bar.knocked, bottleStands(this.world.run.campaign));
  }

  /** The talk and the things, once Kesh has greeted the clone. */
  open() {
    if (!this.stage) return;
    this.bar = new Parlor(this.ports());
    const names = Object.values(THINGS);
    this.marks.forEach(({ button }, i) => (button.textContent = t(names[i])));
    this.begin(this.bar);
    for (const mark of this.marks) {
      mark.button.hidden = false;
      mark.half = mark.button.offsetWidth / 2;
    }
  }

  /** A guest's talk, Hedda's in the galley, or a word over the comm in the cockpit: nothing there to touch; or the Host's own cabin, all of it to be touched. */
  talk(who: VisitId) {
    for (const { button } of this.marks) button.hidden = true;
    if (who === 'cabin') {
      $('parlor-said').textContent = '';
      const cabin = new Cabin(this.ports());
      this.parlor = cabin;
      this.cabin.enter(cabin, this.stage!);
      $('parlor').hidden = false;
      this.showAnswers();
      return;
    }
    const talk = new Conversation(who, this.ports());
    this.begin(talk);
    // with the eyes shut the first words wait for the voices (see wakeUp)
    if (talk.opening.length && !this.asleep) this.say(talk.opening);
  }

  /** What a talk needs of the game. */
  private ports() {
    const { run } = this.world;
    return {
      get campaign() {
        return run.campaign;
      },
      keep: (change: (campaign: Campaign) => void) => {
        run.keep(change);
        // the hull with what its clone carries
        run.refit();
      },
      say: (lines: string[]) => this.say(lines),
      think: (thought: string) => this.think(thought),
      happen: (what: Happening) => this.happen(what),
    };
  }

  private begin(talk: Talk) {
    this.parlor = talk;
    $('parlor-said').textContent = '';
    $('parlor').hidden = false;
    this.showAnswers();
  }

  /** The talk is over and its last word said, or read where no voice says it. */
  get over() {
    if (this.lever !== null) return this.lever >= THROW_SECONDS;
    return !!this.parlor?.over && this.night === null && this.unmasking === null && this.reading <= 0 && !this.world.speaker.speaking;
  }

  /** The talk stands on the screen while the round runs, never over the pause menu. */
  show(playing: boolean) {
    $('parlor').hidden = !playing || !this.parlor;
  }

  /**
   * An action for the answers: Enter in a guest's talk (the Gullet's Enter presses its plate) and
   * a gamepad's A give the one marked, its d-pad up and down (torpedo and radio elsewhere) mark
   * another. True when it was one.
   */
  act(action: Action, device: Device): boolean {
    const pad = device === 'gamepad';
    if (!this.parlor || (this.bar && !pad)) return false;
    const buttons = $('parlor-answers').children;
    const press = action === 'confirm' || action === 'skip';
    // while somebody speaks the key only skips the line (see Teacher.skip), it never answers
    if (press && this.world.speaker.speaking && !this.asleep) return false;
    // pressed with the eyes still shut, they open at once
    if (press && this.asleep) {
      this.openEyes();
      return true;
    }
    if (press && this.chosen >= 0) (buttons[this.chosen] as HTMLElement | undefined)?.click();
    else if (press || (pad && (action === 'torpedo' || action === 'radio'))) this.mark(Math.min(Math.max(0, this.chosen + (action === 'torpedo' ? -1 : 1)), buttons.length - 1));
    else return false;
    return true;
  }

  private mark(chosen: number) {
    this.chosen = chosen;
    [...$('parlor-answers').children].forEach((button, i) => button.classList.toggle('chosen', i === chosen));
  }

  close() {
    this.parlor = null;
    this.bar = null;
    this.cabin.leave();
    this.reading = 0;
    this.then = null;
    this.busy = false;
    this.turning = 0;
    this.night = null;
    this.drawing = null;
    this.unmasking = null;
    this.lever = null;
    this.dim(false);
    $('parlor').hidden = true;
    this.stage?.watch(null);
    this.stage?.walk(null);
  }

  /** One frame (`dt`, s): the head turned by the arrows, the clone on its way, the names over their things. */
  step(dt: number) {
    const { stage, loose } = this;
    if (!this.parlor) return;
    this.reading = Math.max(0, this.reading - dt);
    // in the cockpit there is nothing to look at but the answers
    if (!stage) return;
    if (this.turning) stage.turnHead(this.turning, 0, dt);
    this.stepNight(dt);
    this.lookBack(dt);
    this.wakeUp(dt);
    this.stepLever(dt);
    this.cabin.step();
    if (!loose) return;
    if (this.then && stage.arrived) {
      const then = this.then;
      this.then = null;
      then();
    } else if (this.busy && !this.then && !loose.moving) this.back();
    if (loose.moving) inGullet(loose.moving.position, this.gaze);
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
    this.bar?.touch(thing);
    this.showAnswers();
  }

  /** What is said back: spoken, and written over the answers under the name of who says it; whatever was still being said is cut off by the Host's word. */
  private say(lines: string[]) {
    this.world.speaker.stop();
    this.world.speaker.say(lines, 'lesson');
    this.reading = READ_SECONDS + READ_LETTER * lines.reduce((sum, line) => sum + t(line).length, 0);
    $('parlor-said').replaceChildren(
      ...lines.flatMap((line, i) => {
        const who = castOf(line);
        if (i && castOf(lines[i - 1]) === who && speakerOf(lines[i - 1]) === speakerOf(line)) return [` ${t(line)}`];
        const name = Object.assign(document.createElement('b'), { textContent: who ? t(speakerOf(line)!) : 'Nicole' });
        name.style.color = who ? CAST_COLORS[who] : '';
        return [name, t(line)];
      }),
    );
  }

  /** The Host's word with himself, under what was said to him: written, never spoken, and left standing long enough to read. */
  private think(thought: string) {
    this.reading += READ_SECONDS + READ_LETTER * t(thought).length;
    $('parlor-said').append(Object.assign(document.createElement('i'), { textContent: t(thought) }));
  }

  /** The answers to Kesh; none in the night, and none while the clone is away from her at a thing. */
  private showAnswers() {
    const { parlor } = this;
    if (!parlor) return;
    $('parlor-answers').replaceChildren(
      ...(this.night === null && !this.busy && !this.asleep && this.unmasking === null && this.opening <= 0 ? parlor.answers() : []).map((answer, i) => {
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
    this.cabin.show();
    // at the bar nothing is marked until a gamepad marks it: Enter presses the plate there
    this.mark(this.bar ? -1 : 0);
  }

  /** The Host lies there with its eyes shut, hears its heart and then the two over it, and opens them. */
  private wakeUp(dt: number) {
    const { asleep } = this;
    if (!asleep) {
      if (this.opening <= 0) return;
      this.opening -= dt;
      if (this.opening > 0) return;
      $('lids').className = '';
      this.showAnswers();
      return;
    }
    asleep.since += dt;
    if (asleep.since >= asleep.beat) {
      asleep.beat += HEART_BEAT;
      this.world.sound.beep(55, 0.12, 0.25);
      this.world.sound.beep(48, 0.14, 0.2, 0.16);
    }
    const late = asleep.since > WAKE_PATIENCE;
    if (asleep.heard === null) {
      if (asleep.since < 2 * HEART_BEAT || (!late && (!this.world.speaker.ready || !this.stage!.settled))) return;
      asleep.heard = 0;
      this.say((this.parlor as Conversation).opening);
    }
    asleep.heard += dt;
    if (asleep.heard > LISTEN_SECONDS) this.openEyes();
  }

  private openEyes() {
    if (this.asleep?.heard === null) this.say((this.parlor as Conversation).opening);
    this.asleep = null;
    this.opening = OPENING_SECONDS;
    $('lids').className = 'opening';
  }

  /** The lever thrown once Rask has said what for, the Host's eyes on it. */
  private stepLever(dt: number) {
    if (this.lever === null) return;
    if (this.lever < 0) {
      this.voiced ||= this.world.speaker.speaking;
      if (this.voiced ? this.world.speaker.speaking : this.reading > 0) return;
      this.lever = 0;
      this.world.sound.play('clink', { volume: 1, rate: 0.45, room: true });
    }
    this.lever += dt;
    const share = Math.min(1, this.lever / THROW_SECONDS);
    throwLever(share * share);
  }

  private happen(what: Happening) {
    if (what === 'lever') {
      this.lever = -1;
      this.voiced = false;
      this.stage!.watch(inCellar(LEVER, this.gaze));
      return;
    }
    if (what === 'helmet') {
      this.unmasking = 0;
      this.stage?.watch(inRestaurant(AWAY, this.gaze));
      return;
    }
    if (what === 'shot') {
      this.drawing = DRAWS;
      this.draw(true);
      this.night = 0;
      this.stage!.watch(inGullet(GUNMAN, this.gaze));
      return;
    }
    if (what === 'night' || what === 'dance') {
      this.night = 0;
      return;
    }
    const { loose } = this;
    if (!loose) return;
    const last = this.world.run.campaign.bar.knocked - 1;
    this.goTo(what === 'take' ? 'drunk' : 'bottle', () => {
      if (what === 'take') loose.take();
      else if (what === 'throw') loose.hurl(last);
      else loose.push(last);
    });
  }

  /** The clone looks out of the window until the helmet is off, then back at who sits there. */
  private lookBack(dt: number) {
    if (this.unmasking === null) return;
    const before = this.unmasking;
    this.unmasking += dt;
    const past = (moment: number) => before < moment && this.unmasking! >= moment;
    if (past(HELMET_OFF)) {
      this.stage?.unmask(inRestaurant(HELMET_AT), 0.7);
      serve(true);
      this.stage?.watch(inRestaurant(TABLE_SPOTS.guest, this.gaze).setY(this.stage.eyeHeight));
    }
    if (past(LOOKED_BACK)) {
      this.stage?.watch(null);
      this.unmasking = null;
      this.showAnswers();
    }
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

  /** The man at the wall on his feet with his gun, or leaning there with his glass again. */
  private draw(up: boolean) {
    this.stage!.show('loafer', !up);
    this.stage!.show('gunman', up);
  }

  private stepNight(dt: number) {
    if (this.night === null) return;
    if (this.drawing !== null && !this.dark) {
      const before = this.drawing;
      this.drawing -= dt;
      if (before > DRAWS - COCKS && this.drawing <= DRAWS - COCKS) this.world.sound.play('clink', { volume: 0.8, rate: 0.6, room: true });
      if (this.drawing > 0) return;
      // black in the same instant as the bang: nobody hears the shot that hits him to its end
      this.world.sound.play('explosion', { volume: 0.9, rate: 2.4, room: true });
      this.stage!.watch(null);
      $('parlor-night').classList.add('shot');
      this.dim(true);
      this.draw(false);
      return;
    }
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
    if (this.drawing !== null) {
      // the next clone opens its eyes
      this.drawing = null;
      this.opening = OPENING_SECONDS;
      $('lids').className = 'opening';
    }
    this.parlor!.wake();
    this.showAnswers();
  }

  private dim(on: boolean) {
    this.dark = on;
    if (!on) $('parlor-night').classList.remove('shot');
    $('parlor-night').classList.toggle('dark', on);
  }
}
