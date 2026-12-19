import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Crowd, idleMaterial, idleOf, type Member } from './crowd';

/** A figure as tools/people writes one: its body and its clothes as two parts, what it holds a third, its idle in the body node's extras. */
function figure(idle: Record<string, unknown> | null = { idle: 'lift', elbow: [0.2, 1.1, 0], lift: [1, 0, 0, 1.2], bow: [0, 1, 0] }) {
  const root = new THREE.Group();
  const shape = () => {
    const geometry = new THREE.BoxGeometry(0.4, 1.7, 0.3).translate(0, 0.85, 0);
    const count = geometry.attributes.position.count;
    geometry.setAttribute('_arm', new THREE.BufferAttribute(new Float32Array(count).fill(0.5), 1));
    geometry.setAttribute('_chest', new THREE.BufferAttribute(new Float32Array(count).fill(0.25), 1));
    return geometry;
  };
  const body = new THREE.Mesh(shape(), new THREE.MeshStandardMaterial({ name: 'gala_body' }));
  if (idle) body.userData = idle;
  const cloth = new THREE.Mesh(shape(), new THREE.MeshStandardMaterial({ name: 'gala_cloth' }));
  const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22), new THREE.MeshStandardMaterial({ name: 'extra_glass' }));
  flute.position.set(0.25, 1.1, 0.2);
  root.add(body, cloth, flute);
  return root;
}

const members = (n: number, tint?: number): Member[] => Array.from({ length: n }, (_, k) => ({ figure: 'gala', at: new THREE.Vector3(k * 30, 0, 0), facing: k, tint }));

