import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, tsFiles } from '../test/sources';

/**
 * The browser tests, the benchmark and CLAUDE.md's "Testing in the browser" reach into the game
 * through `window.game`, typed as `any` in the page, so the type checker sees none of it. This
 * reads their text and holds `src/game/game.ts` to every member they use, as its source declares
 * it (a field, a method, a getter); it never imports the game, which Node cannot build.
 */
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const GAME = read('src/game/game.ts');

/** The members the browser tests set on the game themselves, which it never declares. */
const THEIRS = new Set(['cheaters', 'reports', 'rivalForTest']);
/**
 * The methods a browser test replaces on the game (`game.fireBattery = () => {}`): the game must
 * call them through the object, in the files named, or the replacement never takes effect.
 */
const PATCHED: Record<string, readonly string[]> = {
  fireBattery: ['src/game/roundworld.ts'],
  updateCamera: ['src/game/game.ts'],
  announceCheater: ['src/net/online.ts'],
};

/** The texts that reach into `window.game`: the browser tests, the benchmark, CLAUDE.md's section on testing in the browser. */
function sources(): string[] {
  const claude = read('CLAUDE.md');
  const from = claude.indexOf('## Testing in the browser');
  const end = claude.indexOf('\n## ', from + 1);
  return [...tsFiles('e2e', '').map(read), read('src/bench.ts'), claude.slice(from, end < 0 ? undefined : end)];
}

/** Every member named after `game.` (or `game?.`), never a file's name (`e2e/game.ts`); with `assigned`, those written (`=`, `+=` and the like, `++`, `--`). */
function members(texts: readonly string[], assigned = false): Set<string> {
  const patterns = assigned
    ? [/(?<![\w/'"`-])game\??\.(?!ts\b)(\w+)\s*(?:(?:[-+*/%]|\?\?|\|\||&&)?=(?![=>])|\+\+|--)/g, /(?:\+\+|--)\s*(?:window\.)?game\??\.(\w+)/g]
    : [/(?<![\w/'"`-])game\??\.(?!ts\b)(\w+)/g];
  const names = new Set<string>();
  for (const text of texts) for (const pattern of patterns) for (const [, name] of text.matchAll(pattern)) if (!THEIRS.has(name)) names.add(name);
  return names;
}

const MODIFIERS = '(?:(?:private|protected|public|readonly|static|async|override|declare)\\s+)*';
/** The line that declares a member of the class (indented two spaces, as the class's body is). */
const declaration = (name: string, kind = '(?:get\\s+|set\\s+)?') => new RegExp(`^  ${MODIFIERS}${kind}${name}\\s*[(:=<!?;]`, 'm');
const method = (name: string) => new RegExp(`^  ${MODIFIERS}${name}\\s*[(<]`, 'm');

describe('the game as the browser tests reach it', () => {
  const used = members(sources());

  it('finds the members the tests use', () => {
    for (const name of ['me', 'ships', 'playSolo', 'fireLaser', 'log', 'timeScale']) expect(used).toContain(name);
    expect(used).not.toContain('ts');
    // written with `=`, `+=` and `++` alike
    for (const name of ['kick', 'rigBeams', 'rocksBroken']) expect(members(sources(), true)).toContain(name);
    expect(members(['++game.a; --window.game.b;'], true)).toEqual(new Set(['a', 'b']));
  });

  it('declares every member the browser tests, the benchmark and CLAUDE.md use', () => {
    const missing = [...used].filter((name) => !declaration(name).test(GAME));
    expect(missing).toEqual([]);
  });

  it('keeps writable what the tests set', () => {
    const fixed = [...members(sources(), true)].filter((name) => {
      if (method(name).test(GAME)) return false;
      if (declaration(name, 'set\\s+').test(GAME)) return false;
      const field = GAME.match(declaration(name, ''));
      return !field || /\breadonly\b/.test(field[0]);
    });
    expect(fixed).toEqual([]);
  });

  it('calls every method a test replaces through the object', () => {
    for (const [name, files] of Object.entries(PATCHED)) {
      expect(members(sources(), true)).toContain(name);
      const through = new RegExp(`\\b(?:this\\.(?:game\\.)?|game\\.)${name}\\(`);
      expect(files.some((file) => through.test(read(file))), name).toBe(true);
    }
  });
});
