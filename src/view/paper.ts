import * as THREE from 'three';
import { Randomizer } from '../random';
import { houseColors, logoCanvas } from './logos';
import { canvas, keeper, toTexture } from './textures';

/**
 * What is printed, written or grown on the rooms' small things, drawn on canvases from fixed
 * seeds (see world/clutter): office paper with its lines of type, sticky notes scribbled on, a
 * binder's spine label, a tag on a broken extinguisher, a coffee ring, a sponsor's pin-up
 * calendar, a rat's fur. Look only; where nothing can be drawn (the unit tests in Node), an
 * empty texture.
 */

const once = keeper();

/** Lines of grey type across a page, a few struck through and scribbled over by hand. */
function typeLines(g: CanvasRenderingContext2D, r: Randomizer, x0: number, y0: number, x1: number, y1: number, step: number) {
  for (let y = y0; y < y1; y += step) {
    let x = x0;
    while (x < x1 - 10) {
      const word = r.range(8, 30);
      g.fillStyle = `rgba(40, 40, 44, ${r.range(0.35, 0.7)})`;
      g.fillRect(x, y, Math.min(word, x1 - x), step * 0.35);
      x += word + r.range(3, 7);
    }
  }
}

/** A page of office paper gone yellow and grey at its edges, typed on, a thumbprint of grease. */
export function paperTexture(): THREE.Texture {
  return once('paper', () => {
    const [element, g] = canvas(128, 180);
    const r = new Randomizer(8101);
    g.fillStyle = '#e8e2d0';
    g.fillRect(0, 0, 128, 180);
    typeLines(g, r, 12, 14, 116, 170, 7);
    const edge = g.createLinearGradient(0, 0, 128, 0);
    edge.addColorStop(0, 'rgba(120, 100, 60, 0.25)');
    edge.addColorStop(0.15, 'rgba(120, 100, 60, 0)');
    edge.addColorStop(0.85, 'rgba(120, 100, 60, 0)');
    edge.addColorStop(1, 'rgba(120, 100, 60, 0.3)');
    g.fillStyle = edge;
    g.fillRect(0, 0, 128, 180);
    g.fillStyle = 'rgba(60, 50, 40, 0.18)';
    g.beginPath();
    g.ellipse(96, 150, 9, 12, 0.4, 0, Math.PI * 2);
    g.fill();
    return toTexture(element);
  });
}

/** The Office of Admissions' tablet: a form on a dark screen, line under line, half its boxes ticked. */
export function formScreenTexture(): THREE.Texture {
  return once('form-screen', () => {
    const [element, g] = canvas(128, 176);
    const r = new Randomizer(8102);
    g.fillStyle = '#0a1430';
    g.fillRect(0, 0, 128, 176);
    g.fillStyle = '#4d91ff';
    g.fillRect(0, 0, 128, 14);
    for (let y = 24; y < 160; y += 11) {
      g.strokeStyle = g.fillStyle = '#4d91ff';
      g.strokeRect(8.5, y + 0.5, 6, 6);
      if (r.nextFloat() < 0.5) g.fillRect(10, y + 2, 4, 4);
      g.fillStyle = '#9ab8e8';
      g.fillRect(22, y + 2, r.range(30, 94), 3);
    }
    return toTexture(element);
  });
}

/** A sticky note in `tint`, curled a little, with a scribbled reminder in ballpoint. */
export function stickyTexture(tint: string, seed: number): THREE.Texture {
  return once(`sticky:${tint}:${seed}`, () => {
    const [element, g] = canvas(64);
    const r = new Randomizer(seed);
    g.fillStyle = tint;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(0, 0, 0, 0.12)';
    g.fillRect(0, 0, 64, 8);
    g.strokeStyle = 'rgba(20, 30, 90, 0.85)';
    g.lineWidth = 2;
    for (let line = 0; line < 3; line++) {
      g.beginPath();
      let x = 8;
      const y = 20 + line * 13;
      g.moveTo(x, y);
      while (x < 56) {
        x += r.range(3, 6);
        g.lineTo(x, y + r.range(-4, 4));
      }
      g.stroke();
    }
    return toTexture(element);
  });
}

