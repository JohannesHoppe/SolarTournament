import { fromKeyboard, TouchControls, turnShape } from './touch';
import { viewport } from '../view/screen';
import { msg, t } from '../i18n/i18n';
import { DJ_KEYS, PLACE_KEYS, keyboardLayout, keySpan, nameKeys, type DjKey, type KeyLayout } from './keys';

/** Rotation, thrust and fire state, combined from keyboard, mouse, gamepad and touch. */
export interface Controls {
  /** -1 = left, 1 = right */
  yaw: number;
  /** -1 = nose down, 1 = nose up */
  pitch: number;
  /** -1 = roll left, 1 = roll right */
  roll: number;
  /** Main drive 0..1 */
  thrust: number;
  /** Maneuvering thruster translation in ship space, each -1..1: right, up, forward. */
  strafeX: number;
  strafeY: number;
  strafeZ: number;
  fire: boolean;
}

export const IDLE: Readonly<Controls> = { yaw: 0, pitch: 0, roll: 0, thrust: 0, strafeX: 0, strafeY: 0, strafeZ: 0, fire: false };

export type Action = 'confirm' | 'back' | 'pause' | 'quit' | 'camera' | 'radio' | 'songBack' | 'songNext' | 'help' | 'autopilot' | 'overdrive' | 'torpedo' | 'decoy' | 'watch' | 'skip';
type ActionHandler = (action: Action) => void;

/** What the Host flies with. */
export type Device = 'keyboard' | 'gamepad' | 'touch';

/** What the Host can be asked to use, by the flight school's drills and by the HUD's labels. */
export type Command = 'turn' | 'fine' | 'drive' | 'brake' | 'flip' | 'slide' | 'dodge' | 'fire' | 'autopilot' | 'camera' | 'hook' | 'overdrive' | 'torpedo' | 'decoy' | 'selfDestruct' | 'charge' | 'skip';

/**
 * The keys, buttons and sticks of each device for each command, as keycaps show them (the first
 * is the main one). Descriptive labels are marked for translation and translated where they are
 * shown; a key bound by its place is marked (keySpan) and named as the Host's keyboard prints it
 * (see controlLabels); gamepad button codes are printed on the hardware and stay.
 */
export const CONTROLS: Record<Device, Record<Command, string[]>> = {
  keyboard: {
    turn: ['← ↑ ↓ →', msg('Mouse')],
    fine: ['Shift'],
    drive: [keySpan('KeyW')],
    brake: [keySpan('KeyS')],
    flip: [keySpan('KeyX')],
    slide: [keySpan('KeyA'), keySpan('KeyD')],
    dodge: [`${keySpan('KeyA')} ${keySpan('KeyA')}`, `${keySpan('KeyD')} ${keySpan('KeyD')}`],
    fire: [msg('Space'), msg('Click')],
    autopilot: [keySpan('KeyT')],
    camera: [keySpan('KeyC')],
    hook: [keySpan('KeyV'), msg('Right click')],
    overdrive: [keySpan('KeyE')],
    torpedo: [keySpan('KeyG')],
    decoy: [keySpan('KeyZ')],
    selfDestruct: [keySpan('KeyB')],
    charge: [keySpan('KeyK')],
    skip: ['Enter'],
  },
  gamepad: {
    turn: [msg('Left stick')],
    fine: ['L3'],
    drive: ['RT'],
    brake: ['B'],
    flip: ['Y'],
    slide: [msg('Right stick')],
    dodge: ['LB'],
    fire: ['LT'],
    autopilot: ['R3'],
    camera: ['View'],
    hook: [msg('D-pad down')],
    overdrive: ['RB'],
    torpedo: [msg('D-pad up')],
    decoy: [msg('D-pad right')],
    selfDestruct: [msg('D-pad left')],
    charge: [msg('D-pad left')],
    skip: ['A'],
  },
  touch: {
    turn: [msg('Left stick')],
    fine: [],
    drive: [msg('DRIVE')],
    brake: [msg('BRAKE')],
    flip: [msg('FLIP')],
    slide: [msg('Right stick')],
    dodge: [msg('Right stick')],
    fire: [msg('FIRE')],
    autopilot: [msg('AUTO')],
    camera: [],
    hook: [msg('HOOK')],
    overdrive: [msg('OVERDRIVE')],
    torpedo: [msg('TORPEDO')],
    decoy: [msg('DECOY')],
    selfDestruct: [msg('SELF-DESTRUCT')],
    charge: [msg('CHARGE')],
    skip: [msg('Tap the text')],
  },
};

