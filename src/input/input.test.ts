import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from './input';
import { KeyLayout } from './keys';
import { sheetRows } from './sheet';

/**
 * The keyboard part of an Input, without a page: its held keys and its key handler; with a
 * `layout`, every key pressed is learned by it first, as watchKeyboardLayout does on the page.
 */
function keyboard(layout?: KeyLayout) {
  const input = Object.create(Input.prototype) as Input;
  const state = input as unknown as { keys: Set<string>; steering: boolean; handler: (action: string) => void; lastPush: { x: number; y: number }; lastTap: object; layout?: KeyLayout };
  state.keys = new Set();
  state.steering = true;
  state.layout = layout;
  const actions: string[] = [];
  state.handler = (action) => actions.push(action);
  state.lastPush = { x: 0, y: 0 };
  state.lastTap = { axis: '', sign: 0, at: -Infinity };
  const press = (code: string, down: boolean, metaKey = false, key = '') => {
    if (down) layout?.observe(code, key, { metaKey });
    (input as unknown as { onKey(e: object, down: boolean): void }).onKey({ code, key, metaKey, repeat: false, isComposing: false, keyCode: 0, target: null, preventDefault() {} }, down);
  };
  return { keys: state.keys, press, actions };
}

/**
 * What a layout prints, unshifted, at the places that matter here: US Dvorak (, and . at the
 * places of W and E, the US , and . places printing w and v) and French BÉPO (, and . at the
 * places of G and V, the US , and . places printing g and h).
 */
const DVORAK: Record<string, string> = { KeyW: ',', KeyE: '.', KeyA: 'a', KeyS: 'o', KeyD: 'e', KeyG: 'i', KeyV: 'k', KeyM: 'm', Comma: 'w', Period: 'v' };
const BEPO: Record<string, string> = { KeyW: 'é', KeyE: 'p', KeyA: 'a', KeyS: 'u', KeyD: 'i', KeyG: ',', KeyV: '.', KeyM: 'q', Quote: 'm', Comma: 'g', Period: 'h' };
/** The sheet's keys of the DJ's songs, their markup gone. */
const djKeys = (layout: KeyLayout) => sheetRows('keyboard', layout).find((row) => row.text === 'Previous / next song (the game master as DJ)')!.keys.replace(/<[^>]*>/g, '');

describe('the keyboard', () => {
  beforeEach(() => {
    for (const name of ['HTMLElement', 'HTMLInputElement', 'HTMLButtonElement', 'HTMLAnchorElement']) vi.stubGlobal(name, class {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lets go of a key released while Command was held, as macOS sends no keyup for it', () => {
    const { keys, press } = keyboard();
    press('KeyW', true);
    press('ShiftLeft', true);
    expect(keys.has('KeyW')).toBe(true);
    // Command down, W let go unseen, Command up
    press('MetaLeft', true, true);
    press('MetaLeft', false, false);
    expect(keys.has('KeyW')).toBe(false);
    expect(keys.has('ShiftLeft')).toBe(true);
  });

  it('does not hold a key pressed together with Command', () => {
    const { keys, press } = keyboard();
    press('KeyS', true, true);
    expect(keys.has('KeyS')).toBe(false);
  });

  it('works the radio only by keys it does not bind by their place', () => {
    const { keys, press, actions } = keyboard();
    // US Dvorak: the place of W prints , and the place of V prints k; French BÉPO: the place of V prints .
    press('KeyW', true, false, ',');
    press('KeyV', true, false, '.');
    expect(actions).toEqual([]);
    expect(keys.has('KeyW')).toBe(true);
    // the keys that print , . and m where nothing is bound by place still work the radio
    press('Comma', true, false, ',');
    press('Period', true, false, '.');
    press('Semicolon', true, false, 'm');
    expect(actions).toEqual(['songBack', 'songNext', 'radio']);
  });

  for (const [name, prints, back, next] of [
    ['US Dvorak', DVORAK, 'W', 'V'],
    ['French BÉPO', BEPO, 'G', 'H'],
  ] as const) {
    /** The places of the US , and . pressed as the layout prints them give the DJ's songs, named as they print. */
    const songsAtPlaces = (layout: KeyLayout, { press, actions }: ReturnType<typeof keyboard>) => {
      actions.length = 0;
      press('Comma', true, false, prints.Comma);
      press('Period', true, false, prints.Period);
      expect(actions).toEqual(['songBack', 'songNext']);
      expect(djKeys(layout)).toBe(`${back} / ${next}`);
    };

    it(`gives the DJ's songs on ${name} to the places of the US , and ., named as the keyboard prints them there, with the layout map`, () => {
      const layout = new KeyLayout();
      layout.learn(new Map(Object.entries(prints)));
      const keys = keyboard(layout);
      // the keys printing , and . do what their places do (Dvorak's E the overdrive, BÉPO's G the torpedo), never the DJ's songs
      for (const code of ['KeyW', 'KeyE', 'KeyG', 'KeyV']) keys.press(code, true, false, prints[code]);
      expect(keys.actions).toEqual(['overdrive', 'torpedo']);
      songsAtPlaces(layout, keys);
    });

    it(`gives the DJ's songs on ${name} to the same places without a layout map, once the keys printing , and . were pressed`, () => {
      const layout = new KeyLayout();
      const keys = keyboard(layout);
      // nothing known yet: , and . are the keys printing them
      expect(djKeys(layout)).toBe(', / .');
      const comma = Object.keys(prints).find((code) => prints[code] === ',')!;
      const stop = Object.keys(prints).find((code) => prints[code] === '.')!;
      keys.press(comma, true, false, ',');
      keys.press(stop, true, false, '.');
      expect(keys.actions).not.toContain('songBack');
      expect(keys.actions).not.toContain('songNext');
      // the places named by the right Shift until they are pressed, then as they print
      expect(djKeys(layout)).toBe('third key left of right Shift / second key left of right Shift');
      songsAtPlaces(layout, keys);
    });
  }

  it('leaves the places of the US , and . alone where the keys printing , and . are not bound by their place (AZERTY prints ; and : there)', () => {
    const layout = new KeyLayout();
    layout.learn(new Map(Object.entries({ KeyW: 'z', KeyM: ',', Comma: ';', Period: ':' })));
    const { press, actions } = keyboard(layout);
    press('Comma', true, false, ';');
    press('Period', true, false, ':');
    expect(actions).toEqual([]);
    press('KeyM', true, false, ',');
    expect(actions).toEqual(['songBack']);
    expect(djKeys(layout)).toBe(', / .');
  });
});
