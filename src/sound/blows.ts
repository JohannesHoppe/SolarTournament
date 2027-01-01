/**
 * What strikes, scrapes or grips the hull, as its pilot hears it through the frames: recordings of
 * real steel, stone, cable and gas (public/assets/sounds/hull, cut by tools/sounds/places.ts),
 * played through the hull's muffling like every other sound of the ship (see SoundEngine.play).
 */
export const BLOWS = [
  // a clamp letting go of a decoy
  'clonk',
  // rock or ground against the hull
  'thud',
  // steel on steel, and two ships ramming
  'clang',
  'ram',
  // through a sheet of junk
  'crunch',
  // the belly over the ground
  'scrape',
  // the harpoon's barbs biting, and the cable tearing
  'bite',
  'snap',
  // a dodge's thrusters, and the overdrive's shove
  'gust',
  'burn',
] as const;
export type BlowName = (typeof BLOWS)[number];
