import { type SoilKind, soilTile } from './soil';

/** Bakes the soil's tile of the kind it is sent (see world/soil, soilTexture) and hands its buffer back, not copied. */
self.onmessage = (event: MessageEvent<SoilKind>) => {
  const tile = soilTile(event.data);
  self.postMessage(tile, { transfer: [tile.buffer] });
};
