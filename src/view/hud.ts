import * as THREE from 'three';
import { MAX_HEAT, MAX_HULL, type Ship } from '../ship/ship';
import { METERS_PER_UNIT } from '../ship/flight';
import { controlLabels, type Command, type Device } from '../input/input';
import { keyboardLayout } from '../input/keys';
import { markedName, swatch, type Kind } from './marks';
import { shownTint } from '../ship/tints';
import { ink } from './ink';
import { between, DriftAids, driftAidsDrawn, driftAidsShown, findTag, hits, inPicture, Side, sideOf, toFrame, viewport, type FramePoint, type Segment, type TagRoom } from './screen';
import { msg, t, decimals } from '../i18n/i18n';
import { Attitude } from './attitude';
import { Streaks } from './streaks';
import { WELL_GAUGE, WELL_LOST, wellLevel, type Alarm, type AlarmLevel } from '../game/alarms';
import type { Orbit, OrbitState } from '../game/orbit';
import type { Reference } from '../world/arenas';
import { climbOf, closure, heightOf } from '../world/reference';
import { altitudeIn, upIn, type Air } from '../world/air';
import { atan2 } from '../detmath';
import { BURNOUT_HEAT } from '../ship/driveheat';

/** The master caution above the alarm list names the worst level. */
const MASTER: Record<AlarmLevel, string> = { caution: msg('CAUTION'), warning: msg('WARNING'), critical: msg('CRITICAL') };
const LEVELS: readonly AlarmLevel[] = ['caution', 'warning', 'critical'];
/** Lines of the alarm list; more alarms at once are left out, the mildest first. */
const ALARM_ROWS = 4;
/** Degrees a direction arrow turns in steps of, so a small drift does not rewrite its style. */
const ARROW_STEP = 5;
const unturn = new THREE.Quaternion();
const toward = new THREE.Vector3();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const projected = new THREE.Vector3();
/** A planet's up at the own ship (see setAltitude). */
const skyward = new THREE.Vector3();
const rim = new THREE.Vector3();
const cameraUp = new THREE.Vector3();
/** A ring is bracketed while its opening spans this many pixels on screen, up to this share of the screen's height (closer, it fills the view by itself). */
const GATE_MARK_MIN = 18;
const GATE_MARK_MAX = 1.4;
/** Kills stay in the feed this long (s). */
const KILLFEED_SECONDS = 5;
/** A big moment's banner stands this long (s), as long as its animation in style.css. */
const BANNER_SECONDS = 2.4;
/** A ship's name needs about this much room beside its mark (px); a name closer to one already written is left out. */
const LABEL_WIDTH = 140;
const LABEL_HEIGHT = 18;
/** A name in the picture starts this far right of its ship (px, `.marker`'s margin and padding in style.css). */
const NAME_LEFT = 20;
/** A ship off screen gets its arrow where the view's edge cuts the line to it, this share of the half width and height out from the middle. */
const EDGE_X = 0.95;
const EDGE_Y = 0.8;
/** The size of a ship's name beside its arrow at the screen's edge (font and line, px) and its widest box, longer names cut short; smaller on a phone. */
type TagSize = { size: number; line: number; max: number };
const TAG: TagSize = { size: 12, line: 16, max: 150 };
const TAG_PHONE: TagSize = { size: 10, line: 13, max: 84 };
/** A name keeps this far from its arrow's point and this far from the screen's edge (px); its plate pads it by TAG_PADDING on each side. */
const TAG_GAP = 16;
const TAG_MARGIN = 4;
const TAG_PADDING = 3;
/** Where its first place is taken, a name tries this many steps along the edge each way before it is left out. */
const TAG_TRIES = 3;
/** The mark before a name takes this much room (em, see `.mark` in style.css). */
const MARK_EM = 1.25;
/** An arrow at the edge reaches this far from its point (px); no name covers it. */
const ARROW_REACH = 12;
/** The HUD's pieces the names at the edge keep clear of (the pieces the layout test keeps apart), measured anew this often (ms). */
const OBSTACLES = '.hud-top, #hud-room, #school-panel, #hud-split, #hud-alerts > *, #transmission, #radar, .hud-bottom, body:not(.touch) #hud-items, #killfeed, #now-playing, .touch-button, #hud-altitude, #payday';
const OBSTACLE_MS = 500;
/** How long a fresh clone's projection takes to draw itself (s); style.css staggers its pieces within it. */
const BOOT_SECONDS = 1.2;
export { METERS_PER_UNIT };
/** The Host asked the system for reduced motion: the motion streaks stand still. */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export class Hud {
  private readonly root = $('hud');
  private readonly time = $('hud-time');
  private readonly score = $('hud-score');
  private readonly hull = $('hud-hull');
  private readonly drive = $('hud-drive');
  private readonly thrusters = $('hud-thrusters');
  private readonly heat = $('hud-heat');
  private readonly shadow = $('hud-shadow');
  private readonly warning = $('hud-warning');
  private readonly master = $('hud-master');
  private readonly alarmRows: { row: HTMLElement; arrow: HTMLElement; text: HTMLElement; angle: number }[] = [];
  private readonly escape = $('hud-escape');
  private readonly escapeFill = this.escape.querySelector('b') as HTMLElement;
  private readonly escapeValue = $('hud-escape-value');
  private escapeShown = -1;
  private escapeLevel: AlarmLevel | null = null;
  private readonly orbit = $('hud-orbit');
  private readonly orbitLabel = $('hud-orbit-state');
  private readonly orbitDetail = $('hud-orbit-detail');
  private readonly lock = $('hud-lock');
  private readonly vignette = $('g-vignette');
  /** The strain the vignette shows (see setStrain). */
  private strainShown = '';
  private readonly flareHeat = $('flare-heat');
  private readonly speed = $('hud-speed');
  private readonly mode = $('hud-mode');
  private readonly overdrive = $('hud-overdrive');
  private readonly driveHeat = $('hud-drive-heat');
  private readonly hook = $('hud-hook');
  private readonly torpedo = $('hud-torpedo');
  private readonly items = $('hud-items');
  private readonly prograde = $('prograde');
  private readonly retrograde = $('retrograde');
  private readonly returnMark = $('return-mark');
  private readonly message = $('hud-message');
  private readonly countdownText = $('hud-countdown');
  private readonly startFlash = $('start-flash');
  private readonly startLights = $('start-lights');
  private readonly introCard = $('intro-card');
  private readonly splitText = $('hud-split');
  private splitUntil = 0;
  private readonly hitmarker = $('hitmarker');
  private readonly damageFlash = $('damage-flash');
  private readonly killfeed = $('killfeed');
  private readonly schoolPanel = $('school-panel');
  private readonly schoolStep = $('school-step');
  private readonly schoolText = $('school-text');
  private readonly schoolKeys = $('school-keys');
  private readonly schoolSkip = $('school-skip');
  private readonly waypoint = $('waypoint');
  private readonly crosshair = $('crosshair');
  private readonly waypointLabel = $('waypoint-label');
  private readonly referenceLayer = $('references');
  /** The marks of the fixed references, one per reference shown, reused from frame to frame (see setReferences). */
  private readonly referenceMarks: { element: HTMLElement; label: HTMLElement; glyph: string }[] = [];
  /** Where the ships' marks sit this frame (x, y pairs, px), whether named or not: the references give way to them. */
  private readonly marked: number[] = [];
  /** Where the crosshair sat when last placed (px). */
  private readonly aim = { x: NaN, y: NaN };
  /**
   * The panels the fixed references keep out of, and their boxes as last measured (see
   * setReferences): measured when one changes its size (shows, hides, takes a longer text), as a
   * ResizeObserver tells right after the page is laid out, so measuring costs no layout of its own.
   */
  private readonly panels = [...document.querySelectorAll<HTMLElement>(PANELS)];
  private readonly blocked: DOMRect[] = [];
  /** The screen or the controls changed: the panels are measured again before the next placing. */
  private blockedStale = true;
  private blockedTouch = false;
  private readonly altitude = $('hud-altitude');
  private readonly height = $('hud-height');
  private readonly climb = $('hud-climb');
  /** The flight computer's readouts of a world: its pull, its air, the hover field's height and the grip (see setWorld). */
  private readonly grav = $('hud-grav');
  private readonly gravValue = $('hud-grav-value');
  private readonly air = $('hud-air');
  private readonly airValue = $('hud-air-value');
  private readonly hover = $('hud-hover');
  private readonly hoverValue = $('hud-hover-value');
  private readonly grip = $('hud-grip');
  private readonly gripValue = $('hud-grip-value');
  private readonly markers = new Map<string, Marker>();
  /** The triangles over torpedoes, one element each, reused from frame to frame (see updateTorpedoMarks). */
  private readonly torpedoMarks: HTMLElement[] = [];
  /** Ships marked this frame, reused from frame to frame. */
  private readonly seen = new Set<string>();
  /** Where the names written this frame sit (x, y pairs, px), reused from frame to frame. */
  private readonly labeled: number[] = [];
  private readonly labeledMarkers: Marker[] = [];
  /** The arrows at the screen's edge this frame, and the records they are kept in, reused from frame to frame. */
  private readonly edges: Edge[] = [];
  private readonly edgePool: Edge[] = [];
  /** What the names at the edge keep clear of this frame, and the HUD's pieces among it (boxes, flat: left, top, right, bottom). */
  private readonly nameBlocked: number[] = [];
  /** The boxes of the names written at the edge this frame (flat, as nameBlocked). */
  private readonly tagBoxes: number[] = [];
  private readonly obstacles: number[] = [];
  private obstaclesAt = 0;
  private measure: CanvasRenderingContext2D | null = null;
  private readonly markerLayer = document.createElement('div');
  private readonly attitude = new Attitude($<HTMLCanvasElement>('hud-attitude'));
  private readonly streaks = new Streaks($<HTMLCanvasElement>('hud-streaks'));
  private messageUntil = 0;
  /** The projection boots until then (see boot); -1 when it stands. */
  private bootUntil = -1;
  private hitmarkerTimer = 0;
  private flashTimer = 0;
  /** The keys shown before the readouts at the bottom, and the device they are shown for. */
  private readonly keys = [...document.querySelectorAll<HTMLElement>('.hud-key')];
  /** The device and the keyboard's names (their version) the keys were drawn for. */
  private keysFor = '';

  constructor() {
    const observer = new ResizeObserver(() => this.measurePanels());
    for (const panel of this.panels) observer.observe(panel);
    // a flash plays once: a mark hidden and shown again must not replay it
    for (const element of [this.prograde, this.courseArrow]) {
      const done = () => element.classList.remove('flash');
      element.addEventListener('animationend', done);
      element.addEventListener('animationcancel', done);
    }
    this.markerLayer.className = 'markers';
    this.root.prepend(this.markerLayer);
    for (let i = 0; i < ALARM_ROWS; i++) {
      const row = document.createElement('div');
      row.className = 'alarm';
      row.hidden = true;
      const arrow = document.createElement('i');
      arrow.className = 'alarm-arrow';
      const text = document.createElement('span');
      row.append(arrow, text);
      this.warning.append(row);
      this.alarmRows.push({ row, arrow, text, angle: NaN });
    }
  }

  /**
   * The key of each readout at the bottom (autopilot, overdrive, hook, torpedo) for the device
   * the Host flies with, so it need not be remembered in a panic; on a touch screen the buttons
   * name themselves.
   */
  setKeys(device: Device) {
    // drawn again when a key's name changes (the browser told the layout, or the Host switched it)
    const drawn = `${device}|${keyboardLayout.version}`;
    if (drawn === this.keysFor) return;
    this.keysFor = drawn;
    for (const key of this.keys) {
      const label = device === 'touch' ? '' : (controlLabels(device, key.dataset.command as Command)[0] ?? '');
      key.innerHTML = label;
      key.hidden = !label;
    }
  }

  /** In a scene in person: only the panel of what is said shows (see style.css, `in-person`). */
  inPerson(on: boolean) {
    this.root.classList.toggle('in-person', on);
  }

  show(visible: boolean) {
    this.root.hidden = !visible;
    // a hidden HUD cancels an animation without ending it: it would replay once the HUD is back
    if (visible) return;
    this.clearPopups();
    for (const text of [this.countdownText, this.bannerText, this.splitText]) text.textContent = '';
    this.startFlash.classList.remove('flash');
  }

  /**
   * The window's new size and the picture's pixels per CSS pixel (see
   * view/graphics): the attitude's canvas covers the whole screen, so it is drawn as sharp as the
   * picture under it, at least one pixel per CSS pixel and at most two.
   */
  setViewport(width: number, height: number, pixelRatio: number) {
    this.blockedStale = true;
    const ratio = Math.min(Math.max(pixelRatio, Math.min(1, window.devicePixelRatio)), 2);
    this.attitude.setViewport(width, height, ratio);
    this.streaks.setViewport(width, height, ratio);
  }

  /**
   * The motion streaks (see Streaks) for the ship moving at `velocity`, `count` of them, while
   * `show`; standing still where the Host asked for reduced motion.
   */
  updateStreaks(now: number, camera: THREE.PerspectiveCamera, velocity: THREE.Vector3, show: boolean, count: number, near: number) {
    this.streaks.update(now, camera, velocity, show, count, reducedMotion.matches, near);
  }

  /** The horizon, the pitch ladder and the heading tape (see Attitude), while a clone flies; a phone leaves out the tape. */
  /** The attitude (see view/attitude); `sky` a planet's up while the ship is in its air, else null. */
  updateAttitude(camera: THREE.Camera, show: boolean, phone: boolean, sky: Readonly<THREE.Vector3> | null = null) {
    this.attitude.update(camera, show, !phone, sky);
  }

  /** The crosshair shows while the own clone flies. */
  showCrosshair(visible: boolean) {
    setHidden(this.crosshair, !visible);
    setHidden(this.hitmarker, !visible);
  }

  private clearPopups() {
    for (const popup of this.root.querySelectorAll('.popup')) popup.remove();
  }

  reset() {
    this.killfeed.replaceChildren();
    this.clearPopups();
    this.setLock('', null);
    this.markerLayer.replaceChildren();
    this.markers.clear();
    this.torpedoMarks.length = 0;
    this.message.textContent = '';
    this.countdownText.textContent = '';
    this.bannerText.textContent = '';
    this.bannerUntil = -Infinity;
    this.setStartLights(0, 0);
    this.schoolSkip.hidden = true;
    this.hideIntro();
    this.splitText.textContent = '';
    this.setSchool(null);
    this.waypoint.hidden = true;
    for (const mark of this.referenceMarks) mark.element.hidden = true;
    this.altitude.hidden = true;
  }

  /**
   * A fresh clone's link comes up: the projection draws itself piece by piece over BOOT_SECONDS
   * (see #hud.booting in style.css), then says the link stands.
   */
  boot(now: number) {
    this.root.classList.remove('booting');
    // a reflow between removing and adding the class restarts the animation
    void this.root.offsetWidth;
    this.root.classList.add('booting');
    this.bootUntil = now + BOOT_SECONDS;
  }

  /** secondsLeft is Infinity in rounds without a time limit; `scored` is false where nothing counts points (the flight school, the campaign's jobs), and the points are not shown. */
  update(now: number, secondsLeft: number, me: Ship, scored = true) {
    if (this.bootUntil >= 0 && now >= this.bootUntil) {
      this.bootUntil = -1;
      this.root.classList.remove('booting');
      if (me.alive) this.flashMessage(now, t('LINK ESTABLISHED'), 1.5);
    }
    const minutes = Math.floor(secondsLeft / 60);
    const seconds = Math.floor(secondsLeft % 60);
    setText(this.time, Number.isFinite(secondsLeft) ? `${minutes}:${String(seconds).padStart(2, '0')}` : '');
    setText(this.score, scored ? t('{n} pts', { n: me.score }) : '');
    setBar(this.hull, me.hull / MAX_HULL);
    setBar(this.drive, me.drive);
    setBar(this.thrusters, me.thrusters);
    this.heat.style.width = `${Math.min(1, me.heat / MAX_HEAT) * 100}%`;
    this.heat.classList.toggle('overheated', me.overheated);
    setHidden(this.shadow, !me.alive || !me.inShadow);
    // at the tournament's speed limit the readout says so: the drive is held back
    const speed = Math.round(me.flight.velocity.length() * METERS_PER_UNIT);
    setText(this.speed, me.flight.limited ? t('{speed} m/s · MAX', { speed }) : t('{speed} m/s', { speed }));

    // the HUD is written after the frame's steps: a message flashed in them (a watching Host's
    // line, renewed every step) stands over the lost link until it runs out
    if (now > this.messageUntil) setText(this.message, me.alive ? '' : t('Live link lost'));
    if (now > this.splitUntil) setText(this.splitText, '');

    // the newest entries come first: expired ones are at the end
    let item = this.killfeed.lastElementChild as HTMLElement | null;
    while (item && now - Number(item.dataset.at) > KILLFEED_SECONDS) {
      const previous = item.previousElementSibling as HTMLElement | null;
      item.remove();
      item = previous;
    }
  }

  /** Flight school instruction; null hides the panel. Its keys come as markup (see controlLabels), a keyboard's named as the Host's layout prints them. */
  setSchool(status: { step: string; text: string; keys: string[]; big?: boolean; thought?: boolean; film?: boolean } | null) {
    this.schoolPanel.hidden = !status;
    if (!status) return;
    setText(this.schoolStep, status.step);
    setText(this.schoolText, status.text);
    setClass(this.schoolPanel, 'thought', !!status.thought);
    // a film's words stand under its picture, where no face and no hand is
    setClass(this.schoolPanel, 'film', !!status.film);
    // the keys large, the moment a drill needs them (see Drill.bigKeys)
    setClass(this.schoolKeys, 'big', !!status.big);
    const keys = status.keys.join('|');
    if (this.schoolKeys.dataset.keys !== keys) {
      this.schoolKeys.dataset.keys = keys;
      this.schoolKeys.replaceChildren(...status.keys.map((key) => Object.assign(document.createElement('kbd'), { innerHTML: key })));
    }
  }

  /**
   * How to skip what is being said, under the flight school's panel (Enter, the gamepad's A, a tap
   * on the text: see Input), for the Host's `device`; hidden while nothing is said (`talking`).
   */
  setSkip(talking: boolean, device: Device) {
    setHidden(this.schoolSkip, !talking);
    if (!talking) return;
    // a key or button as a keycap; on touch the words alone
    const keys = controlLabels(device, 'skip').map((key) => `<kbd>${key}</kbd>`).join(' ');
    const hint = device === 'touch' ? t('Tap the text to skip') : `${keys} ${t('Skip')}`;
    if (this.schoolSkip.dataset.hint !== hint) {
      this.schoolSkip.dataset.hint = hint;
      this.schoolSkip.innerHTML = hint;
    }
  }

  /** A short word or number floating up from a point in space: a hit, a kill, points. */
  popup(camera: THREE.Camera, point: THREE.Vector3, text: string, kind: 'hit' | 'armor' | 'kill' | 'points') {
    projected.copy(point).project(camera);
    if (projected.z > 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) return;
    const popup = document.createElement('div');
    popup.className = `popup ${kind}`;
    popup.textContent = text;
    popup.style.translate = `${((projected.x + 1) / 2) * viewport.width}px ${((1 - projected.y) / 2) * viewport.height}px`;
    popup.addEventListener('animationend', () => popup.remove());
    this.root.append(popup);
  }

  /** What the crosshair shows the laser would hit now (see setOnTarget). */
  get onTarget(): boolean {
    return this.crosshair.classList.contains('on-target') || this.crosshair.classList.contains('on-armor');
  }

  /**
   * The crosshair turns orange while the laser would hit a hull: bright and glowing over a drive,
   * a plain orange ring over armor, where a shot only heats the laser, bright too over a rival's
   * torpedo, which a shot sets off. Over a ship of the own side, or a torpedo of the own ship or
   * side, it stays azure, crossed out, with FRIEND beneath: a shot would hit it all the same.
   */
  setOnTarget(hit: OnTarget | null) {
    setClass(this.crosshair, 'on-target', hit === 'drive' || hit === 'torpedo');
    setClass(this.crosshair, 'on-armor', hit === 'armor');
    setClass(this.crosshair, 'on-friend', hit === 'friend' || hit === 'friend-torpedo');
  }

  /** The crosshair and the hit marker sit where the nose points (see RoundMarks.crosshair). */
  setCrosshair(camera: THREE.Camera, point: THREE.Vector3) {
    pin(this.hitmarker, camera, point);
    const at = pin(this.crosshair, camera, point);
    this.aim.x = at.x;
    this.aim.y = at.y;
  }

  /** Blinking diamond on a point in space with what it is, clamped to the screen edge when off screen. */
  /**
   * The flight computer brackets the next ring of a course on screen, sized to its opening of
   * `radius` (units), with a reticle on its core, and the ring after it faintly (see
   * .gate-mark); a ring behind, off screen, too far to see or filling the view goes unmarked.
   * `crossing` is where the flight passes the next ring's plane, `inside` whether that lies
   * inside the ring (see markCrossing).
   */
  setGates(camera: THREE.Camera, next: THREE.Vector3 | null, after: THREE.Vector3 | null, radius: number, crossing: THREE.Vector3 | null = null, inside = false) {
    this.markGate(this.gateNext, camera, next, radius);
    this.markGate(this.gateAfter, camera, after, radius);
    this.markCrossing(camera, next && crossing, inside);
  }

  private readonly crossing = $('gate-cross');

  /**
   * The crossing mark: where the flight, held as it is, passes the next ring's plane (see
   * pathCrossing). In the flight computer's azure while that lies inside the ring, in orange
   * while it lies outside: the pilot steers the mark into the ring. Hidden off screen.
   */
  private markCrossing(camera: THREE.Camera, point: THREE.Vector3 | null, inside: boolean) {
    if (point) projected.copy(point).project(camera);
    const shown = !!point && projected.z < 1 && Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1;
    setHidden(this.crossing, !shown);
    if (!shown) return;
    setClass(this.crossing, 'outside', !inside);
    this.crossing.style.translate = `${Math.round(((projected.x + 1) / 2) * viewport.width)}px ${Math.round(((1 - projected.y) / 2) * viewport.height)}px`;
  }

  private readonly gateNext = { element: $('gate-mark'), x: NaN, y: NaN, size: NaN };
  private readonly gateAfter = { element: $('gate-mark-after'), x: NaN, y: NaN, size: NaN };

  private markGate(mark: { element: HTMLElement; x: number; y: number; size: number }, camera: THREE.Camera, point: THREE.Vector3 | null, radius: number) {
    let size = 0;
    if (point) {
      projected.copy(point).project(camera);
      cameraUp.setFromMatrixColumn(camera.matrixWorld, 1);
      rim.copy(point).addScaledVector(cameraUp, radius).project(camera);
      if (projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1) size = Math.abs(rim.y - projected.y) * viewport.height;
    }
    const shown = size >= GATE_MARK_MIN && size <= viewport.height * GATE_MARK_MAX;
    setHidden(mark.element, !shown);
    if (!shown) return;
    const x = Math.round(((projected.x + 1) / 2) * viewport.width);
    const y = Math.round(((1 - projected.y) / 2) * viewport.height);
    const rounded = Math.round(size);
    if (x !== mark.x || y !== mark.y) {
      mark.element.style.translate = `${x}px ${y}px`;
      mark.x = x;
      mark.y = y;
    }
    if (rounded !== mark.size) {
      mark.element.style.setProperty('--size', `${rounded}px`);
      mark.size = rounded;
    }
  }

  /** The waypoint's mark and its label (orange while it asks to act now, `warn`: too fast or too high over a pad), or gone. */
  setWaypoint(camera: THREE.Camera, point: THREE.Vector3 | null, label = '', warn = false) {
    setHidden(this.waypoint, !point);
    if (!point) return;
    setText(this.waypointLabel, label);
    setClass(this.waypointLabel, 'warn', warn);
    const at = pin(this.waypoint, camera, point);
    this.waypointAt.x = at.x;
    this.waypointAt.y = at.y;
    // low on the screen, the name goes above the mark, clear of the readouts along the bottom
    const low = at.y > viewport.height * WAYPOINT_LOW;
    if (low !== this.waypointLow) {
      this.waypoint.classList.toggle('low', low);
      this.waypointLow = low;
    }
  }

  private waypointLow = false;

  /** Where the waypoint sat when last placed (px). */
  private readonly waypointAt = { x: NaN, y: NaN };

  /** The overdrive next to the flight mode: ready, or the seconds until it is. */
  setOverdrive(seconds: number) {
    setText(this.overdrive, seconds > 0 ? t('Overdrive {s} s', { s: Math.ceil(seconds) }) : t('Overdrive ready'));
    setClass(this.overdrive, 'ready', seconds <= 0);
  }

  /**
   * The drive's heat gauge of a race's boost (see ship/driveheat): its level (null: no gauge, out
   * of a race), orange while one more shove would burn the drive out (`risky`), red past its limit.
   */
  setDriveHeat(level: number | null, risky: boolean) {
    const gauge = this.driveHeat.parentElement!.parentElement!;
    if (gauge.hidden !== (level === null)) gauge.hidden = level === null;
    if (level === null) return;
    this.driveHeat.style.width = `${Math.min(1, level / BURNOUT_HEAT) * 100}%`;
    setClass(this.driveHeat, 'risky', risky && level <= BURNOUT_HEAT);
    setClass(this.driveHeat, 'burnt', level > BURNOUT_HEAT);
  }

  /** The hook: holding with so much cable out (m), recharging for `seconds`, or ready; not shown at all for a ship that carries none (`carried`, see game/hangar, GEAR). */
  setHook(cable: number | null, seconds: number, carried = true) {
    const gauge = this.hook.parentElement!;
    if (gauge.hidden === carried) gauge.hidden = !carried;
    if (!carried) return;
    setText(this.hook, cable !== null ? t('Hooked · {m} m', { m: Math.round(cable) }) : seconds > 0 ? t('Hook {s} s', { s: decimals(seconds, 1) }) : t('Hook ready'));
    const state = cable !== null ? 'held' : seconds > 0 ? '' : 'ready';
    if (this.hook.className !== `readout ${state}`.trim()) this.hook.className = `readout ${state}`.trim();
  }

  /** The torpedoes left, next to the overdrive, and the items held, each with what it does, a line each. */
  setArsenal(torpedoes: number, twin: boolean, plating: number, nova: boolean, decoys: number) {
    setText(this.torpedo, torpedoes > 0 ? t('Torpedo {n}', { n: torpedoes }) : t('No torpedo'));
    const items = `${twin ? `${t('Twin: fires twice as fast')}\n` : ''}${plating ? `${t('Plating {n}: stops hits', { n: plating })}\n` : ''}${nova ? `${t('Nova: next shot blows up everything around')}\n` : ''}${decoys ? t('Decoys {n}: lure a torpedo away', { n: decoys }) : ''}`;
    if (this.items.hidden !== !items) this.items.hidden = !items;
    setText(this.items, items);
    setClass(this.torpedo, 'ready', torpedoes > 0);
  }

  /** The flight mode next to the velocity: AUTOPILOT in blue, FREE DRIFT in orange. */
  setAutopilot(on: boolean) {
    if (this.mode.classList.contains('free') !== on) return;
    this.mode.textContent = on ? t('Autopilot') : t('Free drift');
    this.mode.classList.toggle('free', !on);
  }

  /**
   * The fixed references (see world/reference): the field's center, the sun, the arena's big
   * things and the mode's bases, each a small dim glyph with its label (and distance), where it
   * lies on screen or at the edge as the ships' arrows are. They give way first: one that would
   * sit on a ship's mark or its name at the screen's edge, the waypoint, the crosshair or a reference before it is left out, and
   * one whose label would run into a ship's name or the waypoint's keeps only its glyph. Called after updateMarkers.
   */
  setReferences(camera: THREE.Camera, me: Ship, references: readonly Reference[]) {
    const marks = this.referenceMarks;
    const placed = this.labeled;
    // the panels move with the screen's size and the touch controls (rarely: then measured here)
    const blocked = this.blocked;
    const touch = document.body.classList.contains('touch');
    if (this.blockedStale || touch !== this.blockedTouch) {
      this.blockedTouch = touch;
      this.measurePanels();
    }
    const start = placed.length;
    let shown = 0;
    for (const reference of me.alive ? references : NONE) {
      let mark = marks[shown];
      if (!mark) {
        const element = document.createElement('div');
        element.className = 'reference';
        const label = document.createElement('span');
        label.className = 'hud-label';
        element.append(label);
        this.referenceLayer.append(element);
        mark = { element, label, glyph: '' };
        marks.push(mark);
      }
      const spot = toScreen(camera, reference.position, REFERENCE_EDGE_X, REFERENCE_EDGE_Y);
      // a reference on another mark, or on the crosshair, is left out
      let taken = near(spot.x, spot.y, this.aim.x, this.aim.y, REFERENCE_ROOM) || (!this.waypoint.hidden && near(spot.x, spot.y, this.waypointAt.x, this.waypointAt.y, REFERENCE_ROOM));
      for (let i = 0; !taken && i < this.marked.length; i += 2) taken = near(spot.x, spot.y, this.marked[i], this.marked[i + 1], REFERENCE_ROOM);
      for (let i = start; !taken && i < placed.length; i += 2) taken = near(spot.x, spot.y, placed[i], placed[i + 1], REFERENCE_ROOM);
      const name = t(reference.label);
      // the distance to a reference's surface: under Jupiter's deck below zero, how deep
      const distance = reference.distance ? me.flight.position.distanceTo(reference.position) - (reference.radius ?? 0) : 0;
      const text = reference.distance ? t('{name} · {distance}', { name, distance: meters(distance) }) : name;
      // where glyph and label reach (see .reference in style.css): the label above the glyph, or
      // at the edge beside it, towards the middle
      const east = spot.x > viewport.width / 2;
      const width = text.length * REFERENCE_CHAR;
      const half = Math.max(GLYPH, width / 2);
      const left = spot.offscreen ? (east ? spot.x - GLYPH - width - 6 : spot.x - GLYPH) : spot.x - half;
      const right = spot.offscreen ? (east ? spot.x + GLYPH : spot.x + GLYPH + width + 6) : spot.x + half;
      const top = spot.offscreen ? spot.y - GLYPH : spot.y - GLYPH - 18;
      for (let i = 0; !taken && i < blocked.length; i++) {
        const box = blocked[i];
        taken = left < box.right + PANEL_ROOM && right > box.left - PANEL_ROOM && top < box.bottom + PANEL_ROOM && spot.y + GLYPH > box.top - PANEL_ROOM;
      }
      // the waypoint's name stands first, and a ship's at the screen's edge
      taken ||= !this.waypoint.hidden && this.onWaypointLabel(spot.x - GLYPH, spot.x + GLYPH, spot.y - GLYPH, spot.y + GLYPH);
      taken ||= hits(this.tagBoxes, left, top, right, spot.y + GLYPH);
      if (taken) continue;
      shown++;
      setHidden(mark.element, false);
      if (mark.glyph !== reference.glyph) {
        mark.glyph = reference.glyph;
        mark.element.dataset.glyph = reference.glyph;
      }
      // its label only where it runs into no name written before it, the waypoint's either
      let crowded = !this.waypoint.hidden && this.onWaypointLabel(left, right, spot.offscreen ? spot.y - GLYPH : top, spot.offscreen ? spot.y + GLYPH : spot.y - GLYPH);
      for (let i = 0; !crowded && i < placed.length; i += 2) crowded = Math.abs(placed[i] - spot.x) < LABEL_WIDTH && Math.abs(placed[i + 1] - spot.y) < LABEL_HEIGHT;
      placed.push(spot.x, spot.y);
      setClass(mark.element, 'crowded', crowded);
      setClass(mark.element, 'offscreen', spot.offscreen);
      setClass(mark.element, 'east', east);
      mark.element.style.translate = `${Math.round(spot.x)}px ${Math.round(spot.y)}px`;
      setText(mark.label, text);
    }
    for (; shown < marks.length; shown++) setHidden(marks[shown].element, true);
  }

  /** Whether a label's box (px) would run into the waypoint's name, under its mark or, low on the screen, over it (see .low). */
  private onWaypointLabel(left: number, right: number, top: number, bottom: number): boolean {
    const half = ((this.waypointLabel.textContent?.length ?? 0) * WAYPOINT_CHAR) / 2;
    const y = this.waypointAt.y + (this.waypointLow ? -WAYPOINT_NAME : WAYPOINT_NAME);
    return left < this.waypointAt.x + half && right > this.waypointAt.x - half && top < y + 10 && bottom > y - 10;
  }

  /** Measures the boxes of the panels shown (see panels). */
  private measurePanels() {
    this.blockedStale = false;
    this.blocked.length = 0;
    for (const panel of this.panels) {
      const box = panel.getBoundingClientRect();
      if (box.width >= 1 && box.height >= 1) this.blocked.push(box);
    }
  }

  /**
   * The height above the reference plane and the climb (see world/reference), right of the
   * crosshair; hidden while no clone flies or it is not `shown` (the campaign's prologue). In a planet's air (`air`, see world/air) the height
   * over its cloud deck and the climb away from its center instead, named CLIMBING or SINKING,
   * sinking under the deck in orange: there the eye has no horizon to tell it.
   */
  setAltitude(me: Ship, air: Air | null = null, shown = true) {
    setHidden(this.altitude, !me.alive || !shown);
    if (!me.alive || !shown) return;
    const position = me.flight.position;
    const height = air ? altitudeIn(air, position) : heightOf(position);
    setText(this.height, `${height < 0 ? '−' : '+'}${meters(Math.abs(height))}`);
    const climb = Math.round((air ? me.flight.velocity.dot(upIn(air, position, skyward)) : climbOf(me.flight.velocity)) * METERS_PER_UNIT);
    const speed = Math.abs(climb);
    const text = !air ? `${climb > 0 ? '▲' : climb < 0 ? '▼' : '◆'} ${t('{speed} m/s', { speed })}` : climb > 0 ? t('Climbing ▲ {speed} m/s', { speed }) : climb < 0 ? t('Sinking ▼ {speed} m/s', { speed }) : `◆ ${t('{speed} m/s', { speed })}`;
    setText(this.climb, text);
    setClass(this.climb, 'sinking', !!air && climb < 0 && height < 0);
  }

  /**
   * What decides how hard the ship can turn, shown only where it acts, nothing of it in free
   * space: the pull it is in (`gravity`, in g), the air's density as a share of its density under
   * the cloud deck (`air`), the hover field's height over the ground (`hover`, units; orange while
   * the hull `scraping` touches it), and the hardest turn the ship flies now (`grip`, in g).
   */
  setWorld(gravity: number | null, air: number | null, hover: number | null, scraping: boolean, grip: number | null) {
    setHidden(this.grav, gravity === null);
    if (gravity !== null) setText(this.gravValue, t('{g} g', { g: decimals(gravity, gravity < 1 ? 2 : 1) }));
    setHidden(this.air, air === null);
    if (air !== null) setText(this.airValue, `${Math.round(air * 100)} %`);
    setHidden(this.hover, hover === null);
    if (hover !== null) setText(this.hoverValue, `${meters(Math.max(0, hover))}`);
    setClass(this.hover, 'scraping', hover !== null && scraping);
    setHidden(this.grip, grip === null);
    if (grip !== null) setText(this.gripValue, t('{g} g', { g: Math.round(grip) }));
  }

  /**
   * The alarms below the crosshair, the worst first (see game/alarms.ts): the master caution
   * naming the worst level, one line per danger in its level's color with its countdown and an
   * arrow towards where it comes from, and the red edge of the screen while one is CRITICAL.
   */
  setAlarms(alarms: readonly Alarm[], camera: THREE.Camera) {
    const top = alarms[0]?.level ?? null;
    setHidden(this.master, !top);
    if (top) setText(this.master, t(MASTER[top]));
    for (const level of LEVELS) setClass(this.master, level, level === top);
    setClass(document.body, 'alarm-critical', top === 'critical');
    const rows = this.alarmRows;
    let shown = 0;
    for (const alarm of alarms) {
      if (!alarm.text || shown === rows.length) continue;
      const line = rows[shown++];
      setHidden(line.row, false);
      setText(line.text, alarm.seconds === null ? alarm.text : `${alarm.text} · ${decimals(alarm.seconds, 1)} s`);
      for (const level of LEVELS) setClass(line.row, level, level === alarm.level);
      setHidden(line.arrow, !alarm.hasDirection);
      if (!alarm.hasDirection) continue;
      // the direction as the screen sees it: right and up of the camera
      toward.copy(alarm.direction).applyQuaternion(unturn.copy(camera.quaternion).invert());
      const angle = Math.round(THREE.MathUtils.radToDeg(atan2(toward.x, toward.y)) / ARROW_STEP) * ARROW_STEP;
      if (angle === line.angle) continue;
      line.angle = angle;
      line.arrow.style.rotate = `${angle}deg`;
    }
    for (; shown < rows.length; shown++) setHidden(rows[shown].row, true);
  }

  /**
   * The escape gauge in a gravity well: how much of the drive's thrust the well's hold takes
   * (see escapeLoad), from WELL_GAUGE on, in its alarm level's color; at 100 % there is no return.
   */
  setEscape(load: number | null, calm = false) {
    // whole percents below 100, and 100 only past the point of no return
    const percent = load === null || load < WELL_GAUGE ? -1 : load >= WELL_LOST ? 100 : Math.min(99, Math.floor(load * 100));
    const level = percent < 0 || calm ? null : wellLevel(load!);
    if (percent === this.escapeShown && level === this.escapeLevel) return;
    this.escapeShown = percent;
    this.escapeLevel = level;
    setHidden(this.escape, percent < 0);
    if (percent < 0) return;
    this.escapeFill.style.width = `${percent}%`;
    this.escapeValue.textContent = `${percent} %`;
    // in a stable orbit the gauge stays in the azure of information: nothing to act on
    for (const each of LEVELS) setClass(this.escape, each, each === level);
  }

  /**
   * The orbit readout under the escape gauge (see game/orbit): ORBIT READY or STABLE ORBIT
   * with the conic's nearest and farthest point over the horizon, or why the path is none
   * with the speed of a circular orbit where the ship is; hidden for null. Written only when
   * what it shows changes.
   */
  setOrbit(state: OrbitState | null, orbit: Orbit, horizon: number) {
    let label = '';
    let detail = '';
    if (state === 'ready' || state === 'stable') {
      label = state === 'ready' ? t('ORBIT READY') : t('STABLE ORBIT');
      detail = t('Pe {pe} · Ap {ap}', { pe: meters(orbit.periapsis - horizon), ap: meters(orbit.apoapsis - horizon) });
    } else if (state) {
      label = state === 'falls' ? t('NO ORBIT · FALLS IN') : t('NO ORBIT · LEAVES ARENA');
      detail = t('Orbit speed {speed} m/s', { speed: Math.round(orbit.circular * METERS_PER_UNIT) });
    }
    setHidden(this.orbit, !state);
    setClass(this.orbit, 'held', state === 'ready' || state === 'stable');
    if (label !== this.orbitLabel.textContent) this.orbitLabel.textContent = label;
    if (detail !== this.orbitDetail.textContent) this.orbitDetail.textContent = detail;
  }

  /** Tunnel vision under sustained acceleration, 0..1: only hinted, the edges darken a little and close in a little, so the picture stays readable. */
  setStrain(strain: number) {
    // in hundredths, written only when they change: a style write every frame restyles the overlay
    const shown = strain < 0.005 ? '0' : decimals(strain, 2);
    if (shown === this.strainShown) return;
    this.strainShown = shown;
    this.vignette.style.opacity = shown;
    this.vignette.style.setProperty('--tunnel', `${Math.round(75 - Number(shown) * 20)}%`);
  }

  private flareShown = '';
  /** A solar flare's heat on the screen, 0..1: its edges glow orange, then the whole picture. */
  setFlareHeat(heat: number) {
    // compared with the string written last: the browser reads "0.50" back as "0.5"
    const shown = heat < 0.01 ? '0' : decimals(heat, 2);
    if (this.flareShown === shown) return;
    this.flareShown = shown;
    this.flareHeat.style.opacity = shown;
  }

  /** A split or lap time against the best lap, for a few seconds: ahead in green, behind in red, without a best in white. */
  split(now: number, text: string, ahead: boolean | null, seconds = 3) {
    setText(this.splitText, text);
    this.splitText.classList.toggle('ahead', ahead === true);
    this.splitText.classList.toggle('behind', ahead === false);
    this.splitUntil = now + seconds;
  }

  /** A number of a round's countdown, or (`start`) its start word, in big neon: it pops in and fades out by itself; the start word punches harder, with a flash over the picture. */
  countdown(text: string, start = false) {
    this.countdownText.classList.toggle('start', start);
    pop(this.countdownText, text);
    if (start) restart(this.startFlash, 'flash');
  }

  /** The start lights over the countdown: `on` of `total` lit; none shows none. */
  setStartLights(on: number, total: number) {
    const lights = this.startLights;
    while (lights.children.length < total) lights.append(document.createElement('i'));
    for (let i = 0; i < lights.children.length; i++) lights.children[i].classList.toggle('on', i < on);
    setHidden(lights, on === 0);
    // the round's panel and the markers step aside while the lights count down
    setClass(this.root, 'counting', on > 0);
  }

  /**
   * The intro's card: the mode and arena of the round and its field, one pilot after another
   * sliding in, the own pilot marked; the rest of the HUD steps aside while it shows.
   */
  showIntro(card: IntroCard) {
    const intro = this.introCard;
    intro.querySelector('.intro-mode')!.textContent = card.title;
    intro.querySelector('.intro-arena')!.textContent = card.arena;
    intro.querySelector('.intro-tagline')!.textContent = card.tagline;
    const list = intro.querySelector('.intro-pilots')!;
    list.replaceChildren(
      ...card.pilots.map((pilot, i) => {
        const row = document.createElement('li');
        row.style.setProperty('--i', String(i));
        row.classList.toggle('own', pilot.own);
        const name = document.createElement('span');
        name.className = 'intro-name';
        name.append(swatch(pilot.tint, pilot.glow), ...markedName(pilot.kind, pilot.name));
        row.append(name);
        // the skills come from the game's own table, never from another browser
        if (pilot.skills) row.insertAdjacentHTML('beforeend', pilot.skills);
        return row;
      }),
    );
    const skip = intro.querySelector<HTMLButtonElement>('.intro-skip')!;
    skip.textContent = card.skip;
    skip.onclick = card.onSkip;
    intro.hidden = false;
    this.root.classList.add('intro');
  }

  hideIntro() {
    this.introCard.hidden = true;
    this.root.classList.remove('intro');
  }

  /**
   * A big moment's banner (see game/moments.ts), above the crosshair: it pops in and fades out by
   * itself after BANNER_SECONDS; meanwhile only a moment of the same `rank` or higher replaces it.
   * A `note` (a streak's bonus) stands smaller beneath it.
   */
  banner(now: number, text: string, rank: number, note = '') {
    if (now < this.bannerUntil && rank < this.bannerRank) return;
    this.bannerUntil = now + BANNER_SECONDS;
    this.bannerRank = rank;
    pop(this.bannerText, text);
    if (note) {
      const line = document.createElement('div');
      line.className = 'banner-note';
      line.textContent = note;
      this.bannerText.append(line);
    }
  }

  private readonly bannerText = $('hud-banner');
  private bannerUntil = -Infinity;
  private bannerRank = 0;

  flashMessage(now: number, text: string, seconds = 2) {
    setText(this.message, text);
    this.messageUntil = now + seconds;
  }

  hit() {
    this.hitmarker.classList.add('on');
    clearTimeout(this.hitmarkerTimer);
    this.hitmarkerTimer = window.setTimeout(() => this.hitmarker.classList.remove('on'), 80);
  }

  damaged() {
    this.damageFlash.classList.add('on');
    clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => this.damageFlash.classList.remove('on'), 60);
  }

  /** A line in the kill feed: who (a ship, or what killed it), and whom, each behind its mark. */
  kill(now: number, killer: { kind: Kind; name: string }, victim: { kind: Kind; name: string }) {
    const item = document.createElement('li');
    item.dataset.at = String(now);
    const k = document.createElement('b');
    k.append(...markedName(killer.kind, killer.name));
    item.append(k, ' ✦ ', ...markedName(victim.kind, victim.name));
    this.killfeed.prepend(item);
  }

  /** The lock warning below the other warnings: what the shooter does, and who it is, behind its mark. */
  setLock(text: string, shooter: { kind: Kind; name: string } | null) {
    const key = shooter ? `${text}|${shooter.kind}|${shooter.name}` : '';
    if (this.lock.dataset.key === key) return;
    this.lock.dataset.key = key;
    this.lock.replaceChildren(...(shooter ? [`${text} · `, ...markedName(shooter.kind, shooter.name)] : []));
    this.lock.hidden = !shooter;
  }

  /**
   * The prograde marker ("Course") where the ship drifts to, the retrograde marker ("Brake")
   * where to point the drive to brake. In free drift (`free`, the Host's own clone `own`), where
   * the nose and the flight part, two aids show from DRIFT_AID_SPEED on (see driftAidsShown): a
   * faint dashed line from the crosshair to the Course marker, so the gap between where the laser
   * fires and where the ship flies is seen at a glance, and, while the Course marker lies off
   * screen, an arrow at the screen's edge pointing to it, named like a ship's (see placeNames),
   * the line running to that arrow. Called before updateMarkers, which places the arrow's name.
   */
  /** The point on the sky the brake turns the nose back to ("Target", see Helm.brakeManeuver in game/helm), or none (`direction` null). */
  updateReturnMark(camera: THREE.Camera, direction: THREE.Vector3 | null) {
    placeVelocityMarker(this.returnMark, camera, direction ?? ahead, 1, !!direction);
  }

  updateVelocityMarkers(camera: THREE.Camera, me: Ship, own: boolean, free: boolean) {
    const velocity = me.flight.velocity;
    const show = me.alive && velocity.lengthSq() > 400;
    placeVelocityMarker(this.prograde, camera, velocity, 1, show, this.velocityAt);
    placeVelocityMarker(this.retrograde, camera, velocity, -1, show);
    const drawn = driftAidsDrawn(driftAidsShown(own, me.alive, free, velocity.length()) && Number.isFinite(this.aim.x), !this.prograde.hidden, !this.retrograde.hidden);
    const aids = drawn !== DriftAids.None;
    const course = this.courseEdge;
    // the prograde marker's place as the screen sees it, when it shows (see placeVelocityMarker)
    let toX = this.velocityAt.x;
    let toY = this.velocityAt.y;
    course.shown = drawn === DriftAids.Arrow;
    if (course.shown) {
      ahead.copy(velocity).normalize().multiplyScalar(100000).add(camera.position).project(camera);
      const at = toFrame(ahead.x, ahead.y, ahead.z > 1, EDGE_X, EDGE_Y, viewport.width, viewport.height, spot);
      course.x = at.x;
      course.y = at.y;
      course.side = sideOf(at.x, at.y, EDGE_X, EDGE_Y, viewport.width, viewport.height);
      toX = at.x;
      toY = at.y;
      const x = Math.round(at.x);
      const y = Math.round(at.y);
      const angle = Math.round(THREE.MathUtils.radToDeg(at.angle) / ARROW_STEP) * ARROW_STEP;
      if (x !== course.shownX || y !== course.shownY || angle !== course.angle) {
        course.shownX = x;
        course.shownY = y;
        course.angle = angle;
        this.courseArrow.style.translate = `${x}px ${y}px`;
        this.courseArrow.style.setProperty('--angle', `${angle}deg`);
      }
    }
    setHidden(this.courseArrow, !course.shown);
    if (this.flashDue) {
      this.flashDue = false;
      // a hidden mark would play it once it shows, out of the blue
      if (!this.prograde.hidden) restart(this.prograde, 'flash');
      if (course.shown) restart(this.courseArrow, 'flash');
    }
    // the line ends short of the crosshair's ring and of the marker (or the arrow's point)
    const line = aids ? between(this.aim.x, this.aim.y, toX, toY, DRIFT_LINE_START, course.shown ? DRIFT_LINE_ARROW : DRIFT_LINE_END, DRIFT_LINE_SHORTEST, driftSegment) : null;
    const shown = !!line && line.length > 0;
    setHidden(this.driftLine, !shown);
    if (!shown) return;
    const x = Math.round(line.x);
    const y = Math.round(line.y);
    const length = Math.round(line.length);
    const angle = Math.round(THREE.MathUtils.radToDeg(line.angle) * 2) / 2;
    const written = this.driftDrawn;
    if (x === written.x && y === written.y && length === written.length && angle === written.angle) return;
    written.x = x;
    written.y = y;
    written.length = length;
    written.angle = angle;
    this.driftLine.style.translate = `${x}px ${y}px`;
    this.driftLine.style.width = `${length}px`;
    this.driftLine.style.rotate = `${angle}deg`;
  }

  /**
   * The Host has just switched to free drift: the Course marker (or its arrow at the screen's
   * edge) flashes once, so the eye finds where the ship really flies (see .flash in style.css).
   */
  flashCourse() {
    this.flashDue = true;
  }

  /** A flash waits for the next placing of the marks, when the Course arrow of free drift shows (see updateVelocityMarkers). */
  private flashDue = false;

  /** Where the prograde marker sits on screen while it shows (px), as placeVelocityMarker last placed it. */
  private readonly velocityAt = { x: NaN, y: NaN };
  private readonly driftLine = $('drift-line');
  /** What the drift line was last written as (px and degrees), so an unchanged line writes nothing. */
  private readonly driftDrawn = { x: NaN, y: NaN, length: NaN, angle: NaN };
  private readonly courseArrow = $('course-arrow');
  private readonly courseTag = this.courseArrow.querySelector<HTMLElement>('.course-tag')!;
  /** The Course arrow this frame: where it points from (px), its edge, and what was last written of it and of its name's place. */
  private readonly courseEdge = { shown: false, x: 0, y: 0, side: Side.Right, shownX: NaN, shownY: NaN, angle: NaN, tagX: NaN, tagY: NaN };
  private courseTagWidth = 0;
  private courseTagFor: TagSize | null = null;
  private courseTagText = '';

  /**
   * Marks other ships in line of sight with their name; ships off screen get an arrow at the
   * screen edge with their name beside it (see placeNames). The `target`'s mark adds its closure
   * rate and is set in the numbers' face. A ship that hit the own one in the last few seconds
   * (`threat`: 'latest' the last of them, 'recent' the others) carries a red warning sign on its
   * mark and its arrow, the latest's the boldest.
   */
  updateMarkers(camera: THREE.Camera, ships: Ship[], me: Ship, visible: (ship: Ship) => boolean, target: Ship | null = null, threat: (ship: Ship) => 'latest' | 'recent' | null = () => null) {
    const { width, height } = viewport;
    const seen = this.seen;
    seen.clear();
    const labeled = this.labeled;
    labeled.length = 0;
    this.labeledMarkers.length = 0;
    this.tagBoxes.length = 0;
    const edges = this.edges;
    edges.length = 0;
    const marked = this.marked;
    marked.length = 0;
    for (const ship of ships) {
      if (ship === me || !ship.alive || !visible(ship)) continue;
      seen.add(ship.id);
      const marker = this.markers.get(ship.id) ?? this.addMarker(ship);
      const element = marker.element;
      // in a round of sides a marker takes its side's color, else the ship's own; the Sovereign's glows gold either way
      const tint = shownTint(ship);
      if (marker.tint !== tint) {
        marker.tint = tint;
        element.style.setProperty('--tint', tint);
        setClass(element, 'trophy', !!ship.trophy);
        if (ship.trophy) element.style.setProperty('--trophy-glow', ship.trophy.glow);
      }
      // a ship of the own side is marked by a ring, a rival by a square, whatever their colors
      setClass(element, 'ally', ship.allyOf(me));
      const danger = threat(ship);
      setClass(element, 'attacker', danger !== null);
      setClass(element, 'attacker-latest', danger === 'latest');
      const { x: left, y: top, offscreen, angle } = toScreen(camera, ship.flight.position, EDGE_X, EDGE_Y);
      marked.push(left, top);
      const side = sideOf(left, top, EDGE_X, EDGE_Y, width, height);
      const distance = ship.flight.position.distanceTo(me.flight.position);
      if (offscreen) {
        const edge = (this.edgePool[edges.length] ??= { marker, left, top, side, distance });
        edge.marker = marker;
        edge.left = left;
        edge.top = top;
        edge.side = side;
        edge.distance = distance;
        edges.push(edge);
      } else {
        // a name that would land on one already written keeps only its mark
        let crowded = false;
        for (let i = 0; i < labeled.length; i += 2) crowded ||= Math.abs(labeled[i] - left) < LABEL_WIDTH && Math.abs(labeled[i + 1] - top) < LABEL_HEIGHT;
        if (!crowded) {
          labeled.push(left, top);
          this.labeledMarkers.push(marker);
        }
        setClass(element, 'crowded', crowded);
      }
      setClass(element, 'offscreen', offscreen);
      element.style.transform = `translate(${left}px, ${top}px)`;
      if (offscreen) element.style.setProperty('--angle', `${angle}rad`);
      // the target's range and closure rate, as a fighter's HUD shows them (see closure)
      const range = meters(distance);
      const cue = ship === target;
      setClass(element, 'target', cue);
      // at the screen's edge it does not show (see .marker.offscreen in style.css)
      if (offscreen) continue;
      setText(
        marker.distance,
        cue ? ` · ${t('{range} · Vc {vc}', { range, vc: signed(Math.round(closure(me.flight.position, me.flight.velocity, ship.flight.position, ship.flight.velocity) * METERS_PER_UNIT)) })}` : ` · ${range}`,
      );
    }
    for (const [id, marker] of this.markers) {
      if (seen.has(id)) continue;
      marker.element.remove();
      this.markers.delete(id);
    }
    // the Course arrow (see updateVelocityMarkers): the references keep clear of it too
    if (this.courseEdge.shown) marked.push(this.courseEdge.x, this.courseEdge.y);
    if (edges.length || labeled.length || this.courseEdge.shown) this.placeNames();
  }

  /**
   * A triangle over each torpedo in `marks` that lies on screen, in its shooter's tint, orange
   * while it is `locked` (the aim assist's target or under the crosshair): a torpedo is a dot of
   * a few pixels at any range worth shooting it at, nearly invisible without its mark. One off
   * screen goes unmarked; the lock warning points to the one homing on the own ship.
   */
  updateTorpedoMarks(camera: THREE.Camera, marks: readonly TorpedoMark[]) {
    let shown = 0;
    for (const mark of marks) {
      const { x, y, offscreen } = toScreen(camera, mark.position, EDGE_X, EDGE_Y);
      if (offscreen) continue;
      let element = this.torpedoMarks[shown];
      if (!element) {
        element = this.torpedoMarks[shown] = document.createElement('div');
        element.className = 'torpedo-mark';
        this.markerLayer.append(element);
      }
      shown++;
      element.hidden = false;
      element.style.transform = `translate(${x}px, ${y}px)`;
      if (element.style.getPropertyValue('--tint') !== mark.tint) element.style.setProperty('--tint', mark.tint);
      setClass(element, 'locked', mark.locked);
    }
    for (let i = shown; i < this.torpedoMarks.length; i++) this.torpedoMarks[i].hidden = true;
  }

  private addMarker(ship: Ship): Marker {
    const element = document.createElement('div');
    element.className = 'marker';
    // the mark and the name stay; only the distance behind them changes from frame to frame
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.append(...markedName(ship.kind, ship.name));
    const distance = document.createElement('span');
    distance.className = 'distance';
    element.append(tag, distance);
    this.markerLayer.append(element);
    const marker: Marker = { element, tag, distance, tint: '', name: ship.name, mark: !!ship.kind, width: 0, measuredFor: null };
    this.markers.set(ship.id, marker);
    return marker;
  }

  /**
   * Keeps the names clear of the arrows at the screen's edge and of the HUD's pieces: a name in
   * the picture that would run under one keeps only its mark. Then writes the names beside the
   * arrows, the nearest ship's first: inward of its arrow, or a line or a step along the edge
   * where that is taken, never over another name, an arrow or a piece of the HUD; where nothing
   * is free, the arrow goes without its name. On a phone the names at the edge are smaller and a
   * long one is cut short.
   */
  private placeNames() {
    const { width, height } = viewport;
    const size = document.body.classList.contains('touch') || width <= 600 || height <= 500 ? TAG_PHONE : TAG;
    const blocked = this.nameBlocked;
    blocked.length = 0;
    this.measureObstacles();
    for (const value of this.obstacles) blocked.push(value);
    const edges = this.edges;
    for (const { left, top } of edges) blocked.push(left - ARROW_REACH, top - ARROW_REACH, left + ARROW_REACH, top + ARROW_REACH);
    const course = this.courseEdge;
    if (course.shown) blocked.push(course.x - ARROW_REACH, course.y - ARROW_REACH, course.x + ARROW_REACH, course.y + ARROW_REACH);
    // a name in the picture that would run under an arrow or a piece of the HUD keeps only its mark
    const labeled = this.labeled;
    for (let i = 0; i < labeled.length; i += 2) {
      const left = labeled[i] + NAME_LEFT;
      const top = labeled[i + 1] - LABEL_HEIGHT / 2;
      const crowded = hits(blocked, left, top, left + LABEL_WIDTH, top + LABEL_HEIGHT);
      setClass(this.labeledMarkers[i / 2].element, 'crowded', crowded);
      if (!crowded) blocked.push(left, top, left + LABEL_WIDTH, top + LABEL_HEIGHT);
    }
    edges.sort(nearestFirst);
    for (const { marker, left, top, side } of edges) {
      if (marker.measuredFor !== size) this.measureTag(marker, size);
      const w = marker.width;
      const h = size.line;
      const found = findTag(blocked, left, top, side, w, h, width, height, TAG_ROOM, tagAt);
      setClass(marker.element, 'crowded', !found);
      if (!found) continue;
      const { x, y } = tagAt;
      blocked.push(x, y, x + w, y + h);
      // the fixed references give way to it (see setReferences)
      this.tagBoxes.push(x, y, x + w, y + h);
      marker.tag.style.setProperty('--at', `${Math.round(x - left)}px ${Math.round(y - top)}px`);
    }
    // the Course arrow's name comes last: its arrow speaks for itself
    if (!course.shown) return;
    // its text is the page's (data-i18n), measured anew in another size or language
    const text = this.courseTag.textContent!;
    if (this.courseTagFor !== size || this.courseTagText !== text) {
      const context = (this.measure ??= document.createElement('canvas').getContext('2d')!);
      context.font = `${size.size}px ${this.markerFont()}`;
      // in capitals, with the letter spacing of .course-tag in style.css
      this.courseTagWidth = Math.ceil(context.measureText(text.toUpperCase()).width + text.length * COURSE_TAG_SPACING * size.size) + 2 * TAG_PADDING + 2;
      this.courseTagFor = size;
      this.courseTagText = text;
      const style = this.courseArrow.style;
      style.setProperty('--tag-size', `${size.size}px`);
      style.setProperty('--tag-line', `${size.line}px`);
      style.setProperty('--tag-width', `${this.courseTagWidth}px`);
    }
    const w = this.courseTagWidth;
    const found = findTag(blocked, course.x, course.y, course.side, w, size.line, width, height, TAG_ROOM, tagAt);
    setClass(this.courseArrow, 'crowded', !found);
    if (!found) return;
    blocked.push(tagAt.x, tagAt.y, tagAt.x + w, tagAt.y + size.line);
    this.tagBoxes.push(tagAt.x, tagAt.y, tagAt.x + w, tagAt.y + size.line);
    const dx = Math.round(tagAt.x - course.x);
    const dy = Math.round(tagAt.y - course.y);
    if (dx !== course.tagX || dy !== course.tagY) {
      course.tagX = dx;
      course.tagY = dy;
      this.courseTag.style.translate = `${dx}px ${dy}px`;
    }
  }

  /** The names' widths by their size and text (px): a ship's mark is made anew each time it comes back in sight, its name stays as wide. */
  private readonly nameWidths = new Map<string, number>();
  private markerFamily = '';

  /** The face the markers are set in, asked of the page once: asking has the browser compute the styles in the middle of a frame. */
  private markerFont(): string {
    return (this.markerFamily ||= getComputedStyle(this.markerLayer).fontFamily);
  }

  /** How wide a ship's name runs at the screen's edge in a size, up to its widest; the label takes exactly that box. */
  private measureTag(marker: Marker, size: TagSize) {
    const key = `${size.size} ${marker.name}`;
    let name = this.nameWidths.get(key);
    if (name === undefined) {
      const context = (this.measure ??= document.createElement('canvas').getContext('2d')!);
      context.font = `${size.size}px ${this.markerFont()}`;
      this.nameWidths.set(key, (name = context.measureText(marker.name).width));
    }
    const text = name + (marker.mark ? MARK_EM * size.size : 0);
    marker.width = Math.min(size.max, Math.ceil(text) + 2 * TAG_PADDING + 2);
    marker.measuredFor = size;
    const style = marker.element.style;
    style.setProperty('--tag-size', `${size.size}px`);
    style.setProperty('--tag-line', `${size.line}px`);
    style.setProperty('--tag-width', `${marker.width}px`);
  }

  /** The boxes of the HUD's pieces the names at the edge keep clear of, measured anew every OBSTACLE_MS. */
  private measureObstacles() {
    const now = performance.now();
    if (now < this.obstaclesAt) return;
    this.obstaclesAt = now + OBSTACLE_MS;
    const obstacles = this.obstacles;
    obstacles.length = 0;
    for (const element of document.querySelectorAll(OBSTACLES)) {
      const box = ink(element);
      if (box) obstacles.push(box.left, box.top, box.right, box.bottom);
    }
  }
}

