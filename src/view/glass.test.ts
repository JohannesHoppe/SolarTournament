import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GLASS_GLINT, paneGlass } from './glass';

/** The material's fragment shader and uniforms as its hooks leave them for the compiler. */
function compiled(material: THREE.MeshStandardMaterial) {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return shader;
}

describe('glass', () => {
  it('is never metal, mirrors its place and holds the sun’s glint', () => {
    const dark = paneGlass({ color: 0x0b0d10 });
    expect(dark.metalness).toBe(0);
    expect(dark.envMap).not.toBeNull();
    expect(dark.transparent).toBe(false);
    expect(dark.depthWrite).toBe(true);
    expect(compiled(dark).uniforms.glintMost.value).toBe(GLASS_GLINT);
    expect(compiled(dark).fragmentShader).not.toContain('totalSpecular * ( 1.0 /');
  });
  it('keeps what it mirrors at full strength however clear it is', () => {
    const clear = paneGlass({ color: 0xffffff, opacity: 0.2, glint: 1.5 });
    expect(clear.transparent).toBe(true);
    expect(clear.depthWrite).toBe(false);
    const { fragmentShader, uniforms } = compiled(clear);
    expect(uniforms.glintMost.value).toBe(1.5);
    expect(uniforms).toHaveProperty('mirrorShipCount');
    // the light it mirrors is reckoned before the line and the line stands before the pixel is written
    const line = fragmentShader.indexOf('outgoingLight += totalSpecular * ( 1.0 /');
    expect(line).toBeGreaterThan(fragmentShader.indexOf('vec3 outgoingLight ='));
    expect(line).toBeLessThan(fragmentShader.indexOf('#include <opaque_fragment>'));
    expect(clear.customProgramCacheKey()).not.toBe(paneGlass({ color: 0xffffff }).customProgramCacheKey());
  });
});
