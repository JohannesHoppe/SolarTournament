import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOGS, setLocale, type Locale } from '../i18n/i18n';
import { controlLabels, IDLE, Input, type Action, type Command } from '../input/input';
import { KeyLayout, nameKeys } from '../input/keys';
import { sheetRows } from '../input/sheet';
import { ALL, type Truth } from './truth';

const ROOT = join(import.meta.dirname, '../..');
const HANDBOOK = readFileSync(join(ROOT, 'handbook.html'), 'utf8');
const INDEX = readFileSync(join(ROOT, 'index.html'), 'utf8');

/**
 * What each layout prints, unshifted, at the places the game binds or names, as the browser's
 * layout map (`getLayoutMap()`) and `KeyboardEvent.key` hand it out: UI Events code ("KeyW: w on a
 * US keyboard. Labelled z on an AZERTY", "KeyZ: … y on a QWERTZ"), kbdlayout.info's KBDUS, KBDGR,
 * KBDFR (bottom row "? , | . ; | / :", home row "M m"), KBDSP.
 */
const US: Record<string, string> = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((letter) => [`Key${letter.toUpperCase()}`, letter]));
const PRINTS: Record<string, Record<string, string>> = {
  'en-US QWERTY': { ...US, Semicolon: ';', Comma: ',', Period: '.' },
  'de QWERTZ': { ...US, KeyY: 'z', KeyZ: 'y', Semicolon: 'ö', Comma: ',', Period: '.' },
  'es QWERTY': { ...US, Semicolon: 'ñ', Comma: ',', Period: '.' },
  'fr AZERTY': { ...US, KeyA: 'q', KeyQ: 'a', KeyW: 'z', KeyZ: 'w', KeyM: ',', Semicolon: 'm', Comma: ';', Period: ':' },
};
/** Where a layout prints the full stop: on AZERTY only with Shift, on the key right of its comma (KBDFR: ". ;"). */
const STOP: Record<string, { code: string; shift: boolean }> = {
  'en-US QWERTY': { code: 'Period', shift: false },
  'de QWERTZ': { code: 'Period', shift: false },
  'es QWERTY': { code: 'Period', shift: false },
  'fr AZERTY': { code: 'Comma', shift: true },
};
const LAYOUT_NAMES = Object.keys(PRINTS);
/**
 * Two layouts that print , and . on keys the game binds by their place (KBDDV, BÉPO), at the
 * places that matter for the DJ's songs: where , and . sit, the US , and . places, and the keys
 * the game binds by place beside them.
 */
const MOVED_DJ: Record<string, Record<string, string>> = {
  'US Dvorak, Chromium': { KeyW: ',', KeyE: '.', KeyA: 'a', KeyS: 'o', KeyD: 'e', KeyG: 'i', KeyV: 'k', KeyM: 'm', Comma: 'w', Period: 'v' },
  'fr BÉPO, Chromium': { KeyW: 'é', KeyE: 'p', KeyA: 'a', KeyS: 'u', KeyD: 'i', KeyG: ',', KeyV: '.', KeyM: 'q', Quote: 'm', Comma: 'g', Period: 'h' },
};
/** The places a pilot presses first: the drive and the thrusters (W A S D's). */
const FLOWN = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];

/**
 * The Host's keyboard as the game knows it in a variant: "<layout>, Chromium" (the layout map),
 * "<layout>, Firefox, Safari" (no map; the Host flew with W A S D's places), or no map and
 * nothing pressed.
 */
function layoutOf(variant: string): KeyLayout {
  const layout = new KeyLayout();
  const name = LAYOUT_NAMES.find((n) => variant.startsWith(n));
  if (!name) return layout;
  if (variant.endsWith('Chromium')) layout.learn(new Map(Object.entries(PRINTS[name])));
  else for (const code of FLOWN) layout.observe(code, PRINTS[name][code]);
  return layout;
}

/** A label's text as it shows, its markup gone. */
const shown = (html: string) => html.replace(/<[^>]*>/g, '');
/** The sheet's keys for a row, by what it does. */
const sheetKeys = (does: string, layout: KeyLayout, device: 'keyboard' | 'gamepad' = 'keyboard') => shown(sheetRows(device, layout).find((row) => row.text === does)?.keys ?? 'missing');
/** The sheet's text of a row, by what it does. */
const sheetText = (does: string, layout: KeyLayout) => shown(sheetRows('keyboard', layout).find((row) => row.text === does)?.does ?? 'missing');
/** The flight school's and the HUD's keycaps of a command, joined. */
const caps = (command: Command, layout: KeyLayout, device: 'keyboard' | 'gamepad' = 'keyboard') => controlLabels(device, command, layout).map(shown).join(', ');
/** The handbook's lists of keys: its keyboard's and its gamepad's, each as [keys, does] in English. */
const HANDBOOK_LISTS = [...HANDBOOK.matchAll(/<dl class="handbook-keys">([\s\S]*?)<\/dl>/g)].map((list) =>
  [...list[1].matchAll(/<dt[^>]*>([\s\S]*?)<\/dt><dd[^>]*>([\s\S]*?)<\/dd>/g)].map((row) => [row[1], row[2]] as const),
);
/** The handbook's keys for a row of its keyboard (0) or gamepad (1) list, named by the layout. */
function handbookKeys(does: string, layout: KeyLayout, list = 0): string {
  const row = HANDBOOK_LISTS[list].find(([, text]) => shown(text) === shown(does));
  return row ? shown(nameKeys(row[0], layout)) : 'missing';
}
/** The handbook's text for a row of its keyboard list, its keys named by the layout. */
function handbookText(does: string, layout: KeyLayout): string {
  const row = HANDBOOK_LISTS[0].find(([, text]) => shown(text) === does);
  return row ? shown(nameKeys(row[1], layout)) : 'missing';
}

