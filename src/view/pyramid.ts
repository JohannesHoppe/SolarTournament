import { empty, GLOW_JOBS, openWants, type Want, WANT_NAMES } from '../campaign/wants';
import type { Campaign } from '../campaign/campaign';
import { msg, t } from '../i18n/i18n';

/**
 * The Host's needs as a pyramid (see campaign/wants), drawn as an SVG picture: food and drink at the
 * bottom, thrill and company over it, tenderness, and the good feeling at the top. Each is a glass
 * filled from below in the HUD's azure; an empty one is orange, since there is something to do about
 * it, and one whose place the story has not reached is left out. The tip glows warm for the jobs a
 * good deed lasts, and is never asked for.
 */

/** The picture's size, and the triangle all of it is cut from. */
export const PYRAMID = { width: 400, height: 338 } as const;
const TOP = 6;
const FOOT = 330;
const MIDDLE = PYRAMID.width / 2;
const HALF_FOOT = 196;
const halfAt = (y: number) => ((y - TOP) / (FOOT - TOP)) * HALF_FOOT;
/** Between two needs side by side. */
const SEAM = 3;

type Point = readonly [number, number];
export interface Cell {
  want: Want;
  corners: readonly Point[];
  top: number;
  foot: number;
  /** Where its name stands. */
  at: Point;
}
const cell = (want: Want, top: number, foot: number, side: -1 | 0 | 1): Cell => {
  const [a, b] = [halfAt(top), halfAt(foot)];
  const left = side === 1 ? [MIDDLE + SEAM, MIDDLE + SEAM] : [MIDDLE - a, MIDDLE - b];
  const right = side === -1 ? [MIDDLE - SEAM, MIDDLE - SEAM] : [MIDDLE + a, MIDDLE + b];
  return { want, top, foot, corners: [[left[0], top], [right[0], top], [right[1], foot], [left[1], foot]], at: [(left[0] + left[1] + right[0] + right[1]) / 4, (top + foot) / 2] };
};
/** The needs' places in the pyramid, from its foot up. */
export const CELLS: readonly Cell[] = [cell('food', 254, FOOT, 0), cell('thrill', 178, 248, -1), cell('company', 178, 248, 1), cell('tenderness', 102, 172, 0)];
const TIP: readonly Point[] = [[MIDDLE, TOP], [MIDDLE + halfAt(96), 96], [MIDDLE - halfAt(96), 96]];

const drawn = (corners: readonly Point[]) => corners.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

/** The picture as the campaign stands. */
export function pyramid(campaign: Pick<Campaign, 'done' | 'wants'>): string {
  const { wants } = campaign;
  const open = openWants(campaign);
  const cells = CELLS.filter(({ want }) => open.includes(want)).map(({ want, corners, top, foot, at: [x, y] }) => {
    const none = empty(wants, want);
    const level = foot - (foot - top) * wants.level[want];
    const fill = none ? '' : `<clipPath id="want-${want}"><polygon points="${drawn(corners)}"/></clipPath><g clip-path="url(#want-${want})"><rect class="want-fill" x="0" width="${PYRAMID.width}" y="${level.toFixed(1)}" height="${(foot - level).toFixed(1)}"/><rect class="want-line" x="0" width="${PYRAMID.width}" y="${level.toFixed(1)}" height="1.5"/></g>`;
    const said = none ? `<text class="want-none" x="${x.toFixed(1)}" y="${y + 19}">${t(EMPTY)}</text>` : '';
    return `<g class="want${none ? ' empty' : ''}"><polygon class="want-glass" points="${drawn(corners)}"/>${fill}<polygon class="want-rim" points="${drawn(corners)}"/><text x="${x.toFixed(1)}" y="${none ? y : y + 7}">${t(WANT_NAMES[want])}</text>${said}</g>`;
  });
  const glows = wants.glow > 0;
  const tip = `<g class="want-tip${glows ? ' glows' : ''}"${glows ? ` style="--glow:${(0.4 + (0.6 * wants.glow) / GLOW_JOBS).toFixed(2)}"` : ''}><polygon points="${drawn(TIP)}"/><text x="${MIDDLE + 92}" y="52">${t(GOOD_FEELING)}</text></g>`;
  return `<svg viewBox="0 0 ${PYRAMID.width} ${PYRAMID.height}" role="img" aria-label="${described(campaign)}">${tip}${cells.join('')}</svg>`;
}

const EMPTY = msg('Empty');
const GOOD_FEELING = msg('A good feeling');

/** The same in words, for a screen reader: each need, and whether it is met. */
export function described(campaign: Pick<Campaign, 'done' | 'wants'>): string {
  const { wants } = campaign;
  const said = openWants(campaign).map((want) => `${t(WANT_NAMES[want])}: ${empty(wants, want) ? t(EMPTY) : `${Math.round(wants.level[want] * 100)} %`}`);
  return [...said, ...(wants.glow > 0 ? [t(GOOD_FEELING)] : [])].join(', ');
}
