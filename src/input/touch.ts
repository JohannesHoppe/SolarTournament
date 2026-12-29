import { pow } from '../detmath';

type Collection = ReturnType<(typeof import('nipplejs'))['create']>;
type StickName = 'turn' | 'push';

/** The two sticks, each in its zone `#touch-<name>`: turning fixed in its middle, the thrusters under the thumb. */
const STICKS: readonly StickName[] = ['turn', 'push'];
const STICK_LOOK = {
  turn: { mode: 'static', position: { left: '50%', top: '50%' }, color: '#ff9d00', size: 120 },
  push: { mode: 'dynamic', color: '#3fd0ff', size: 110 },
} as const;

/**
 * Touch controls for phones and tablets, shown on touch devices and hidden as soon as a key
 * is pressed. Left stick (fixed): turn the ship, drag up = nose up. Right stick (appears
 * under the thumb): maneuvering thrusters. Buttons: main drive, fire and flip (hold), brake (tap
 * to brake, tap again to turn back), hook (tap to fire, tap again to let go), self-destruct
 * (hold), a mining charge (hold close to a rock), autopilot, overdrive, torpedo, decoy, pause.
 * nipplejs is only loaded once the touch UI is used.
 */
/**
 * Whether a key is one of a keyboard under the Host's hands: typing in a text field may be a
 * phone's on-screen keyboard, and its volume keys or a headset's media keys have no key code, or
 * a key named Audio… or Media….
 */
export const fromKeyboard = (e: KeyboardEvent) => !(e.target instanceof HTMLInputElement) && !!e.code && !/^(Audio|Media)/.test(e.key) && !/^(Audio|Media)/.test(e.code);

export class TouchControls {
  /** Stick positions and held buttons, read by Input every frame. */
  readonly turn = { x: 0, y: 0 };
  readonly push = { x: 0, y: 0 };
  drive = false;
  fire = false;
  brake = false;
  flip = false;
  hook = false;
  selfDestruct = false;
  charge = false;

  private readonly sticks: Partial<Record<StickName, Collection>> = {};
  private loading: Promise<void> | null = null;

