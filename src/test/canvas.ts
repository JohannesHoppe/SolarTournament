import { vi } from 'vitest';

/**
 * A document whose canvases draw nothing, for the tests in Node that build what the scene shows:
 * every 2D context call is taken and does nothing, the pixels read back are blank. What such a
 * test checks is how a scene is built (its meshes, materials, extents, colliders), never what a
 * canvas would have painted. `stubCanvas()` puts it on the global scope, `vi.unstubAllGlobals()`
 * takes it away again (surfaces drawn in view/surfaces stay blank either way: that module
 * decides once, as it loads, whether it can draw).
 */
export function stubCanvas() {
  vi.stubGlobal('document', { createElement: () => blankCanvas(), createElementNS: () => blankCanvas() });
  vi.stubGlobal('Path2D', class {});
}

function imageData(width: number, height = width) {
  return { width, height, data: new Uint8ClampedArray(Math.max(1, width * height * 4)) };
}

function blankCanvas() {
  const element: Record<string, unknown> = { width: 300, height: 150, style: {} };
  const known: Record<string, unknown> = {
    canvas: element,
    createImageData: (w: number | { width: number; height: number }, h?: number) => (typeof w === 'number' ? imageData(w, h) : imageData(w.width, w.height)),
    getImageData: (_x: number, _y: number, w: number, h: number) => imageData(w, h),
    measureText: (text: string) => ({ width: text.length * 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createPattern: () => ({}),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  };
  const context = new Proxy(known, {
    get: (target, key) => (key in target ? target[key as string] : () => {}),
    set: (target, key, value) => {
      target[key as string] = value;
      return true;
    },
  });
  element.getContext = () => context;
  element.toDataURL = () => '';
  element.addEventListener = () => {};
  return element;
}
