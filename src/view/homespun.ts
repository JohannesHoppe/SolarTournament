import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { Randomizer } from '../random';
import { canvas, keeper, toTexture } from './textures';

/**
 * What an old woman made with her own hands or kept because somebody dear made it (see
 * world/hearth), drawn on canvases from fixed seeds: a quilt of patches, a rug woven of rags, a
 * checked tablecloth washed thin, a child's drawing of a ship, the display of her son's answering machine. Look only; where nothing can be
 * drawn (the unit tests in Node), an empty texture.
 */

const once = keeper();
const tiling = (element: HTMLCanvasElement) => {
  const texture = toTexture(element);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

/** The cloth there was over the years: work shirts, a blanket, a dress, a Navy coat somebody left. */
const RAGS = ['#6e3226', '#3f4a52', '#8a7648', '#54503f', '#7d6a58', '#4a5a4c', '#8f8672', '#5c3a44', '#33393f'] as const;

/** Threads over the whole of a cloth, across and along, so no patch of it is plain. */
function weave(g: CanvasRenderingContext2D, r: Randomizer, size: number, count: number) {
  for (let k = 0; k < count; k++) {
    g.fillStyle = r.nextFloat() < 0.55 ? 'rgba(18, 14, 10, 0.13)' : 'rgba(230, 218, 196, 0.08)';
    if (k % 2) g.fillRect(r.range(0, size), r.range(0, size), 1, r.range(3, 12));
    else g.fillRect(r.range(0, size), r.range(0, size), r.range(3, 12), 1);
  }
}

/** A quilt of patches, a tile of 6 by 6: each a rag of its own, some striped or dotted, sewn together by hand in pale thread, faded where the hands and the light were. */
export function quiltTexture(): THREE.Texture {
  return once('quilt', () => {
    const [size, n] = [768, 6];
    const [element, g] = canvas(size);
    const r = new Randomizer(8301);
    const cell = size / n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const [x, y] = [i * cell, j * cell];
        g.fillStyle = RAGS[Math.floor(r.range(0, RAGS.length))];
        g.fillRect(x, y, cell, cell);
        const kind = r.nextFloat();
        g.fillStyle = 'rgba(214, 200, 170, 0.28)';
        if (kind < 0.25) for (let s = 6; s < cell; s += 14) g.fillRect(x + s, y, 4, cell);
        else if (kind < 0.4) for (let s = 6; s < cell; s += 18) g.fillRect(x, y + s, cell, 3);
        else if (kind < 0.55) for (let s = 0; s < 49; s++) g.fillRect(x + 8 + (s % 7) * 18, y + 8 + Math.floor(s / 7) * 18, 5, 5);
        const fade = g.createRadialGradient(x + cell / 2, y + cell / 2, 4, x + cell / 2, y + cell / 2, cell * 0.72);
        fade.addColorStop(0, `rgba(200, 188, 160, ${r.range(0.04, 0.2)})`);
        fade.addColorStop(1, 'rgba(12, 9, 6, 0.42)');
        g.fillStyle = fade;
        g.fillRect(x, y, cell, cell);
      }
    }
    weave(g, r, size, 26000);
    // the seams' stitches, never quite even
    g.strokeStyle = 'rgba(214, 202, 176, 0.6)';
    g.lineWidth = 2;
    for (let k = 0; k < n; k++) {
      for (let s = 0; s < size; s += 11) {
        const [a, b, c] = [k * cell + 6 + r.range(-1, 1), s, s + r.range(4, 7)];
        g.beginPath();
        g.moveTo(a, b);
        g.lineTo(a, c);
        g.moveTo(b, a);
        g.lineTo(c, a);
        g.stroke();
      }
    }
    return tiling(element);
  });
}

