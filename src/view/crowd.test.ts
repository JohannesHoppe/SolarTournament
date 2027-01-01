import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Crowd, RiggedFar, idleMaterial, idleOf, type Member } from './crowd';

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

/** The parts of a crowd's first figure in full, an instanced mesh each, and its coarse shape. */
const drawnAs = (crowd: Crowd, k: number) => crowd.root.children[0].children[k] as THREE.Group;
const partsOf = (crowd: Crowd) => drawnAs(crowd, 0).children as THREE.InstancedMesh[];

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
    const parts = partsOf(crowd);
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
    const [body, cloth, flute] = partsOf(crowd);
    expect(body.instanceColor).toBeNull();
    expect(flute.instanceColor).toBeNull();
    const color = new THREE.Color();
    cloth.getColorAt(1, color);
    expect(color.getHex()).toBe(0x6a1424);
    // a member without a tint keeps the cloth's own grey
    const plain = new Crowd([], () => Promise.reject(new Error('none')));
    plain.add(figure(), members(1));
    partsOf(plain)[1].getColorAt(0, color);
    expect(color.getHex()).toBe(0xffffff);
  });

  it('hands the idle its shares of each point, a part without them none, and a phase of its own to each member', () => {
    const crowd = new Crowd([], () => Promise.reject(new Error('none')));
    crowd.add(figure(), members(4));
    const [body, , flute] = partsOf(crowd);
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
    expect(material.customProgramCacheKey()).toBe('idle-person');
    const crowd = new Crowd([], () => Promise.reject(new Error('none')));
    crowd.animate(0.5);
    crowd.animate(0.25);
    expect(crowd.time).toBe(0.75);
  });

  it('prints a body up to its ring and lays a dead ship’s frost over whoever lies in it, each a program of its own', () => {
    const compiled = (material: THREE.Material) => {
      const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
      material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
      return shader;
    };
    const spec = idleOf(figure());
    const printing = idleMaterial(new THREE.MeshStandardMaterial({ name: 'gala_body' }), spec, { value: 0 }, false, true);
    expect(printing.side).toBe(THREE.DoubleSide);
    expect(compiled(printing).fragmentShader).toContain('if (vUnder < 0.0) discard;');
    const cold = new THREE.MeshStandardMaterial({ name: 'toma_body' });
    cold.userData.hoar = 0.12;
    const frosted = idleMaterial(cold, spec, { value: 0 });
    const shader = compiled(frosted);
    expect(shader.uniforms.hoarAmount.value).toBe(0.12);
    expect(shader.uniforms.hoarScale.value).toBe(20);
    for (const part of ['float hoar = ', 'float spark = ', 'vec3 grain = ']) expect(shader.fragmentShader).toContain(part);
    expect(new Set([printing, frosted, idleMaterial(new THREE.MeshStandardMaterial({ name: 'gala_body' }), spec, { value: 0 })].map((material) => material.customProgramCacheKey())).size).toBe(3);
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
    expect(partsOf(crowd)).toHaveLength(3);
    expect(crowd.root.userData.members).toBe(3);
  });

  it('throws the lamps’ shadows as it moves and takes them, and says when a figure’s members have come in', () => {
    let arrived = 0;
    const crowd = new Crowd([], () => Promise.reject(new Error('none')), () => arrived++);
    crowd.add(figure(), members(2));
    expect(arrived).toBe(1);
    for (const part of partsOf(crowd)) {
      expect([part.castShadow, part.receiveShadow]).toEqual([true, true]);
      expect(part.customDepthMaterial).toBeInstanceOf(THREE.MeshDepthMaterial);
    }
    // the shadow's depth taught the same idle: the turn reckoned before the point, no normal in its shader
    const depth = partsOf(crowd)[0].customDepthMaterial!;
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: 'void main() {\n#include <begin_vertex>\n}', fragmentShader: '' };
    depth.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.uniforms.idleTime).toBeDefined();
    expect(shader.vertexShader.indexOf('float idleBend = idleAngle')).toBeLessThan(shader.vertexShader.indexOf('transformed = idleElbow'));
    expect(depth.customProgramCacheKey()).toBe('idle-depth');
    // its clock is the crowd's
    crowd.animate(2);
    expect(shader.uniforms.idleTime.value).toBe(2);
  });

  it('draws whoever stands far off as one coarse shape, whoever is out of view not at all, and everybody in full for the contact shadows', () => {
    const crowd = new Crowd([], () => Promise.reject(new Error('none')));
    const at = (x: number, z: number, tint?: number): Member => ({ figure: 'gala', at: new THREE.Vector3(x, 0, z), facing: 0, tint });
    // 5 m ahead, a long way ahead, and behind
    crowd.add(figure(), [at(0, -100), at(0, -20000, 0x6a1424), at(0, 400)]);
    const standing = crowd.root.children[0] as THREE.LOD;
    const near = partsOf(crowd);
    const far = drawnAs(crowd, 1).children[0] as THREE.InstancedMesh;
    const camera = new THREE.PerspectiveCamera(60, 2, 1, 1e5);
    camera.position.y = 30;
    camera.updateMatrixWorld();
    standing.update(camera);
    for (const part of near) expect(part.count).toBe(1);
    expect(far.count).toBe(1);
    const place = new THREE.Matrix4();
    far.getMatrixAt(0, place);
    expect(place.elements[14]).toBe(-20000);
    // the far one's tint goes with it, and is worn on the clothes alone (its shader's share)
    const tint = far.geometry.getAttribute('memberTint');
    expect(new THREE.Color(tint.getX(0), tint.getY(0), tint.getZ(0)).getHex()).toBe(0x6a1424);
    // turned round, only the one behind is seen
    camera.rotation.y = Math.PI;
    camera.updateMatrixWorld();
    standing.update(camera);
    expect(near[0].count).toBe(1);
    near[0].getMatrixAt(0, place);
    expect(place.elements[14]).toBe(400);
    expect(drawnAs(crowd, 1).visible).toBe(false);
    standing.update(new THREE.OrthographicCamera());
    expect(near[0].count).toBe(3);
  });

  it('takes a figure out of the room and brings it in again, before and after it has come', () => {
    const crowd = new Crowd([], () => Promise.reject(new Error()));
    crowd.show('gala', false);
    crowd.add(figure(), members(2), 'gala');
    crowd.add(figure(), members(1), 'miner');
    expect(crowd.root.children.map(({ visible }) => visible)).toEqual([false, true]);
    crowd.show('gala', true);
    crowd.show('miner', false);
    expect(crowd.root.children.map(({ visible }) => visible)).toEqual([true, false]);
  });

  it('draws a rigged dancer in full close by, as its coarse shape on the same bones far off, and not at all out of view', () => {
    const geometry = new THREE.CapsuleGeometry(0.25, 1.3, 12, 32).translate(0, 0.9, 0);
    const count = geometry.attributes.position.count;
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
    const full = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
    const bone = new THREE.Bone();
    full.bind(new THREE.Skeleton([bone]));
    const person = new THREE.Group().add(bone, full);
    person.scale.setScalar(20);
    const camera = new THREE.PerspectiveCamera(60, 2, 1, 1e5);
    camera.updateMatrixWorld();
    const lod = new RiggedFar(person);
    const far = lod.children[0] as THREE.SkinnedMesh;
    expect(lod.parent).toBe(person);
    expect(far.skeleton).toBe(full.skeleton);
    expect(far.geometry.getAttribute('skinWeight').getX(0)).toBe(1);
    const seen = (z: number) => {
      person.position.set(0, 0, z);
      lod.update(camera);
      return [full.visible, far.visible];
    };
    expect(seen(-100)).toEqual([true, false]);
    expect(seen(-20000)).toEqual([false, true]);
    expect(seen(400)).toEqual([false, false]);
  });
});