/** The DOM classes onKey asks about, where Node has none. */
const DOM = ['HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'HTMLAnchorElement'];

/** An Input without a page, as a frame of the game sees it: its keys, the pad handed out, the actions it raised. */
function harness(layout?: KeyLayout) {
  const input = Object.create(Input.prototype) as Input;
  const actions: Action[] = [];
  const touch = { turn: { x: 0, y: 0 }, push: { x: 0, y: 0 }, drive: false, fire: false, flip: false, brake: false, hook: false, selfDestruct: false, charge: false, active: false };
  Object.assign(input, {
    keys: new Set<string>(),
    controls: { ...IDLE },
    mouseStick: { x: 0, y: 0 },
    mouseOffset: { x: 0, y: 0 },
    mouseFire: false,
    mouseHook: false,
    steering: true,
    handler: (action: Action) => actions.push(action),
    padPressed: new Set<number>(),
    padFresh: [],
    pad: null,
    fireHeld: false,
    lastPush: { x: 0, y: 0 },
    lastTap: { axis: '', sign: 0, at: -Infinity },
    dodge: null,
    touch,
    last: 'keyboard',
    ...(layout ? { layout } : {}),
  });
  const onKey = (input as unknown as { onKey(e: object, down: boolean): void }).onKey.bind(input);
  /** A key pressed (and let go, unless held): its place, what it printed, Shift or Command with it. */
  const press = (code: string, key = '', options: { shiftKey?: boolean; metaKey?: boolean; hold?: boolean } = {}) => {
    const event = { code, key, shiftKey: !!options.shiftKey, metaKey: !!options.metaKey, ctrlKey: false, altKey: false, repeat: false, isComposing: false, keyCode: 0, target: null, preventDefault() {} };
    withDom(() => {
      onKey(event, true);
      if (!options.hold) onKey(event, false);
    });
  };
  return { input, actions, press };
}

/** Runs with stand-ins for the DOM classes onKey asks about. */
function withDom<T>(run: () => T): T {
  const global = globalThis as Record<string, unknown>;
  const kept = DOM.map((name) => [name, global[name]] as const);
  for (const name of DOM) global[name] ??= class {};
  try {
    return run();
  } finally {
    for (const [name, value] of kept) if (value === undefined) delete global[name];
  }
}

/** A gamepad as the browser hands it out: its mapping, buttons by index and value, axes. */
function gamepad(mapping: string, buttons: Record<number, number>, axes = [0, 0, 0, 0]) {
  return {
    connected: true,
    mapping,
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ value: buttons[i] ?? 0, pressed: (buttons[i] ?? 0) > 0.5 })),
  };
}

/** One frame with a pad handed out by navigator.getGamepads(): the game's poll and read. */
function frame(pad: ReturnType<typeof gamepad>) {
  const { input, actions } = harness();
  const kept = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
  try {
    input.poll();
    const controls = { ...input.read() };
    return { input, actions, controls };
  } finally {
    if (kept) Object.defineProperty(globalThis, 'navigator', kept);
  }
}

/** What pressing one button of a standard pad does, its actions and what it holds, sorted. */
function buttonDoes(index: number): string {
  // the left stick held right, so fine aim shows as a slower turn
  const { input, actions, controls } = frame(gamepad('standard', { [index]: 1 }, [1, 0, 0, 0]));
  const does: string[] = [...actions];
  if (controls.thrust > 0) does.push('drive');
  if (controls.fire) does.push('fire');
  if (controls.strafeZ < 0) does.push('thrusters backwards');
  if (controls.yaw < 1) does.push('fine aim');
  if (input.braking) does.push('brake');
  if (input.flipping) does.push('flip');
  if (input.hooking) does.push('hook');
  if (input.selfDestructing) does.push('self-destruct');
  if (input.charging) does.push('charge');
  if (input.takeDodge()) does.push('dodge');
  return does.length ? does.sort().join(', ') : 'nothing';
}

/** What a stick's axis pushed to its positive end does. */
function axisDoes(index: number): string {
  const axes = [0, 0, 0, 0];
  axes[index] = 1;
  const { controls } = frame(gamepad('standard', {}, axes));
  const does: string[] = [];
  if (controls.yaw > 0) does.push('turn right');
  if (controls.yaw < 0) does.push('turn left');
  if (controls.pitch > 0) does.push('nose up');
  if (controls.pitch < 0) does.push('nose down');
  if (controls.strafeX > 0) does.push('thrusters right');
  if (controls.strafeX < 0) does.push('thrusters left');
  if (controls.strafeY > 0) does.push('thrusters up');
  if (controls.strafeY < 0) does.push('thrusters down');
  return does.join(', ') || 'nothing';
}

