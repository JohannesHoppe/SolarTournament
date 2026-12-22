/** The part of opentype.js the crest's and the logos' generators use. */
declare module 'opentype.js' {
  export interface PathCommand {
    type: 'M' | 'L' | 'Q' | 'C' | 'Z';
    x?: number;
    y?: number;
    x1?: number;
    y1?: number;
    x2?: number;
    y2?: number;
  }
  export class Path {
    commands: PathCommand[];
    toPathData(decimalPlaces?: number): string;
    getBoundingBox(): { x1: number; y1: number; x2: number; y2: number };
  }
  export interface Glyph {
    index: number;
    advanceWidth: number;
    /** Its outline and points, parsed as the path is first read. */
    readonly path: Path;
    points?: unknown[];
    /** Whether it is put together from other glyphs, its `components`. */
    isComposite?: boolean;
    components?: { glyphIndex: number }[];
    getPath(x: number, y: number, fontSize: number, options: undefined, font: Font): Path;
  }
  export interface Font {
    ascender: number;
    descender: number;
    unitsPerEm: number;
    glyphs: { get(index: number): Glyph };
    /** `gvar`: a variable font's changes of each glyph, each with the points it names. */
    tables: { gvar?: { glyphVariations: { headers: { privatePoints: number[] }[] }[] } };
    /** A variable font's axes. */
    variation?: { set(coordinates: Record<string, number>): void };
    getPath(text: string, x: number, y: number, fontSize: number): Path;
    charToGlyph(char: string): Glyph;
    getKerningValue(left: Glyph, right: Glyph): number;
    getAdvanceWidth(text: string, fontSize: number): number;
  }
  export function parse(buffer: ArrayBuffer): Font;
  const opentype: { parse: typeof parse; Path: typeof Path };
  export default opentype;
}