/**
 * A command's keycaps for a device in the Host's language, as markup (a kbd's innerHTML): a key
 * bound by its place named as the layout prints it.
 */
export function controlLabels(device: Device, command: Command, layout: KeyLayout = keyboardLayout): string[] {
  return CONTROLS[device][command].map((label) => nameKeys(t(label), layout));
}

/** The pointer at this share of the shorter screen side away from the center turns at full rate. */
export const MOUSE_FULL_DEFLECTION = 0.25;
/** Around the center the pointer does not turn the ship (share of full deflection), so it can fly straight. */
export const MOUSE_DEADZONE = 0.08;
/** Shift (fine aim) scales turning down to this share, for precise aiming. */
const FINE_AIM = 0.3;
/** Stick deflections below this are treated as zero, so worn sticks do not drift. */
export const STICK_DEADZONE = 0.15;
/**
 * A gamepad's turn stick answers by this power of the way out past its dead zone: fine in the
 * middle, full rate at the rim. Flown by a simulated thumb that trembles by 2 to 10 % of the
 * stick's travel (src/test/human.ts), a straight answer took it up to 2.3 s to bring a ship
 * crossing 600 m off under the crosshair, and flew it into the walls of the Throat and the Crack; this one
 * 0.9 to 1.1 s, a mouse 0.8 s, and every race to its finish in the mouse's time.
 */
export const STICK_CURVE = 2;
/** Two taps of a thruster key (or two flicks of the thruster stick) the same way within this time (ms) dodge. */
const DODGE_TAP_MS = 300;
/** The thruster keys: which axis each pushes, and which way. */
const THRUSTER_KEYS: Record<string, { axis: 'x' | 'y'; sign: number } | undefined> = {
  KeyD: { axis: 'x', sign: 1 },
  KeyA: { axis: 'x', sign: -1 },
  KeyR: { axis: 'y', sign: 1 },
  KeyF: { axis: 'y', sign: -1 },
};

/** Buttons of the standard gamepad layout (Xbox naming). */
const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, leftStick: 10, rightStick: 11, up: 12, down: 13, left: 14, right: 15 } as const;
const PAD_ACTIONS: [number, Action][] = [
  [PAD.a, 'confirm'],
  [PAD.menu, 'pause'],
  // B brakes in flight; in the menus it goes back, it never quits
  [PAD.b, 'back'],
  [PAD.view, 'camera'],
  [PAD.rightStick, 'autopilot'],
  [PAD.rb, 'overdrive'],
  [PAD.up, 'torpedo'],
  [PAD.right, 'decoy'],
  // off the flight (the pause menu, the scoreboard) the d-pad works the radio: on, off and the DJ's songs
  [PAD.down, 'radio'],
  [PAD.left, 'songBack'],
  [PAD.right, 'songNext'],
];
/** Each button of PAD_ACTIONS once: a button with two actions is read once a frame. */
const PAD_BUTTONS = [...new Set(PAD_ACTIONS.map(([index]) => index))];
/**
 * The keys that act at a press rather than fly while held, by their place (KeyboardEvent.code),
 * chosen for where they lie and named as the layout prints them (see keys.ts).
 */
