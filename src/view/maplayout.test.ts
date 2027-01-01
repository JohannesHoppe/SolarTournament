import { afterEach, describe, expect, it } from 'vitest';
import { type Locale, LOCALES, setLocale, t } from '../i18n/i18n';
import { HUNT_PLACES, type HuntPlace } from '../campaign/finds';
import { MAP_PLACES } from '../campaign/starmap';
import { AU_KM, positionOf } from '../campaign/orrery';
import { arenaById } from '../world/arenas';
import { bow, boxOf, type Camera, cameraFor, flight, type Frame, homeOf, inFrame, LEVELS, levelOf, moonsOf, moved, type Name, onScreen, opening, placeAt, planetAt, PLANETS, scaleOf, setNames, sight, type Spot, spotOf, zoomed } from './maplayout';

const frameOf = (width: number, height: number): Frame => {
  const unit = Math.min(1.35, Math.max(0.62, Math.min(width / 1200, height / 860)));
  return { cx: width / 2, cy: height / 2, reach: Math.min(width, height) / 2 - 34 * unit, unit, width, height };
};
const FRAME = frameOf(1200, 860);
const level = (id: string): Camera => ({ x: 0, y: 0, span: LEVELS.find((one) => one.id === id)!.span });
const away = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));

afterEach(() => setLocale('en'));

