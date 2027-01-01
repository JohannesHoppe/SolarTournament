import * as THREE from 'three';
import { msg, t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { canvas, keeper, toTexture } from './textures';

/**
 * What is printed and woven for The Bottleneck (world/restaurant): its card, whose prices are the
 * joke and stand there to be read, and its carpet.
 */

/** The dishes and their prices (☉), dearest first, as both guests read them: from the bottom. */
const DISHES: readonly (readonly [string, number])[] = [
  [msg('Venusian sunrise, for two'), 4800],
  [msg('Real egg'), 2900],
  [msg('Tomato, one'), 1750],
  [msg('Bread'), 640],
  [msg('Three bites'), 395],
];
const WINES: readonly (readonly [string, number])[] = [
  ['Château Terminator 2561', 9600],
  [msg('House red'), 210],
  [msg('The other red'), 180],
];

const once = keeper();

/** The card: cream board with a gold line round it, the dishes left, their prices right. */
export const menuTexture = () =>
  once('menu', () => {
    const [w, h] = [640, 900];
    const [element, g] = canvas(w, h);
    g.fillStyle = '#efe4c8';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#a07a2c';
    g.lineWidth = 6;
    g.strokeRect(26, 26, w - 52, h - 52);
    g.lineWidth = 2;
    g.strokeRect(40, 40, w - 80, h - 80);
    g.fillStyle = '#4a1019';
    g.textAlign = 'center';
    g.font = 'italic 54px Georgia, serif';
    g.fillText('The Bottleneck', w / 2, 122);
    let y = 206;
    const rows = (list: typeof DISHES) => {
      for (const [name, price] of list) {
        g.font = '31px Georgia, serif';
        g.fillStyle = '#2c2018';
        g.textAlign = 'left';
        // a long dish set narrower, clear of its price
        g.fillText(t(name), 70, y, w - 262);
        g.textAlign = 'right';
        g.fillText(`${price} ☉`, w - 70, y);
        y += 62;
      }
    };
    rows(DISHES);
    g.textAlign = 'center';
    g.fillStyle = '#a07a2c';
    g.fillText('· · ·', w / 2, y);
    y += 62;
    rows(WINES);
    g.font = 'italic 24px Georgia, serif';
    g.fillStyle = '#6a5a44';
    g.textAlign = 'center';
    g.fillText(t('Air is not included.'), w / 2, h - 66);
    return toTexture(element);
  });

/** The carpet: deep wine wool with small gold stars in rows, its pile lying this way and that. */
export const runnerTexture = () =>
  once('runner', () => {
    const size = 512;
    const [element, g] = canvas(size);
    const r = new Randomizer(7311);
    g.fillStyle = '#3a0d15';
    g.fillRect(0, 0, size, size);
    for (let k = 0; k < 26000; k++) {
      g.fillStyle = r.nextFloat() < 0.5 ? `rgba(94, 26, 36, ${r.range(0.1, 0.4)})` : `rgba(14, 2, 5, ${r.range(0.1, 0.4)})`;
      g.fillRect(r.range(0, size), r.range(0, size), 2, r.range(1, 4));
    }
    g.fillStyle = 'rgba(176, 132, 58, 0.62)';
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const [x, y] = [i * 128 + (j % 2 ? 64 : 0) + 32, j * 128 + 64];
        g.beginPath();
        for (const [dx, dy] of [[0, -15], [4, -4], [15, 0], [4, 4], [0, 15], [-4, 4], [-15, 0], [-4, -4]] as const) g.lineTo(x + dx, y + dy);
        g.fill();
      }
    const texture = toTexture(element);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  });