const KEY_ACTIONS: Record<string, Action | undefined> = {
  Enter: 'confirm',
  // the numeric keypad's Enter is an Enter too
  NumpadEnter: 'confirm',
  Escape: 'pause',
  KeyP: 'pause',
  KeyQ: 'quit',
  KeyC: 'camera',
  F1: 'help',
  KeyT: 'autopilot',
  KeyE: 'overdrive',
  KeyG: 'torpedo',
  KeyZ: 'decoy',
  Tab: 'watch',
};
/**
 * The keys chosen for what they print (KeyboardEvent.key) rather than where they lie, so they mean
 * the key the label names on every layout: M for music, and beside it , and . for the DJ's
 * previous and next song (on AZERTY the . is Shift and the key right of the ,).
 */
const CHAR_ACTIONS: Record<string, Action | undefined> = {
  m: 'radio',
  ',': 'songBack',
  '.': 'songNext',
};
/**
 * The keys the game binds by their place, whatever they print: on a layout where one of them prints
 * m , or . (Dvorak's W prints ,), it flies the ship and never also works the radio; the DJ's song
 * goes to the place of the US , or . instead (see KeyLayout.djPlace).
 */
const BOUND_BY_PLACE: ReadonlySet<string> = new Set<string>(PLACE_KEYS);
/** The DJ's keys (see keys.ts DJ_KEYS). */
const DJ_ACTIONS = Object.keys(DJ_KEYS) as DjKey[];
/** Enter, on the main block or the numeric keypad. */
export const isEnter = ({ code, key }: Pick<KeyboardEvent, 'code' | 'key'>) => code === 'Enter' || code === 'NumpadEnter' || (!code && key === 'Enter');

/**
 * Mouse flight: the pointer stays visible and the ship turns towards it. Its offset from the
 * screen center is the stick deflection; a click fires. Nothing captures the mouse, so it can
 * always leave the game, and Escape only pauses.
 */
export class Input {
  private readonly keys = new Set<string>();
  /** The controls read() hands out, the same object every frame. */
  private readonly controls: Controls = { ...IDLE };
  private readonly mouseStick = { x: 0, y: 0 };
  /** The pointer's offset from the screen center in full deflections, as it lies (see pointer). */
  private readonly mouseOffset = { x: 0, y: 0 };
  private mouseMoved = false;
  private mouseFire = false;
  private mouseHook = false;
  private steering = false;
  /** When a clone was last let go of (performance.now): a fire key still held then presses no button of the screen that opened. */
  private steeredUntil = -Infinity;
  private handler: ActionHandler = () => {};
  private readonly padPressed = new Set<number>();
  /** Which of PAD_BUTTONS went down this frame (see poll), by button. */
  private readonly padFresh: boolean[] = [];
  /** The gamepad read this frame (see readPads): navigator.getGamepads() makes new objects on every call. */
  private pad: Gamepad | null = null;
  /** A held since a screen changed (see holdFire). */
  private fireHeld = false;
  /** B held since a screen changed: the B that left the pause menu does not also brake (see holdFire). */
  private brakeHeld = false;
  /** The thruster axes as last read, and the last time each was pushed fully one way (see dodge detection in read). */
  private readonly lastPush = { x: 0, y: 0 };
  private lastTap = { axis: '', sign: 0, at: -Infinity };
  /** A dodge asked for and not yet taken: sideways and up, each -1, 0 or 1. */
  private dodge: { x: number; y: number } | null = null;
  private readonly touch = new TouchControls((action) => this.handler(action));
  /** The device steered with last (see device); before anything is touched, a screen without hover is a touch screen. */
  private last: Device = window.matchMedia?.('(hover: none) and (pointer: coarse)').matches ? 'touch' : 'keyboard';
  /** What the Host's keyboard prints where (see keys.ts): the page's own, learned by watchKeyboardLayout, unless a test hands in another. */
  private layout?: KeyLayout;

