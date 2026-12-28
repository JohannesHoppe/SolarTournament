import type * as THREE from 'three';
import { cos, sin } from '../detmath';
import { RIBEYE, ribbon } from './ribeye';

/**
 * The icons of the sponsors' logos (view/logos), each drawn in code as flat shapes in a box
 * ICON_BOX wide and high, y down: a crown cap with the C of Colateral Cola, a burger in the ring of
 * Saturn, a clone growing layer by layer, and so on.
 */
export type Brand = 'cola' | 'zero' | 'burger' | 'bodypress' | 'oxygen' | 'bonds' | 'napcaster' | 'steaks' | 'care' | 'network' | 'lanes' | 'radio';

/**
 * What a shape of a logo is colored as: its `ink`, its `accent`, or the `plate` it stands on
 * showing through; the ribeye's `meat` and `fat` apart, which stay warm and white in neon.
 */
export type Tone = 'ink' | 'accent' | 'plate' | 'meat' | 'fat';

/** A shape of a logo: an SVG path, filled, or stroked `width` wide (`round` with round ends); drawn only inside `clip`, a path by the even-odd rule. */
export interface Shape {
  d: string;
  fill?: Tone;
  stroke?: Tone;
  width?: number;
  round?: boolean;
  opacity?: number;
  clip?: string;
}

export const ICON_BOX = 120;