/** A ship's marker: its element, its name (beside the arrow at the screen's edge) and its distance. */
/** What the laser would hit now, as the crosshair shows it (see Hud.setOnTarget). */
export type OnTarget = 'drive' | 'armor' | 'friend' | 'torpedo' | 'friend-torpedo';

/** A torpedo the HUD marks (see Hud.updateTorpedoMarks): where it is, its shooter's tint, and whether the own ship has it locked. */
export interface TorpedoMark {
  readonly position: THREE.Vector3;
  tint: string;
  locked: boolean;
}

interface Marker {
  element: HTMLElement;
  tag: HTMLElement;
  distance: HTMLElement;
  /** What it is marked in, as last written (see shownTint). */
  tint: string;
  name: string;
  /** Its name carries a mark (see marks.ts). */
  mark: boolean;
  /** The name's width at the edge (px), in the size it was measured for. */
  width: number;
  measuredFor: TagSize | null;
}

/** An arrow at the screen's edge this frame, waiting for its name (see Hud.placeNames). */
interface Edge {
  marker: Marker;
  left: number;
  top: number;
  side: Side;
  distance: number;
}

const nearestFirst = (a: Edge, b: Edge) => a.distance - b.distance;

function setBar(bar: HTMLElement, fraction: number) {
  bar.style.width = `${Math.max(0, fraction) * 100}%`;
  bar.classList.toggle('low', fraction < 0.35);
}

