import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

/**
 * The shade in a room's corners and creases (ambient occlusion): where a shelf meets the wall,
 * under a counter's edge, between people and what they lean on, less of the light the room throws
 * back arrives. Reckoned from the picture's own depth right after the scene is drawn
 * (three.js's GTAO, its normals taken from the depth, so the scene is drawn no second time), at
 * a share of the picture's resolution, smoothed, and multiplied into the picture. In rooms in
 * person only: outside there is hardly any light but the sun's, and its shadows do the work.
 */

/** How far a corner's shade reaches (units, 90 cm), and how much of the light it takes at most. */
const REACH = 18;
const STRENGTH = 0.95;
/** It fades out between these distances (units, 20 and 35 m): farther off a corner is a pixel or two wide, and the depth of what lies outside a window too coarse to reckon with. */
const FADE_FROM = 400;
const FADE_TO = 700;

export class OcclusionPass extends Pass {
  private readonly shade: GTAOPass;
  private readonly quad: FullScreenQuad;
  private share = 1;
  private readonly full = new THREE.Vector2(1, 1);

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    super();
    // drawn into the scene's own picture, whose depth the lens and the HUD still read after it
    this.needsSwap = false;
    this.enabled = false;
    // a depth of its own only until the first picture hands it the scene's
    this.shade = new GTAOPass(scene, camera, 1, 1, { depthTexture: new THREE.DepthTexture(1, 1) });
    this.shade.updateGtaoMaterial({ radius: REACH, distanceExponent: 1, thickness: REACH, scale: 2, samples: 16 });
    this.shade.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 8, rings: 2, samples: 16 });
    this.shade.output = GTAOPass.OUTPUT.Off;
    // the shade reckoned fades out with the distance (the shader's own hook for its result)
    this.shade.gtaoMaterial.defines.FRAGMENT_OUTPUT = `vec4(vec3(mix(ao, 1., smoothstep(${FADE_FROM.toFixed(1)}, ${FADE_TO.toFixed(1)}, -viewPos.z))), 1.)`;
    this.quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { shade: { value: this.shade.gtaoMap } },
        vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
        fragmentShader: `uniform sampler2D shade;\nvarying vec2 vUv;\nvoid main() { gl_FragColor = vec4( vec3( mix( 1.0, texture2D( shade, vUv ).r, ${STRENGTH.toFixed(2)} ) ), 1.0 ); }`,
        blending: THREE.MultiplyBlending,
        premultipliedAlpha: true,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
  }

  /** The share of the picture's resolution the shade is reckoned at (see view/quality, `occlusion`), 0 for none. */
  setShare(share: number) {
    if (share === this.share) return;
    this.share = share;
    if (share > 0) this.setSize(this.full.x, this.full.y);
  }

  setSize(width: number, height: number) {
    this.full.set(width, height);
    this.shade.setSize(Math.max(1, Math.round(width * this.share)), Math.max(1, Math.round(height * this.share)));
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    const depth = readBuffer.depthTexture;
    if (!this.share || !depth) return;
    const { gtaoMaterial, pdMaterial } = this.shade;
    gtaoMaterial.uniforms.tDepth.value = pdMaterial.uniforms.tDepth.value = depth;
    this.shade.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    renderer.setRenderTarget(readBuffer);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    this.quad.render(renderer);
    renderer.autoClear = autoClear;
  }
}
