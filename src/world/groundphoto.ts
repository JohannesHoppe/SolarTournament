import * as THREE from 'three';

/**
 * A real photograph of a planetary surface, the Moon's valley of Taurus-Littrow as the Lunar
 * Reconnaissance Orbiter's narrow angle camera mapped it (see public/assets/psyche/README.md):
 * small craters, boulders, the scars of their tracks, bright fresh ejecta, its broad shading taken
 * out and its edges made to tile. The worlds' grounds take it sharp (`2k`, see groundMaterial in
 * world/boneyard), the rocks of the fields at half the size (`1k`, see world/rocks), since a rock
 * is seldom seen that large.
 */
const photos = new Map<string, THREE.Texture>();
/** The photograph's mean (an sRGB byte), which stands in until it is there: a ground multiplied by nothing would be black. */
const MEAN = 105;
/** How long after a failed load it is asked for again (ms), twice as long after every further one. */
const RETRY_MS = 4000;

export function groundPhoto(size: '1k' | '2k'): THREE.Texture {
  const kept = photos.get(size);
  if (kept) return kept;
  const texture = new THREE.Texture();
  photos.set(size, texture);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (typeof document === 'undefined') return texture;
  const plain = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
  const g = plain.getContext('2d')!;
  g.fillStyle = `rgb(${MEAN}, ${MEAN}, ${MEAN})`;
  g.fillRect(0, 0, 1, 1);
  const show = (image: TexImageSource) => {
    // of another size than what stood there, so its place on the GPU is made anew
    texture.dispose();
    texture.image = image;
    texture.needsUpdate = true;
  };
  show(plain);
  const load = (pause: number) =>
    void new THREE.ImageLoader().load(`${import.meta.env.BASE_URL}assets/psyche/ground-${size}.jpg`, show, undefined, () => setTimeout(() => load(2 * pause), pause));
  load(RETRY_MS);
  return texture;
}
