import { bakeBody, type ErodedJob } from './eroded';

/** Bakes the eroded body it is sent (see world/erodedbake) and hands its arrays back, not copied. */
self.onmessage = (event: MessageEvent<ErodedJob>) => {
  const body = bakeBody(event.data);
  self.postMessage(body, { transfer: [body.position.buffer, body.normal.buffer] });
};
