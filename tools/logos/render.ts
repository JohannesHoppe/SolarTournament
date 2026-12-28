/**
 * Sets the lettering of the sponsors' logos as paths into src/view/brandletters.ts, so the page ships
 * no font of theirs: every line of a brand's name in its font, size, weight and spacing, laid out
 * beside the icon (view/brandicons), which stands in the first 150 px of a logo. Run with
 * `npm run logos`, after a change here only.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import opentype, { type Font, type Glyph, type PathCommand } from 'opentype.js';
import { cos, sin } from '../../src/detmath.ts';

/** An icon's side and the gap between it and the lettering (px of a logo). */
const ICON = 150;
const GAP = 26;
/** Path coordinates are written as whole tenths of a px. */
const TENTHS = 10;

/** The fonts, by file and weight (a variable font's `wght`). */
const FONTS = {
  yellowtail: ['Yellowtail-Regular.ttf'],
  oswald: ['Oswald[wght].ttf', 600],
  shrikhand: ['Shrikhand-Regular.ttf'],
  nunitoBold: ['Nunito[wght].ttf', 800],
  nunito: ['Nunito[wght].ttf', 400],
  oxanium: ['Oxanium[wght].ttf', 600],
  cinzelBold: ['Cinzel[wght].ttf', 700],
  cinzel: ['Cinzel[wght].ttf', 500],
  comfortaa: ['Comfortaa[wght].ttf', 400],
  comfortaaBold: ['Comfortaa[wght].ttf', 700],
  rozha: ['RozhaOne-Regular.ttf'],
  staatliches: ['Staatliches-Regular.ttf'],
  audiowide: ['Audiowide-Regular.ttf'],
  bungee: ['Bungee-Regular.ttf'],
  monoton: ['Monoton-Regular.ttf'],
} as const satisfies Record<string, readonly [string, number?]>;

type Tone = 'ink' | 'accent';
/** A run of text in one font and tone. */
interface Run {
  text: string;
  font: keyof typeof FONTS;
  tone?: Tone;
}
/** A line of lettering: its runs, one after the other, `size` px high, `spacing` (em) after every letter, moved by `left` and `top` from where the line before it ended. */
interface Line {
  runs: Run[];
  size: number;
  spacing?: number;
  left?: number;
  top?: number;
}
/** A brand's lettering: its lines, turned by `turn` degrees about its middle, `left` px farther from the icon; `more` draws what is not type, once the lines are laid. */
interface Lettering {
  lines: Line[];
  turn?: number;
  left?: number;
  more?: (stack: Stack) => void;
}

/**
 * Tells opentype.js that a glyph's weight moves every point of it, and of the parts it is put
 * together from: where a font says so by naming no point, opentype.js takes the points the glyph's
 * other variations share, and the letter comes out dented. Only Comfortaa's bold i and n are met
 * by it here; every other letter comes out as the font has it.
 */
function movesWhole(font: Font, glyph: Glyph) {
  void glyph.path; // parsed when it is asked for, its points and parts with it
  const parts = glyph.isComposite ? glyph.components! : [];
  for (const { glyphIndex } of parts) movesWhole(font, font.glyphs.get(glyphIndex));
  const count = (parts.length || glyph.points!.length) + 4; // the four points of its metrics after its own
  for (const variation of font.tables.gvar!.glyphVariations[glyph.index].headers) {
    if (!variation.privatePoints.length) variation.privatePoints = Array.from({ length: count }, (_, i) => i);
  }
}

const loaded = new Map<keyof typeof FONTS, Font>();
/** A font, parsed once, a variable one at its weight. */
function fontOf(name: keyof typeof FONTS): Font {
  let font = loaded.get(name);
  if (!font) {
    const [file, weight]: readonly [string, number?] = FONTS[name];
    const bytes = readFileSync(join(import.meta.dirname, 'fonts', file));
    font = opentype.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    if (weight) font.variation!.set({ wght: weight });
    if (name === 'comfortaaBold') for (const letter of 'in') movesWhole(font, font.charToGlyph(letter));
    loaded.set(name, font);
  }
  return font;
}

/**
 * The path of `text` from `x` on the baseline `y`, and its width, each letter's advance with its
 * kerning and `spacing` (em). Letter by letter: opentype.js cannot run every font's substitutions,
 * and none of these names needs one.
 */
function set(name: keyof typeof FONTS, text: string, x: number, y: number, size: number, spacing: number): { commands: PathCommand[]; width: number } {
  const font = fontOf(name);
  const commands: PathCommand[] = [];
  const glyphs = [...text].map((letter) => font.charToGlyph(letter));
  let at = x;
  glyphs.forEach((glyph, i) => {
    // the outline first: it sets a variable font's advance to its weight
    commands.push(...glyph.getPath(at, y, size, undefined, font).commands);
    const kerning = i + 1 < glyphs.length ? font.getKerningValue(glyph, glyphs[i + 1]) : 0;
    at += ((glyph.advanceWidth + kerning) / font.unitsPerEm + spacing) * size;
  });
  return { commands, width: at - x };
}

