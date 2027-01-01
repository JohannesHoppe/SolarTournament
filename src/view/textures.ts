import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { Randomizer } from '../random';

/** A canvas to draw a texture on (square without a height), with its 2D context. */
export function canvas(width: number, height = width): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return [element, element.getContext('2d')!];
}

/** A drawn canvas as a color texture. */
export function toTexture(element: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * A material whose pictures go on past their edges, to be laid on at a tile of so many units (see
 * boxUv in view/surfaces): one that ends there would draw its last pixels out into stripes.
 */
export function repeating<M extends THREE.Material>(material: M): M {
  const { map, roughnessMap, metalnessMap, bumpMap, normalMap } = material as unknown as THREE.MeshStandardMaterial;
  for (const texture of [map, roughnessMap, metalnessMap, bumpMap, normalMap]) {
    if (!texture?.image || (texture.wrapS === THREE.RepeatWrapping && texture.wrapT === THREE.RepeatWrapping)) continue;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.needsUpdate = true;
  }
  return material;
}

/** A square texture of `size` texels, each texel's red, green and blue (0 to 1) from `texel` (written into its `rgb`), opaque; a color texture unless `linear` (a normal map's). */
export function pixelTexture(size: number, texel: (x: number, y: number, rgb: [number, number, number]) => void, linear = false): THREE.CanvasTexture {
  const [element, context] = canvas(size);
  const image = context.createImageData(size, size);
  const rgb: [number, number, number] = [0, 0, 0];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      texel(x, y, rgb);
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) image.data[i + c] = Math.round(255 * Math.min(1, Math.max(0, rgb[c])));
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = linear ? new THREE.CanvasTexture(element) : toTexture(element);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Fetches the picture at `url` of the site onto `material`, which shows its plain color until it is there. */
export function hangPicture(material: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial, url: string) {
  if (typeof Image === 'undefined') return;
  new THREE.TextureLoader().load(url, (map) => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    material.map = map;
    material.color.set(0xffffff);
    material.needsUpdate = true;
  });
}

/** A round glow fading to transparent black, colored by the gradient stops. */
export function radialTexture(stops: [number, string][], size = 256): THREE.CanvasTexture {
  const [element, ctx] = canvas(size);
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return toTexture(element);
}

/** Particle of fire and sparks: white-hot core, soft falloff. Rendered additively. */
export function sparkTexture(): THREE.CanvasTexture {
  return radialTexture([
    [0, '#ffffff'],
    [0.15, '#fff1d0'],
    [0.4, 'rgba(255, 190, 120, 0.45)'],
    [1, 'rgba(0, 0, 0, 0)'],
  ], 128);
}

/**
 * A shower of sparks off a bare wire's end, caught in one instant: thin bright streaks shot out of
 * the middle and bending down as they fall, each white at its head and orange behind, over a small
 * hot point; on black, for additive blending.
 */
export function sparkBurstTexture(): THREE.CanvasTexture {
  const size = 256;
  const [element, ctx] = canvas(size);
  const rng = new Randomizer(4711);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = 'round';
  // thrown down and to the side, away from the bare end: most of them slow, a few far
  for (let k = 0; k < 18; k++) {
    const angle = rng.range(-0.12, 0.72) * Math.PI;
    const far = rng.nextFloat();
    const speed = 18 + 100 * far * far;
    // where the spark is a share t of its way out, falling as it flies (px)
    const at = (t: number) => [size / 2 + cos(angle) * speed * t, size / 2 + sin(angle) * speed * t * 0.8 + 34 * t * t] as const;
    const from = rng.range(0.1, 0.6);
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      const [x0, y0] = at(from + (1 - from) * (i / steps));
      const [x1, y1] = at(from + (1 - from) * ((i + 1) / steps));
      const heat = (i + 1) / steps;
      ctx.strokeStyle = `rgba(255, ${Math.round(110 + 130 * heat)}, ${Math.round(30 + 170 * heat * heat)}, ${(0.25 + 0.75 * heat).toFixed(2)})`;
      ctx.lineWidth = 0.8 + 1.4 * heat;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }
  const hot = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, 16);
  hot.addColorStop(0, 'rgba(255, 246, 225, 1)');
  hot.addColorStop(0.3, 'rgba(255, 190, 110, 0.5)');
  hot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = hot;
  ctx.fillRect(0, 0, size, size);
  return toTexture(element);
}

/** A thruster's cold gas: a soft white blob on black for additive blending, without a hot core, tinted where it is drawn (see view/effects, Jets). */
export function gasTexture(): THREE.CanvasTexture {
  return radialTexture([
    [0, '#e6e6e6'],
    [0.3, '#737373'],
    [0.65, '#1c1c1c'],
    [1, '#000000'],
  ], 64);
}

/** Particle of smoke and vapor: a lumpy puff made of overlapping soft blobs. */
export function smokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const [element, ctx] = canvas(size);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.random() * size * 0.12;
    const x = size / 2 + cos(angle) * distance;
    const y = size / 2 + sin(angle) * distance;
    // blobs stay inside the canvas, so the puff never shows a square edge; together they stay
    // below full white, so the center never clips into a flat disc with a hard rim
    const radius = size * (0.16 + Math.random() * 0.14);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.07)');
    gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  return toTexture(element);
}

/** A drawer of textures drawn once and kept, each by its key; where nothing can be drawn (the unit tests in Node), an empty texture. */
export function keeper() {
  const kept = new Map<string, THREE.Texture>();
  return (key: string, draw: () => THREE.Texture) => {
    let texture = kept.get(key);
    if (!texture) kept.set(key, (texture = typeof document === 'undefined' ? new THREE.Texture() : draw()));
    return texture;
  };
}