/** An oval rug plaited of rags, round and round from its middle, trodden grey along the way to the stove: its picture fills the whole of it. */
export function rugTexture(): THREE.Texture {
  return once('rug', () => {
    const size = 768;
    const [element, g] = canvas(size);
    const r = new Randomizer(8302);
    g.clearRect(0, 0, size, size);
    const rings = 17;
    for (let k = rings; k > 0; k--) {
      const out = (k / rings) * (size / 2 - 3);
      g.fillStyle = RAGS[(k * 4 + (k % 3)) % RAGS.length];
      g.beginPath();
      g.arc(size / 2, size / 2, out, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(10, 8, 6, 0.55)';
      g.stroke();
      // the plait's strands, slanting to and fro
      const strands = Math.round(out * 0.34);
      for (let s = 0; s < strands; s++) {
        g.save();
        g.translate(size / 2, size / 2);
        g.rotate((s / strands) * Math.PI * 2);
        g.strokeStyle = s % 2 ? 'rgba(236, 222, 196, 0.16)' : 'rgba(10, 8, 6, 0.32)';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(out - 3, -5);
        g.lineTo(out - size / 2 / rings + 3, 7);
        g.stroke();
        g.restore();
      }
    }
    g.globalCompositeOperation = 'source-atop';
    weave(g, r, size, 16000);
    for (let k = 0; k < 14; k++) {
      const [x, y, out] = [r.range(0.2, 0.8) * size, r.range(0.35, 0.65) * size, r.range(40, 130)];
      const worn = g.createRadialGradient(x, y, 0, x, y, out);
      worn.addColorStop(0, 'rgba(96, 88, 76, 0.34)');
      worn.addColorStop(1, 'rgba(96, 88, 76, 0)');
      g.fillStyle = worn;
      g.fillRect(0, 0, size, size);
    }
    return toTexture(element);
  });
}

/** The tablecloth's stuff: the shell of an old pressure suit, undone and turned, its seams and what was printed on it still there. */
export function suitClothTexture(): THREE.Texture {
  return once('suitcloth', () => {
    const [element, g] = canvas(512);
    g.fillStyle = '#8c8370';
    g.fillRect(0, 0, 512, 512);
    const r = new Randomizer(8303);
    // a ripstop weave, seen only up close
    g.strokeStyle = 'rgba(60, 52, 40, 0.16)';
    g.lineWidth = 1;
    for (let k = -512; k < 512; k += 9) {
      g.beginPath();
      g.moveTo(k, 0);
      g.lineTo(k + 512, 512);
      g.stroke();
    }
    // one panel in the suit's orange, washed out, sewn on with a double seam
    g.fillStyle = 'rgba(168, 92, 40, 0.62)';
    g.fillRect(330, 0, 182, 512);
    g.setLineDash([7, 5]);
    g.lineWidth = 2;
    for (const [x, tone] of [[322, '#d8ccb0'], [338, '#4a3d2c'], [120, '#5a4f3e']] as const) {
      g.strokeStyle = tone;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 512);
      g.stroke();
    }
    g.setLineDash([]);
    g.fillStyle = 'rgba(48, 42, 34, 0.5)';
    g.font = '700 34px Michroma, sans-serif';
    g.fillText('LEG L', 150, 300);
    for (let k = 0; k < 16; k++) {
      g.fillStyle = `rgba(50, 36, 22, ${(0.05 + 0.08 * r.nextFloat()).toFixed(3)})`;
      g.beginPath();
      g.arc(r.range(0, 512), r.range(0, 512), r.range(10, 46), 0, Math.PI * 2);
      g.fill();
    }
    const map = toTexture(element);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.setScalar(0.4);
    return map;
  });
}

