import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, tsFiles } from './test/sources';

/**
 * Every shader the game builds compiles as GLSL ES 3.00, which three.js hands WebGL 2: a variable,
 * parameter or function named by one of its keywords or reserved words (`out`, `in`, `sample`,
 * `filter`, …) is a syntax error there, and the driver drops the whole program, so what it draws
 * never shows, without an error in the game's own code. This scans every declaration in the
 * TypeScript of `src/` (the shaders are its strings) for such a name.
 */
const SELF = 'src/glsl.test.ts';
const files = (path: string) => tsFiles(path, SELF);

/** GLSL ES 3.00's keywords and the words it reserves for later (its specification, §3.6), that a shader could take for a name. */
const RESERVED = [
  'attribute', 'const', 'uniform', 'varying', 'layout', 'centroid', 'flat', 'smooth', 'break', 'continue', 'do', 'for', 'while', 'switch', 'case', 'default', 'if', 'else', 'in', 'out', 'inout',
  'true', 'false', 'invariant', 'discard', 'return', 'lowp', 'mediump', 'highp', 'precision', 'struct',
  'coherent', 'volatile', 'restrict', 'readonly', 'writeonly', 'resource', 'atomic_uint', 'noperspective', 'patch', 'sample', 'subroutine', 'common', 'partition', 'active',
  'asm', 'class', 'union', 'enum', 'typedef', 'template', 'this', 'goto', 'inline', 'noinline', 'public', 'static', 'extern', 'external', 'interface',
  'long', 'short', 'double', 'half', 'fixed', 'unsigned', 'superp', 'input', 'output', 'filter', 'sizeof', 'cast', 'namespace', 'using',
];
const TYPES = String.raw`(?:float|int|uint|bool|void|[iub]?vec[234]|mat[234](?:x[234])?|sampler2D|samplerCube)`;
/** A declaration of a variable, parameter or function: its type, then its name. */
const DECLARATION = new RegExp(String.raw`\b${TYPES}\s+(?:(?:lowp|mediump|highp)\s+)?(${RESERVED.join('|')})\s*[=;,)(\[]`, 'g');

describe('GLSL', () => {
  it('names nothing in a shader by a reserved word of GLSL ES 3.00', () => {
    const found: string[] = [];
    for (const file of files('src')) {
      const text = readFileSync(join(ROOT, file), 'utf8');
      for (const match of text.matchAll(DECLARATION)) found.push(`${relative(ROOT, join(ROOT, file))}:${text.slice(0, match.index).split('\n').length}: ${match[0]}`);
    }
    expect(found).toEqual([]);
  });

  // GLSL leaves smoothstep undefined where its first edge is not below its second: a curve that falls is 1.0 - smoothstep(low, high, x)
  it('never calls smoothstep with falling edges', () => {
    const found: string[] = [];
    for (const file of files('src')) {
      for (const [call, from, to] of readFileSync(join(ROOT, file), 'utf8').matchAll(/\bsmoothstep\(\s*(-?[\d.]+)\s*(?:\*\s*\w+\s*)?,\s*(-?[\d.]+)\s*(?:\*\s*\w+\s*)?,/g)) if (Number(from) >= Number(to)) found.push(`${file}: ${call}`);
    }
    expect(found).toEqual([]);
  });

  it('finds such a name', () => {
    expect('  float out = 1.0;'.match(DECLARATION)).not.toBeNull();
    expect('vec3 bend(vec3 sample, float x)'.match(DECLARATION)).not.toBeNull();
    expect('  float spread = 1.0; out vec4 color;'.match(DECLARATION)).toBeNull();
  });
});