/** Where a point in space shows on screen (see toScreen), reused from call to call. */
const spot: FramePoint = { x: 0, y: 0, offscreen: false, angle: 0 };

/**
 * Where a point in space sits on screen (px), for a mark at its place or, off screen or behind,
 * on the frame within `edgeX` and `edgeY` of the middle (shares of half the screen), with the
 * angle an arrow there points out at (rad; see toFrame). Returns the same object every call.
 */
function toScreen(camera: THREE.Camera, point: THREE.Vector3, edgeX = 0.95, edgeY = 0.8) {
  projected.copy(point).project(camera);
  return toFrame(projected.x, projected.y, projected.z > 1, edgeX, edgeY, viewport.width, viewport.height, spot);
}

/** Places a marker on a point in space, clamped to the screen edge when off screen or behind; returns where (see toScreen). */
function pin(element: HTMLElement, camera: THREE.Camera, point: THREE.Vector3) {
  const at = toScreen(camera, point, 0.92, 0.85);
  element.style.translate = `${at.x}px ${at.y}px`;
  return at;
}

/** Farther down than this share of the screen's height, the waypoint's name sits above its mark: the mark held at the lower edge (0.85, see pin) would put it on the readouts. */
const WAYPOINT_LOW = 0.75;

/** No reference, while no clone flies. */
const NONE: readonly Reference[] = [];