  constructor(private readonly canvas: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (fromKeyboard(e)) this.last = 'keyboard';
    }, { capture: true });
    // a finger on the screen, or the mouse moved or pressed (phones emulate no pointer events
    // of the mouse type for taps)
    window.addEventListener('pointerdown', (e) => (this.last = e.pointerType === 'mouse' ? 'keyboard' : 'touch'), { capture: true });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.last = 'keyboard';
    });
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetMouse();
    });

    canvas.addEventListener('mousedown', (e) => {
      if (!this.steering || this.touch.active) return;
      // the left button fires, the right one fires the hook and lets it go
      if (e.button === 0) this.mouseFire = true;
      if (e.button === 2) this.mouseHook = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseFire = false;
      if (e.button === 2) this.mouseHook = false;
    });
    document.addEventListener('mousemove', (e) => {
      // phones emulate mouse events for taps; they steer with the on-screen sticks
      if (!this.steering || this.touch.active) return;
      const full = Math.min(viewport.width, viewport.height) * MOUSE_FULL_DEFLECTION;
      this.mouseOffset.x = (e.clientX - viewport.width / 2) / full;
      this.mouseOffset.y = (viewport.height / 2 - e.clientY) / full;
      this.mouseStick.x = pointerAxis(this.mouseOffset.x);
      this.mouseStick.y = pointerAxis(this.mouseOffset.y);
      this.mouseMoved = true;
    });
    // a tap or click on the flight school's panel skips what is being said
    document.getElementById('school-panel')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.handler('skip');
    });
    // a pointer outside the window does not keep the ship spinning
    document.documentElement.addEventListener('mouseleave', () => this.resetMouse());
    // in flight a right click opens no menu, which would swallow the release of held keys
    window.addEventListener('contextmenu', (e) => {
      if (this.steering) e.preventDefault();
    });
  }

  onAction(handler: ActionHandler) {
    this.handler = handler;
  }

  /** The mouse steers while a clone is flying; in menus it is just a pointer. */
  steerWithMouse(on: boolean) {
    if (this.steering && !on) this.steeredUntil = performance.now();
    this.steering = on;
    this.canvas.classList.toggle('steering', on);
    this.resetMouse();
  }

  get touchActive() {
    return this.touch.active;
  }

  /** A gamepad is connected: mouse hints do not apply. */
  get gamepadActive() {
    return this.gamepad() !== null;
  }

  /**
   * What the Host steered with last, for the keys shown (the HUD's, the flight school's, the
   * controls sheet's): a key or the mouse, a gamepad's button or stick, a finger on the screen.
   */
  get device(): Device {
    return this.last;
  }

  /** The mouse pointer's offset from the screen center in full deflections (x right, y up), for the recorder; null while the mouse has not steered. */
  get pointer(): [number, number] | null {
    return this.mouseMoved ? [this.mouseOffset.x, this.mouseOffset.y] : null;
  }

  resetMouse() {
    this.mouseStick.x = this.mouseStick.y = 0;
    this.mouseOffset.x = this.mouseOffset.y = 0;
    this.mouseMoved = false;
    this.mouseFire = this.mouseHook = false;
  }

  /** The flip is held: X, Y on the gamepad, or FLIP on touch. The flight computer turns the ship against the flight. */
  get flipping(): boolean {
    return this.keys.has('KeyX') || this.touch.flip || this.padHeld(PAD.y);
  }

  /** The brake is held: S, B on the gamepad, or BRAKE on touch. The flight computer flips and burns. */
  get braking(): boolean {
    return this.keys.has('KeyS') || this.touch.brake || (this.padHeld(PAD.b) && !this.brakeHeld);
  }

  /** The hook's button is down: V, the right mouse button, the D-pad down, or HOOK on touch. Pressed it fires, pressed again it lets go (see HookPlay.hookOwn in game/hooks). */
  get hooking(): boolean {
    return this.keys.has('KeyV') || this.mouseHook || this.touch.hook || this.padHeld(PAD.down);
  }

  /** The self-destruct's button is held: B, the D-pad left, or SELF-DESTRUCT on touch; held long enough, it goes off (see Arsenal.holdSelfDestruct). */
  get selfDestructing(): boolean {
    return this.keys.has('KeyB') || this.touch.selfDestruct || this.padHeld(PAD.left);
  }

  /**
   * The mining charge's button is held: K, the D-pad left, or CHARGE on touch; held close to a
   * rock it sets one (see Charging.update). Charges are carried only in the campaign's mining jobs,
   * where the self-destruct never is, so the D-pad left serves both.
   */
  get charging(): boolean {
    return this.keys.has('KeyK') || this.touch.charge || this.padHeld(PAD.left);
  }

  /** A button of the gamepad (standard layout) is held. */
  private padHeld(index: number): boolean {
    return this.gamepad()?.buttons[index]?.pressed ?? false;
  }

  /** The standings are held open: Tab. */
  get standings(): boolean {
    return this.keys.has('Tab');
  }

  /** Reads the current controls. */
  read(): Controls {
    const keys = this.keys;

    // Gamepad: left stick turns (pull back = nose up, as in aircraft), right stick pushes
    // sideways and up/down, right trigger is the main drive, left trigger or A fires.
    const pad = this.gamepad();

    const touch = this.touch;
    // fine aim: Shift, or pressing the left stick in
    const aim = keys.has('ShiftLeft') || keys.has('ShiftRight') || button(pad, PAD.leftStick) > 0.5 ? FINE_AIM : 1;

    padStick.x = pad?.axes[0] ?? 0;
    padStick.y = pad?.axes[1] ?? 0;
    const turn = stickTurn(padStick, padStick);
    // the same object every frame, and no function made per call: reading the controls allocates nothing
    const out = this.controls;
    out.yaw = clamp(keyAxis(keys, 'ArrowRight', 'ArrowLeft') + this.mouseStick.x + turn.x + touch.turn.x) * aim;
    out.pitch = clamp(keyAxis(keys, 'ArrowUp', 'ArrowDown') + this.mouseStick.y + turn.y + touch.turn.y) * aim;
    // the pilot does not roll: the flight computer keeps the ship upright (see Helm.fly in game/helm)
    out.roll = 0;
    out.thrust = Math.max(keys.has('KeyW') || touch.drive ? 1 : 0, button(pad, PAD.rt));
    out.strafeX = clamp(keyAxis(keys, 'KeyD', 'KeyA') + stick(pad, 2) + touch.push.x);
    out.strafeY = clamp(keyAxis(keys, 'KeyR', 'KeyF') - stick(pad, 3) + touch.push.y);
    out.strafeZ = -button(pad, PAD.x);
    out.fire = keys.has('Space') || this.mouseFire || touch.fire || button(pad, PAD.lt) > 0.5 || (button(pad, PAD.a) > 0.5 && !this.fireHeld);
    // keys are told apart by their events (see onKey), the sticks by their travel from frame to frame
    this.detectDodge('x', stick(pad, 2) + touch.push.x);
    this.detectDodge('y', -stick(pad, 3) + touch.push.y);
    return out;
  }

  /** The dodge asked for since the last call, if any: sideways (x) and up (y), each -1, 0 or 1. */
  takeDodge(): { x: number; y: number } | null {
    const dodge = this.dodge;
    this.dodge = null;
    return dodge;
  }

  /** A thruster stick pushed fully one way twice in quick succession asks for a dodge that way. */
  private detectDodge(axis: 'x' | 'y', value: number) {
    // the side it was pushed to stays latched until it is let back, so a slow thumb or a fast screen, with the travel spread over many frames, still flicks
    if (Math.abs(value) < 0.5) this.lastPush[axis] = 0;
    const side = Math.abs(value) >= 0.9 ? Math.sign(value) : 0;
    if (!side || side === this.lastPush[axis]) return;
    this.lastPush[axis] = side;
    this.tapped(axis, side);
  }

  /** A thruster key or stick went fully one way: the second time within DODGE_TAP_MS asks for a dodge. */
  private tapped(axis: 'x' | 'y', sign: number) {
    const now = performance.now();
    const tap = this.lastTap;
    if (tap.axis === axis && tap.sign === sign && now - tap.at < DODGE_TAP_MS) {
      this.dodge = { x: axis === 'x' ? sign : 0, y: axis === 'y' ? sign : 0 };
      this.lastTap = { axis: '', sign: 0, at: -Infinity };
      return;
    }
    this.lastTap = { axis, sign, at: now };
  }

  /**
   * A screen changed: the A button that confirmed it does not also fire the laser, until it
   * is let go, nor the B that went back brake. A is both confirm and a fire button, B back and the brake.
   */
  holdFire() {
    this.fireHeld = this.brakeHeld = true;
  }

  /** Polls gamepad buttons once per frame and turns new presses into actions. */
  poll() {
    this.readPads();
    const pad = this.gamepad();
    if (!pad || !((pad.buttons[PAD.a]?.value ?? 0) > 0.5)) this.fireHeld = false;
    if (!pad?.buttons[PAD.b]?.pressed) this.brakeHeld = false;
    if (!pad) return;
    if (padTouched(pad)) this.last = 'gamepad';
    // LB dodges the way the thruster stick points, sideways to the right when it rests
    if (this.padPress(pad, PAD.lb)) {
      const x = Math.sign(deadzone(pad.axes[2] ?? 0));
      const y = -Math.sign(deadzone(pad.axes[3] ?? 0));
      this.dodge = x || y ? { x, y } : { x: 1, y: 0 };
    }
    for (const index of PAD_BUTTONS) this.padFresh[index] = this.padPress(pad, index);
    for (const [index, action] of PAD_ACTIONS) if (this.padFresh[index]) this.handler(action);
  }

  /** Whether a button just went down: it counts once, not while it is held. */
  private padPress(pad: Gamepad, index: number): boolean {
    const down = (pad.buttons[index]?.value ?? 0) > 0.5;
    const fresh = down && !this.padPressed.has(index);
    if (down) this.padPressed.add(index);
    else this.padPressed.delete(index);
    return fresh;
  }

  /** The first connected gamepad with the standard layout, if any, as read this frame (see poll). */
  private gamepad(): Gamepad | null {
    return this.pad;
  }

  /**
   * Reads the gamepads once a frame: the first connected one with the standard layout. A pad
   * whose layout the browser does not know is left alone: its axes may rest anywhere (a trigger
   * or a throttle at -1) and would fly the ship by themselves, its buttons could mean anything.
   */
  private readPads() {
    const pads = navigator.getGamepads?.() ?? [];
    this.pad = null;
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad?.connected && pad.mapping === 'standard') {
        this.pad = pad;
        return;
      }
    }
  }

  private onKey(e: KeyboardEvent, down: boolean) {
    // releasing a key always counts, wherever the focus is, so no key stays held
    if (!down) this.keys.delete(e.code);
    // macOS sends no keyup for a key let go while Command (Meta) is held: around Command every
    // key counts as let go, and a key pressed with it is a shortcut of the system, not the game's
    if (e.metaKey || e.code === 'MetaLeft' || e.code === 'MetaRight') {
      for (const code of this.keys) if (!MODIFIERS.has(code)) this.keys.delete(code);
      if (down) return;
    }
    // the Enter that commits an input method's composition only ends the composition
    if (e.isComposing || e.keyCode === 229) return;
    // a slider (the radio's volume) takes no typing: the game's keys still fly the ship
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') {
      // in a text field only Enter, Escape and F1 belong to the game; the rest is typing
      if (e.code === 'F1') e.preventDefault();
      if (!down || e.repeat) return;
      if (isEnter(e)) this.handler('confirm');
      if (e.code === 'Escape') this.handler('back');
      if (e.code === 'F1') this.handler('help');
      return;
    }
    // a button or link the Host reached with Tab is pressed by Enter (a button by Space too) as
    // usual, and a slider reached so is moved by the arrows
    const reached = !this.steering && e.target instanceof HTMLElement && e.target.matches(':focus-visible');
    if (reached && e.target instanceof HTMLButtonElement && (isEnter(e) || e.code === 'Space')) {
      // a key held from the flight, or pressed as the screen just opened, was never meant for its button
      if (down && (e.repeat || performance.now() - this.steeredUntil < CONFIRM_LOCK_MS)) e.preventDefault();
      return;
    }
    if (reached && e.target instanceof HTMLAnchorElement && isEnter(e)) return;
    // a folded part of a plate opens and closes by its own keys
    if (reached && (e.target as HTMLElement).tagName === 'SUMMARY' && (isEnter(e) || e.code === 'Space')) return;
    if (reached && e.target instanceof HTMLInputElement && e.code.startsWith('Arrow')) return;
    if (down) this.keys.add(e.code);
    // keys the game uses never also press the button that happens to have the focus
    if (isEnter(e) || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    // Tab switches the watched pilot while spectating, not the focus
    if (e.code === 'Tab' && this.steering) e.preventDefault();
    // F1 opens the controls, not the browser's help
    if (e.code === 'F1') e.preventDefault();

    if (!down || e.repeat) return;
    const thruster = THRUSTER_KEYS[e.code];
    if (thruster) this.tapped(thruster.axis, thruster.sign);
    // a key with Ctrl, Alt (AltGr) or Command prints another character, or is the system's shortcut;
    // a key bound by its place is the game's there, whatever it prints
    const action = KEY_ACTIONS[e.code] ?? (e.ctrlKey || e.altKey || BOUND_BY_PLACE.has(e.code) ? undefined : (CHAR_ACTIONS[e.key?.toLowerCase()] ?? this.djAt(e.code)));
    if (action) this.handler(action);
  }

  /** The DJ's song a place works where the key printing its character is bound by its place (see KeyLayout.djPlace): the places of the US , and . stand in. */
  private djAt(code: string): Action | undefined {
    const layout = this.layout ?? keyboardLayout;
    for (const dj of DJ_ACTIONS) if (layout.djPlace(dj) === code) return dj === 'SongBack' ? 'songBack' : 'songNext';
    return undefined;
  }
}