/** A lever-arch file's spine: its finger hole's ring, a paper label written on in marker, worn. */
export function spineTexture(label: string, seed: number): THREE.Texture {
  return once(`spine:${label}:${seed}`, () => {
    const [element, g] = canvas(64, 256);
    const r = new Randomizer(seed);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 64, 256);
    g.fillStyle = 'rgba(0, 0, 0, 0.55)';
    g.beginPath();
    g.arc(32, 200, 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e4dcc4';
    g.fillRect(8, 30, 48, 110);
    g.save();
    g.translate(36, 130);
    g.rotate(-Math.PI / 2);
    g.font = 'bold 22px sans-serif';
    g.fillStyle = 'rgba(20, 20, 30, 0.85)';
    g.fillText(label, 0, 0, 96);
    g.restore();
    // scuffed and grimy, as files handled for decades are
    for (let k = 0; k < 40; k++) {
      g.fillStyle = `rgba(60, 50, 40, ${r.range(0.05, 0.2)})`;
      g.fillRect(r.range(0, 64), r.range(0, 256), r.range(2, 10), r.range(2, 10));
    }
    return toTexture(element);
  });
}

/** What is stencilled on a carton: its lines one under the other in black on brown card, the first the largest. */
export function cartonTexture(lines: readonly string[]): THREE.Texture {
  return once(`carton:${lines.join('|')}`, () => {
    const [element, g] = canvas(512, 176);
    g.fillStyle = '#8a6d4a';
    g.fillRect(0, 0, 512, 176);
    g.fillStyle = 'rgba(24, 18, 12, 0.88)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const step = 160 / (lines.length + 0.4);
    lines.forEach((line, k) => {
      g.font = `bold ${Math.round(step * (k ? 0.72 : 0.95))}px sans-serif`;
      g.fillText(line, 256, 8 + step * (k + 0.7), 488);
    });
    return toTexture(element);
  });
}

/** The tag on an extinguisher that is empty: its date, OUT OF SERVICE, signed and never seen to. */
export function tagTexture(): THREE.Texture {
  return once('tag', () => {
    const [element, g] = canvas(64, 96);
    g.fillStyle = '#d8b22c';
    g.fillRect(0, 0, 64, 96);
    g.fillStyle = '#2a2a2a';
    g.beginPath();
    g.arc(32, 10, 5, 0, Math.PI * 2);
    g.fill();
    g.font = 'bold 11px sans-serif';
    g.textAlign = 'center';
    g.fillText('EMPTY', 32, 36);
    g.font = '9px sans-serif';
    g.fillText('OUT OF', 32, 52);
    g.fillText('SERVICE', 32, 63);
    g.fillText('2571', 32, 82);
    return toTexture(element);
  });
}

/** What the Gullet's bottles hold by their glass (green, brown, clear): the stills of Occator's galleries, a name, what it is and its strength. */
const BREWS: readonly (readonly [string, string, string, string])[] = [
  ['THIRD SHIFT', 'GALLERY RED', '14 %', '#6a1a1c'],
  ['OLD BRINE', 'DARK RUM', '42 %', '#2a3a34'],
  ['ROCKFALL', 'SPIRITS', '55 %', '#8a3a10'],
];

/** The label of a bottle in glass `shade`: yellowed paper with a printed frame, the brew's name on its band, a spill run down it. */
export function bottleLabelTexture(shade: number): THREE.Texture {
  const [name, kind, strength, ink] = BREWS[shade % BREWS.length];
  return once(`label:${name}`, () => {
    const [element, g] = canvas(256, 128);
    g.fillStyle = '#c9b98e';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = ink;
    g.lineWidth = 3;
    g.strokeRect(8, 8, 240, 112);
    g.fillStyle = ink;
    g.fillRect(8, 36, 240, 42);
    g.textAlign = 'center';
    g.font = 'bold 15px serif';
    g.fillText('OCCATOR · CERES', 128, 28);
    g.fillText(`${kind} · ${strength}`, 128, 102);
    g.fillStyle = '#e2d6b0';
    g.font = 'bold 30px serif';
    g.fillText(name, 128, 68, 226);
    // what ran down it, and the edge a wet hand rubbed off
    g.fillStyle = 'rgba(70, 36, 16, 0.3)';
    g.fillRect(186, 0, 9, 128);
    g.fillRect(198, 0, 4, 84);
    g.fillStyle = 'rgba(90, 70, 40, 0.35)';
    g.fillRect(0, 116, 256, 12);
    return toTexture(element);
  });
}

