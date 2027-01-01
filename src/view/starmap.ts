import { knownPlaces, MAP_PLACES, nextPlace, route, signAt, type Leg } from '../campaign/starmap';
import { onOrbit, ORBITS } from '../campaign/orrery';
import type { Campaign } from '../campaign/campaign';
import type { HuntPlace } from '../campaign/finds';
import { atan2, cos, exp, hypot, sin } from '../detmath';
import { Randomizer } from '../random';
import { t } from '../i18n/i18n';
import { arenaById } from '../world/arenas';
import { bow, type Box, type Camera, cameraFor, flight, type Frame, homeOf, inFrame, LEVELS, moonsOf, moved, type Name, onScreen, opening, type Planet, scaleOf, setNames, sight, type Sight, type Spot, spotOf, turned, zoomed } from './maplayout';

/**
 * The star map on screen (see campaign/starmap, its geometry in view/maplayout): the solar system
 * as it stands in the year of the story, the sun in its middle, on a canvas the Host moves over:
 * the wheel, two fingers or the buttons come closer, a drag moves it, a press on a planet flies
 * down to its moons. The planets are drawn from their real maps, lit from the sun's side; the
 * places' names, signs and presses are the page's own buttons over it, so the keyboard and a
 * screen reader reach them. Drawn only while something moves.
 */

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', textContent = '') => Object.assign(document.createElement(tag), { className, textContent });

/** A flight of the camera takes this long (ms), one through a farther sight half as long again. */
const FLIGHT = 750;
/** The names come back this long after the last turn of the wheel (ms). */
const SETTLES = 160;
/** A press that moves farther than this (px) is a drag. */
const DRAG = 5;
/** Sprites are baked this large (px): sharp up to twice a planet's size among its moons on a dense screen. */
const SPRITE = 256;

const STARS = 420;
const [STAR_FIELD, BELT, KUIPER] = (() => {
  const random = new Randomizer(7731);
  const stars = Array.from({ length: STARS }, () => {
    const bright = random.nextFloat();
    return { x: random.nextFloat(), y: random.nextFloat(), size: 0.8 + bright * bright * 1.4, alpha: 0.12 + random.nextFloat() * 0.5 };
  });
  // thickest in the middle of each belt (AU)
  const belt = (count: number, from: number, to: number) =>
    Array.from({ length: count }, () => {
      const angle = random.range(0, 2 * Math.PI);
      const out = from + ((random.nextFloat() + random.nextFloat()) / 2) * (to - from);
      return { x: cos(angle) * out, y: sin(angle) * out, size: 0.8 + random.nextFloat() * 1.6, alpha: 0.12 + random.nextFloat() * 0.38 };
    });
  return [stars, belt(1100, 2.06, 3.4), belt(620, 38, 49)];
})();
const ORBIT_POINTS = Object.entries(ORBITS).map(([body, orbit]) => ({ body, a: orbit.a, points: Array.from({ length: 361 }, (_, k) => turned(onOrbit(orbit, (k * Math.PI) / 180))) }));

/** What the board does when something on the map is pressed. */
export interface MapPresses {
  place(place: HuntPlace): void;
}

export class StarMap {
  private readonly map = $('board-map');
  private readonly sky = $<HTMLCanvasElement>('board-picture');
  private readonly buttons = $('board-places');
  private readonly pen = this.sky.getContext('2d')!;
  private readonly sprites = new Map<string, HTMLCanvasElement>();
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private frame: Frame = { cx: 0, cy: 0, reach: 1, unit: 1, width: 1, height: 1 };
  private camera: Camera = { x: 0, y: 0, span: LEVELS[0].span };
  private seen: Sight = sight(this.camera, this.frame);
  private campaign: Campaign | null = null;
  private known = new Set<HuntPlace>();
  private next: HuntPlace | null = null;
  private legs: Leg[] = [];
  private pressed: HuntPlace | null = null;
  private flying: { at: (share: number) => Camera; to: Camera; from: number; lasts: number } | null = null;
  private asked = 0;
  private settle = 0;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private dragged = 0;