const clamp = (v: number) => Math.max(-1, Math.min(1, v));
/** Two keys as one axis: +1 for `plus` held, -1 for `minus`, 0 for both or neither. */
const keyAxis = (keys: ReadonlySet<string>, plus: string, minus: string) => (keys.has(plus) ? 1 : 0) - (keys.has(minus) ? 1 : 0);
/** A gamepad's axis past its deadzone, and a button's travel (0..1); 0 without a pad. */
const stick = (pad: Gamepad | null, i: number) => deadzone(pad?.axes[i] ?? 0);
const button = (pad: Gamepad | null, i: number) => pad?.buttons[i]?.value ?? 0;

/** How long after a screen opened a confirm does not count (ms): a Host still pressing fire has not read it yet. */
export const CONFIRM_LOCK_MS = 600;

/** The modifier keys: they stay held around a press of Command (see Input.onKey). */
const MODIFIERS = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight']);

/** Pointer offset (1 = full deflection) to turn input: dead zone in the center, clamped at the edge. */
export const pointerAxis = (offset: number) => clamp(deadzone(offset, MOUSE_DEADZONE));
/** A gamepad's turn stick (1 = pushed to its rim) to turn input, written into `out`: nothing in its middle, then by STICK_CURVE. */
export const stickTurn = (travel: { x: number; y: number }, out?: { x: number; y: number }) => turnShape(travel, STICK_DEADZONE, STICK_CURVE, out);
const padStick = { x: 0, y: 0 };

/** A gamepad's button pressed or a stick pushed well past its dead zone: the Host steers with it. */
function padTouched(pad: Gamepad): boolean {
  for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i].value > 0.5) return true;
  for (let i = 0; i < pad.axes.length; i++) if (Math.abs(pad.axes[i]) > 2 * STICK_DEADZONE) return true;
  return false;
}

/** Removes the dead zone and rescales the rest of the travel to 0..1. */
function deadzone(v: number, zone = STICK_DEADZONE) {
  const magnitude = Math.abs(v);
  return magnitude < zone ? 0 : (Math.sign(v) * (magnitude - zone)) / (1 - zone);
}