/** What is drawn so far, in tones, and the size of the block of lines, as a browser stacks blocks one line high. */
class Stack {
  readonly drawn: { tone: Tone; commands: PathCommand[] }[] = [];
  width = 0;
  height = 0;

  add(tone: Tone, commands: PathCommand[]) {
    const last = this.drawn.at(-1);
    if (last?.tone === tone) last.commands.push(...commands);
    else this.drawn.push({ tone, commands: [...commands] });
  }

  /** Sets a line and returns its width, the spacing after its last letter included. */
  line({ runs, size, spacing = 0, left = 0, top = 0 }: Line): number {
    this.height += top;
    // the baseline: the font's ascent and descent, in whole px, centered on the line's height
    const { ascender, descender, unitsPerEm } = fontOf(runs[0].font);
    const [up, down] = [ascender, -descender].map((length) => Math.round((length * size) / unitsPerEm));
    const baseline = this.height + (size - up - down) / 2 + up;
    let x = left;
    for (const { text, font, tone = 'ink' } of runs) {
      const { commands, width } = set(font, text, x, baseline, size, spacing);
      this.add(tone, commands);
      x += width;
    }
    this.width = Math.max(this.width, x);
    this.height += size;
    return x - left;
  }
}

const M = (x: number, y: number): PathCommand => ({ type: 'M', x, y });
const L = (x: number, y: number): PathCommand => ({ type: 'L', x, y });
const C = (x1: number, y1: number, x2: number, y2: number, x: number, y: number): PathCommand => ({ type: 'C', x1, y1, x2, y2, x, y });
const Z: PathCommand = { type: 'Z' };

/** The swash under Victory Cola's name, as wide as the name. */
function swash(stack: Stack) {
  const [x, y] = [34, stack.height - 2];
  const at = (command: PathCommand) => transformed(command, (px, py) => [px + x, py + y]);
  stack.add('accent', [M(0, 34), C(90, 8, 190, 6, 262, 14), C(320, 20, 360, 14, 398, 0), C(366, 30, 318, 36, 256, 28), C(180, 18, 90, 18, 0, 34), Z].map(at));
  stack.width = Math.max(stack.width, x + 400);
  stack.height += 38;
}

/**
 * The lettering of Solar Wall Bonds: the wall's name large, and the word for a bond small between
 * two rules, under it, or `over` it where the language puts it first; each centered on the other.
 */
function bonds(wall: string, bond: string, spacing: number, over = false): Lettering {
  const [size, rule, gaps, between] = [40, 2, [18, 30], 10];
  return {
    lines: [],
    more: (stack) => {
      const measured = (text: string, font: keyof typeof FONTS, height: number, em = 0) => set(font, text, 0, 0, height, em).width - em * height;
      const width = measured(wall, 'cinzelBold', 74);
      const word = measured(bond, 'cinzel', size, spacing);
      // the rules are alike long
      const at = (width - word + gaps[0] - gaps[1]) / 2;
      const small = () => {
        const middle = stack.height + (over ? 0 : between) + size / 2;
        for (const side of [0, 1]) {
          const from = side ? at + word + gaps[1] : 0;
          const to = side ? width : at - gaps[0];
          stack.add('ink', [M(from, middle - rule / 2), L(to, middle - rule / 2), L(to, middle + rule / 2), L(from, middle + rule / 2), Z]);
        }
        stack.line({ runs: [{ text: bond, font: 'cinzel' }], size, spacing, left: at, top: over ? 0 : between });
      };
      if (over) small();
      stack.line({ runs: [{ text: wall, font: 'cinzelBold' }], size: 74, top: over ? between : 0 });
      if (!over) small();
      stack.width = width;
    },
  };
}

const line = (font: keyof typeof FONTS, size: number, text: string, more: Partial<Line> & { tone?: Tone } = {}): Line => ({ runs: [{ text, font, tone: more.tone }], size, ...more });

/** Every brand's lettering, by its key (see view/logos); Solar Wall Bonds' once for each language that names it otherwise. */
const LETTERINGS: Record<string, Lettering> = {
  cola: { turn: -4, lines: [line('yellowtail', 112, 'Victory Cola')], more: swash },
  zero: { turn: -4, lines: [line('yellowtail', 100, 'Victory Cola'), line('oswald', 46, 'ZERO', { spacing: 0.3, left: 262, top: -2, tone: 'accent' })] },
  burger: { turn: -5, left: 18, lines: [line('shrikhand', 76, 'Andromeda'), line('shrikhand', 104, 'Burger', { left: 62, top: -12 })] },
  bodypress: { lines: [line('nunitoBold', 104, 'BodyPress', { spacing: -0.03 }), line('nunito', 42, 'CLONES', { spacing: 0.56, left: 7, top: 2 })] },
  oxygen: { lines: [{ runs: [{ text: 'breath', font: 'oxanium' }, { text: 'plan', font: 'oxanium', tone: 'accent' }], size: 108, spacing: -0.02 }] },
  bonds: bonds('SOLAR WALL', 'BONDS', 0.4),
  bondsEs: bonds('MURO SOLAR', 'BONOS', 0.4, true),
  bondsFr: bonds('SOLAR WALL', 'OBLIGATIONS', 0.12, true),
  napcaster: { lines: [{ runs: [{ text: 'nap', font: 'comfortaa' }, { text: 'caster', font: 'comfortaaBold' }], size: 96, spacing: -0.04 }] },
  steaks: { lines: [line('rozha', 100, 'Orange'), line('rozha', 100, 'Steaks', { top: -14 })] },
  care: { lines: [{ runs: [{ text: 'Carrier', font: 'staatliches' }, { text: 'Care', font: 'staatliches', tone: 'accent' }], size: 104, spacing: 0.01 }] },
  network: { lines: [line('audiowide', 52, 'ORBITAL'), line('audiowide', 52, 'FREEDOM', { top: 4, tone: 'accent' }), line('audiowide', 52, 'NETWORK', { top: 4 })] },
  lanes: { lines: [line('bungee', 76, 'LANES'), line('bungee', 76, 'WATCH', { top: -4 })] },
  radio: { lines: [line('monoton', 84, 'RADIO', { top: -14 }), line('monoton', 84, '2584', { top: -1, tone: 'accent' })] },
};