  /** `onAction` hears the buttons that act at a tap: pause, autopilot, overdrive, torpedo. */
  constructor(onAction: (action: 'pause' | 'autopilot' | 'overdrive' | 'torpedo' | 'decoy') => void) {
    // touch controls from the start only where touch is the only way to point (phones,
    // tablets); a laptop with a touch screen or a tablet with a trackpad starts with the
    // mouse and switches on the first touch
    const media = (query: string) => window.matchMedia?.(query).matches ?? false;
    this.setActive(media('(pointer: coarse)') && !media('(any-pointer: fine)'));
    window.addEventListener('keydown', (e) => {
      if (fromKeyboard(e)) this.setActive(false);
    });
    window.addEventListener('pointerdown', (e) => {
      // Only ever switch towards touch here: some browsers report touches as mouse events.
      if (e.pointerType === 'touch' || e.pointerType === 'pen') this.setActive(true);
    });

    for (const held of ['drive', 'fire', 'brake', 'flip', 'hook', 'selfDestruct', 'charge'] as const) this.hold(`touch-${held}`, (down) => (this[held] = down));
    for (const action of ['pause', 'autopilot', 'overdrive', 'torpedo', 'decoy'] as const) {
      document.getElementById(`touch-${action}`)!.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        onAction(action);
      });
    }

    // A stick can get stuck when the system swallows the touchend (app switch, incoming call):
    // rebuild the sticks in that case.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.destroySticks();
      else if (this.active) void this.createSticks();
    });
    // a cancelled touch rebuilds only the stick it held: a finger on the other stick or on a
    // button holds on (a button hears its own pointercancel, see hold)
    document.addEventListener('touchcancel', (e) => {
      for (const name of STICKS) {
        const zone = document.getElementById(`touch-${name}`)!;
        let held = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const target = e.changedTouches[i].target;
          held ||= target instanceof Node && zone.contains(target);
        }
        if (held) this.destroyStick(name);
      }
      if (this.active) void this.createSticks();
    });
  }

  get active() {
    return document.body.classList.contains('touch');
  }

  private setActive(on: boolean) {
    document.body.classList.toggle('touch', on);
    if (on) void this.createSticks();
    else this.release();
  }

  /** Builds the sticks not there yet (both at first, or the one a cancelled touch took down). */
  private createSticks(): Promise<void> {
    if (this.sticks.turn && this.sticks.push) return Promise.resolve();
    this.loading ??= import('nipplejs').then(({ default: nipplejs }) => {
      this.loading = null;
      for (const name of STICKS) {
        if (this.sticks[name]) continue;
        const stick = nipplejs.create({ zone: document.getElementById(`touch-${name}`)!, ...STICK_LOOK[name] });
        const axes = this[name];
        stick.on('move', (e) => Object.assign(axes, quantize(name === 'turn' ? turnShape(e.data.vector) : e.data.vector)));
        stick.on('end', () => Object.assign(axes, { x: 0, y: 0 }));
        this.sticks[name] = stick;
      }
    });
    // a chunk that failed to load (a dropped connection) is asked for again next time
    this.loading = this.loading.catch((error) => {
      this.loading = null;
      console.warn('Touch sticks unavailable', error);
    });
    return this.loading;
  }

  private destroySticks() {
    for (const name of STICKS) this.destroyStick(name);
    this.release();
  }

  /** Takes one stick down and lets go of what it held. */
  private destroyStick(name: StickName) {
    try {
      this.sticks[name]?.destroy();
    } catch {
      // already gone
    }
    delete this.sticks[name];
    Object.assign(this[name], { x: 0, y: 0 });
  }

  /** Lets go of everything, e.g. when the touch UI hides. */
  private release() {
    Object.assign(this.turn, { x: 0, y: 0 });
    Object.assign(this.push, { x: 0, y: 0 });
    this.drive = this.fire = this.brake = this.flip = this.hook = this.selfDestruct = this.charge = false;
    for (const button of document.querySelectorAll('.touch-button.held')) button.classList.remove('held');
    // a finger whose lifting the system swallowed (a call, a switch of apps) holds nothing any more
    for (const fingers of this.fingers) fingers.clear();
  }

  /** The fingers on each hold button (see hold). */
  private readonly fingers: Set<number>[] = [];

  /** A button held while any finger is on it: a second finger lifting does not let go of it. */
  private hold(id: string, set: (down: boolean) => void) {
    const button = document.getElementById(id)!;
    const fingers = new Set<number>();
    this.fingers.push(fingers);
    button.addEventListener('pointerdown', (e) => {
      fingers.add(e.pointerId);
      button.classList.add('held');
      set(true);
      try {
        // keeps the button held while the thumb slides off it
        button.setPointerCapture(e.pointerId);
      } catch {
        // pointer already gone
      }
    });
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (fingers.size) return;
      button.classList.remove('held');
      set(false);
    };
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('lostpointercapture', up);
  }
}

/** Rounds stick positions to 1/30 steps, so finger jitter does not wobble the ship. */
function quantize(v: { x: number; y: number }) {
  return { x: Math.round(v.x * 30) / 30, y: Math.round(v.y * 30) / 30 };
}

/**
 * A turn stick's answer to the finger (the touch stick's, and a gamepad's with a dead zone and a
 * curve of its own, see STICK_CURVE in ./input): nothing within `dead` of its middle, then by the
 * power `curve` of the way out, so a small push turns the nose slowly enough to aim with, and only
 * the stick's rim turns it at full rate. The finger's few millimetres would else be full
 * deflection. Written into `out`.
 */
export function turnShape(v: { x: number; y: number }, dead = TURN_DEAD, curve = TURN_CURVE, out = { x: 0, y: 0 }) {
  const push = Math.min(1, Math.sqrt(v.x * v.x + v.y * v.y));
  const scale = push <= dead ? 0 : pow((push - dead) / (1 - dead), curve) / push;
  out.x = v.x * scale;
  out.y = v.y * scale;
  return out;
}
const TURN_DEAD = 0.08;
const TURN_CURVE = 2.2;
