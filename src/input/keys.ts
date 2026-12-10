import { msg, t, currentLocale } from '../i18n/i18n';

/**
 * The names of the keys the game binds by their place (`KeyboardEvent.code`: W A S D, Q, Z …), as
 * the Host's keyboard prints them. A code names a place on the keyboard whatever it prints there
 * (UI Events KeyboardEvent code Values, section 1): the key in W's place prints Z on a French
 * AZERTY keyboard, the key in Z's place prints Y on a German QWERTZ one. Every label of a key the
 * game shows (the controls sheet, the handbook, the HUD, the flight school's keys, the pause menu)
 * names it through here, so a label never names another key than the one the game listens to.
 *
 * What a key prints comes, best first, from the layout map the browser hands out (Chromium's
 * `navigator.keyboard.getLayoutMap()`), from the keys the Host pressed (`KeyboardEvent.key` against
 * its code, in every browser), and from what every one of the layouts below still in question
 * prints there. Where they disagree and the Host pressed nothing that settles it, the label names
 * the key by its place beside a key every one of them prints alike ("key above S").
 */

/** A label's mark for a key bound by its place: the place's code, the key as a US keyboard prints it inside. */
export const keySpan = (code: string) => `<span data-key="${code}">${code.slice(3)}</span>`;

/** Where a key is, by a neighbour every layout below prints alike: for a place they print differently (the DJ's places by the right Shift, which every keyboard has beside them). */
const PLACES: Readonly<Record<string, string>> = {
  KeyW: msg('key above S'),
  KeyA: msg('key left of S'),
  KeyZ: msg('key left of X'),
  KeyQ: msg('key right of Tab'),
  Comma: msg('third key left of right Shift'),
  Period: msg('second key left of right Shift'),
};

/**
 * The DJ's keys, chosen for what they print (see input.ts): a label's mark for each (`SongBack`,
 * `SongNext`), the character, and the place that stands in for it where the key printing it is
 * one the game binds by its place (Dvorak prints , and . at the places of W and E, BÉPO at G and
 * V): the place of the US , and . (`Comma`, `Period`), named as the Host's keyboard prints it.
 */
export const DJ_KEYS = {
  SongBack: { print: ',', place: 'Comma' },
  SongNext: { print: '.', place: 'Period' },
} as const;
export type DjKey = keyof typeof DJ_KEYS;
/** A label's mark for a DJ's key, its character inside. */
export const djSpan = (dj: DjKey) => `<span data-key="${dj}">${DJ_KEYS[dj].print}</span>`;

/** The places a layout prints differently from the letter of its code (US QWERTY prints every letter at its code). */
type Prints = Readonly<Record<string, string>>;
const LETTERS: Prints = Object.fromEntries([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter) => [`Key${letter}`, letter]));
const PUNCTUATION: Prints = { Semicolon: ';', Comma: ',', Period: '.' };

/**
 * The layouts a label must be true on before the browser tells which one the Host has: what each
 * prints, unshifted, at the letters' places and the punctuation beside them (Microsoft's KBDUS,
 * KBDGR, KBDFR and KBDSP, see docs/truths/input.md).
 */
export const LAYOUTS: Readonly<Record<string, Prints>> = {
  'en-US QWERTY': { ...LETTERS, ...PUNCTUATION },
  'de QWERTZ': { ...LETTERS, ...PUNCTUATION, KeyY: 'Z', KeyZ: 'Y', Semicolon: 'Ö' },
  'fr AZERTY': { ...LETTERS, ...PUNCTUATION, KeyQ: 'A', KeyA: 'Q', KeyW: 'Z', KeyZ: 'W', KeyM: ',', Semicolon: 'M', Comma: ';', Period: ':' },
  'es QWERTY': { ...LETTERS, ...PUNCTUATION, Semicolon: 'Ñ' },
};

/** The places the game binds and names in its labels. */
export const PLACE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyQ', 'KeyE', 'KeyT', 'KeyG', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyK', 'KeyP'] as const;
const BY_PLACE: ReadonlySet<string> = new Set<string>(PLACE_KEYS);
/** Every mark a label may carry: the places, the DJ's keys. */
const MARKS = [...PLACE_KEYS, ...(Object.keys(DJ_KEYS) as DjKey[])];

/** What a key printed, as a label shows it: a single character, letters in capitals; null for a key that prints none (Enter, a dead key). */
const printOf = (key: string): string | null => ([...key].length === 1 && key.trim() ? key.toUpperCase() : null);

/** What the Host's keyboard prints at each place, as far as it is known. */
export class KeyLayout {
  /** The browser's layout map, by code. */
  private mapped: Map<string, string> | null = null;
  /** The keys the Host pressed: what each printed, by code. */
  private readonly pressed = new Map<string, string>();
  /** Counts every change of a name, so a label drawn before it is drawn again. */
  version = 0;
  private names: Record<string, string> | null = null;
  private namesIn = '';

  /** The browser's layout map (`getLayoutMap()`), or null where it has none or refuses it. */
  learn(map: ReadonlyMap<string, string> | null) {
    const before = this.signature();
    this.mapped = map ? new Map([...map].flatMap(([code, key]) => (printOf(key) ? [[code, printOf(key)!] as [string, string]] : []))) : null;
    this.changed(before);
  }