  constructor(private readonly presses: MapPresses) {
    new ResizeObserver(() => this.laidOut()).observe(this.map);
    this.map.addEventListener('wheel', (event) => this.wheel(event), { passive: false });
    this.map.addEventListener('pointerdown', (event) => this.down(event));
    this.map.addEventListener('pointermove', (event) => this.move(event));
    for (const kind of ['pointerup', 'pointercancel'] as const) this.map.addEventListener(kind, (event) => this.up(event));
    $('board-closer').addEventListener('click', () => this.zoom(2.2));
    $('board-farther').addEventListener('click', () => this.zoom(1 / 2.2));
    $('board-levels').replaceChildren(
      ...LEVELS.map((level) => {
        const button = Object.assign(element('button', '', t(level.name)), { type: 'button' });
        button.dataset.level = level.id;
        button.addEventListener('click', () => this.fly({ x: 0, y: 0, span: level.span }));
        return button;
      }),
    );
  }

  /** Shows the campaign as it stands; opened afresh, the camera starts where the story goes on. */
  show(campaign: Campaign, fresh: boolean) {
    this.campaign = campaign;
    this.known = new Set(knownPlaces(campaign));
    this.next = nextPlace(campaign);
    this.legs = route(campaign);
    if (fresh) {
      this.flying = null;
      this.measure();
      this.camera = opening(this.legs.find((leg) => leg.next)?.from ?? null, this.next, this.frame);
    }
    this.laidOut();
  }

  /** Marks a place as the one the card shows, and flies to where it stands on its own unless it already does or is only to be marked. */
  look(place: HuntPlace | null, focus = false, fly = true) {
    this.pressed = place;
    const there = place && sight(this.flying?.to ?? this.camera, this.frame).places.find((spot) => spot.place === place);
    if (fly && place && !(there && inFrame(there, this.frame))) this.fly(cameraFor(place), focus ? place : null);
    else {
      this.mark();
      if (focus && place) this.focus(place);
    }
  }

  /** Comes closer (over 1) or draws back, about the frame's middle. */
  zoom(factor: number) {
    const from = this.flying?.to ?? this.camera;
    this.fly(zoomed(from, factor, this.frame.cx, this.frame.cy, this.frame));
  }

  /** The place to focus once the camera is there. */
  private wanted: HuntPlace | null = null;
  private fly(to: Camera, focus: HuntPlace | null = null) {
    this.wanted = focus;
    if (this.reduced.matches) {
      this.camera = to;
      this.settled();
      return;
    }
    const far = hypot(to.x - this.camera.x, to.y - this.camera.y) > 6 * Math.max(to.span, this.camera.span);
    this.flying = { at: flight(this.camera, to), to, from: performance.now(), lasts: far ? FLIGHT * 1.5 : FLIGHT };
    this.moving();
  }

  /** The names step back while the map moves. */
  private moving() {
    this.map.classList.add('moving');
    this.draw();
  }
  private settled() {
    window.clearTimeout(this.settle);
    this.flying = null;
    this.map.classList.remove('moving');
    this.seen = sight(this.camera, this.frame);
    this.names();
    this.draw();
    if (this.wanted) this.focus(this.wanted);
    this.wanted = null;
  }
  private focus(place: HuntPlace) {
    this.buttons.querySelector<HTMLButtonElement>(`[data-place="${place}"]`)?.focus({ preventScroll: true });
  }

  /** Reads the page: how large the map is and how much of it the card leaves free. */
  private measure(): boolean {
    const { width, height } = this.map.getBoundingClientRect();
    if (!width || !height || !this.campaign) return false;
    const beside = getComputedStyle(this.map).position === 'absolute' ? $('board-side').offsetWidth + 52 : 0;
    const free = width - beside;
    const unit = Math.min(1.35, Math.max(0.62, Math.min(free / 1200, height / 860)));
    this.frame = { cx: free / 2, cy: height / 2, reach: Math.min(free, height) / 2 - 34 * unit, unit, width: free, height };
    const dense = Math.min(2, devicePixelRatio || 1);
    this.sky.width = Math.round(width * dense);
    this.sky.height = Math.round(height * dense);
    this.pen.setTransform(dense, 0, 0, dense, 0, 0);
    this.map.style.setProperty('--unit', `${unit}px`);
    return true;
  }
  private laidOut() {
    if (!this.measure()) return;
    if (this.flying) this.draw();
    else this.settled();
  }

