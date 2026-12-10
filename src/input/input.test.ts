import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from './input';

/** The keyboard part of an Input, without a page: its held keys and its key handler. */
function keyboard() {
  const input = Object.create(Input.prototype) as Input;
  const state = input as unknown as { keys: Set<string>; steering: boolean; handler: (action: string) => void; lastPush: { x: number; y: number }; lastTap: object };
  state.keys = new Set();
  state.steering = true;
  const actions: string[] = [];
  state.handler = (action) => actions.push(action);
  state.lastPush = { x: 0, y: 0 };
  state.lastTap = { axis: '', sign: 0, at: -Infinity };
  const press = (code: string, down: boolean, metaKey = false, key = '') =>
    (input as unknown as { onKey(e: object, down: boolean): void }).onKey({ code, key, metaKey, repeat: false, isComposing: false, keyCode: 0, target: null, preventDefault() {} }, down);
  return { keys: state.keys, press, actions };
}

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
});
