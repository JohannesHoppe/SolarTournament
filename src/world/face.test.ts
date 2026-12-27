import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { charonFace, dysnomiaFace, earthFace, erisFace, type Face, granaryFace, haumeaFace, lanternFace, neptuneFace, paintFace, paintFaces, skyBody, uranusFace } from './face';

const round = new THREE.Vector3(1, 1, 1);
const small = (face: Face): Face => ({ ...face, size: 48 });
const FACES: [string, Face][] = [
  ['Haumea', haumeaFace(new THREE.Vector3(0, 0, 1))],
  ['Eris', erisFace()],
  ['Dysnomia', dysnomiaFace()],
  ['Charon', charonFace()],
  ['Granary', granaryFace()],
  ['Neptune', neptuneFace()],
  ['Uranus', uranusFace()],
  ['Lantern', lanternFace()],
  ['Earth', earthFace()],
];

/** The mean of a painted face's color, 0..255. */
const mean = (color: Uint8Array) => color.reduce((sum, value, i) => (i % 4 === 3 ? sum : sum + value), 0) / ((color.length * 3) / 4);

describe('the faces of the worlds in a sky', () => {
  it.each(FACES)('%s is no plain ball, and is painted alike from its seed', (_, face) => {
    const { color } = paintFace(small(face), round);
    expect(new Set(color.filter((_, i) => i % 4 === 0)).size).toBeGreaterThan(5);
    expect(paintFace(small(face), round).color).toEqual(color);
  });

  it('closes without a seam where the longitudes meet', () => {
    for (const [name, face] of FACES.slice(5)) {
      const { color, width, height } = paintFace(small(face), round);
      let [seam, inside] = [0, 0];
      for (let j = 0; j < height; j++) {
        seam += Math.abs(color[j * width * 4] - color[(j * width + width - 1) * 4]);
        inside += Math.abs(color[(j * width + 40) * 4] - color[(j * width + 41) * 4]);
      }
      expect(seam, name).toBeLessThan(inside * 3 + height * 4);
    }
  });

  it('turns every normal out of the body, a stretched one’s too', () => {
    const axes = new THREE.Vector3(1, 0.44, 0.73);
    // the sphere three.js builds: the texel's own place on it
    const { normal, width, height } = paintFace(small(haumeaFace(new THREE.Vector3(0, 0, 1))), axes);
    const at = new THREE.Vector3();
    const n = new THREE.Vector3();
    const places = new THREE.SphereGeometry(1, width, height).attributes;
    for (let i = 0; i < places.position.count; i += 7) {
      const [u, v] = [places.uv.getX(i), places.uv.getY(i)];
      if (v < 0.05 || v > 0.95) continue;
      const k = Math.min(height - 1, Math.floor(v * height)) * width + (Math.floor(u * width) % width);
      n.set(normal[k * 4] / 127.5 - 1, normal[k * 4 + 1] / 127.5 - 1, normal[k * 4 + 2] / 127.5 - 1);
      expect(n.length()).toBeCloseTo(1, 1);
      // a stretched ball's normal at p · axes runs along p / axes
      at.fromBufferAttribute(places.position, i).divide(axes).normalize();
      expect(at.dot(n)).toBeGreaterThan(0.6);
    }
  });

  it('keeps each world’s own light: Eris the brightest, Lantern all but black', () => {
    const light = Object.fromEntries(FACES.map(([name, face]) => [name, mean(paintFace(small(face), round).color)]));
    expect(Object.entries(light).sort((a, b) => b[1] - a[1])[0][0]).toBe('Eris');
    expect(light.Lantern).toBeLessThan(40);
    expect(light.Dysnomia).toBeLessThan(light.Charon);
  });

  it('paints a face once, when its place is entered', () => {
    const body = skyBody(new THREE.Vector3(0, 0, -10), 2, small(uranusFace()));
    const place = new THREE.Group().add(body);
    const image = () => body.material.map!.image as { width: number; height: number };
    expect(image().width).toBe(1);
    paintFaces(place);
    const painted = image();
    expect([painted.width, painted.height]).toEqual([96, 48]);
    paintFaces(place);
    expect(image()).toBe(painted);
  });
});
