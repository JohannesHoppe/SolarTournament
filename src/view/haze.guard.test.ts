import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, tsFiles } from '../test/sources';

/**
 * The haze reaches a material's shader through the prototype's onBeforeCompile (see installHaze):
 * a material with an onBeforeCompile of its own replaces it, and unless that one calls
 * hazeUniforms its shader still holds the haze's code with nothing bound to it, so in a planet's
 * air what it draws never fades. This scans every such assignment in `src/` for the call: in the
 * hook itself, through the hook it chains (`compile`), or in a named function that makes it.
 */
const SELF = 'src/view/haze.guard.test.ts';
/** Hooks named rather than written out, each calling hazeUniforms itself; and a twin taking its material's hook as it is. */
const NAMED = ['hullShader', 'material.onBeforeCompile'];
/** How many lines of a hook are searched for the call. */
const REACH = 4;

/** The assignments in `text` whose hook does not take the haze, as `line: text`. */
function unhazed(text: string): string[] {
  const lines = text.split('\n');
  const found: string[] = [];
  lines.forEach((line, i) => {
    const hook = line.match(/\.onBeforeCompile = (.*)$/);
    if (!hook) return;
    const rhs = hook[1].replace(/;$/, '').trim();
    if (NAMED.includes(rhs)) return;
    // a depth material draws into the sun's shadow map, where there is no haze
    if (/new THREE\.MeshDepthMaterial\(/.test(lines[i - 1] ?? '')) return;
    const body = lines.slice(i, i + REACH + 1).join('\n');
    if (!/hazeUniforms\(|\bcompile\(/.test(body)) found.push(`${i + 1}: ${line.trim()}`);
  });
  return found;
}

describe('the haze in materials of their own', () => {
  it('reaches every material whose onBeforeCompile replaces the prototype’s', () => {
    const found: string[] = [];
    for (const file of tsFiles('src', SELF)) {
      if (file.endsWith('.test.ts')) continue;
      found.push(...unhazed(readFileSync(join(ROOT, file), 'utf8')).map((hit) => `${file}:${hit}`));
    }
    expect(found).toEqual([]);
  });

  it('finds a hook without it', () => {
    expect(unhazed('  material.onBeforeCompile = (shader) => {\n    shader.vertexShader = x;\n  };')).toHaveLength(1);
    expect(unhazed('  material.onBeforeCompile = (shader) => {\n    hazeUniforms(shader, material);\n  };')).toEqual([]);
    expect(unhazed('  material.onBeforeCompile = () => {};')).toHaveLength(1);
  });
});
