import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { SMOKE, smokeIn, SMOKE_DEPTH } from '../world/shafts';

/**
 * The lit smoke under a room's lamps (world/shafts), laid into the picture after the scene: each
 * lamp's cone is summed along the line of sight only as far as what stands there, read from the
 * scene's own depth. Smoke behind a head never lies over the face before it: a veil like that
 * lifts every shadow, and skin looks like plastic. In rooms in person only.
 */
export class SmokePass extends Pass {
  private readonly glow = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly quad: FullScreenQuad;
  private readonly was = new THREE.Color();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
  ) {
    super();
    // drawn into the scene's own picture, whose depth is still read after it
    this.needsSwap = false;
    this.enabled = false;
    this.quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { glow: { value: this.glow.texture } },
        vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
        fragmentShader: 'uniform sampler2D glow;\nvarying vec2 vUv;\nvoid main() { gl_FragColor = vec4( texture2D( glow, vUv ).rgb, 1.0 ); }',
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    );
  }

  setSize(width: number, height: number) {
    this.glow.setSize(width, height);
    SMOKE_DEPTH.size.value.set(width, height);
  }

  render(renderer: THREE.WebGLRenderer, _writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const cones = smokeIn(this.scene);
    if (!cones.length || !readBuffer.depthTexture) return;
    const { camera } = this;
    SMOKE_DEPTH.depth.value = readBuffer.depthTexture;
    SMOKE_DEPTH.range.value.set(camera.near, camera.far);
    const { autoClear } = renderer;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.was);
    renderer.setRenderTarget(this.glow);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.setClearColor(this.was, alpha);
    renderer.autoClear = false;
    // a depth can only be read while nothing is drawn against it: the cones into a picture of their own, then that into the scene's
    const { mask } = camera.layers;
    camera.layers.set(SMOKE);
    for (const cone of cones) renderer.render(cone, camera);
    camera.layers.mask = mask;
    renderer.setRenderTarget(readBuffer);
    this.quad.render(renderer);
    renderer.autoClear = autoClear;
    // never bound for reading while the next picture's scene is drawn into it
    SMOKE_DEPTH.depth.value = null;
  }
}