/** The frame the fixed references sit on off screen (see toScreen): inside the heading tape and the round's panel. */
const REFERENCE_EDGE_X = 0.92;
const REFERENCE_EDGE_Y = 0.62;

/** The HUD's panels and texts a fixed reference keeps out of. */
const PANELS = '#radar, #now-playing, .hud-top, #hud-room, #school-panel, #hud-split, #hud-alerts > *, #transmission, .hud-bottom, body:not(.touch) #hud-items, #killfeed, #hud-altitude, #touch .touch-button, #payday';

/** A fixed reference's glyph reaches this far from its point (px), each letter of its label about REFERENCE_CHAR (px), and it keeps PANEL_ROOM from a panel (px). */
const GLYPH = 8;
const REFERENCE_CHAR = 8;
const PANEL_ROOM = 4;

/** A fixed reference keeps this far from any other mark (px), or it is left out. */
const REFERENCE_ROOM = 30;
/** The waypoint's name: its middle this far from the mark's (px), and about this wide a character (px, letter spacing included). */
const WAYPOINT_NAME = 27;
const WAYPOINT_CHAR = 7.2;

/** Whether two points on screen lie within `room` of each other (px). */
const near = (x: number, y: number, x2: number, y2: number, room: number) => Math.abs(x - x2) < room && Math.abs(y - y2) < room;