/** Dark bread: its crust baked unevenly, split along the top and floured (u round the loaf, v along it), or its crumb with its holes. */
export function breadTexture(crust: boolean): THREE.Texture {
  return once(`bread-${crust}`, () => {
    const size = 256;
    const [element, g] = canvas(size, size);
    const r = new Randomizer(crust ? 7710 : 7711);
    const blotch = (count: number, from: number, to: number, colors: readonly string[], alpha: number) => {
      for (let k = 0; k < count; k++) {
        g.globalAlpha = alpha * r.range(0.4, 1);
        g.fillStyle = colors[k % colors.length];
        g.beginPath();
        g.ellipse(r.range(0, size), r.range(0, size), r.range(from, to), r.range(from, to) * 0.7, r.range(0, 3), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    };
    g.fillStyle = crust ? '#56341a' : '#8a6a44';
    g.fillRect(0, 0, size, size);
    if (crust) {
      blotch(160, 8, 34, ['#3a2210', '#6e4622', '#4a2c14'], 0.28);
      // the top's splits, the paler crumb showing in them, over where the loaf's top runs (u = 1/4)
      for (let k = 0; k < 4; k++) {
        const y = 34 + k * 62;
        g.lineCap = 'round';
        for (const [color, width] of [['#2c190b', 15], ['#a07a48', 9]] as const) {
          g.strokeStyle = color;
          g.lineWidth = width;
          g.beginPath();
          g.moveTo(34, y - 12);
          g.quadraticCurveTo(64, y + 8, 98, y + 14);
          g.stroke();
        }
      }
      blotch(900, 0.6, 2.2, ['#b09a74', '#c4b28e', '#2a180a'], 0.35);
    } else {
      blotch(260, 3, 12, ['#76583a', '#9a7a52'], 0.3);
      blotch(420, 0.8, 4, ['#4e3820', '#5c4428'], 0.75);
    }
    return toTexture(element);
  });
}

/** How many clones sat in the print point's chair before the one there now (see world/printpoint), each with one mark on the wall. */
export const MORNINGS = 1107;

/** The marks beside the print point's chair, on bare transparency: one short scratch a day, four side by side and the fifth across them, every one made by another hand that was the same hand. */
export function marksTexture(): THREE.Texture {
  return once('marks', () => {
    const [w, h] = [1536, 1024];
    const [element, g] = canvas(w, h);
    const r = new Randomizer(1108);
    const columns = 40;
    g.lineCap = 'round';
    for (let k = 0; k < MORNINGS; k++) {
      const [column, row] = [k % columns, Math.floor(k / columns)];
      // counted off in fives: four drawn close together, the fifth struck across them
      const [five, one] = [Math.floor(column / 5), column % 5];
      const across = one === 4;
      const x = 30 + five * 182 + (across ? 0 : 18 + one * 27) + r.range(-3, 3);
      const y = 20 + row * 35.4 + (across ? 19 : 0) + r.range(-3, 3);
      const [lean, long] = across ? [r.range(112, 126), r.range(-17, -11)] : [r.range(-3.5, 3.5), r.range(18, 25)];
      // a dark groove, its lit lip beside it
      for (const [dx, color, width] of [[1.6, 'rgba(236, 240, 244, 0.5)', 1.6], [0, 'rgba(26, 28, 32, 0.85)', r.range(2, 3.2)]] as const) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(x + dx, y);
        g.quadraticCurveTo(x + dx + r.range(-1.2, 1.2), y + long / 2, x + dx + lean, y + long);
        g.stroke();
      }
    }
    return toTexture(element);
  });
}

/** What the print point's window looks out on: Uranus, pale and very large, its thin dark rings nearly upright, and the small ship on its clamp that has never been flown. */
export function berthTexture(): THREE.Texture {
  return once('berth', () => {
    const size = 768;
    const [element, g] = canvas(size);
    const r = new Randomizer(1109);
    g.fillStyle = '#020306';
    g.fillRect(0, 0, size, size);
    for (let k = 0; k < 240; k++) {
      g.fillStyle = `rgba(220, 228, 244, ${r.range(0.15, 0.85)})`;
      const dot = r.range(0.7, 2);
      g.fillRect(r.range(0, size), r.range(0, size), dot, dot);
    }
    const [cx, cy, radius] = [size * 0.62, size * 0.4, size * 0.3];
    const ball = g.createRadialGradient(cx - radius * 0.55, cy - radius * 0.3, radius * 0.1, cx - radius * 0.3, cy - radius * 0.15, radius * 1.45);
    ball.addColorStop(0, '#a9ccd0');
    ball.addColorStop(0.5, '#6f9ea8');
    ball.addColorStop(0.85, '#1d3038');
    ball.addColorStop(1, '#05080a');
    g.fillStyle = ball;
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(120, 140, 146, 0.35)';
    for (const [out, width] of [[1.62, 1], [1.7, 1], [1.96, 2.4]]) {
      g.lineWidth = width;
      g.beginPath();
      g.ellipse(cx, cy, radius * out, radius * out * 0.16, 1.42, 0, Math.PI * 2);
      g.stroke();
    }
    // the ship: hull, canopy and fin in the planet's pale light from above, plated, her canopy dark, her lamps on, held in her clamp from below
    const outline = (points: readonly (readonly [number, number])[]) => {
      g.beginPath();
      for (const [x, y] of points) g.lineTo(x * size, y * size);
      g.closePath();
    };
    const lit = g.createLinearGradient(0, size * 0.58, 0, size * 0.84);
    lit.addColorStop(0, '#8b979a');
    lit.addColorStop(0.5, '#4d575b');
    lit.addColorStop(1, '#0d1013');
    g.fillStyle = '#14181b';
    g.fillRect(size * 0.44, size * 0.82, size * 0.05, size * 0.18);
    g.fillRect(size * 0.36, size * 0.82, size * 0.21, size * 0.025);
    g.fillStyle = lit;
    outline([[0.05, 0.775], [0.16, 0.735], [0.3, 0.71], [0.6, 0.7], [0.7, 0.695], [0.78, 0.56], [0.835, 0.56], [0.83, 0.705], [0.88, 0.715], [0.88, 0.8], [0.6, 0.835], [0.3, 0.82], [0.14, 0.798]]);
    g.fill();
    // the plates' seams, a strake along her flank, the canopy and its glint
    g.save();
    g.clip();
    g.strokeStyle = 'rgba(8, 10, 12, 0.55)';
    g.lineWidth = 2;
    for (let x = 0.12; x < 0.86; x += r.range(0.045, 0.08)) {
      g.beginPath();
      g.moveTo(x * size, size * 0.56);
      g.lineTo((x - 0.015) * size, size * 0.85);
      g.stroke();
    }
    g.fillStyle = 'rgba(196, 120, 52, 0.55)';
    g.fillRect(0, size * 0.765, size, size * 0.012);
    g.restore();
    // the drive's bell behind her fin, dark inside
    g.fillStyle = '#23282b';
    outline([[0.88, 0.725], [0.94, 0.71], [0.94, 0.81], [0.88, 0.79]]);
    g.fill();
    // the canopy: glass that takes the planet's light along its top, two frames across it, the seat's back behind it
    const glass = g.createLinearGradient(0, size * 0.63, 0, size * 0.715);
    glass.addColorStop(0, '#7fa3aa');
    glass.addColorStop(0.35, '#33484f');
    glass.addColorStop(1, '#0c1418');
    g.fillStyle = glass;
    g.beginPath();
    g.moveTo(size * 0.27, size * 0.716);
    g.bezierCurveTo(size * 0.33, size * 0.63, size * 0.45, size * 0.61, size * 0.56, size * 0.703);
    g.closePath();
    g.fill();
    g.fillStyle = '#0a0f12';
    g.fillRect(size * 0.44, size * 0.672, size * 0.028, size * 0.036);
    g.strokeStyle = '#59656a';
    g.lineWidth = 5;
    g.stroke();
    for (const [x, top] of [[0.35, 0.661], [0.48, 0.651]] as const) {
      g.beginPath();
      g.moveTo(size * (x - 0.01), size * 0.712);
      g.lineTo(size * x, size * top);
      g.stroke();
    }
    for (const [x, y, color] of [[0.808, 0.558, '255, 70, 50'], [0.06, 0.774, '240, 240, 225']] as const) {
      const lamp = g.createRadialGradient(x * size, y * size, 0, x * size, y * size, 14);
      lamp.addColorStop(0, `rgba(${color}, 1)`);
      lamp.addColorStop(0.25, `rgba(${color}, 0.6)`);
      lamp.addColorStop(1, `rgba(${color}, 0)`);
      g.fillStyle = lamp;
      g.fillRect(x * size - 14, y * size - 14, 28, 28);
    }
    return toTexture(element);
  });
}

/** What the guests wore, one after the other, in the photograph's faded colors. */
const GUESTS = ['#b8a988', '#7c2f2a', '#3d6474', '#c08a3a', '#4c6a48', '#8f8f88', '#6a4470'] as const;

/**
 * The photograph of the guest of one year (see world/party), taken with the timer and faded since:
 * the same table under the same lamp, an old man in a red paper hat, darker in the hair the
 * further back it is, and beside him each time somebody else.
 */
export function guestPhotoTexture(year: number): THREE.Texture {
  return once(`guest-${year}`, () => {
    const [w, h] = [192, 144];
    const [element, g] = canvas(w, h);
    const r = new Randomizer(6120 + year * 17);
    const glow = g.createRadialGradient(w / 2, 30, 6, w / 2, 60, 130);
    glow.addColorStop(0, '#a88a5c');
    glow.addColorStop(0.5, '#5a4a34');
    glow.addColorStop(1, '#1e1a14');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    const person = (x: number, tall: number, coat: string, skin: string, hair: string, hat: string, beard = false) => {
      const head = h - 22 - tall;
      g.fillStyle = coat;
      g.beginPath();
      g.ellipse(x, h - 8, 27, tall - 12, 0, Math.PI, Math.PI * 2);
      g.fill();
      g.fillStyle = skin;
      g.fillRect(x - 5, head + 10, 10, 12);
      g.beginPath();
      g.ellipse(x, head, 11, 14, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = hair;
      g.beginPath();
      g.ellipse(x, head - 4, 12, 12, 0, Math.PI, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(30, 18, 12, 0.55)';
      for (const dx of [-4, 4]) g.fillRect(x + dx - 1.5, head - 1, 3, 2);
      if (beard) {
        g.fillStyle = hair;
        g.beginPath();
        g.ellipse(x, head + 6, 10.5, 12, 0, 0, Math.PI);
        g.fill();
      } else g.fillRect(x - 4, head + 7, 8, 1.5);
      g.fillStyle = hat;
      g.beginPath();
      g.moveTo(x - 13, head - 8);
      for (let k = 0; k <= 10; k++) g.lineTo(x - 13 + k * 2.6, head - (k % 2 ? 21 : 14));
      g.lineTo(x + 13, head - 8);
      g.fill();
    };
    const pick = (from: readonly string[]) => from[Math.floor(r.nextFloat() * from.length)];
    const grey = Math.round(60 + year * 7);
    // whoever set the timer sat down where there was room: now on this side of the cake, now on that
    const [his, theirs] = year % 3 === 1 ? [126, 62] : [64, 124];
    person(his + r.range(-8, 8), 74, '#3a3c36', '#a07a5c', `rgb(${grey}, ${grey - 4}, ${grey - 10})`, '#9c3424');
    person(theirs + r.range(-10, 10), r.range(52, 94), GUESTS[year % GUESTS.length], pick(['#a57e60', '#7a563c', '#54382a', '#b08a6e']), pick(['#241c16', '#5a3c22', '#8a6a3a', '#6e6a64']), pick(['#a87c28', '#3c6680', '#56744a', '#80466a']), year % 5 === 2);
    // the table before them, its white paper and the cake with one candle
    g.fillStyle = '#a89c80';
    g.fillRect(0, h - 26, w, 26);
    g.fillStyle = '#7d6a4c';
    g.fillRect(86, h - 38, 22, 13);
    g.fillStyle = '#ffd890';
    g.fillRect(96, h - 48, 2.5, 8);
    // faded: a brown veil, thicker the older it is, and the years' specks
    g.fillStyle = `rgba(120, 92, 56, ${0.42 - year * 0.022})`;
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < 60; k++) {
      g.fillStyle = `rgba(${r.nextFloat() < 0.5 ? '230, 214, 180' : '30, 22, 14'}, ${r.range(0.08, 0.3)})`;
      g.fillRect(r.range(0, w), r.range(0, h), r.range(0.6, 2), r.range(0.6, 2));
    }
    return toTexture(element);
  });
}

/** A child's drawing in wax crayon on the back of a freight form: a small ship with a big flame, two people holding hands beside it, a tall one and a short one, and stars. */
export function drawingTexture(): THREE.Texture {
  return once('drawing', () => {
    const [w, h] = [384, 288];
    const [element, g] = canvas(w, h);
    const r = new Randomizer(8304);
    g.fillStyle = '#b3a684';
    g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    const crayon = (color: string, width: number, points: readonly (readonly [number, number])[]) => {
      // drawn twice, neither time straight
      for (let pass = 0; pass < 2; pass++) {
        g.strokeStyle = color;
        g.globalAlpha = 0.75;
        g.lineWidth = width;
        g.beginPath();
        points.forEach(([x, y], i) => (i ? g.lineTo(x + r.range(-2, 2), y + r.range(-2, 2)) : g.moveTo(x + r.range(-2, 2), y + r.range(-2, 2))));
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    const scribble = (color: string, x: number, y: number, dx: number, dy: number) => crayon(color, 5, Array.from({ length: 14 }, (_, i) => [x + (i / 13) * dx, y + (i % 2 ? dy : 0)] as const));
    scribble('#5a6f8c', 150, 96, 130, 44);
    crayon('#2c3440', 5, [[140, 92], [286, 92], [330, 118], [286, 144], [140, 144], [140, 92]]);
    crayon('#2c3440', 4, [[170, 92], [150, 58], [206, 92]]);
    crayon('#2c3440', 4, [[170, 144], [150, 178], [206, 144]]);
    crayon('#c8b040', 5, [[262, 108], [280, 108], [280, 126], [262, 126], [262, 108]]);
    scribble('#b0522a', 74, 100, 62, 34);
    scribble('#c8963a', 96, 110, 40, 16);
    const person = (x: number, foot: number, tall: number, color: string) => {
      const head = foot - tall;
      crayon(color, 5, [[x, foot - tall * 0.4], [x, head + 14]]);
      crayon(color, 5, [[x - 12, foot], [x, foot - tall * 0.4], [x + 12, foot]]);
      crayon('#3a2a20', 4, Array.from({ length: 9 }, (_, i) => [x + 10 * cos((i / 8) * Math.PI * 2), head + 4 + 10 * sin((i / 8) * Math.PI * 2)] as const));
    };
    person(60, 268, 84, '#7a2c22');
    person(112, 268, 54, '#35506e');
    crayon('#7a2c22', 4, [[60, 218], [86, 234], [112, 236]]);
    crayon('#4a5a3a', 6, [[14, 272], [140, 270], [250, 274], [372, 270]]);
    for (const [x, y] of [[40, 40], [96, 30], [230, 34], [330, 48], [356, 180], [220, 214], [300, 226]]) crayon('#c8b040', 4, [[x - 7, y], [x + 7, y], [x, y], [x, y - 7], [x, y + 7]]);
    // folded once and flattened again, gone brown at its edges
    const fold = g.createLinearGradient(w / 2 - 6, 0, w / 2 + 6, 0);
    fold.addColorStop(0, 'rgba(60, 44, 20, 0)');
    fold.addColorStop(0.5, 'rgba(60, 44, 20, 0.35)');
    fold.addColorStop(1, 'rgba(60, 44, 20, 0)');
    g.fillStyle = fold;
    g.fillRect(0, 0, w, h);
    const edge = g.createRadialGradient(w / 2, h / 2, h * 0.4, w / 2, h / 2, w * 0.62);
    edge.addColorStop(0, 'rgba(70, 48, 20, 0)');
    edge.addColorStop(1, 'rgba(70, 48, 20, 0.45)');
    g.fillStyle = edge;
    g.fillRect(0, 0, w, h);
    return toTexture(element);
  });
}

/** The night outside her window: the crater's far wall as a darker dark, the villages' few lights at its foot, and stars; a picture for a pane. */
export function craterNightTexture(): THREE.Texture {
  return once('crater-night', () => {
    const size = 384;
    const [element, g] = canvas(size);
    const r = new Randomizer(8305);
    g.fillStyle = '#04060a';
    g.fillRect(0, 0, size, size);
    for (let k = 0; k < 150; k++) {
      g.fillStyle = `rgba(210, 220, 240, ${r.range(0.1, 0.8)})`;
      const dot = r.range(0.7, 1.8);
      g.fillRect(r.range(0, size), r.range(0, size * 0.6), dot, dot);
    }
    g.fillStyle = '#0a0b0e';
    g.beginPath();
    g.moveTo(0, size);
    for (let x = 0; x <= size; x += 12) g.lineTo(x, size * 0.56 + 14 * sin(x * 0.021) + r.range(-4, 4));
    g.lineTo(size, size);
    g.fill();
    for (let k = 0; k < 34; k++) {
      const [x, y] = [r.range(0, size), size * r.range(0.68, 0.86)];
      const glow = g.createRadialGradient(x, y, 0, x, y, 6);
      glow.addColorStop(0, r.nextFloat() < 0.7 ? 'rgba(255, 190, 110, 0.85)' : 'rgba(150, 200, 255, 0.7)');
      glow.addColorStop(1, 'rgba(255, 180, 100, 0)');
      g.fillStyle = glow;
      g.fillRect(x - 6, y - 6, 12, 12);
    }
    return toTexture(element);
  });
}

/** What an answering machine's display shows after eleven years: how many messages wait, one for every evening, and the last one's voice as a line of bars; the glass cracked across one corner. */
export function messagesTexture(): THREE.Texture {
  return once('messages', () => {
    const [w, h] = [640, 320];
    const [element, g] = canvas(w, h);
    const r = new Randomizer(8307);
    g.fillStyle = '#070503';
    g.fillRect(0, 0, w, h);
    const amber = (alpha: number) => `rgba(255, 162, 62, ${alpha})`;
    // the count in segments, each digit's dark ones faintly there
    const SEGMENTS = [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 1, 2], [0, 2, 1, 2], [0, 1, 0, 2], [0, 0, 0, 1], [0, 1, 1, 1]] as const;
    const LIT: Record<string, string> = { 4: '1256', 0: '012345', 1: '12', 8: '0123456' };
    g.lineCap = 'round';
    g.lineWidth = 11;
    [...'4018'].forEach((digit, k) => {
      SEGMENTS.forEach(([ax, ay, bx, by], n) => {
        const at = (x: number, y: number) => [232 + k * 96 + x * 58 - y * 5, 44 + y * 58] as const;
        g.strokeStyle = amber(LIT[digit].includes(String(n)) ? 0.95 : 0.06);
        g.beginPath();
        g.moveTo(...at(ax, ay));
        g.lineTo(...at(bx, by));
        g.stroke();
      });
    });
    // an envelope: messages
    g.strokeStyle = amber(0.85);
    g.lineWidth = 6;
    g.strokeRect(54, 66, 112, 74);
    g.beginPath();
    g.moveTo(54, 68);
    g.lineTo(110, 112);
    g.lineTo(166, 68);
    g.stroke();
    // her voice: words, and the pauses between them
    for (let k = 0; k < 74; k++) {
      const word = Math.max(0, sin(k * 0.42) + 0.45 * sin(k * 1.13 + 1));
      const tall = 3 + word * r.range(18, 44);
      g.fillStyle = amber(k < 6 ? 0.95 : 0.5);
      g.fillRect(40 + k * 7.6, 240 - tall / 2, 4, tall);
    }
    // the crack from a corner, forking
    for (const [turn, long] of [[2.2, 190], [2.62, 120], [1.9, 90]] as const) {
      let [x, y, a] = [w, 0, turn];
      g.lineWidth = 1.6;
      g.strokeStyle = 'rgba(206, 200, 190, 0.6)';
      g.beginPath();
      g.moveTo(x, y);
      for (let gone = 0; gone < long; gone += 16) {
        a += r.range(-0.22, 0.22);
        [x, y] = [x + cos(a) * 16, y + sin(a) * 16];
        g.lineTo(x, y);
      }
      g.stroke();
    }
    return toTexture(element);
  });
}

/** What the frosted screen of a dead ship shows: ferns of frost grown in from its rim, thick and pale with the far sun behind them, and in its middle a clear patch with the stars. */
export function portholeNightTexture(): THREE.Texture {
  return once('porthole-night', () => {
    const size = 768;
    const [element, g] = canvas(size);
    const r = new Randomizer(8306);
    g.fillStyle = '#020308';
    g.fillRect(0, 0, size, size);
    for (let k = 0; k < 260; k++) {
      g.fillStyle = `rgba(214, 224, 244, ${r.range(0.15, 0.9)})`;
      const dot = r.range(0.8, 2.4);
      g.fillRect(r.range(0, size), r.range(0, size), dot, dot);
    }
    const middle = size / 2;
    const veil = g.createRadialGradient(middle * 1.12, middle * 0.94, size * 0.1, middle, middle, middle);
    veil.addColorStop(0, 'rgba(120, 146, 180, 0)');
    veil.addColorStop(0.45, 'rgba(120, 146, 180, 0.34)');
    veil.addColorStop(1, 'rgba(150, 174, 204, 0.8)');
    g.fillStyle = veil;
    g.fillRect(0, 0, size, size);
    // the ferns: main stems from where the frost took hold along the rim, a few long ones that reach
    // far in and many short between them, each branching, and its branches branching again
    const fern = (x0: number, y0: number, a0: number, long: number, wide: number, deep: number, pale: number) => {
      let [x, y, a] = [x0, y0, a0];
      const [bend, step] = [r.range(-0.035, 0.035), 7];
      const steps = Math.max(2, Math.floor(long / step));
      const turn = r.range(0.75, 1.1);
      for (let s = 0; s < steps; s++) {
        const left = 1 - s / steps;
        const [nx, ny] = [x + cos(a) * step, y + sin(a) * step];
        g.strokeStyle = `rgba(200, 217, 238, ${(pale * (0.35 + 0.65 * left)).toFixed(3)})`;
        g.lineWidth = Math.max(0.6, wide * left);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        // now one side, now the other, now both, never a comb's teeth
        for (const side of [-1, 1]) {
          if (deep > 0 && r.nextFloat() < 0.62) fern(nx, ny, a + side * (turn + r.range(-0.18, 0.18)), long * left * r.range(0.16, 0.42), wide * 0.55, deep - 1, pale * 0.8);
        }
        [x, y] = [nx, ny];
        a += bend + r.range(-0.05, 0.05);
      }
    };
    for (let k = 0; k < 46; k++) {
      const a = r.range(0, Math.PI * 2);
      const far = r.nextFloat();
      fern(middle + cos(a) * middle * 1.01, middle + sin(a) * middle * 1.01, a + Math.PI + r.range(-0.8, 0.8), size * (0.07 + 0.26 * far * far), r.range(1.4, 3), 2, r.range(0.22, 0.5));
    }
    return toTexture(element);
  });
}

/** The Wren's name as he painted it on her side himself, with a brush and a steady hand: the letters in rust red with a cream edge, and before them a small round bird, its tail up. Transparent but for the paint, which has flaked a little. */
export function wrenNameTexture(): THREE.Texture {
  return once('wren-name', () => {
    const [w, h] = [768, 224];
    const [element, g] = canvas(w, h);
    const r = new Randomizer(8307);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // each stroke first in the dark edge, then in its color
    const stroke = (points: readonly (readonly [number, number])[], width: number, color: string) => {
      for (const [wide, paint] of [[width + 9, '#2a1c14'], [width, color]] as const) {
        g.strokeStyle = paint;
        g.lineWidth = wide;
        g.beginPath();
        points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.stroke();
      }
    };
    const red = '#a83a22';
    stroke([[262, 52], [286, 172], [318, 96], [350, 172], [376, 50]], 20, red);
    stroke([[412, 174], [412, 54], [462, 56], [474, 84], [458, 108], [414, 112], [476, 174]], 20, red);
    stroke([[572, 54], [514, 54], [514, 172], [574, 172]], 20, red);
    stroke([[514, 112], [560, 112]], 20, red);
    stroke([[614, 174], [614, 54], [690, 172], [690, 52]], 20, red);
    // the wren
    g.fillStyle = '#2a1c14';
    g.beginPath();
    g.ellipse(124, 128, 66, 50, -0.25, 0, Math.PI * 2);
    g.ellipse(180, 88, 34, 31, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#8a4a26';
    g.beginPath();
    g.ellipse(124, 128, 60, 44, -0.25, 0, Math.PI * 2);
    g.ellipse(180, 88, 28, 25, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#d8c090';
    g.beginPath();
    g.ellipse(146, 142, 34, 25, -0.3, 0, Math.PI * 2);
    g.fill();
    stroke([[74, 112], [40, 50]], 15, '#8a4a26');
    stroke([[208, 86], [234, 78]], 5, '#c8963a');
    stroke([[88, 122], [124, 108], [148, 122]], 4, '#5a2c16');
    stroke([[118, 172], [114, 204]], 4, '#c8963a');
    stroke([[140, 174], [142, 204]], 4, '#c8963a');
    g.fillStyle = '#120c08';
    g.beginPath();
    g.arc(188, 82, 5, 0, Math.PI * 2);
    g.fill();
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 420; k++) {
      g.fillStyle = `rgba(0, 0, 0, ${r.range(0.3, 0.9)})`;
      g.beginPath();
      g.ellipse(r.range(0, w), r.range(0, h), r.range(0.6, 3.4), r.range(0.6, 2.2), r.range(0, 3), 0, Math.PI * 2);
      g.fill();
    }
    return toTexture(element);
  });
}
