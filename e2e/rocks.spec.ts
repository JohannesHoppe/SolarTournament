import { expect, test } from '@playwright/test';
import { openGame, startSolo } from './game';

/**
 * Once a round runs, three.js finds every object's program at once, never looking it up anew:
 * the belt's instanced rocks draw with materials of their own, not the field's rocks' (an
 * instanced and a plain mesh switching over one material look its program up at every switch),
 * and nothing see-through and two-sided is drawn in two passes (each pass looks it up again).
 * A lookup past three.js's early out is what asks a material for its customProgramCacheKey. A
 * frame may still look one up now and then (a level of detail drawn for the first time), never
 * frame after frame.
 */
test('a deathmatch in the belt looks up no program frame after frame', async ({ page }) => {
  // the software renderer draws a frame of the belt in a second or more on a busy machine
  test.setTimeout(240_000);
  const errors = await openGame(page);
  // this test watches the drawing itself: the scene drawn again
  await page.evaluate(() => delete window.game.composer.render);
  await startSolo(page, 'deathmatch', 'belt');
  await page.evaluate(async () => {
    for (let frame = 0; frame < 20; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  // how many of 30 frames each material looks its program up in
  const looking = await page.evaluate(async () => {
    const game = window.game;
    let frame = 0;
    const seen = new Map<object, { name: string; frames: Set<number> }>();
    for (const scene of [game.scene, game.hudScene]) {
      scene.traverse((object: { name?: string; type?: string; material?: unknown }) => {
        for (const material of ([] as Array<{ type: string; name: string; customProgramCacheKey: () => string }>).concat((object.material ?? []) as never)) {
          if (seen.has(material)) continue;
          const looks = { name: `${object.type} ${object.name} ${material.type} ${material.name}`, frames: new Set<number>() };
          seen.set(material, looks);
          const key = material.customProgramCacheKey;
          material.customProgramCacheKey = function () {
            looks.frames.add(frame);
            return key.call(this);
          };
        }
      });
    }
    for (; frame < 30; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
    return [...seen.values()].filter(({ frames }) => frames.size).map(({ name, frames }) => ({ name, frames: [...frames] }));
  });
  // a material looks its program up when it is first drawn or its lights changed, never frame after frame
  expect(looking.filter(({ frames }) => frames.length > 2)).toEqual([]);
  expect(errors).toEqual([]);
});

/**
 * A rock shades alike however it is drawn: the belt draws its rocks instanced, the field as
 * meshes of their own, and the baked relief map with the detail map laid over it up close
 * (world/rocks, applyRockRelief) must turn with the instance as it turns with the mesh. The same
 * rock, turned the same way, rendered both ways in the test browser, gives the same picture.
 */
test('a rock drawn as an instance shades as the same rock drawn as a mesh', async ({ page }) => {
  await page.goto('/radio.html');
  const result = await page.evaluate(async () => {
    // three.js from the very URL the rock module imports it from, so both share one copy
    const source = await (await fetch('/src/world/rocks.ts')).text();
    const threeUrl = source.match(/from\s+["']([^"']*\/three\.js[^"']*)["']/)![1];
    const THREE = (await import(threeUrl)) as typeof import('three');
    const rocksModule: string = '/src/world/rocks.ts';
    const { createRocks, NEAR_DETAIL } = (await import(rocksModule)) as typeof import('../src/world/rocks');
    const rock = createRocks(NEAR_DETAIL, true)[3];
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true });
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.1, 2.3, 0.4));
    rock.geometry.computeBoundingSphere();
    const camera = new THREE.PerspectiveCamera(40, 1, 1, 1e6);
    camera.position.set(0, 0, rock.geometry.boundingSphere!.radius * 3.2);
    camera.lookAt(0, 0, 0);
    const shot = (object: InstanceType<typeof THREE.Object3D>) => {
      const scene = new THREE.Scene();
      const sun = new THREE.DirectionalLight(0xffffff, 3);
      sun.position.set(1, 0.5, 0.3);
      scene.add(sun, object);
      renderer.render(scene, camera);
      const gl = renderer.getContext();
      const pixels = new Uint8Array(size * size * 4);
      gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels;
    };
    const mesh = rock.clone();
    mesh.quaternion.copy(turn);
    const instanced = new THREE.InstancedMesh(rock.geometry, rock.material, 1);
    instanced.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(), turn, new THREE.Vector3(1, 1, 1)));
    const a = shot(mesh), b = shot(instanced);
    renderer.dispose();
    let difference = 0, lit = 0;
    for (let i = 0; i < a.length; i += 4) {
      difference += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      if (a[i] + a[i + 1] + a[i + 2] > 30) lit++;
    }
    return { lit, difference: difference / Math.max(1, lit) };
  });
  // the rock fills a good part of the picture, and the two pictures agree to a few levels per lit pixel
  expect(result.lit).toBeGreaterThan(500);
  expect(result.difference).toBeLessThan(3);
});