  private readonly step = (now: number) => {
    this.asked = 0;
    if (this.flying) {
      const share = Math.min(1, (now - this.flying.from) / this.flying.lasts);
      this.camera = this.flying.at(share * share * (3 - 2 * share));
      if (share >= 1) {
        this.settled();
        return;
      }
    }
    this.seen = sight(this.camera, this.frame);
    this.paint();
    if (this.flying) this.draw();
  };
  private draw() {
    if (!this.asked) this.asked = requestAnimationFrame(this.step);
  }

  private wheel(event: WheelEvent) {
    event.preventDefault();
    this.flying = null;
    const { left, top } = this.map.getBoundingClientRect();
    // lines and pages of an old wheel as pixels
    const turned = event.deltaY * (event.deltaMode === 1 ? 30 : event.deltaMode === 2 ? 600 : 1);
    this.camera = zoomed(this.camera, exp(-Math.max(-240, Math.min(240, turned)) * (event.ctrlKey ? 0.012 : 0.003)), event.clientX - left, event.clientY - top, this.frame);
    this.soon();
  }
  /** The names come back once nothing has moved for a moment. */
  private soon() {
    this.moving();
    window.clearTimeout(this.settle);
    this.settle = window.setTimeout(() => this.settled(), SETTLES);
  }