  /**
   * A key the Host pressed: what it printed at its place. Only a plain press tells (Shift alone
   * changes a letter's case only); a press with Ctrl, Alt (AltGr) or Command prints something
   * else. A press that contradicts what is known means the layout changed: it is learned anew.
   */
  observe(code: string, key: string, modifiers: { shiftKey?: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean } = {}) {
    const print = printOf(key);
    if (!print || modifiers.ctrlKey || modifiers.altKey || modifiers.metaKey) return;
    if (modifiers.shiftKey && print.toLowerCase() === print) return;
    if (this.pressed.get(code) === print && (!this.mapped || this.mapped.get(code) === print)) return;
    const before = this.signature();
    if (this.known(code) !== null && this.known(code) !== print) {
      this.pressed.clear();
      this.mapped = null;
    }
    this.pressed.set(code, print);
    this.changed(before);
  }

  /** What the key at a place prints, where it is known for certain. */
  private known(code: string): string | null {
    return this.mapped?.get(code) ?? this.pressed.get(code) ?? null;
  }

  /** The layouts of LAYOUTS the keys pressed so far leave in question. */
  private candidates(): Prints[] {
    return Object.values(LAYOUTS).filter((layout) => [...this.pressed].every(([code, print]) => !(code in layout) || layout[code] === print));
  }

  /**
   * Where the DJ's key `dj` lies: null while it is the key that prints its character (bound by
   * what it prints, on every layout of LAYOUTS), else the place standing in for it (`Comma`,
   * `Period`), once every key known to print the character is one the game binds by its place.
   */
  djPlace(dj: DjKey): string | null {
    const { print, place } = DJ_KEYS[dj];
    const codes = [...(this.mapped ?? []), ...this.pressed].filter(([, key]) => key === print).map(([code]) => code);
    return codes.length && codes.every((code) => BY_PLACE.has(code)) ? place : null;
  }

  /** A key's name in a label: what it prints, else what every layout in question prints there, else its place; a DJ's key its character, or the name of the place standing in for it (see djPlace). */
  name(code: string): string {
    if (code in DJ_KEYS) {
      const place = this.djPlace(code as DjKey);
      return place ? this.name(place) : DJ_KEYS[code as DjKey].print;
    }
    const known = this.known(code);
    if (known) return known;
    const prints = new Set(this.candidates().map((layout) => layout[code]));
    if (prints.size === 1) {
      const [print] = prints;
      if (print) return print;
    }
    return PLACES[code] ? t(PLACES[code]) : code.replace(/^Key/, '');
  }

  /** Every place the game binds with its name, as a label's placeholders; the same object until a name or the language changes. */
  all(): Record<string, string> {
    const language = `${currentLocale()}|${this.version}`;
    if (!this.names || this.namesIn !== language) {
      this.names = Object.fromEntries(PLACE_KEYS.map((code) => [code, this.name(code)]));
      this.namesIn = language;
    }
    return this.names;
  }

  private signature(): string {
    return MARKS.map((code) => this.name(code)).join('|');
  }

  private changed(before: string) {
    if (this.signature() !== before) this.version++;
  }
}

/** The Host's keyboard (see watchKeyboardLayout). */
export const keyboardLayout = new KeyLayout();

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A label's marked keys (see keySpan) named as the layout names them. */
export function nameKeys(html: string, layout: KeyLayout = keyboardLayout): string {
  return html.replace(/(<(\w+) data-key="(\w+)">)[^<]*(<\/\2>)/g, (_, open: string, __, code: string, close: string) => `${open}${escapeHtml(layout.name(code))}${close}`);
}

/** Names every marked key of a page (`data-key`) as the Host's keyboard prints it. */
export function labelKeys(root: ParentNode = document) {
  for (const key of root.querySelectorAll<HTMLElement>('[data-key]')) key.textContent = keyboardLayout.name(key.dataset.key!);
}

/**
 * Learns the Host's keyboard as it goes: the browser's layout map now, again whenever the window
 * gets the focus back or the browser reports another layout (the Host may have switched it
 * meanwhile), and every key pressed. `changed` runs whenever a key's name changed.
 */
export function watchKeyboardLayout(changed: () => void) {
  const keyboard = (navigator as Navigator & { keyboard?: EventTarget & { getLayoutMap?(): Promise<ReadonlyMap<string, string>> } }).keyboard;
  let version = keyboardLayout.version;
  const tell = () => {
    if (keyboardLayout.version === version) return;
    version = keyboardLayout.version;
    changed();
  };
  const read = () => {
    if (!keyboard?.getLayoutMap) return;
    keyboard.getLayoutMap().then(
      (map) => {
        keyboardLayout.learn(map);
        tell();
      },
      // not allowed here (a frame without the keyboard-map permission): the keys pressed tell
      () => {},
    );
  };
  read();
  window.addEventListener('focus', read);
  keyboard?.addEventListener?.('layoutchange', read);
  window.addEventListener(
    'keydown',
    (e) => {
      keyboardLayout.observe(e.code, e.key, e);
      tell();
    },
    { capture: true },
  );
}
