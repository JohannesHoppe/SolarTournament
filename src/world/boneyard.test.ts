import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { flatGrid, groundMaterial, landTone, type Tone } from './boneyard';

/** A tone that tells the point it was read at: red the world's x in km, green its z. */
const where: Tone = (x, z, color) => color.setRGB(x / 20000, z / 20000, 0.5);

/** The shader of a standard material as three.js hands it to onBeforeCompile, after the material's own patch. */
function compiled(material: THREE.MeshStandardMaterial) {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

describe('a ground in the tone of the land beyond it', () => {
  it('takes the land\'s tone at every vertex, read where the vertex lies in the world', () => {
    const geometry = flatGrid(new THREE.Vector3(40000, 1000, 40000), 10000);
    const material = new THREE.MeshStandardMaterial();
    // built in other axes: the world's x is the geometry's z, its z the geometry's -x shifted by 2 km
    landTone(geometry, material, where, new THREE.Box2(new THREE.Vector2(-40000, -40000), new THREE.Vector2(40000, 40000)), 6000, (x, z) => [z, 40000 - x]);
    const position = geometry.getAttribute('position');
    const color = geometry.getAttribute('color');
    expect(color.count).toBe(position.count);
    expect(material.vertexColors).toBe(true);
    for (let i = 0; i < position.count; i++) {
      expect(color.getX(i)).toBeCloseTo(position.getZ(i) / 20000, 5);
      expect(color.getY(i)).toBeCloseTo((40000 - position.getX(i)) / 20000, 5);
    }
  });

  it('fades the sun\'s shadow out over the band inside its rim, where the land beyond lies under it', () => {
    const material = new THREE.MeshStandardMaterial();
    landTone(flatGrid(new THREE.Vector3(80000, 1000, 80000), 20000), material, where, new THREE.Box2(new THREE.Vector2(-80000, -70000), new THREE.Vector2(80000, 90000)), 12000);
    expect(material.defines).toMatchObject({ LAND_TONE: '', RIM_MIN: 'vec2( -80000.0, -70000.0 )', RIM_MAX: 'vec2( 80000.0, 90000.0 )', RIM_FADE: '12000.0' });
    const shader = compiled(material);
    expect(shader.vertexShader).toContain('vRimAt = position.xz;');
    expect(shader.fragmentShader).toContain('varying vec2 vRimAt;');
    // the directional light's shadow scaled by the fade: three.js's lighting chunk still names it as the patch expects
    expect(shader.fragmentShader).not.toContain('#include <lights_fragment_begin>');
    expect(shader.fragmentShader).toContain('directionalLightShadow.shadowIntensity * rimShadow');
    expect(shader.fragmentShader).toContain('smoothstep( 0.0, RIM_FADE, min( rimIn.x, rimIn.y ) )');
  });

  it('fades it on the ground as the places build it, whose own patch has written the lights out', () => {
    const material = groundMaterial(0xffffff, 0.04);
    landTone(flatGrid(new THREE.Vector3(4000, 100, 4000), 2000), material, where, new THREE.Box2(new THREE.Vector2(-4000, -4000), new THREE.Vector2(4000, 4000)), 600);
    const shader = compiled(material).fragmentShader;
    expect(shader).toContain('directionalLightShadow.shadowIntensity * rimShadow');
    expect(shader).toContain('* ragged');
    expect(shader.indexOf('float rimShadow')).toBeLessThan(shader.indexOf('* rimShadow'));
  });

  it('keeps the material\'s own patch of the shader', () => {
    const material = new THREE.MeshStandardMaterial();
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  // own patch');
    };
    landTone(flatGrid(new THREE.Vector3(4000, 100, 4000), 2000), material, where, new THREE.Box2(new THREE.Vector2(-4000, -4000), new THREE.Vector2(4000, 4000)), 600);
    expect(compiled(material).fragmentShader).toContain('// own patch');
  });
});