describe('the crowd', () => {
  it('reads a figure’s idle from its node’s extras, and takes a figure that tells nothing for one standing still', () => {
    const spec = idleOf(figure());
    expect(spec.idle).toBe('lift');
    expect(spec.elbow.toArray()).toEqual([0.2, 1.1, 0]);
    expect(spec.lift.toArray()).toEqual([1, 0, 0, 1.2]);
    expect(spec.bow.toArray()).toEqual([0, 1, 0]);
    const none = idleOf(figure(null));
    expect(none.idle).toBe('still');
    expect(none.lift.w).toBe(0);
    expect(idleOf(figure({ idle: 'dance', elbow: 'x' })).idle).toBe('still');
    // the slumped drunk breathes slow and heavy, and does nothing else
    const heavy = idleMaterial(new THREE.MeshStandardMaterial(), idleOf(figure({ idle: 'heavy' })), { value: 0 });
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '#include <beginnormal_vertex>\n#include <begin_vertex>', fragmentShader: '' };
    heavy.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.uniforms.idleKind.value).toBe(4);
    expect(shader.vertexShader).toContain('if (!heavy) transformed.x');
  });

  it('draws each part of a figure once for all its members, an instance each, where each stands', () => {
    const crowd = new Crowd([], () => Promise.reject(new Error('none')));
    crowd.add(figure(), members(5, 0x6a1424));
    const parts = crowd.root.children as THREE.InstancedMesh[];
    expect(parts).toHaveLength(3);
    for (const part of parts) expect(part.count).toBe(5);
    const placed = new THREE.Matrix4();
    parts[0].getMatrixAt(3, placed);
    const at = new THREE.Vector3().setFromMatrixPosition(placed);
    expect(at.toArray()).toEqual([90, 0, 0]);
    // a figure built in meters, stood in world units of 5 cm
    expect(new THREE.Vector3().setFromMatrixScale(placed).x).toBeCloseTo(20);
  });

  it('wears each member’s tint on the clothes alone, never on the skin or the glass', () => {
    const crowd = new Crowd([], () => Promise.reject(new Error('none')));
    crowd.add(figure(), members(2, 0x6a1424));
    const [body, cloth, flute] = crowd.root.children as THREE.InstancedMesh[];
    expect(body.instanceColor).toBeNull();
    expect(flute.instanceColor).toBeNull();
    const color = new THREE.Color();
    cloth.getColorAt(1, color);
    expect(color.getHex()).toBe(0x6a1424);
    // a member without a tint keeps the cloth's own grey
    const plain = new Crowd([], () => Promise.reject(new Error('none')));
    plain.add(figure(), members(1));
    (plain.root.children[1] as THREE.InstancedMesh).getColorAt(0, color);
    expect(color.getHex()).toBe(0xffffff);
  });

  it('hands the idle its shares of each point, a part without them none, and a phase of its own to each member', () => {
    const crowd = new Crowd([], () => Promise.reject(new Error('none')));
    crowd.add(figure(), members(4));
    const [body, , flute] = crowd.root.children as THREE.InstancedMesh[];
    expect(body.geometry.getAttribute('idleArm').getX(0)).toBe(0.5);
    expect(body.geometry.getAttribute('idleChest').getX(0)).toBe(0.25);
    expect(body.geometry.getAttribute('_arm')).toBeUndefined();
    expect(flute.geometry.getAttribute('idleArm').getX(0)).toBe(0);
    const phases = body.geometry.getAttribute('idlePhase') as THREE.InstancedBufferAttribute;
    expect(phases.count).toBe(4);
    for (let k = 0; k < 4; k++) expect(phases.getX(k)).toBeGreaterThanOrEqual(0);
    // what it holds is taken where it is held, its node's place baked in
    flute.geometry.computeBoundingBox();
    expect(flute.geometry.boundingBox!.getCenter(new THREE.Vector3()).toArray().map((v) => Math.round(v * 100) / 100)).toEqual([0.25, 1.1, 0.2]);
  });

  it('moves every part on one clock, its idle written into the part’s shader before the figure is placed', () => {
    const clock = { value: 0 };
    const spec = idleOf(figure());
    const source = new THREE.MeshStandardMaterial({ name: 'gala_body' });
    const material = idleMaterial(source, spec, clock);
    expect(material).not.toBe(source);
    expect(material.name).toBe('gala_body');
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: 'void main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>\n}', fragmentShader: '' };
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.uniforms.idleTime).toBe(clock);
    expect(shader.uniforms.idleKind.value).toBe(2);
    expect(shader.vertexShader).toContain('attribute float idlePhase');
    expect(shader.vertexShader.indexOf('idleBend = idleAngle')).toBeLessThan(shader.vertexShader.indexOf('transformed = idleElbow'));
    expect(material.customProgramCacheKey()).toBe('idle');
    const crowd = new Crowd([], () => Promise.reject(new Error('none')));
    crowd.animate(0.5);
    crowd.animate(0.25);
    expect(crowd.time).toBe(0.75);
  });

  it('fetches each figure once for all its members, and lets one that fails to come stay away', async () => {
    const asked: string[] = [];
    const crowd = new Crowd([...members(3), { figure: 'waiter', at: new THREE.Vector3(), facing: 0 }], (name) => {
      asked.push(name);
      return name === 'gala' ? Promise.resolve(figure()) : Promise.reject(new Error('missing'));
    });
    const warn = console.warn;
    console.warn = () => {};
    await new Promise((resolve) => setTimeout(resolve, 0));
    console.warn = warn;
    expect(asked.sort()).toEqual(['gala', 'waiter']);
    expect(crowd.root.children).toHaveLength(3);
    expect(crowd.root.userData.members).toBe(3);
  });

  it('throws the lamps’ shadows as it moves and takes them, and says when a figure’s members have come in', () => {
    let arrived = 0;
    const crowd = new Crowd([], () => Promise.reject(new Error('none')), () => arrived++);
    crowd.add(figure(), members(2));
    expect(arrived).toBe(1);
    for (const part of crowd.root.children as THREE.InstancedMesh[]) {
      expect([part.castShadow, part.receiveShadow]).toEqual([true, true]);
      expect(part.customDepthMaterial).toBeInstanceOf(THREE.MeshDepthMaterial);
    }
    // the shadow's depth taught the same idle: the turn reckoned before the point, no normal in its shader
    const depth = (crowd.root.children[0] as THREE.InstancedMesh).customDepthMaterial!;
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: '' };
    depth.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.uniforms.idleTime).toBeDefined();
    expect(shader.vertexShader.indexOf('float idleBend = idleAngle')).toBeLessThan(shader.vertexShader.indexOf('transformed = idleElbow'));
    expect(depth.customProgramCacheKey()).toBe('idle-depth');
    // its clock is the crowd's
    crowd.animate(2);
    expect(shader.uniforms.idleTime.value).toBe(2);
  });
});