/** A coffee mug's ring left on a desk: a brown ring, darker at its rim, and a drip; transparent around it. */
export function coffeeRingTexture(): THREE.Texture {
  return once('coffee', () => {
    const [element, g] = canvas(64);
    g.strokeStyle = 'rgba(70, 40, 20, 0.55)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(32, 32, 22, 0.2, Math.PI * 1.85);
    g.stroke();
    g.strokeStyle = 'rgba(70, 40, 20, 0.25)';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(32, 32, 20, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = 'rgba(70, 40, 20, 0.4)';
    g.beginPath();
    g.ellipse(52, 52, 4, 3, 0.6, 0, Math.PI * 2);
    g.fill();
    return toTexture(element);
  });
}

/** A rat's fur: brown-grey hairs lying back along the body, paler towards the belly (v up), and a few dark guard hairs. */
export function furTexture(): THREE.Texture {
  return once('fur', () => {
    const [element, g] = canvas(128);
    const r = new Randomizer(8102);
    const belly = g.createLinearGradient(0, 0, 0, 128);
    belly.addColorStop(0, '#6a5e52');
    belly.addColorStop(0.7, '#5a4e44');
    belly.addColorStop(1, '#a89c8a');
    g.fillStyle = belly;
    g.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 1400; k++) {
      const x = r.range(0, 128);
      const y = r.range(0, 128);
      const tone = r.nextFloat() < 0.15 ? 'rgba(25, 20, 16, 0.6)' : `rgba(${r.range(110, 170)}, ${r.range(95, 150)}, ${r.range(80, 125)}, 0.4)`;
      g.strokeStyle = tone;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + r.range(4, 9), y + r.range(-1.5, 1.5));
      g.stroke();
    }
    const texture = toTexture(element);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  });
}

/** An old mattress's ticking, a tile of 2 m by 2 m: cream cotton gone grey, its blue stripes washed out, button marks, and what years of sleepers left on it: rings of sweat and rust, dark in their rims. */
export function tickingTexture(): THREE.Texture {
  return once('ticking', () => {
    const [element, g] = canvas(512);
    const r = new Randomizer(8103);
    g.fillStyle = '#9c917c';
    g.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 16) {
      g.fillStyle = 'rgba(52, 62, 82, 0.55)';
      g.fillRect(x, 0, 4, 512);
      g.fillRect(x + 6, 0, 1, 512);
    }
    for (let k = 0; k < 9000; k++) {
      g.fillStyle = r.nextFloat() < 0.5 ? 'rgba(30, 26, 20, 0.10)' : 'rgba(220, 210, 190, 0.08)';
      g.fillRect(r.range(0, 512), r.range(0, 512), 1, r.range(2, 7));
    }
    for (let k = 0; k < 26; k++) {
      const [x, y, size] = [r.range(0, 512), r.range(0, 512), r.range(14, 70)];
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
        const stain = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, size);
        stain.addColorStop(0, 'rgba(86, 60, 30, 0.16)');
        stain.addColorStop(0.82, 'rgba(82, 54, 26, 0.24)');
        stain.addColorStop(0.92, 'rgba(58, 36, 16, 0.42)');
        stain.addColorStop(1, 'rgba(58, 36, 16, 0)');
        g.fillStyle = stain;
        g.fillRect(x + dx - size, y + dy - size, size * 2, size * 2);
      }
    }
    const texture = toTexture(element);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  });
}

/** The month the calendar was left at, and the days on it scribbled over in Rask's hand. */
const MONTH = 'MARCH 2584';
const SCRIBBLED: readonly [number, string][] = [
  [3, 'PAY'],
  [11, 'LOT?'],
  [17, 'X'],
  [24, 'NAVY'],
];

/**
 * A sponsor's giveaway calendar on Rask's wall: BodyPress' (the satire ads' clone printer),
 * a page of 2584 gone yellow, coffee-stained and dog-eared. Above, a pin-up in the retro print
 * style of the regime's posters: a pilot in an open-collared flight suit, one hand on her hip,
 * the other pushing her helmet back, winking over her shoulder against a neon sunset, in flat
 * halftoned colors; nothing more than a cheeky pose. Below, the month's grid with a few days
 * scribbled on. Drawn once (512 by 768 px, the page 60 by 90 cm).
 */
