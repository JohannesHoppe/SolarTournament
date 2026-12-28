/**
 * Sound effects synthesized at startup. They are what the pilot hears through the own hull
 * (the hull low-pass in `Sound` muffles them further), so they are built from low thumps,
 * rumble and rattle rather than from anything that would need air to travel.
 */
import { exp, pow, sin } from '../detmath';

export function synthesizeSounds(context: BaseAudioContext): Record<'laser' | 'explosion' | 'boost' | 'clonk' | 'clink' | 'shatter', AudioBuffer> {
  return { laser: laser(context), explosion: explosion(context), boost: boost(context), clonk: clonk(context), clink: glass(context, 0.35, 1), shatter: glass(context, 1.1, 34) };
}

/**
 * Thick bottle glass on rock, heard in the room and not through a hull: one knock ringing in a
 * few high, inharmonic partials, or a bottle bursting, the knock and then its shards coming down
 * one after another over `seconds` (`pieces` of them).
 */
function glass(context: BaseAudioContext, seconds: number, pieces: number): AudioBuffer {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(rate * seconds), rate);
  const data = buffer.getChannelData(0);
  for (let n = 0; n < pieces; n++) {
    const first = n === 0;
    // the shards mostly right behind the knock, the last ones late
    const start = first ? 0 : seconds * 0.8 * Math.random() * Math.random();
    const pitch = first ? 1 : 1.3 + 1.7 * Math.random();
    const volume = first ? 0.5 : 0.05 + 0.15 * Math.random();
    const from = Math.round(start * rate);
    for (let i = from; i < data.length; i++) {
      const t = (i - from) / rate;
      if (t > 0.3) break;
      const angle = 2 * Math.PI * pitch * t;
      const ring = sin(angle * 1870) * exp(-t * 26) + 0.6 * sin(angle * 3140) * exp(-t * 34) + 0.35 * sin(angle * 5230) * exp(-t * 52);
      const knock = (Math.random() * 2 - 1) * exp(-t * (first && pieces > 1 ? 45 : 400));
      data[i] += volume * Math.min(1, t / 0.0008) * (0.6 * ring + 0.7 * knock);
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = Math.max(-1, Math.min(1, data[i])) * Math.min(1, (data.length - i) / (rate * 0.03));
  return buffer;
}

/**
 * A clamp letting go of a decoy: the latch's hard knock, the hull's plate ringing a moment in
 * a few inharmonic partials, as struck steel does, and a low thump as the decoy springs free.
 */
function clonk(context: BaseAudioContext): AudioBuffer {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(rate * 0.5), rate);
  const data = buffer.getChannelData(0);
  // the plate's partials (Hz) and how fast each dies away (1/s)
  const partials = [
    [212, 14],
    [347, 18],
    [529, 26],
    [811, 38],
  ];
  const phases = partials.map(() => 0);
  let thump = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    thump += (2 * Math.PI * (70 + 80 * exp(-t * 40))) / rate;
    let ring = 0;
    for (let p = 0; p < partials.length; p++) {
      phases[p] += (2 * Math.PI * partials[p][0]) / rate;
      ring += sin(phases[p]) * exp(-t * partials[p][1]) / (p + 1);
    }
    const knock = (Math.random() * 2 - 1) * exp(-t * 300);
    const attack = Math.min(1, t / 0.002);
    const release = Math.min(1, (data.length - i) / (rate * 0.03));
    data[i] = 0.75 * attack * release * (0.8 * sin(thump) * exp(-t * 12) + 0.6 * ring + 0.6 * knock);
  }
  return buffer;
}

/**
 * A gate's coil pulling the ship through: the hull rings in the magnetic field, a deep thump
 * as the push lands, then a hum that climbs an octave and a fifth and shimmers out.
 */
function boost(context: BaseAudioContext): AudioBuffer {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(rate * 0.9), rate);
  const data = buffer.getChannelData(0);
  let thump = 0;
  let hum = 0;
  let shimmer = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    thump += (2 * Math.PI * (48 + 90 * exp(-t * 18))) / rate;
    // the hum glides from 110 Hz up to 330 Hz while the ship leaves the ring
    const glide = 110 * pow(3, Math.min(1, t / 0.35));
    hum += (2 * Math.PI * glide) / rate;
    shimmer += (2 * Math.PI * glide * 4.02) / rate;
    const body = sin(thump) * exp(-t * 9);
    const coil = (sin(hum) + 0.5 * sin(hum * 2) + 0.25 * sin(hum * 3)) * Math.min(1, t / 0.02) * exp(-t * 3.2);
    const ring = 0.3 * sin(shimmer) * exp(-t * 4) * (0.6 + 0.4 * sin(t * 2 * Math.PI * 14));
    const release = Math.min(1, (data.length - i) / (rate * 0.05));
    data[i] = 0.55 * release * (body + 0.5 * coil + ring);
  }
  return buffer;
}

/** The laser's capacitor bank discharging: a falling thump with a short electric click. */
function laser(context: BaseAudioContext): AudioBuffer {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(rate * 0.45), rate);
  const data = buffer.getChannelData(0);
  let phase = 0;
  let ringPhase = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    const frequency = 55 + 230 * exp(-t * 14);
    phase += (2 * Math.PI * frequency) / rate;
    ringPhase += (2 * Math.PI * 1150) / rate;
    const thump = sin(phase) * exp(-t * 7);
    const ring = 0.25 * sin(ringPhase) * exp(-t * 30);
    const click = (Math.random() * 2 - 1) * exp(-t * 120);
    const attack = Math.min(1, t / 0.003);
    // a short release, so the buffer does not end on a click
    const release = Math.min(1, (data.length - i) / (rate * 0.03));
    data[i] = 0.7 * attack * release * (thump + ring + 0.5 * click);
  }
  return buffer;
}

/** A blast nearby: a deep shock, rumbling hull plates and debris rattling against them. */
function explosion(context: BaseAudioContext): AudioBuffer {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(rate * 2.6), rate);
  const data = buffer.getChannelData(0);
  let brown = 0;
  let phase = 0;
  let rattle = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    brown = (brown + 0.04 * (Math.random() * 2 - 1)) / 1.04;
    phase += (2 * Math.PI * (38 + 30 * exp(-t * 6))) / rate;
    const shock = sin(phase) * exp(-t * 3.5);
    const rumble = brown * 6 * exp(-t * 1.6);
    // debris: random knocks, getting rarer as the cloud passes
    if (Math.random() < 0.0012 * exp(-t * 2.2)) rattle = 0.3 + Math.random() * 0.5;
    rattle *= 0.993;
    const knock = rattle * (Math.random() * 2 - 1);
    const attack = Math.min(1, t / 0.008);
    data[i] = Math.max(-1, Math.min(1, attack * (0.8 * shock + rumble + knock)));
  }
  return buffer;
}