  private down(event: PointerEvent) {
    if ((event.target as HTMLElement).closest('button')) return;
    this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.map.setPointerCapture(event.pointerId);
    this.dragged = this.fingers.size > 1 ? DRAG + 1 : 0;
  }
  private move(event: PointerEvent) {
    const finger = this.fingers.get(event.pointerId);
    if (!finger) return;
    const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y];
    const [a, b] = [...this.fingers.values()];
    const apart = b ? hypot(a.x - b.x, a.y - b.y) : 0;
    this.dragged += Math.abs(dx) + Math.abs(dy);
    Object.assign(finger, { x: event.clientX, y: event.clientY });
    if (this.dragged <= DRAG) return;
    this.flying = null;
    this.camera = moved(this.camera, dx / this.fingers.size, dy / this.fingers.size, this.frame);
    if (b && apart > 0) {
      const { left, top } = this.map.getBoundingClientRect();
      this.camera = zoomed(this.camera, hypot(a.x - b.x, a.y - b.y) / apart, (a.x + b.x) / 2 - left, (a.y + b.y) / 2 - top, this.frame);
    }
    this.soon();
  }
  private up(event: PointerEvent) {
    if (!this.fingers.delete(event.pointerId) || this.dragged > DRAG || event.type !== 'pointerup') return;
    // a press on a planet that holds no place yet: down to its moons all the same
    const { left, top } = this.map.getBoundingClientRect();
    const planet = this.seen.planets.find(({ x, y, radius }) => hypot(x - event.clientX + left, y - event.clientY + top) < radius + 8);
    if (planet) this.into(planet.id);
  }
  private into(id: Planet['id']) {
    const camera = moonsOf(id);
    if (camera.span) this.fly(camera);
  }

  /** The buttons over the picture: every known place in sight, and every planet (or the sun) that holds some at this zoom. */
  private names() {
    const { seen, frame, campaign } = this;
    if (!campaign) return;
    const focused = this.buttons.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.spot : undefined;
    const known = (places: readonly HuntPlace[]) => places.filter((place) => this.known.has(place));
    const label = (spot: Spot, name: string, world: string, sign: string, next: boolean, press: () => void, places: HuntPlace[]) => {
      const button = Object.assign(element('button', `map-place${next ? ' next' : ''}`), { type: 'button' });
      button.dataset.spot = spot.id;
      button.dataset.holds = places.join(' ');
      button.style.left = `${spot.x}px`;
      button.style.top = `${spot.y}px`;
      button.style.setProperty('--rim', `${spot.radius}px`);
      const lines = element('span', 'map-label');
      lines.append(element('span', 'map-name', name), ...(world && world !== name ? [element('span', 'map-world', world)] : []), ...(sign ? [element('span', 'map-sign', sign)] : []));
      button.append(lines);
      button.addEventListener('click', press);
      return { spot, button, lines, next };
    };
    const title = (place: HuntPlace) => t(arenaById(place)!.name);
    const made = [
      ...seen.places
        .filter((spot) => this.known.has(spot.place) && inFrame(spot, frame))
        .map((spot) => {
          const one = label(spot, title(spot.place), t(MAP_PLACES[spot.place].world ?? ''), signAt(spot.place, campaign), spot.place === this.next, () => this.presses.place(spot.place), [spot.place]);
          one.button.dataset.place = spot.place;
          return one;
        }),
      ...[...seen.planets.map((spot) => ({ spot: spot as Spot, name: t(spot.planet.name), holds: known(spot.holds), into: () => this.into(spot.id) })), { spot: seen.sun as Spot, name: seen.sun.planets.length > 4 ? t('Sun and planets') : t('Inner planets'), holds: known(seen.sun.holds), into: () => this.fly({ x: 0, y: 0, span: LEVELS[seen.sun.planets.length > 4 ? 1 : 0].span }) }]
        .filter(({ spot, holds }) => holds.length && inFrame(spot, frame))
        .map(({ spot, name, holds, into }) => {
          const next = !!this.next && holds.includes(this.next);
          const alone = next ? this.next! : holds.length === 1 ? holds[0] : null;
          // the only place there is looked at as the map flies in
          const press = () => (holds.length === 1 ? this.presses.place(holds[0]) : into());
          return label(spot, alone ? title(alone) : name, alone ? name : t('{n} places', { n: holds.length }), signAt(holds, campaign), next, press, holds);
        }),
    ].sort((a, b) => Number(b.next) - Number(a.next) || b.lines.childElementCount - a.lines.childElementCount);
    this.buttons.replaceChildren(...made.map(({ button }) => button));
    const worlds = [seen.sun, ...seen.planets, ...seen.places];
    const names: Name[] = made.map(({ spot, lines }) => ({ spot, width: lines.offsetWidth, height: lines.offsetHeight }));
    // the planets without a place of his are named as well, where there is room
    const plain = seen.planets.filter((planet) => !made.some(({ spot }) => spot.id === planet.id) && inFrame(planet, frame));
    this.pen.font = this.plainFont();
    const size = 11 * frame.unit;
    names.push(...plain.map((spot) => ({ spot, width: this.pen.measureText(t(spot.planet.name)).width, height: size * 1.3, optional: true })));
    const sides = setNames(names, worlds, this.panels(), frame);
    made.forEach(({ button }, k) => button.classList.add(sides[k]!));
    this.plain = plain.flatMap((spot, k) => {
      const side = sides[made.length + k];
      return side ? [{ spot, side, text: t(spot.planet.name) }] : [];
    });
    for (const button of $('board-levels').querySelectorAll<HTMLElement>('button')) {
      const level = LEVELS.find(({ id }) => id === button.dataset.level)!;
      button.setAttribute('aria-pressed', String(Math.abs(this.camera.span / level.span - 1) < 0.02 && hypot(this.camera.x, this.camera.y) < level.span * 0.02));
    }
    this.mark();
    if (focused) this.buttons.querySelector<HTMLElement>(`[data-spot="${focused}"]`)?.focus({ preventScroll: true });
  }
  private plain: { spot: Spot; side: string; text: string }[] = [];
  private plainFont = () => `400 ${11 * this.frame.unit}px ${getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'sans-serif'}`;

  /** The pressed place's button is marked, or its planet's while it has melted into it. */
  private mark() {
    for (const button of this.buttons.querySelectorAll<HTMLElement>('button')) button.setAttribute('aria-pressed', String(!!this.pressed && button.dataset.holds!.split(' ').includes(this.pressed)));
  }

  /** The page's own panels that stand over the map: no name goes under them. */
  private panels(): Box[] {
    const { left, top } = this.map.getBoundingClientRect();
    return ['.board-head', '#board-wants', '.board-buttons', '#board-zoom'].flatMap((which) => {
      const box = $('board').querySelector(which)!.getBoundingClientRect();
      return box.width ? [{ left: box.left - left, top: box.top - top, right: box.right - left, bottom: box.bottom - top }] : [];
    });
  }

  // ---- the picture ----

  private paint() {
    const { pen, frame, camera, seen } = this;
    const { width, height } = this.map.getBoundingClientRect();
    const scale = scaleOf(camera, frame);
    pen.clearRect(0, 0, width, height);
    pen.fillStyle = '#dfe8ff';
    for (const star of STAR_FIELD) this.dot(star.x * width, star.y * height, star.size, star.alpha);
    this.glow();
    this.orbits(scale, width, height);
    pen.fillStyle = '#c9b79a';
    // a belt melts into a haze where its rocks would lie on each other, and is gone among a planet's moons
    this.belt(BELT, 3 * scale, width, height);
    pen.fillStyle = '#a9bcd6';
    this.belt(KUIPER, 45 * scale, width, height);
    this.way();
    for (const planet of seen.planets) if (this.near(planet, width, height)) this.planet(planet, planet.planet);
    for (const spot of seen.places) {
      if (MAP_PLACES[spot.place].planet || !this.near(spot, width, height)) continue;
      if (this.known.has(spot.place)) {
        this.disk(spot, this.world(spot.place));
        this.shade(spot);
      } else {
        pen.fillStyle = '#5f7398';
        pen.globalAlpha = 0.6;
        this.circle(spot.x, spot.y, 3 * frame.unit);
        pen.fill();
        pen.globalAlpha = 1;
      }
    }
    if (this.next) this.goal(spotOf(this.next, seen));
    if (!this.map.classList.contains('moving')) this.plainNames();
  }

  private near = ({ x, y, radius }: Spot, width: number, height: number) => x > -3 * radius && y > -3 * radius && x < width + 3 * radius && y < height + 3 * radius;
  private dot(x: number, y: number, size: number, alpha: number) {
    this.pen.globalAlpha = alpha;
    this.pen.fillRect(x - size / 2, y - size / 2, size, size);
    this.pen.globalAlpha = 1;
  }
  private circle(x: number, y: number, radius: number) {
    this.pen.beginPath();
    this.pen.arc(x, y, radius, 0, 2 * Math.PI);
  }

  /** The sun: its disk and the light round it. */
  private glow() {
    const { pen, seen: { sun } } = this;
    const reach = sun.radius * 6.5;
    if (hypot(sun.x - this.frame.cx, sun.y - this.frame.cy) > 4000) return;
    const light = pen.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, reach);
    for (const [at, color] of [[0, '#fff7e0'], [0.1, '#fff0c8'], [0.17, '#ffc45a'], [0.24, 'rgba(255,157,0,.42)'], [0.5, 'rgba(255,140,0,.12)'], [1, 'rgba(255,140,0,0)']] as const) light.addColorStop(at, color);
    pen.fillStyle = light;
    this.circle(sun.x, sun.y, reach);
    pen.fill();
  }

  private orbits(scale: number, width: number, height: number) {
    const { pen, camera, frame, seen } = this;
    const screen = hypot(width, height);
    pen.strokeStyle = '#4d91ff';
    pen.lineWidth = 1;
    for (const { a, points } of ORBIT_POINTS) {
      const across = (a * scale) / screen;
      // too small to tell from the sun, or so near that its bow is a straight line
      const alpha = 0.34 * Math.min(1, Math.max(0, (a * scale - 1.4 * seen.sun.radius) / 20)) * Math.min(1, Math.max(0, (30 - across) / 15));
      if (alpha <= 0) continue;
      pen.globalAlpha = alpha;
      pen.beginPath();
      points.forEach((point, k) => {
        const [x, y] = onScreen(point, camera, frame);
        if (k) pen.lineTo(x, y);
        else pen.moveTo(x, y);
      });
      pen.stroke();
    }
    // the moons' circles about their planet
    for (const { place, x, y } of seen.places) {
      const home = homeOf(place);
      const planet = home && seen.planets.find(({ id }) => id === home);
      if (!planet || place === 'rings') continue;
      const out = hypot(x - planet.x, y - planet.y);
      if (out > 3 * screen) continue;
      pen.globalAlpha = 0.34;
      this.circle(planet.x, planet.y, out);
      pen.stroke();
    }
    pen.globalAlpha = 1;
  }

  private belt(rocks: typeof BELT, out: number, width: number, height: number) {
    const { camera, frame } = this;
    const clear = Math.min(1, Math.max(0, (out - 30) / 60)) * Math.min(1, Math.max(0, (12 - out / width) / 6));
    if (clear <= 0) return;
    for (const rock of rocks) {
      const [x, y] = onScreen([rock.x, rock.y], camera, frame);
      if (x > 0 && y > 0 && x < width && y < height) this.dot(x, y, rock.size, rock.alpha * clear);
    }
  }

  /** The way flown, and the next stretch dashed. */
  private way() {
    const { pen, seen } = this;
    for (const leg of this.legs) {
      const path = bow(spotOf(leg.from, seen), spotOf(leg.to, seen));
      if (!path || hypot(path[4] - path[0], path[5] - path[1]) > 20_000) continue;
      pen.beginPath();
      pen.moveTo(path[0], path[1]);
      pen.quadraticCurveTo(path[2], path[3], path[4], path[5]);
      pen.strokeStyle = leg.next ? '#ff9d00' : '#4d91ff';
      pen.lineWidth = leg.next ? 2.4 : 1.6;
      pen.globalAlpha = leg.next ? 1 : 0.75;
      pen.setLineDash(leg.next ? [9, 7] : []);
      pen.stroke();
    }
    pen.setLineDash([]);
    pen.globalAlpha = 1;
  }

  private goal({ x, y, radius }: Spot) {
    const { pen, frame } = this;
    pen.save();
    pen.strokeStyle = '#ffc46b';
    pen.lineWidth = 2.2;
    pen.shadowColor = '#ff9d00';
    pen.shadowBlur = 14;
    this.circle(x, y, radius + 9 * frame.unit);
    pen.stroke();
    pen.stroke();
    pen.restore();
  }

  private planet(spot: Spot, planet: Planet) {
    const { ring } = planet;
    const half = (near: boolean) => {
      if (!ring) return;
      const { pen } = this;
      pen.save();
      pen.translate(spot.x, spot.y);
      pen.rotate((ring.lean * Math.PI) / 180);
      pen.scale(1, ring.flat);
      pen.beginPath();
      pen.arc(0, 0, spot.radius * (ring.reach - ring.broad / 2), near ? 0 : Math.PI, near ? Math.PI : 2 * Math.PI);
      pen.lineWidth = spot.radius * ring.broad;
      pen.strokeStyle = ring.tone;
      pen.globalAlpha = 0.62;
      pen.stroke();
      pen.restore();
    };
    // the ring's far half behind the ball, its near half before it
    half(false);
    this.disk(spot, this.surface(planet));
    this.shade(spot);
    half(true);
  }

  private disk({ x, y, radius }: Spot, picture: HTMLCanvasElement) {
    this.pen.drawImage(picture, x - radius, y - radius, 2 * radius, 2 * radius);
  }

  /** Rounds a flat disk into a ball lit from the sun, wherever that stands: the far limb goes into the dark. */
  private shade({ x, y, radius }: Spot) {
    const { pen, seen: { sun } } = this;
    const angle = atan2(sun.y - y, sun.x - x);
    const [lx, ly] = [x + cos(angle) * radius * 0.45, y + sin(angle) * radius * 0.45];
    const dark = pen.createRadialGradient(lx, ly, 0, lx, ly, radius * 1.56);
    for (const [at, alpha] of [[0.3, 0], [0.72, 0.62], [1, 0.95]] as const) dark.addColorStop(at, `rgba(3,5,12,${alpha})`);
    pen.fillStyle = dark;
    this.circle(x, y, radius + 0.6);
    pen.fill();
  }

  private plainNames() {
    const { pen, frame } = this;
    pen.font = this.plainFont();
    pen.fillStyle = '#7f94bb';
    pen.textBaseline = 'middle';
    for (const { spot, side, text } of this.plain) {
      const beside = spot.radius + 13 * frame.unit;
      const [x, y] = side === 'right' ? [spot.x + beside, spot.y] : side === 'left' ? [spot.x - beside, spot.y] : [spot.x, spot.y + (side === 'below' ? 1 : -1) * (spot.radius + 17 * frame.unit)];
      pen.textAlign = side === 'right' ? 'left' : side === 'left' ? 'right' : 'center';
      pen.fillText(text, x, y);
    }
  }

  /** A sprite, baked once: a disk cut out of what `draw` paints on it. */
  private sprite(id: string, draw: (pen: CanvasRenderingContext2D, size: number) => void): HTMLCanvasElement {
    const kept = this.sprites.get(id);
    if (kept) return kept;
    const canvas = Object.assign(document.createElement('canvas'), { width: SPRITE, height: SPRITE });
    const pen = canvas.getContext('2d')!;
    pen.arc(SPRITE / 2, SPRITE / 2, SPRITE / 2, 0, 2 * Math.PI);
    pen.clip();
    draw(pen, SPRITE);
    this.sprites.set(id, canvas);
    return canvas;
  }

  /** A planet's face: half its real map's turn across the disk (drawn again once the map has loaded), or its colors from pole to pole. */
  private surface({ id, map, tones }: Planet): HTMLCanvasElement {
    return this.sprite(id, (pen, size) => {
      if (tones) {
        const bands = pen.createLinearGradient(0, 0, 0, size);
        tones.forEach((tone, k) => bands.addColorStop(k / (tones.length - 1), tone));
        pen.fillStyle = bands;
        pen.fillRect(0, 0, size, size);
        return;
      }
      const image = new Image();
      image.onload = () => {
        if (id === 'earth') {
          // its map is Earth seen from space: the square with the Atlantic, Europe and Africa, its dark seas brighter, or it is a black spot at this size
          for (const pass of ['source-over', 'screen', 'screen'] as const) {
            pen.globalCompositeOperation = pass;
            pen.drawImage(image, 0, image.height * 0.24, image.width, image.width, 0, 0, size, size);
          }
          pen.globalCompositeOperation = 'source-over';
        } else pen.drawImage(image, 0, 0, image.width / 2, image.height, 0, 0, size, size);
        this.draw();
      };
      image.src = `${import.meta.env.BASE_URL}assets/planets/${map}`;
    });
  }

  /** A place's small world: a ball in its tone, pocked from its own seed. */
  private world(place: HuntPlace): HTMLCanvasElement {
    return this.sprite(place, (pen, size) => {
      const random = new Randomizer([...place].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) % 1_000_003);
      pen.fillStyle = MAP_PLACES[place].tone;
      pen.fillRect(0, 0, size, size);
      const radius = size / 2;
      for (let k = 0; k < 14; k++) {
        const angle = random.range(0, 2 * Math.PI);
        const out = Math.sqrt(random.nextFloat()) * radius * 0.85;
        const dark = random.nextFloat() < 0.65;
        pen.fillStyle = dark ? 'rgba(0,0,0,.24)' : 'rgba(255,255,255,.2)';
        pen.beginPath();
        pen.ellipse(radius + cos(angle) * out, radius + sin(angle) * out, radius * random.range(0.07, 0.3), radius * random.range(0.06, 0.22), 0, 0, 2 * Math.PI);
        pen.fill();
      }
    });
  }
}