/** The code at which a layout prints a character unshifted. */
const placeOf = (layout: string, print: string) => Object.entries(PRINTS[layout]).find(([, key]) => key === print)?.[0] ?? 'none';

/** The actions a key raises, pressed at its place printing what it prints. */
function pressDoes(code: string, key: string, shiftKey = false): string {
  const { actions, press } = harness();
  press(code, key, { shiftKey });
  return actions.join(', ') || 'nothing';
}

/** The names of the places a row is about, in a layout: W A Z Q. */
const names = (layout: KeyLayout, codes: string[]) => codes.map((code) => `${code} ${layout.name(code)}`).join(' · ');

/** Runs in a language, back to English after. */
function inLocale<T>(locale: Locale, run: () => T): T {
  setLocale(locale);
  try {
    return run();
  } finally {
    setLocale('en');
  }
}

/** The variants of a key's label: each layout in Chromium and in Firefox and Safari, and nothing known. */
function labelVariants(byLayout: Record<string, string>, unknown: string): Record<string, string> {
  return { ...byLayout, 'no layout map, nothing pressed': unknown };
}

/** The keys a text marks (data-key), each once, sorted: a translation may name one twice or in another order. */
const marks = (text: string) => [...new Set([...text.matchAll(/data-key="(\w+)"/g)].map((m) => m[1]))].sort().join(' ');

const GAMEPAD = 'https://w3c.github.io/gamepad/#remapping, the Standard Gamepad table';

/** A gamepad button's row: the spec's place for its index, what the game does with it. */
function padRow(id: string, index: number, place: string, does: string): Truth {
  return {
    id,
    requirement: `button ${index} is the "${place}"`,
    source: `${GAMEPAD}: "${index} ${place}"`,
    expected: { [`button ${index}`]: does },
    check: () => buttonDoes(index),
  };
}