/** A path command with each of its points moved by `move`. */
function transformed(command: PathCommand, move: (x: number, y: number) => [number, number]): PathCommand {
  const result = { ...command };
  for (const [x, y] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']] as const) {
    if (result[x] !== undefined && result[y] !== undefined) [result[x], result[y]] = move(result[x], result[y]);
  }
  return result;
}

/** Path data in whole tenths of a px, each point relative to the last, which writes it shortest. */
function pathData(commands: readonly PathCommand[]): string {
  let [x, y, startX, startY] = [0, 0, 0, 0];
  let data = '';
  let last = '';
  for (const command of commands) {
    const type = command.type.toLowerCase();
    if (type === 'z') {
      data += last === 'z' ? '' : 'z';
      [x, y, last] = [startX, startY, 'z'];
      continue;
    }
    const points = [command.x1, command.y1, command.x2, command.y2, command.x, command.y].filter((value) => value !== undefined).map((value) => Math.round(value * TENTHS));
    const relative = points.map((value, i) => value - (i % 2 ? y : x));
    [x, y] = points.slice(-2);
    if (type === 'm') [startX, startY] = [x, y];
    if (type === 'l' && !relative[0] && !relative[1]) continue;
    // a level or upright line takes one number
    const [letter, numbers] = type === 'l' && !relative[1] ? ['h', [relative[0]]] : type === 'l' && !relative[0] ? ['v', [relative[1]]] : [type, relative];
    const written = numbers.map((value, i) => (i && value >= 0 ? ` ${value}` : `${value}`)).join('');
    data += (letter === last && letter !== 'm' ? (numbers[0] < 0 ? '' : ' ') : letter) + written;
    last = letter;
  }
  return data;
}

/** The box around path commands, in px, their curves measured by opentype.js. */
function boundsOf(commands: PathCommand[]) {
  const path = new opentype.Path();
  path.commands = commands;
  const { x1, y1, x2, y2 } = path.getBoundingBox();
  return [Math.floor(x1), Math.floor(y1), Math.ceil(x2), Math.ceil(y2)];
}

const entries = Object.entries(LETTERINGS).map(([key, { lines, turn = 0, left = 0, more }]) => {
  const stack = new Stack();
  for (const each of lines) stack.line(each);
  more?.(stack);
  // turned about the block's middle, which stands level with the icon's
  const [c, s] = [cos((turn * Math.PI) / 180), sin((turn * Math.PI) / 180)];
  const place = (x: number, y: number): [number, number] => {
    const [dx, dy] = [x - stack.width / 2, y - stack.height / 2];
    return [ICON + GAP + left + stack.width / 2 + dx * c - dy * s, dx * s + dy * c];
  };
  const drawn = stack.drawn.map(({ tone, commands }) => ({ tone, commands: commands.map((command) => transformed(command, place)) }));
  const box = boundsOf(drawn.flatMap(({ commands }) => commands));
  return `  ${key}: { box: [${box.join(', ')}], paths: [${drawn.map(({ tone, commands }) => `['${tone}', '${pathData(commands)}']`).join(', ')}] },`;
});

/** The module it writes. */
export const LETTERS_FILE = join(import.meta.dirname, '../../src/view/brandletters.ts');
export const LETTERS_MODULE = `/**
 * The lettering of the sponsors' logos as paths, written by \`npm run logos\` (tools/logos); never
 * edited by hand. In a logo's px, the icon in the first ${ICON} of them, y from the logo's middle
 * down: \`box\` the box around the lettering (left, top, right, bottom), \`paths\` its shapes by
 * their tone, their coordinates in tenths of a px.
 */
export const BRAND_LETTERS = {
${entries.join('\n')}
} as const;
`;

// run as a program; the unit test only reads what it would write
if (import.meta.main) {
  writeFileSync(LETTERS_FILE, LETTERS_MODULE);
  console.log(`brandletters.ts: ${(LETTERS_MODULE.length / 1024).toFixed(0)} KB`);
}
