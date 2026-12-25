import { expect, test } from '@playwright/test';

test("the medium tier, which draws the far tile of the sun's shadows every other frame, draws both tiles without a GL error from its first frame on and whenever their map changes size", async ({ page }) => {
  const glErrors: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('GL_INVALID')) glErrors.push(message.text());
  });
  await page.addInitScript(() => localStorage.setItem('solartournament.quality', JSON.stringify({ choice: 'medium' })));
  await page.goto('/');
  await page.waitForFunction(() => window.game?.graphics, null, { timeout: 60_000 });
  const look = await page.evaluate(async () => {
    const frames = (count: number) => new Promise<void>((resolve) => {
      const next = () => (count-- > 0 ? requestAnimationFrame(next) : resolve());
      next();
    });
    await frames(5);
    // a new map one frame apart, so it falls on a frame of each kind: with the far tile and without
    for (const size of [1024, 2048, 1024, 2048]) {
      window.game.space.setLook(size, 1);
      await frames(size === 1024 ? 2 : 3);
    }
    // what the renderer draws into the map, by the tile: draw calls with the map bound, counted over four frames
    const { renderer, space } = window.game;
    const map = space.sunLight.shadow.map;
    const gl = renderer.getContext();
    const drawn = [0, 0];
    const draws = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'] as const;
    for (const name of draws) {
      const draw = gl[name].bind(gl);
      gl[name] = (...args: unknown[]) => {
        if (renderer.getRenderTarget() === map) {
          const far = gl.getParameter(gl.VIEWPORT)[0] > 0;
          // the frames that hold the far tile cut off whatever is drawn there: that counts for nothing
          if (!far || !gl.getParameter(gl.SCISSOR_TEST)) drawn[far ? 1 : 0]++;
        }
        draw(...args);
      };
    }
    await frames(4);
    return { shadows: window.game.graphics.look.shadows, width: map.width, height: map.height, near: drawn[0] > 0, far: drawn[1] > 0 };
  });
  expect(look).toEqual({ shadows: 2048, width: 4096, height: 2048, near: true, far: true });
  // the browser hands the GL's messages to the console a moment later
  await page.waitForTimeout(1000);
  expect(glErrors).toEqual([]);
});