/** A number with its sign, a plus too (a typographic minus for the negative). */
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** A distance in world units as the HUD shows it: meters, kilometers from 1000 m on; below zero (under Jupiter's deck) with a typographic minus. */
export function meters(units: number): string {
  const m = Math.abs(units) * METERS_PER_UNIT;
  const text = m < 1000 ? `${Math.round(m)} m` : `${decimals(m / 1000, 1)} km`;
  return units < 0 && Math.round(m) > 0 ? `−${text}` : text;
}

/** Shows `text` in an element that pops in and fades out by its CSS animation (class `pop`). */
function pop(element: HTMLElement, text: string) {
  element.textContent = text;
  restart(element, 'pop');
}

/** Writes text only when it changed, so an unchanged HUD costs the browser no layout work. */
function setText(element: HTMLElement, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

function setHidden(element: HTMLElement, hidden: boolean) {
  if (element.hidden !== hidden) element.hidden = hidden;
}

function setClass(element: HTMLElement, name: string, on: boolean) {
  if (element.classList.contains(name) !== on) element.classList.toggle(name, on);
}

/** Plays a class's animation from its start again: a reflow between removing and adding the class restarts it. */
function restart(element: HTMLElement, name: string) {
  element.classList.remove(name);
  void element.offsetWidth;
  element.classList.add(name);
}

/** What the intro's card shows (see Hud.showIntro): the skills are markup of the game's own table. */
export interface IntroCard {
  title: string;
  arena: string;
  tagline: string;
  pilots: { name: string; kind: Kind; tint: string; glow: string | null; skills: string; own: boolean }[];
  skip: string;
  onSkip: () => void;
}

const ahead = new THREE.Vector3();

/** The prograde (sign 1) or retrograde (sign -1) marker, where the ship drifts to or from; where it sits goes into `at` (px) while it shows. */
function placeVelocityMarker(element: HTMLElement, camera: THREE.Camera, velocity: THREE.Vector3, sign: number, show: boolean, at: { x: number; y: number } = velocityScratch) {
  ahead.copy(velocity).normalize().multiplyScalar(sign * 100000).add(camera.position).project(camera);
  const visible = show && inPicture(ahead.x, ahead.y, ahead.z);
  setHidden(element, !visible);
  if (!visible) return;
  at.x = ((ahead.x + 1) / 2) * viewport.width;
  at.y = ((1 - ahead.y) / 2) * viewport.height;
  element.style.translate = `${at.x}px ${at.y}px`; // the `translate` property, not `transform`: the flash's `scale` would scale a transform's translation too
}

const velocityScratch = { x: 0, y: 0 };
/** The drift line this frame (see Hud.updateVelocityMarkers), reused. */
const driftSegment: Segment = { x: 0, y: 0, length: 0, angle: 0 };
/** The drift line keeps clear of the crosshair's ring and its ticks, of the prograde marker's fins and of the Course arrow (px), and is left out shorter than DRIFT_LINE_SHORTEST (px), where the two marks all but touch. */
const DRIFT_LINE_START = 30;
const DRIFT_LINE_END = 26;
const DRIFT_LINE_ARROW = 20;
const DRIFT_LINE_SHORTEST = 16;
/** The letter spacing of the Course arrow's name (em, see .course-tag in style.css). */
const COURSE_TAG_SPACING = 0.08;
/** How a name is placed beside its arrow at the screen's edge (see findTag). */
const TAG_ROOM: TagRoom = { gap: TAG_GAP, margin: TAG_MARGIN, tries: TAG_TRIES };
/** Where findTag found a name's place, reused. */
const tagAt = { x: 0, y: 0 };