export const TRUTHS: Truth[] = [
  padRow('GP-00', 0, 'Bottom button in right cluster', 'confirm, fire'),
  padRow('GP-01', 1, 'Right button in right cluster', 'back, brake'),
  padRow('GP-02', 2, 'Left button in right cluster', 'thrusters backwards'),
  padRow('GP-03', 3, 'Top button in right cluster', 'flip'),
  padRow('GP-04', 4, 'Top left front button', 'dodge'),
  padRow('GP-05', 5, 'Top right front button', 'overdrive'),
  padRow('GP-06', 6, 'Bottom left front button', 'fire'),
  padRow('GP-07', 7, 'Bottom right front button', 'drive'),
  padRow('GP-08', 8, 'Left button in center cluster', 'camera'),
  {
    id: 'GP-09',
    requirement: 'button 9 is the "Right button in center cluster" (Menu); it pauses, and the sheet and the handbook say so',
    source: `${GAMEPAD}: "9 Right button in center cluster"`,
    expected: { 'button 9': 'pause', sheet: 'Menu: Pause', handbook: 'Menu: Pause' },
    check: (variant) => {
      if (variant === 'button 9') return buttonDoes(9);
      const layout = new KeyLayout();
      const keys = variant === 'sheet' ? sheetKeys('Pause', layout, 'gamepad') : handbookKeys('Pause', layout, 1);
      return `${keys}: Pause`;
    },
  },
  padRow('GP-10', 10, 'Left stick pressed button', 'fine aim'),
  padRow('GP-11', 11, 'Right stick pressed button', 'autopilot'),
  padRow('GP-12', 12, 'Top button in left cluster', 'torpedo'),
  padRow('GP-13', 13, 'Bottom button in left cluster', 'hook, radio'),
  padRow('GP-14', 14, 'Left button in left cluster', 'charge, self-destruct, songBack'),
  padRow('GP-15', 15, 'Right button in left cluster', 'decoy, songNext'),
  padRow('GP-16', 16, 'Center button in center cluster', 'nothing'),
  {
    id: 'GP-17',
    requirement: 'the axes: 0 and 2 negative left, positive right; 1 and 3 negative up, positive down',
    source: `${GAMEPAD}, axes: "0 Horizontal axis for left stick (negative left/positive right)", "1 Vertical axis for left stick (negative up/positive down)", "2 … right stick (negative left/positive right)", "3 … right stick (negative up/positive down)"`,
    expected: {
      'axis 0 right': 'turn right',
      'axis 1 down (pulled back)': 'nose up',
      'axis 2 right': 'thrusters right',
      'axis 3 down': 'thrusters down',
    },
    check: (variant) => axisDoes(Number(variant.split(' ')[1])),
  },
  {
    id: 'GP-18',
    requirement: 'a pad the browser maps reports "standard"; one it does not, "" (raw), an XR controller "xr-standard"; the handbook says only the standard layout works',
    source: 'https://w3c.github.io/gamepad/: "enum GamepadMappingType { "", "standard", "xr-standard" }"; "Devices that are not recognized should still be exposed in their raw form."',
    expected: { standard: 'used', 'raw ("")': 'ignored', 'xr-standard': 'ignored', handbook: 'only the standard layout works, in en de es fr' },
    check: (variant) => {
      if (variant === 'handbook') {
        const sentence = /<p data-i18n>(The buttons are named as on an Xbox pad[^<]*)<\/p>/.exec(HANDBOOK)?.[1] ?? '';
        const said = sentence.includes('works only where the browser knows its layout') && Object.values(CATALOGS).every((catalog) => !!catalog[sentence]);
        return said ? 'only the standard layout works, in en de es fr' : 'not said';
      }
      const mapping = { standard: 'standard', 'raw ("")': '', 'xr-standard': 'xr-standard' }[variant]!;
      return frame(gamepad(mapping, { 7: 1 })).controls.thrust > 0 ? 'used' : 'ignored';
    },
  },
  {
    id: 'GP-19',
    requirement: 'an analog button reports its value 0..1; a press counts above half its travel',
    source: 'https://w3c.github.io/gamepad/ "map and normalize buttons": value normalized to [0 .. 1]; pressed "if the value is above the button press threshold"',
    expected: { 'LT at 0.4': 'no fire', 'LT at 0.6': 'fire' },
    check: (variant) => (frame(gamepad('standard', { 6: Number(variant.split(' ').at(-1)) })).controls.fire ? 'fire' : 'no fire'),
  },
  {
    id: 'GP-20',
    requirement: 'the face buttons named A B X Y by their place (bottom, right, left, top) are the letters printed there',
    source: 'UNBELEGT: the W3C standard names places, not letters; which letters Nintendo and PlayStation pads print (Nintendo: A right, B bottom; PlayStation: shapes) is in no source read',
    expected: { 'Nintendo, PlayStation pads': 'external' },
    external: 'no source read names the letters Nintendo and PlayStation pads print; the handbook names the buttons by place (A the lowest, B the right, X the left, Y the top), which the W3C table backs',
  },
  {
    id: 'KB-01',
    requirement: 'every key is bound by KeyboardEvent.code, which names a place, whatever the layout prints there',
    source: 'https://www.w3.org/TR/uievents-code/ §1: code values "are based only on the key\'s physical location on the keyboard and do not vary based on the user\'s current locale"',
    expected: { 'fr AZERTY: the place of W, printing z': 'drive' },
    check: () => {
      const { input, press } = harness();
      press('KeyW', 'z', { hold: true });
      return input.read().thrust > 0 ? 'drive' : 'nothing';
    },
  },
  {
    id: 'KB-02',
    requirement: 'the main drive (the place of W) is labelled as the Host\'s keyboard prints it: W, on AZERTY Z',
    source: 'https://www.w3.org/TR/uievents-code/ "KeyW": "w on a US keyboard. Labelled z on an AZERTY (e.g., French) keyboard."; kbdlayout.info KBDGR, KBDSP: W',
    expected: labelVariants(
      {
        'en-US QWERTY, Chromium': 'sheet W · flight school W · handbook W',
        'en-US QWERTY, Firefox, Safari': 'sheet W · flight school W · handbook W',
        'de QWERTZ, Chromium': 'sheet W · flight school W · handbook W',
        'de QWERTZ, Firefox, Safari': 'sheet W · flight school W · handbook W',
        'es QWERTY, Chromium': 'sheet W · flight school W · handbook W',
        'es QWERTY, Firefox, Safari': 'sheet W · flight school W · handbook W',
        'fr AZERTY, Chromium': 'sheet Z · flight school Z · handbook Z',
        'fr AZERTY, Firefox, Safari': 'sheet Z · flight school Z · handbook Z',
      },
      'sheet key above S · flight school key above S · handbook key above S',
    ),
    check: (variant) => {
      const layout = layoutOf(variant);
      return `sheet ${sheetKeys('Main drive', layout)} · flight school ${caps('drive', layout)} · handbook ${handbookKeys('Main drive', layout)}`;
    },
  },
  {
    id: 'KB-03',
    requirement: 'the thrusters left (the place of A) are labelled as printed: A, on AZERTY Q',
    source: 'https://www.w3.org/TR/uievents-code/ "KeyA": "a on a US keyboard. Labelled q on an AZERTY (e.g., French) keyboard."',
    expected: labelVariants(
      {
        'en-US QWERTY, Chromium': 'sheet A / D · flight school A, D · handbook A / D',
        'en-US QWERTY, Firefox, Safari': 'sheet A / D · flight school A, D · handbook A / D',
        'de QWERTZ, Chromium': 'sheet A / D · flight school A, D · handbook A / D',
        'de QWERTZ, Firefox, Safari': 'sheet A / D · flight school A, D · handbook A / D',
        'es QWERTY, Chromium': 'sheet A / D · flight school A, D · handbook A / D',
        'es QWERTY, Firefox, Safari': 'sheet A / D · flight school A, D · handbook A / D',
        'fr AZERTY, Chromium': 'sheet Q / D · flight school Q, D · handbook Q / D',
        'fr AZERTY, Firefox, Safari': 'sheet Q / D · flight school Q, D · handbook Q / D',
      },
      'sheet key left of S / D · flight school key left of S, D · handbook key left of S / D',
    ),
    check: (variant) => {
      const layout = layoutOf(variant);
      return `sheet ${sheetKeys('Thrusters: slide sideways', layout)} · flight school ${caps('slide', layout)} · handbook ${handbookKeys('Thrusters: slide sideways', layout)}`;
    },
  },
  {
    id: 'KB-04',
    requirement: 'the decoy (the place of Z) is labelled as printed: Z, on QWERTZ Y, on AZERTY W',
    source: 'https://www.w3.org/TR/uievents-code/ "KeyZ": "z on a US keyboard. Labelled w on an AZERTY (e.g., French) keyboard, and y on a QWERTZ (e.g., German) keyboard."',
    expected: labelVariants(
      {
        'en-US QWERTY, Chromium': 'sheet Z · flight school Z · handbook Z',
        'en-US QWERTY, Firefox, Safari': 'sheet key left of X · flight school key left of X · handbook key left of X',
        'de QWERTZ, Chromium': 'sheet Y · flight school Y · handbook Y',
        'de QWERTZ, Firefox, Safari': 'sheet key left of X · flight school key left of X · handbook key left of X',
        'es QWERTY, Chromium': 'sheet Z · flight school Z · handbook Z',
        'es QWERTY, Firefox, Safari': 'sheet key left of X · flight school key left of X · handbook key left of X',
        'fr AZERTY, Chromium': 'sheet W · flight school W · handbook W',
        'fr AZERTY, Firefox, Safari': 'sheet W · flight school W · handbook W',
      },
      'sheet key left of X · flight school key left of X · handbook key left of X',
    ),
    check: (variant) => {
      const layout = layoutOf(variant);
      return `sheet ${sheetKeys('Decoy: a torpedo after you turns to it', layout)} · flight school ${caps('decoy', layout)} · handbook ${handbookKeys('Decoy: a torpedo after you turns to it', layout)}`;
    },
  },
  {
    id: 'KB-05',
    requirement: 'quitting from the pause (the place of Q) is labelled as printed: Q, on AZERTY A',
    source: 'https://www.w3.org/TR/uievents-code/ "KeyQ": "q on a US keyboard. Labelled a on an AZERTY (e.g., French) keyboard."',
    expected: labelVariants(
      {
        'en-US QWERTY, Chromium': 'sheet Q · pause menu Quit round Q · handbook Q',
        'en-US QWERTY, Firefox, Safari': 'sheet Q · pause menu Quit round Q · handbook Q',
        'de QWERTZ, Chromium': 'sheet Q · pause menu Quit round Q · handbook Q',
        'de QWERTZ, Firefox, Safari': 'sheet Q · pause menu Quit round Q · handbook Q',
        'es QWERTY, Chromium': 'sheet Q · pause menu Quit round Q · handbook Q',
        'es QWERTY, Firefox, Safari': 'sheet Q · pause menu Quit round Q · handbook Q',
        'fr AZERTY, Chromium': 'sheet A · pause menu Quit round A · handbook A',
        'fr AZERTY, Firefox, Safari': 'sheet A · pause menu Quit round A · handbook A',
      },
      'sheet key right of Tab · pause menu Quit round key right of Tab · handbook key right of Tab',
    ),
    check: (variant) => {
      const layout = layoutOf(variant);
      const quit = (text: string) => text.replace(/^Pause; | there quits the round$/g, '');
      const pause = /<button[^>]*id="quit"[^>]*>([\s\S]*?)<\/button>/.exec(INDEX)?.[1] ?? 'missing';
      return `sheet ${quit(sheetText('Pause; <span data-key="KeyQ">Q</span> there quits the round', layout))} · pause menu ${shown(nameKeys(pause, layout))} · handbook ${quit(handbookText('Pause; Q there quits the round', layout))}`;
    },
  },
  {
    id: 'KB-06',
    requirement: 'the radio (M, for music) is the key that prints M, on every layout, and its labels say M',
    source: 'https://kbdlayout.info/kbdfr/scancodes: "27 M" (the place of ; on US) and "32 OEM_COMMA" (the place of M on US); UI Events "KeyM": "m on a US keyboard."',
    expected: Object.fromEntries(LAYOUT_NAMES.map((name) => [name, 'the key printing M: radio · sheet M · handbook M'])),
    check: (variant) => {
      const layout = layoutOf(`${variant}, Chromium`);
      return `the key printing M: ${pressDoes(placeOf(variant, 'm'), 'm')} · sheet ${sheetKeys('Radio on / off', layout)} · handbook ${handbookKeys('Radio on / off', layout)}`;
    },
  },
  {
    id: 'KB-07',
    requirement: 'the DJ\'s songs are the keys that print , and . on each of the four layouts (on AZERTY the . with Shift; on a layout that prints them only on keys bound by place, see KB-14), and their labels say , / .',
    source: 'https://www.w3.org/TR/uievents-code/ "Comma": ",< on a US keyboard.", "Period": ".> on a US keyboard."; https://kbdlayout.info/kbdfr/ bottom row "? , | . ; | / :"; KBDGR and KBDSP "; , | : ."',
    expected: Object.fromEntries(LAYOUT_NAMES.map((name) => [name, ', songBack · . songNext · sheet , / . · handbook , / .'])),
    check: (variant) => {
      const layout = layoutOf(`${variant}, Chromium`);
      const stop = STOP[variant];
      const song = 'Previous / next song (the game master as DJ)';
      return `, ${pressDoes(placeOf(variant, ','), ',')} · . ${pressDoes(stop.code, '.', stop.shift)} · sheet ${sheetKeys(song, layout)} · handbook ${handbookKeys(song, layout)}`;
    },
  },
  {
    id: 'KB-08',
    requirement: 'the radio button\'s tooltip names the radio\'s key, which prints M on every layout',
    source: 'as KB-06; index.html #radio title "Radio on / off (M)"',
    expected: Object.fromEntries(LAYOUT_NAMES.map((name) => [name, 'tooltip M · the key printing M: radio'])),
    check: (variant) => {
      const title = /id="radio" title="[^"]*\((\w)\)"/.exec(INDEX)?.[1] ?? 'missing';
      return `tooltip ${title} · the key printing M: ${pressDoes(placeOf(variant, 'm'), 'm')}`;
    },
  },
  {
    id: 'KB-09',
    requirement: 'S D R F X T E G V B K C P print their own letters at their places on all four layouts',
    source: 'https://kbdlayout.info/kbdfr/ rows "A a | Z z | E e | R r | T t …", "Q q | S s | D d | F f | G g …", "W w | X x | C c | V v | B b"; KBDGR and KBDSP the same for these letters',
    expected: Object.fromEntries(LAYOUT_NAMES.map((name) => [`${name}, Chromium`, 'S D R F X T E G V B K C P'])),
    check: (variant) => {
      const layout = layoutOf(variant);
      return ['KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyX', 'KeyT', 'KeyE', 'KeyG', 'KeyV', 'KeyB', 'KeyK', 'KeyC', 'KeyP'].map((code) => layout.name(code)).join(' ');
    },
  },
  {
    id: 'KB-10',
    requirement: 'the functional keys, alike on every layout: Escape, F1, Tab, Space, Enter, Shift, the arrows',
    source: 'https://www.w3.org/TR/uievents-code/ functional keys ("Escape" Esc, "Tab", "Space", "Enter", "ShiftLeft"/"ShiftRight") and the arrow pad',
    expected: { [ALL]: 'Escape pause · F1 help · Tab standings · Space fire · Enter confirm · Shift fine aim · ArrowRight turn right' },
    check: () => {
      const held = (code: string, read: (input: Input) => boolean) => {
        const { input, press } = harness();
        press(code, '', { hold: true });
        return read(input);
      };
      const aimed = harness();
      aimed.press('ArrowRight', '', { hold: true });
      aimed.press('ShiftLeft', '', { hold: true });
      return [
        `Escape ${pressDoes('Escape', 'Escape')}`,
        `F1 ${pressDoes('F1', 'F1')}`,
        `Tab ${held('Tab', (input) => input.standings) ? 'standings' : 'nothing'}`,
        `Space ${held('Space', (input) => input.read().fire) ? 'fire' : 'nothing'}`,
        `Enter ${pressDoes('Enter', 'Enter')}`,
        `Shift ${aimed.input.read().yaw < 1 ? 'fine aim' : 'nothing'}`,
        `ArrowRight ${held('ArrowRight', (input) => input.read().yaw > 0) ? 'turn right' : 'nothing'}`,
      ].join(' · ');
    },
  },
  {
    id: 'KB-11',
    requirement: 'the numeric keypad\'s Enter has a code of its own; the game\'s Enter (start, resume, launch) takes it too',
    source: 'https://www.w3.org/TR/uievents-code/ numpad section, "NumpadEnter"',
    expected: { [ALL]: 'confirm' },
    check: () => pressDoes('NumpadEnter', 'Enter'),
  },
  {
    id: 'KB-12',
    requirement: 'MetaLeft and MetaRight are the OS key (Command); macOS sends no keyup for a key let go while it is held',
    source: 'https://www.w3.org/TR/uievents-code/ "MetaLeft": "The Windows, ⌘, Command or other OS symbol key."',
    expected: { [ALL]: 'W let go, Shift held' },
    check: () => {
      const { input, press } = harness();
      press('KeyW', 'w', { hold: true });
      press('ShiftLeft', 'Shift', { hold: true });
      press('MetaLeft', 'Meta', { metaKey: true });
      const keys = (input as unknown as { keys: Set<string> }).keys;
      return `W ${keys.has('KeyW') ? 'held' : 'let go'}, Shift ${keys.has('ShiftLeft') ? 'held' : 'let go'}`;
    },
  },
  {
    id: 'KB-13',
    requirement: 'one key, one name in each language: the flight school\'s keycap and the sheet name Space alike',
    source: 'UNBELEGT: no external rule; the game\'s own consistency (the same key named the same everywhere)',
    expected: {
      en: 'flight school Space, Click · sheet Space / Click',
      de: 'flight school Leertaste, Klick · sheet Leertaste / Klick',
      es: 'flight school Espacio, Clic · sheet Espacio / Clic',
      fr: 'flight school Espace, Clic · sheet Espace / Clic',
    },
    check: (variant) =>
      inLocale(variant as Locale, () => {
        const layout = new KeyLayout();
        return `flight school ${caps('fire', layout)} · sheet ${sheetKeys('Fire laser', layout)}`;
      }),
  },
  {
    id: 'KB-14',
    requirement: 'on a layout that prints , and . on keys the game binds by their place, the DJ\'s songs move to the places of the US , and ., and their labels name those keys as the layout prints them; the keys printing , and . keep what their places do',
    source: 'kbdlayout.info KBDDV (US Dvorak: the place of W prints ",", of E ".", of US , "w", of US . "v") and French BÉPO (bepo.fr: the place of G prints ",", of V ".", of US , "g", of US . "h"); UI Events code "Comma", "Period"',
    expected: {
      'US Dvorak, Chromium': 'its , nothing · its . overdrive · Comma songBack · Period songNext · sheet W / V',
      'fr BÉPO, Chromium': 'its , torpedo · its . nothing · Comma songBack · Period songNext · sheet G / H',
    },
    check: (variant) => {
      const prints = MOVED_DJ[variant];
      const layout = new KeyLayout();
      layout.learn(new Map(Object.entries(prints)));
      const at = (print: string) => Object.keys(prints).find((code) => prints[code] === print)!;
      const does = (code: string) => {
        const { actions, press } = harness(layout);
        press(code, prints[code]);
        return actions.join(', ') || 'nothing';
      };
      const song = 'Previous / next song (the game master as DJ)';
      return `its , ${does(at(','))} · its . ${does(at('.'))} · Comma ${does('Comma')} · Period ${does('Period')} · sheet ${sheetKeys(song, layout)}`;
    },
  },
  {
    id: 'KM-01',
    requirement: 'getLayoutMap() tells what the layout prints at each code (Chromium only; rejected where the keyboard-map policy forbids it); without it, the keys the Host presses tell, and the layouts they leave in question; until then a key is named by its place',
    source: 'https://wicg.github.io/keyboard-map/ §2.3.1 (MDN box: "Firefox None Safari None Chrome 69+"), §4.1 ("The default allowlist for this feature is "self"."); UI Events KeyboardEvent.key',
    expected: {
      'fr AZERTY, Chromium': 'KeyW Z · KeyA Q · KeyZ W · KeyQ A',
      'fr AZERTY, Firefox, Safari: the place of W pressed, printing z': 'KeyW Z · KeyA Q · KeyZ W · KeyQ A',
      'de QWERTZ, Firefox, Safari: the place of Z pressed, printing y': 'KeyW W · KeyA A · KeyZ Y · KeyQ Q',
      'map refused, nothing pressed': 'KeyW key above S · KeyA key left of S · KeyZ key left of X · KeyQ key right of Tab',
    },
    check: (variant) => {
      const layout = new KeyLayout();
      if (variant === 'fr AZERTY, Chromium') layout.learn(new Map(Object.entries(PRINTS['fr AZERTY'])));
      if (variant.startsWith('fr AZERTY, Firefox')) layout.observe('KeyW', 'z');
      if (variant.startsWith('de QWERTZ')) layout.observe('KeyZ', 'y');
      if (variant.startsWith('map refused')) layout.learn(null);
      return names(layout, ['KeyW', 'KeyA', 'KeyZ', 'KeyQ']);
    },
  },
  {
    id: 'KM-02',
    requirement: 'the labels follow a change of the layout: the map read again (the window\'s focus, layoutchange), a key pressed that prints otherwise than learned',
    source: 'https://wicg.github.io/keyboard-map/ §3.1: "When the user agent detects that the current keyboard layout has changed, then it MUST fire a layoutchange event"',
    expected: {
      'Chromium: US, then the AZERTY map read again': 'KeyW W then Z · redrawn',
      'Firefox, Safari: the place of W printed w, then z': 'KeyW W then Z · KeyA A then Q',
    },
    check: (variant) => {
      const layout = new KeyLayout();
      if (variant.startsWith('Chromium')) {
        layout.learn(new Map(Object.entries(PRINTS['en-US QWERTY'])));
        const [before, version] = [layout.name('KeyW'), layout.version];
        layout.learn(new Map(Object.entries(PRINTS['fr AZERTY'])));
        return `KeyW ${before} then ${layout.name('KeyW')} · ${layout.version > version ? 'redrawn' : 'kept'}`;
      }
      layout.observe('KeyW', 'w');
      const [w, a] = [layout.name('KeyW'), layout.name('KeyA')];
      layout.observe('KeyW', 'z');
      return `KeyW ${w} then ${layout.name('KeyW')} · KeyA ${a} then ${layout.name('KeyA')}`;
    },
  },
  {
    id: 'KM-03',
    requirement: 'the controls sheet names every key as printed on the Host\'s keyboard',
    source: 'UI Events code §1 (a code names a place) with the layouts of KB-02 to KB-05',
    expected: {
      'fr AZERTY, Chromium': 'Mouse / Arrows | Z | Space / Click | S | X (hold) | Q / D | R / F | Q D R F twice | Shift | T | E | G | W | V / Right click | B (hold) | K (hold) | C | M | , / . | Esc / P | Tab (hold) | F1',
      'de QWERTZ, Chromium': 'Mouse / Arrows | W | Space / Click | S | X (hold) | A / D | R / F | A D R F twice | Shift | T | E | G | Y | V / Right click | B (hold) | K (hold) | C | M | , / . | Esc / P | Tab (hold) | F1',
    },
    check: (variant) =>
      sheetRows('keyboard', layoutOf(variant))
        .map((row) => shown(row.keys))
        .join(' | '),
  },
  {
    id: 'KM-04',
    requirement: 'the Pilot\'s Handbook names every key as printed on the Host\'s keyboard, in its lists and its text, in every language',
    source: 'as KM-03',
    expected: {
      'fr AZERTY, Chromium, its list': 'Mouse / Arrows | Z | Space / Click | S | X (hold) | Q / D | R / F | Q D R F twice | Shift | T | E | G | W | B (hold) | K (hold) | V / Right click | C | M | , / . | Esc / P | Tab (hold) | F1',
      'de QWERTZ, Chromium, its list': 'Mouse / Arrows | W | Space / Click | S | X (hold) | A / D | R / F | A D R F twice | Shift | T | E | G | Y | B (hold) | K (hold) | V / Right click | C | M | , / . | Esc / P | Tab (hold) | F1',
      'fr AZERTY, Chromium, its text': 'T X Z S Z',
      'every language': 'de es fr keep every key\'s mark',
    },
    check: (variant) => {
      if (variant === 'every language') {
        // a translation may name the keys in another order, never fewer or others
        const lost = Object.entries(CATALOGS).filter(([, catalog]) => Object.entries(catalog).some(([text, translated]) => marks(text) !== marks(translated)));
        return lost.length === 0 ? "de es fr keep every key's mark" : `lost in ${lost.map(([locale]) => locale).join(' ')}`;
      }
      const layout = layoutOf(variant.replace(/, its \w+$/, ''));
      if (variant.endsWith('its list')) return HANDBOOK_LISTS[0].map(([keys]) => shown(nameKeys(keys, layout))).join(' | ');
      const prose = [...HANDBOOK.matchAll(/<p data-i18n>([\s\S]*?)<\/p>/g)].map((p) => p[1]).filter((p) => p.includes('data-key='));
      return prose.flatMap((p) => [...nameKeys(p, layout).matchAll(/data-key="\w+">([^<]*)</g)].map((m) => m[1])).join(' ');
    },
  },
  {
    id: 'KM-05',
    requirement: 'the HUD\'s keys and the flight school\'s keycaps name every key as printed on the Host\'s keyboard',
    source: 'as KM-03',
    expected: {
      'fr AZERTY, Chromium': 'drive Z · slide Q, D · dodge Q Q, D D · decoy W · autopilot T · overdrive E · hook V, Right click · torpedo G',
      'fr AZERTY, Firefox, Safari': 'drive Z · slide Q, D · dodge Q Q, D D · decoy W · autopilot T · overdrive E · hook V, Right click · torpedo G',
    },
    check: (variant) => {
      const layout = layoutOf(variant);
      return (['drive', 'slide', 'dodge', 'decoy', 'autopilot', 'overdrive', 'hook', 'torpedo'] as const).map((command) => `${command} ${caps(command, layout)}`).join(' · ');
    },
  },
  {
    id: 'KM-06',
    requirement: 'a label names every bound key as printed, punctuation too: , and . follow what the key prints, so their label holds on every layout',
    source: 'https://kbdlayout.info/kbdfr/: the places of , and . print ; and : on AZERTY',
    expected: Object.fromEntries(LAYOUT_NAMES.map((name) => [`${name}, Chromium`, 'sheet , / . · the keys printing , and .: songBack, songNext'])),
    check: (variant) => {
      const name = variant.replace(/, Chromium$/, '');
      const stop = STOP[name];
      return `sheet ${sheetKeys('Previous / next song (the game master as DJ)', layoutOf(variant))} · the keys printing , and .: ${pressDoes(placeOf(name, ','), ',')}, ${pressDoes(stop.code, '.', stop.shift)}`;
    },
  },
  {
    id: 'TC-01',
    requirement: 'the touch controls: what each button and stick does, as the sheet and the handbook name them',
    source: 'UNBELEGT: no external standard governs the game\'s touch buttons (nipplejs is a dependency, not a specification)',
    expected: { [ALL]: 'external' },
    external: 'no source binds the touch controls; their rows are the game\'s own choice, kept alike in the sheet (src/input/sheet.ts) and the handbook by hand',
  },
];