describe("the star map's geometry", () => {
  it('has the sun in the middle and every planet at its true distance and angle from it', () => {
    for (const id of ['inner', 'outer']) {
      const camera = level(id);
      const { sun, planets } = sight(camera, FRAME);
      expect([sun.x, sun.y]).toEqual([FRAME.cx, FRAME.cy]);
      expect(planets.length).toBeGreaterThanOrEqual(4);
      for (const planet of planets) {
        const [x, y] = positionOf(planet.planet.id);
        expect(away(planet, sun) / scaleOf(camera, FRAME)).toBeCloseTo(Math.sqrt(x * x + y * y), 9);
      }
    }
    // turned as a whole: Earth and Mars stand as far apart as they do out there
    const [[ex, ey], [mx, my]] = [positionOf('earth'), positionOf('mars')];
    const [[tx, ty], [ux, uy]] = [planetAt('earth'), planetAt('mars')];
    expect(away({ x: tx, y: ty }, { x: ux, y: uy })).toBeCloseTo(away({ x: ex, y: ey }, { x: mx, y: my }), 9);
  });

  it('shows the inner planets apart, then melts them into the sun, and the moons into their planet', () => {
    const inner = sight(level('inner'), FRAME);
    expect(inner.planets.map(({ id }) => id)).toEqual(expect.arrayContaining(['mercury', 'venus', 'earth', 'mars']));
    expect(inner.places.map(({ place }) => place)).toEqual(expect.arrayContaining(['mercury', 'venus', 'boneyard', 'rheasilvia', 'occator', 'wall']));
    const outer = sight(level('outer'), FRAME);
    expect(outer.planets.map(({ id }) => id)).toEqual(['jupiter', 'saturn', 'uranus', 'neptune']);
    expect(outer.sun.holds).toEqual(expect.arrayContaining(['mercury', 'phobos', 'boneyard', 'occator']));
    expect(outer.planets.find(({ id }) => id === 'jupiter')!.holds.sort()).toEqual(['callisto', 'europa', 'ganymede', 'io']);
    expect(outer.places.map(({ place }) => place)).toEqual(expect.arrayContaining(['pluto', 'haumea', 'derelict']));
    const edge = sight(level('edge'), FRAME);
    expect(edge.sun.holds).toEqual(expect.arrayContaining(['pluto', 'haumea', 'derelict']));
    expect(edge.planets).toEqual([]);
    expect(edge.places.map(({ place }) => place)).toEqual(expect.arrayContaining(['eris', 'lantern', 'granary', 'hole']));
  });

  it('stands every place on its own, in the frame and clear of the other worlds, in the sight it is flown to', () => {
    for (const frame of [FRAME, frameOf(870, 720), frameOf(390, 390), frameOf(2000, 1300)])
      for (const place of HUNT_PLACES) {
        const seen = sight(cameraFor(place), frame);
        const spot = seen.places.find((one) => one.place === place)!;
        expect(spot, `${place} ${frame.width}`).toBeDefined();
        expect(inFrame(spot, frame), `${place} ${frame.width}`).toBe(true);
        for (const other of [...seen.planets.filter(({ id }) => id !== MAP_PLACES[place].planet), ...seen.places.filter((one) => one.place !== place)]) expect(away(spot, other), `${place} × ${other.id} ${frame.width}`).toBeGreaterThan(spot.radius + (other.id === 'saturn' && place === 'rings' ? 0 : other.radius) - 1);
        // from every other sight it is found in its planet or the sun
        for (const { id } of LEVELS) expect(spotOf(place, sight(level(id), frame))).toBeDefined();
      }
  });

  it('keeps the moons at their true distances from their planet', () => {
    const camera = moonsOf('jupiter');
    const { planets, places } = sight(camera, FRAME);
    const jupiter = planets.find(({ id }) => id === 'jupiter')!;
    for (const [place, km] of [['io', 421_800], ['europa', 671_100], ['ganymede', 1_070_400], ['callisto', 1_882_700]] as const)
      expect((away(places.find((one) => one.place === place)!, jupiter) / scaleOf(camera, FRAME)) * AU_KM).toBeCloseTo(km, -2);
  });

  it('opens where the story goes on, and always with that place in sight', () => {
    expect(opening(null, null, FRAME)).toEqual(level('outer'));
    expect(opening('boneyard', 'rheasilvia', FRAME)).toEqual(level('inner'));
    expect(opening('phobos', 'callisto', FRAME)).toEqual(level('outer'));
    expect(opening('callisto', 'europa', FRAME)).toEqual(cameraFor('europa'));
    expect(opening('pluto', 'eris', FRAME)).toEqual(level('edge'));
    for (const from of HUNT_PLACES) for (const next of HUNT_PLACES) expect(inFrame(spotOf(next, sight(opening(from, next, FRAME), FRAME)), FRAME), `${from} → ${next}`).toBe(true);
    // on a phone the sun would swallow Jupiter in the sight of the whole: closer, until it stands on its own
    const phone = frameOf(390, 390);
    expect(spotOf('ganymede', sight(level('outer'), phone)).id).toBe('sun');
    expect(spotOf('ganymede', sight(opening('phobos', 'ganymede', phone), phone)).id).toBe('jupiter');
  });

  it('flies from sight to sight without a jump, by way of the whole between two planets', () => {
    const jump = (from: Camera, to: Camera) => {
      const at = flight(from, to);
      expect(at(0)).toEqual(from);
      const end = at(1);
      for (const key of ['x', 'y', 'span'] as const) expect(end[key]).toBeCloseTo(to[key], 9);
      let last = from;
      for (let k = 1; k <= 400; k++) {
        const next = at(k / 400);
        expect(next.span / last.span).toBeLessThan(1.2);
        expect(next.span / last.span).toBeGreaterThan(1 / 1.2);
        expect(away(next, last) / Math.min(next.span, last.span)).toBeLessThan(0.2);
        last = next;
      }
    };
    jump(level('inner'), level('edge'));
    jump(level('outer'), moonsOf('jupiter'));
    jump(moonsOf('mars'), level('inner'));
    jump(moonsOf('jupiter'), moonsOf('saturn'));
  });

  it('zooms about what lies under the pointer, down to a planet’s moons and out to the edge', () => {
    let camera = level('outer');
    const [x, y] = onScreen(planetAt('saturn'), camera, FRAME);
    // a few pixels off the planet's middle all the way
    for (let k = 0; k < 40; k++) camera = zoomed(camera, 1.3, x + 6, y - 5, FRAME);
    expect(onScreen(planetAt('saturn'), camera, FRAME)[0]).toBeCloseTo(x, 6);
    for (let k = 0; k < 90; k++) camera = zoomed(camera, 1 / 1.3, 5, 5, FRAME);
    expect(camera.span).toBeLessThanOrEqual(700);
    expect(Math.sqrt(camera.x * camera.x + camera.y * camera.y)).toBeLessThanOrEqual(LEVELS[2].span + 1e-9);
    const dragged = moved(level('inner'), 100, -50, FRAME);
    const [sx, sy] = onScreen([0, 0], dragged, FRAME);
    expect(sx).toBeCloseTo(FRAME.cx + 100, 9);
    expect(sy).toBeCloseTo(FRAME.cy - 50, 9);
  });

  it('finds room for every name in every language, clear of the others and of the page’s panels', () => {
    // Michroma runs some 0.72 em a letter at 13.9, the line under it 0.52 em at 12, a sign of jobs under both
    const nameOf = (place: HuntPlace, spot: Spot, language: Locale): Name => {
      setLocale(language);
      const world = MAP_PLACES[place].world;
      return { spot, width: Math.max(t(arenaById(place)!.name).length * 13.9 * 0.72, (world ? t(world).length : 0) * 12 * 0.52), height: 17 + (world ? 15 : 0) + 20 };
    };
    // the title, what the Host needs with his thought, the buttons at the foot
    const panels = [
      { left: 30, top: 22, right: 400, bottom: 110 },
      { left: 20, top: 610, right: 620, bottom: 800 },
      { left: 20, top: 810, right: 580, bottom: 860 },
      { left: 760, top: 800, right: 1180, bottom: 840 },
    ];
    const wrong: string[] = [];
    for (const language of LOCALES)
      for (const camera of [...LEVELS.map(({ id }) => level(id)), ...PLANETS.map(({ id }) => moonsOf(id)).filter(({ span }) => span), cameraFor('iapetus')]) {
        const seen = sight(camera, FRAME);
        const shown = seen.places.filter((spot) => inFrame(spot, FRAME));
        const names = shown.map((spot) => nameOf(spot.place, spot, language));
        const sides = setNames(names, [seen.sun, ...seen.planets, ...seen.places], panels, FRAME);
        const boxes = names.map((name, k) => ({ id: name.spot.id, ...boxOf(name, sides[k]!, FRAME.unit) }));
        boxes.forEach((a, k) => {
          for (const b of [...boxes.slice(k + 1), ...panels.map((panel, n) => ({ id: `panel ${n}`, ...panel }))]) if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) wrong.push(`${language} ${a.id} × ${b.id} at ${camera.span.toPrecision(3)}`);
        });
      }
    expect([...new Set(wrong)]).toEqual([]);
  });

  it('leaves out a planet’s name only where there is no room for it', () => {
    const spot: Spot = { id: 'a', x: 600, y: 400, radius: 10 };
    const wall = { left: 0, top: 0, right: 1200, bottom: 860 };
    expect(setNames([{ spot, width: 60, height: 14, optional: true }], [], [wall], FRAME)).toEqual([null]);
    expect(setNames([{ spot, width: 60, height: 14 }], [], [wall], FRAME)[0]).not.toBeNull();
    expect(setNames([{ spot, width: 60, height: 14, optional: true }], [], [], FRAME)).toEqual(['right']);
  });

  it('bows the way from rim to rim, never into a world, and draws none between places that stand as one', () => {
    const seen = sight(level('inner'), FRAME);
    const [from, to] = [spotOf('boneyard', seen), spotOf('occator', seen)];
    const [x, y, , , ex, ey] = bow(from, to)!;
    expect(away({ x, y }, from)).toBeGreaterThan(from.radius);
    expect(away({ x: ex, y: ey }, to)).toBeGreaterThan(to.radius);
    const outer = sight(level('outer'), FRAME);
    expect(bow(spotOf('io', outer), spotOf('europa', outer))).toBeNull();
  });

  it('knows which planet a moon circles, and the sight of the whole each place is in', () => {
    expect(homeOf('titan')).toBe('saturn');
    expect(homeOf('occator')).toBeNull();
    expect(levelOf('titan')).toEqual(level('outer'));
    expect(levelOf('hole')).toEqual(level('edge'));
    const [px, py] = planetAt('mars');
    const [x, y] = placeAt('phobos');
    expect(away({ x, y }, { x: px, y: py }) * AU_KM).toBeCloseTo(9378, 0);
  });
});