export function calendarTexture(): THREE.Texture {
  return once('calendar', () => {
    const [element, g] = canvas(512, 768);
    const r = new Randomizer(8103);
    // the page, gone yellow
    g.fillStyle = '#eadfc4';
    g.fillRect(0, 0, 512, 768);
    // the picture: a neon sunset behind her
    const sky = g.createLinearGradient(0, 30, 0, 470);
    sky.addColorStop(0, '#2a1450');
    sky.addColorStop(0.55, '#d0306a');
    sky.addColorStop(1, '#ff9d00');
    g.fillStyle = sky;
    g.fillRect(28, 30, 456, 440);
    g.fillStyle = '#ffd25a';
    g.beginPath();
    g.arc(256, 330, 120, Math.PI, 0);
    g.fill();
    g.fillStyle = 'rgba(42, 20, 80, 0.85)';
    for (let k = 0; k < 7; k++) g.fillRect(28, 300 + k * 18, 456, 6 + k);
    // the pilot: legs in the suit, a hip cocked, one hand on it
    const suit = '#3d5a6a';
    const suitDark = '#24384a';
    const skin = '#f1b48c';
    g.fillStyle = suitDark;
    g.beginPath();
    g.moveTo(222, 300);
    g.quadraticCurveTo(210, 380, 226, 470);
    g.lineTo(258, 470);
    g.quadraticCurveTo(256, 390, 262, 320);
    g.closePath();
    g.fill();
    g.fillStyle = suit;
    g.beginPath();
    g.moveTo(262, 310);
    g.quadraticCurveTo(290, 390, 300, 470);
    g.lineTo(268, 470);
    g.quadraticCurveTo(262, 400, 250, 330);
    g.closePath();
    g.fill();
    // her body: hip out to the right, the waist cinched by the suit's belt
    g.fillStyle = suit;
    g.beginPath();
    g.moveTo(214, 170);
    g.quadraticCurveTo(196, 230, 222, 300);
    g.quadraticCurveTo(250, 330, 296, 306);
    g.quadraticCurveTo(300, 250, 286, 200);
    g.quadraticCurveTo(282, 172, 270, 160);
    g.closePath();
    g.fill();
    g.fillStyle = '#c9a23c';
    g.fillRect(212, 262, 82, 9);
    // the open collar, a V of skin
    g.fillStyle = skin;
    g.beginPath();
    g.moveTo(232, 162);
    g.lineTo(252, 212);
    g.lineTo(266, 160);
    g.closePath();
    g.fill();
    // the arm on her hip
    g.strokeStyle = suit;
    g.lineWidth = 20;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(284, 178);
    g.quadraticCurveTo(320, 230, 296, 266);
    g.stroke();
    g.fillStyle = skin;
    g.beginPath();
    g.arc(294, 268, 9, 0, Math.PI * 2);
    g.fill();
    // the other arm raised, pushing the helmet back
    g.strokeStyle = suit;
    g.beginPath();
    g.moveTo(216, 176);
    g.quadraticCurveTo(178, 140, 206, 108);
    g.stroke();
    // her head turned over her shoulder, red lips, a wink, her hair in a wave
    g.fillStyle = skin;
    g.beginPath();
    g.ellipse(246, 128, 24, 30, -0.15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#7a2a18';
    g.beginPath();
    g.moveTo(222, 118);
    g.quadraticCurveTo(220, 84, 254, 90);
    g.quadraticCurveTo(286, 96, 276, 136);
    g.quadraticCurveTo(290, 168, 268, 176);
    g.quadraticCurveTo(272, 140, 262, 112);
    g.quadraticCurveTo(242, 104, 230, 130);
    g.closePath();
    g.fill();
    g.strokeStyle = '#2a1a14';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(236, 124);
    g.quadraticCurveTo(241, 128, 246, 124);
    g.stroke();
    g.fillStyle = '#2a1a14';
    g.beginPath();
    g.arc(256, 124, 2.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#d02040';
    g.beginPath();
    g.ellipse(250, 144, 6, 3, 0, 0, Math.PI * 2);
    g.fill();
    // the helmet pushed back off her hair, in her raised hand
    g.fillStyle = '#e8e8e0';
    g.beginPath();
    g.arc(214, 96, 22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ff9d00';
    g.fillRect(196, 92, 36, 6);
    // the print's halftone over all of the picture
    g.fillStyle = 'rgba(30, 10, 40, 0.18)';
    for (let y = 34; y < 468; y += 5) for (let x = 30 + ((y / 5) % 2) * 2.5; x < 482; x += 5) g.fillRect(x, y, 1.6, 1.6);
    // the sponsor's logo and line
    g.drawImage(logoCanvas('bodypress', houseColors('bodypress'), 460, 46), 26, 472);
    g.textAlign = 'center';
    g.font = 'italic 21px sans-serif';
    g.fillStyle = '#b0203a';
    g.fillText('Your next body is already warming up!', 256, 545, 460);
    // the month's grid
    g.fillStyle = '#1a1a1e';
    g.font = 'bold 20px sans-serif';
    g.fillText(MONTH, 256, 574);
    g.strokeStyle = 'rgba(30, 30, 30, 0.6)';
    g.lineWidth = 1;
    g.font = '12px sans-serif';
    g.textAlign = 'left';
    const [gx, gy, cw, ch] = [40, 586, 62, 34];
    for (let day = 1; day <= 31; day++) {
      const cell = day + 1;
      const x = gx + (cell % 7) * cw;
      const y = gy + Math.floor(cell / 7) * ch;
      g.strokeRect(x, y, cw, ch);
      g.fillStyle = '#1a1a1e';
      g.fillText(String(day), x + 4, y + 13);
      const note = SCRIBBLED.find(([d]) => d === day);
      if (note) {
        g.strokeStyle = 'rgba(180, 20, 30, 0.85)';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(x + cw / 2, y + ch / 2, cw / 2 - 3, ch / 2 - 3, r.range(-0.2, 0.2), 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = 'rgba(20, 20, 120, 0.9)';
        g.font = 'italic bold 13px sans-serif';
        g.fillText(note[1], x + 18, y + 28);
        g.font = '12px sans-serif';
        g.strokeStyle = 'rgba(30, 30, 30, 0.6)';
        g.lineWidth = 1;
      }
    }
    // a coffee stain, and the page faded and grimy round its edge
    g.strokeStyle = 'rgba(110, 70, 30, 0.45)';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(396, 690, 44, 0.3, Math.PI * 1.9);
    g.stroke();
    g.fillStyle = 'rgba(110, 70, 30, 0.12)';
    g.beginPath();
    g.arc(396, 690, 42, 0, Math.PI * 2);
    g.fill();
    const fade = g.createRadialGradient(256, 384, 200, 256, 384, 470);
    fade.addColorStop(0, 'rgba(160, 130, 80, 0)');
    fade.addColorStop(1, 'rgba(120, 95, 55, 0.45)');
    g.fillStyle = fade;
    g.fillRect(0, 0, 512, 768);
    // its lower right corner dog-eared: folded over, the wall showing where it was (cut out, the
    // material cuts at its alpha), the page's back on the flap
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.moveTo(512, 704);
    g.lineTo(448, 768);
    g.lineTo(512, 768);
    g.closePath();
    g.fill();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#d2c4a0';
    g.beginPath();
    g.moveTo(512, 704);
    g.lineTo(448, 768);
    g.lineTo(448, 704);
    g.closePath();
    g.fill();
    return toTexture(element);
  });
}

/** A sheet of `wide` by `high` texels in one color, `print` on it. */
export function printedSheet(wide: number, high: number, ground: string, print: (g: CanvasRenderingContext2D) => void): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(wide, high);
  g.fillStyle = ground;
  g.fillRect(0, 0, wide, high);
  g.textBaseline = 'middle';
  print(g);
  return toTexture(element);
}

/** One line printed in the signs' face across such a sheet, its letters `size` of the sheet's height. */
export const printedLine = (text: string, { ink, ground, wide, high, size = 0.5 }: { ink: string; ground: string; wide: number; high: number; size?: number }) =>
  printedSheet(wide, high, ground, (g) => {
    g.fillStyle = ink;
    g.font = `700 ${high * size}px Michroma, sans-serif`;
    g.textAlign = 'center';
    g.fillText(text, wide / 2, high * 0.54, wide * 0.9);
  });
