import * as THREE from 'three';
import { hazeUniforms } from './haze';
import { glintHeld } from './skylight';
import { shine } from './surfaces';

/** The most the sun's glint on glass shines (linear, a white wall in the sun about 1): glass in the look guide's surface classes. */
export const GLASS_GLINT = 2.5;

/** How one kind of glass departs from a clean dark pane; `opacity` under 1 for glass that shows what is behind it. */
export interface GlassLook {
  color: THREE.ColorRepresentation;
  opacity?: number;
  roughness?: number;
  reflection?: number;
  glint?: number;
  side?: THREE.Side;
  vertexColors?: boolean;
}

/**
 * What a clear pane throws back is not thinned by its clearness: a dome one sees through still
 * mirrors the sky and flashes in the sun as strongly as a dark one. The blending multiplies the
 * whole of a pixel by its opacity, so the mirrored light is divided by it before.
 */
const CLEAR_MIRROR = /* glsl */ `
  outgoingLight += totalSpecular * ( 1.0 / max( diffuseColor.a, 0.02 ) - 1.0 );
  #include <opaque_fragment>`;

/**
 * Glass, wherever it is: no metal, smooth, mirroring the place it is in with the ships flying past
 * (see view/mirror, view/shipmirror), hardly at all seen head on and like a mirror along the pane,
 * the sun's glint in it held.
 */
export function paneGlass({ color, opacity = 1, roughness = 0.08, reflection = 1.2, glint = GLASS_GLINT, side = THREE.FrontSide, vertexColors = false }: GlassLook): THREE.MeshStandardMaterial {
  const clear = opacity < 1;
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMap: shine(), envMapIntensity: reflection, side, vertexColors, transparent: clear, opacity, depthWrite: !clear });
  if (clear) {
    material.onBeforeCompile = (shader) => {
      hazeUniforms(shader, material);
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', CLEAR_MIRROR);
    };
    material.customProgramCacheKey = () => 'clear-glass';
  }
  return glintHeld(material, glint);
}