type Point = readonly [number, number];
const n = (value: number) => String(Number(value.toFixed(2)));
const polygon = (points: readonly Point[]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
/** `point` turned by `degrees` (clockwise on screen) about `from`, which lands on `center`. */
function turned([x, y]: Point, degrees: number, [cx, cy]: Point, from: Point = [cx, cy]): Point {
  const a = (degrees * Math.PI) / 180;
  const [dx, dy] = [x - from[0], y - from[1]];
  return [cx + dx * cos(a) - dy * sin(a), cy + dx * sin(a) + dy * cos(a)];
}

/** A rectangle, its corners rounded by `r`, every point put in its place by `place`. */
function rect(x: number, y: number, w: number, h: number, r = 0, place: (point: Point) => Point = (point) => point): string {
  const corners: [Point, Point][] = [[[x, y + r], [x + r, y]], [[x + w - r, y], [x + w, y + r]], [[x + w, y + h - r], [x + w - r, y + h]], [[x + r, y + h], [x, y + h - r]]];
  if (!r) return polygon(corners.map(([corner]) => place(corner)));
  const at = (point: Point) => place(point).map(n).join(' ');
  return `${corners.map(([from, to], i) => `${i ? 'L' : 'M'}${at(from)}A${r} ${r} 0 0 1 ${at(to)}`).join('')}Z`;
}

/** An ellipse, its axes turned by `degrees`: two arcs from one end of its long axis to the other and back. */
function ellipse(cx: number, cy: number, rx: number, ry = rx, degrees = 0): string {
  const [[x0, y0], [x1, y1]] = [turned([cx - rx, cy], degrees, [cx, cy]), turned([cx + rx, cy], degrees, [cx, cy])];
  const arc = `A${rx} ${ry} ${degrees} 1 0 `;
  return `M${n(x0)} ${n(y0)}${arc}${n(x1)} ${n(y1)}${arc}${n(x0)} ${n(y0)}Z`;
}

/** A five-pointed star, a point up. */
const star = (x: number, y: number, size: number) =>
  polygon(Array.from({ length: 10 }, (_, i) => turned([x, y - (i % 2 ? size * 0.42 : size)], i * 36, [x, y])));

/** A crown cap from above: a disc with a rim of 21 teeth, a thin ring in it. */
function crown(): Shape[] {
  const rim = Array.from({ length: 180 }, (_, i): Point => {
    const a = (i * Math.PI) / 90;
    const r = 53 + 3.6 * cos(a * 21);
    return [60 + r * cos(a), 60 + r * sin(a)];
  });
  return [{ d: polygon(rim), fill: 'ink' }, { d: ellipse(60, 60, 43), stroke: 'plate', width: 2.5 }];
}

/** The burger's ring, leaning. */
const [LEAN, RING_AT]: [number, Point] = [-14, [60, 64]];
/** A clone's outline, head to hips. */
const BODY = 'M60 8C76 8 82 20 81 34C80 47 73 54 71 57V66C73 73 104 74 108 94V108H12V94C16 74 47 73 49 66V57C47 54 40 47 39 34C38 20 44 8 60 8Z';
/** The layers it is printed in, thicker towards the hips: where each begins and how high it is. */
const LAYERS = [[8, 1.6], [13.5, 2.4], [19.5, 3.2], [26, 4], [33.5, 5], [41.5, 6], [50.5, 7], [60.5, 8], [71.5, 9], [83.5, 10], [96.5, 12]];
/** The canvas of the icons and a margin around it, to cut a shape out of it all. */
const EVERYWHERE = rect(-20, -20, 160, 160);

/** The ribeye's points in the icon's box. */
const onPlate = (points: readonly THREE.Vector2[]) => polygon(points.map(({ x, y }): Point => [58 + x * 128, 55 - y * 128]));
/** A strip of fat's width, `most` at its middle, thinning out towards round ends. */
const strip = (most: number) => (t: number) => most * Math.sqrt(sin(Math.PI * (0.04 + 0.92 * t)));

export const ICONS: Record<Brand, readonly Shape[]> = {
  // Colateral Cola: a crown cap, a C on it with a star in its mouth
  cola: [...crown(), { d: 'M80 43A26 26 0 1 0 80 77', stroke: 'plate', width: 13 }, { d: star(66, 60, 11), fill: 'plate' }],
  // Colateral Cola Zero: the cap with a struck zero
  zero: [...crown(), { d: ellipse(60, 60, 17, 25), stroke: 'plate', width: 10 }, { d: 'M42 84L78 36', stroke: 'plate', width: 6 }],
  // Andromeda Burger: bun, patty and bun with the ring of Saturn around them, passing behind and before
  burger: [
    { d: ellipse(...turned([60, 66], LEAN, RING_AT), 60, 15, LEAN), stroke: 'accent', width: 6 },
    { d: 'M23 56A37 38 0 0 1 97 56Z', fill: 'ink' },
    { d: rect(21, 60, 78, 13, 6.5), fill: 'accent' },
    { d: 'M24 77H96Q95 102 60 102Q25 102 24 77Z', fill: 'ink' },
    { d: ellipse(46, 36, 4, 2.4, -30) + ellipse(62, 29, 4, 2.4) + ellipse(76, 40, 4, 2.4, 35), fill: 'plate' },
    ...(['plate', 'accent'] as const).map((stroke): Shape => {
      const [from, to] = ([[0, 66], [120, 66]] as const).map((end) => turned(end, LEAN, RING_AT));
      return { d: `M${n(from[0])} ${n(from[1])}A60 15 ${LEAN} 0 0 ${n(to[0])} ${n(to[1])}`, stroke, width: stroke === 'plate' ? 13 : 6 };
    }),
  ],
  // BodyPress: a clone half out of the printer, layer by layer, over the bed
  bodypress: [
    { d: LAYERS.map(([y, height]) => rect(0, y, 120, height)).join(''), fill: 'ink', clip: BODY },
    { d: 'M8 115H112', stroke: 'ink', width: 5, round: true },
  ],
  // Oxygen: a bubble open at its shoulder, where a small one slips out, two more in it
  oxygen: [
    { d: ellipse(52, 68, 39), stroke: 'ink', width: 14, clip: EVERYWHERE + ellipse(92, 28, 28) },
    { d: ellipse(92, 29, 14), stroke: 'accent', width: 9 },
    { d: ellipse(44, 76, 8) + ellipse(60, 60, 4.5), fill: 'ink' },
  ],
  // Solar Wall Bonds: a sun rising behind a wall, in the double ring of a seal
  bonds: [
    { d: ellipse(60, 60, 57), stroke: 'ink', width: 3 },
    { d: ellipse(60, 60, 51), stroke: 'ink', width: 1.5 },
    {
      d: [
        'M38 62A22 22 0 0 1 82 62Z',
        ...Array.from({ length: 9 }, (_, i) => polygon([[60, 33], [62.6, 12], [57.4, 12]].map(([x, y]) => turned([x, y], i * 20 - 80, [60, 62])))),
        ...Array.from({ length: 32 }, (_, i) => [i >> 3, i & 7]).map(([row, k]) => rect(k * 19 - 12 - (row % 2) * 9.5, 66 + row * 11.5, 16.5, 9)),
      ].join(''),
      fill: 'ink',
      clip: ellipse(60, 60, 49),
    },
  ],
  // NapCaster: a crescent moon with a closed eye's lashes
  napcaster: [
    { d: 'M68 12A48 48 0 1 0 108 84A41 41 0 1 1 68 12Z', fill: 'ink' },
    { d: 'M66 46Q84 63 104 44M71 54L66 62M85 57.5V67M98 53L104 61', stroke: 'accent', width: 5.5, round: true },
  ],
  // Orange Steaks: the ribeye of the ad (view/ribeye), its thickness a shade darker below it
  steaks: [
    { d: onPlate(RIBEYE.outline.map((p) => p.clone().setY(p.y - 14 / 128))), fill: 'meat', opacity: 0.5 },
    { d: onPlate(RIBEYE.outline), fill: 'meat', stroke: 'plate', width: 2.5 },
    {
      d: [ribbon(RIBEYE.seam, strip(0.085)), ribbon(RIBEYE.edge, strip(0.085), -0.035), ...RIBEYE.veins.filter(({ icon }) => icon).map(({ line, icon }) => ribbon(line, strip(icon)))].map(onPlate).join(''),
      fill: 'fat',
    },
  ],
  // CarrierCare: a carrier with a first aid cross for its island, a fighter on its bow
  care: [
    { d: 'M-6 74L22 80H124L116 104H30Q8 96 -6 74Z', fill: 'ink' },
    { d: 'M30 90H112', stroke: 'plate', width: 3.5 },
    { d: 'M68 18H86V36H104V54H86V74H68V54H50V36H68Z', fill: 'accent' },
    { d: 'M12 70L42 64L34 74Z', fill: 'ink' },
  ],
  // Orbital Freedom Network: a world with a star cut out, a satellite in the gap of its orbit
  network: [
    { d: ellipse(60, 60, 37), fill: 'ink', clip: EVERYWHERE + star(60, 61, 25) },
    { d: 'M86 13A54 54 0 1 0 113 66', stroke: 'ink', width: 5, round: true },
    { d: [[-6, -6, 12, 12, 2], [-23, -5, 14, 10], [9, -5, 14, 10]].map(([x, y, w, h, r]) => rect(x, y, w, h, r, (point) => turned(point, 60, [107, 34], [0, 0]))).join(''), fill: 'accent' },
  ],
  // Lanes Watch: an eye with a crosshair for its iris
  lanes: [
    { d: 'M2 60Q60 -6 118 60Q60 126 2 60Z', fill: 'ink' },
    { d: `${ellipse(60, 60, 27)}M60 24V46M60 74V96M24 60H46M74 60H96`, stroke: 'plate', width: 6 },
    { d: ellipse(60, 60, 5), fill: 'plate' },
  ],
  // Radio 2584: a mast sending rings of waves
  radio: [
    { d: [18, 29, 40, 51].map((r) => `M${n(60 - r * 0.9)} ${n(52 + r * 0.436)}A${r} ${r} 0 1 1 ${n(60 + r * 0.9)} ${n(52 + r * 0.436)}`).join(''), stroke: 'ink', width: 4.5 },
    { d: `${ellipse(60, 52, 8)}M57 64H63L76 114H67L60 84L53 114H44Z`, fill: 'accent' },
  ],
};
