import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { TAG_IDS } from '../campaign/finds';
import { ALBUM_ROWS, CARDS, type Card } from '../campaign/prints';
import { boxUv, hazardSurface, logoPaint, logoSign, surfaced } from '../view/surfaces';
import { numberAspect, numberTexture } from '../view/lettering';
import { stencilColors } from '../view/logos';
import { paperTexture } from '../view/paper';
import { canvas, toTexture } from '../view/textures';
import { coat, stainless } from './clinic';
import { laid, paintedSteel, sagging, tubeRun, wrappedSign } from './fittings';
import { brandFinish } from './yacht';

/**
 * The shelf in the Host's own cabin aboard Patience (world/bunk; docs/campaign/STORY.md, "Something to collect"): mementos of the
 * road on two boards bolted to the wall of its own, each there once the job it comes
 * from is done, and beside it a rail of small stamped tags, one for every black box of the dead
 * the Host has found (see campaign/finds), under the crew's hand-painted NOT FORGOTTEN. From the
 * lower board hang two books on cords (see campaign/prints): the logbook of the clones' last
 * words, there from the first of them on, and the death album, open, with a card stuck in for
 * each way of dying collected, there from its first card on. Low poly,
 * in a frame of their own (y up, the wall at x = -90, the boards and the rail along z), which the cabin turns and lays along its wall.
 */

/** The wall they hang on (units). */
const WALL = -90;
/** The boards' tops (units over the floor: 1.2 m and 1.9 m) and the stretch of wall they run along (z). */
const LOW = 24.5;
const HIGH = 38.5;
const FROM = -57;
const TO = -21;
/** The rails of tags: their heights (units), their stretch of the wall (z) and how many tags a rail takes. */
const RAILS = [37, 31, 25, 19];
const RAIL_FROM = 22;
const RAIL_TO = 57;
const PER_RAIL = Math.ceil(TAG_IDS.length / RAILS.length);
/** A tag (units: 5.5 by 9 cm) on its short chain, and the vertices each takes in the rail's mesh. */
const TAG = { width: 1.1, height: 1.8, chain: 1.2 };
const TAG_VERTICES = 72;
const SHELF_SEED = 7351;

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
/** A plane (facing +z) turned to face into the room from the wall (+x). */
const intoRoom = (plane: THREE.PlaneGeometry) => rotateY(plane, Math.PI / 2);

/** The books hanging from the lower board: their middles along the wall (z) and their size (units: the logbook 26 by 36 cm, the album open 56 by 38 cm); they clear the crates and the carrier's shard under them. */
const LOGBOOK = { z: -24.5, width: 5.2, height: 7.2 };
const ALBUM = { z: -34, width: 11.2, height: 7.6 };
/** The books' upper edge (units over the floor), their cords going up to the board. */
const BOOKS_TOP = LOW - 2.6;

/** The shelf, built once: its group, each memento by the job it comes from, the rail's tags and the two books with the album's open pages. */
let built: { root: THREE.Group; rail: THREE.Group; mementos: Map<string, THREE.Object3D>; tags: THREE.BufferGeometry; logbook: THREE.Object3D; album: THREE.Object3D; pages: THREE.MeshStandardMaterial } | null = null;

/** What the campaign keeps that the shelf shows (see campaign/campaign, Campaign). */
export interface ShelfKeeps {
  readonly done: readonly string[];
  readonly tags: readonly unknown[];
  readonly album: readonly Card[];
  readonly lastWords: readonly unknown[];
}

/** The logbook's cover: worn cloth, a strip of tape with LAST WORDS written on it by hand, thumbed at the corner. */
function logbookCover(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(192, 256);
  g.fillStyle = '#33443c';
  g.fillRect(0, 0, 192, 256);
  g.fillStyle = 'rgba(0, 0, 0, 0.3)';
  g.fillRect(0, 0, 22, 256);
  g.fillStyle = 'rgba(190, 180, 150, 0.25)';
  g.fillRect(0, 0, 192, 5);
  g.fillRect(187, 0, 5, 256);
  g.fillStyle = 'rgba(20, 14, 8, 0.4)';
  g.beginPath();
  g.arc(186, 250, 46, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.translate(106, 92);
  g.transform(1, -0.05, 0.05, 1, 0, 0);
  g.fillStyle = '#d9d0b4';
  g.fillRect(-72, -34, 144, 68);
  g.fillStyle = '#1c1c22';
  g.textAlign = 'center';
  g.font = 'bold 30px "Bradley Hand", "Segoe Print", cursive, sans-serif';
  g.fillText('LAST', 0, -4, 130);
  g.fillText('WORDS', 0, 26, 130);
  g.restore();
  return toTexture(element);
}

/** The colors of the album's rows of cards, one a row (see ALBUM_ROWS). */
const ROW_TINTS = ['#a98f6a', '#c2553a', '#e0a02e', '#6a5aa8', '#4a8fa8'];

/** The album's open pages: BodyPress's collectors' club, a place for each way of dying in its rows, a card with a skull stuck in where the Host has it, a star at the end of a full row. */
function albumPages(album: readonly Card[]): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(512, 348);
  g.fillStyle = '#e6dcc2';
  g.fillRect(0, 0, 512, 348);
  // the fold between the pages
  const fold = g.createLinearGradient(226, 0, 286, 0);
  fold.addColorStop(0, 'rgba(60, 45, 25, 0)');
  fold.addColorStop(0.5, 'rgba(60, 45, 25, 0.55)');
  fold.addColorStop(1, 'rgba(60, 45, 25, 0)');
  g.fillStyle = fold;
  g.fillRect(226, 0, 60, 348);
  g.fillStyle = '#5a4630';
  g.textAlign = 'center';
  g.font = 'bold 20px sans-serif';
  g.fillText('COLLECT THEM ALL', 126, 26, 220);
  g.fillText(`${album.length} / ${CARDS.length}`, 386, 26, 220);
  ALBUM_ROWS.forEach((row, line) => {
    const y = 38 + line * 61;
    row.forEach((card, k) => {
      const x = 18 + k * 112 + (k > 1 ? 44 : 0);
      if (!album.includes(card)) {
        g.strokeStyle = 'rgba(90, 70, 48, 0.55)';
        g.lineWidth = 2;
        g.setLineDash([6, 5]);
        g.strokeRect(x, y, 88, 54);
        return;
      }
      g.fillStyle = '#fbf7ea';
      g.fillRect(x - 2, y - 2, 92, 58);
      g.fillStyle = ROW_TINTS[line];
      g.fillRect(x + 3, y + 3, 82, 48);
      // a skull: its dome, the jaw, the eyes
      g.fillStyle = '#f6efdc';
      g.beginPath();
      g.arc(x + 44, y + 23, 15, 0, Math.PI * 2);
      g.fill();
      g.fillRect(x + 36, y + 32, 16, 12);
      g.fillStyle = '#241c14';
      g.beginPath();
      g.arc(x + 38, y + 24, 4, 0, Math.PI * 2);
      g.arc(x + 50, y + 24, 4, 0, Math.PI * 2);
      g.fill();
      for (const dx of [40, 44, 48]) g.fillRect(x + dx - 0.5, y + 37, 1.5, 7);
    });
    if (row.every((card) => album.includes(card))) {
      g.fillStyle = '#d98a00';
      g.font = 'bold 30px sans-serif';
      g.fillText('★', 498, y + 38, 28);
    }
  });
  return toTexture(element);
}

/** The Settlers' brochure of the Ninth (from Kiln, on the way to Granary): warm sea, white beach, the President's sun. */
function brochure(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(256, 320);
  const sky = g.createLinearGradient(0, 0, 0, 200);
  sky.addColorStop(0, '#ff9d3a');
  sky.addColorStop(1, '#ffe2a8');
  g.fillStyle = sky;
  g.fillRect(0, 0, 256, 200);
  g.fillStyle = '#ffd24a';
  g.beginPath();
  g.arc(128, 150, 46, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1f78c8';
  g.fillRect(0, 170, 256, 70);
  g.fillStyle = '#f2e3c0';
  g.fillRect(0, 240, 256, 80);
  g.fillStyle = '#0b1a3a';
  g.textAlign = 'center';
  g.font = 'bold 26px sans-serif';
  g.fillText('THE PRESIDENT’S', 128, 40, 236);
  g.fillText('PLANET', 128, 72, 236);
  g.font = 'bold 18px sans-serif';
  g.fillText('BEACHFRONT PLOTS', 128, 276, 236);
  g.font = '14px sans-serif';
  g.fillText('warm seas · act now', 128, 302, 236);
  // folded, thumbed, the corner torn off: a stain over the sea
  g.fillStyle = 'rgba(70, 50, 30, 0.35)';
  g.beginPath();
  g.arc(70, 210, 30, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(40, 30, 20, 0.25)';
  g.fillRect(126, 0, 4, 320);
  return toTexture(element);
}

/** The boards with the mementos and the two books, built once (see showShelf). */
export function shelf(): THREE.Group {
  if (built) return built.root;
  const root = new THREE.Group();
  const rail = new THREE.Group();
  const mementos = new Map<string, THREE.Object3D>();
  // small things: a coat with its wear, never the plates and stencils of a wall
  const steel = coat(SHELF_SEED, 0x6e716d);
  const blade = stainless(SHELF_SEED + 2).clone();
  blade.color.set(0x8a7f72);
  blade.roughness = 0.55;
  const metal = (parts: THREE.BufferGeometry[], material = steel) => new THREE.Mesh(mergeGeometries(parts.map((p) => boxUv(p.index ? p.toNonIndexed() : p, 12))), material);
  const memento = (job: string, ...meshes: THREE.Object3D[]) => {
    const group = new THREE.Group();
    group.add(...meshes);
    group.visible = false;
    root.add(group);
    mementos.set(job, group);
  };

  // the boards on their brackets, bolted to the wall
  const mid = (FROM + TO) / 2;
  const span = TO - FROM;
  root.add(metal([box(10, 1, span, WALL + 5, LOW - 0.5, mid), box(10, 1, span, WALL + 5, HIGH - 0.5, mid), ...[FROM + 3, TO - 3].flatMap((z) => [box(8, 1, 1, WALL + 4, LOW - 2, z), box(8, 1, 1, WALL + 4, HIGH - 2, z)])]));

  // Saw Brothers: a saw blade off their rig, its teeth worn, leaning on the wall
  const saw = new THREE.Shape();
  for (let k = 0; k < 28; k++) {
    // every tooth rakes forward: a steep face, a long back down to the next
    const at = (share: number, r: number) => [r * cos(((k + share) / 28) * 2 * Math.PI), r * sin(((k + share) / 28) * 2 * Math.PI)] as const;
    if (k === 0) saw.moveTo(...at(0, 4.6));
    // three have broken off
    if (k % 11 !== 4) saw.lineTo(...at(0.08, 5.4)).lineTo(...at(0.4, 5));
    saw.lineTo(...at(1, 4.6));
  }
  // its bore, and the four slits that let it grow hot without warping
  saw.holes.push(new THREE.Path().absarc(0, 0, 0.7, 0, 2 * Math.PI, true));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4 + 0.1) * 2 * Math.PI;
    const [c, s] = [cos(a), sin(a)];
    saw.holes.push(new THREE.Path([[2.6, -0.09], [2.6, 0.09], [4, 0.09], [4, -0.09]].map(([r, w]) => new THREE.Vector2(r * c - w * s, r * s + w * c))));
  }
  memento('sawBrothers', metal([rotateY(new THREE.ExtrudeGeometry(saw, { depth: 0.24, bevelEnabled: false, curveSegments: 24 }), Math.PI / 2)], blade).translateX(WALL + 2).translateY(LOW + 5.4).translateZ(-52));

  // Wall Run: the cracked lens of a searchlight of the Solar Wall in its housing, a wedge broken out
  const lens = new THREE.Mesh(rotateZ(new THREE.CylinderGeometry(3.8, 3.8, 1, 56, 1, false, 0, 1.6 * Math.PI), Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xbfd6ea, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55 }));
  const housing = metal([rotateY(new THREE.TorusGeometry(4.2, 0.6, 12, 56), Math.PI / 2), box(2, 1, 6, 1, -4.4, 0)]);
  memento('wallRun', ...[lens, housing].map((part) => part.translateX(WALL + 3).translateY(LOW + 4.8).translateZ(-42)));

  // Last of the Tallymen: Ma Tally's ledger, fat, its spine cracked, a strap round it
  const ledger = coat(SHELF_SEED + 3, 0x4a1f14).clone();
  ledger.roughness = 0.8;
  const brass = stainless(SHELF_SEED + 11).clone();
  brass.color.set(0x8f7238);
  const leaves = new THREE.Mesh(boxUv(box(5.6, 1.7, 7.7, WALL + 5.1, LOW + 1.1, -33), 6), new THREE.MeshStandardMaterial({ map: paperTexture(), roughness: 0.95, color: 0xd8c8a2 }));
  const covers = [box(6, 0.25, 8, WALL + 5, LOW + 0.13, -33), rotateZ(box(6, 0.25, 8), 0.02).translate(WALL + 5, LOW + 2.07, -33), box(0.3, 2.2, 8, WALL + 2.1, LOW + 1.1, -33)];
  // the cords the leaves are sewn on, raised across the spine, and brass on the corners a thumb never got to
  const cords = [-2.6, 0, 2.6].map((z) => rotateX(new THREE.CapsuleGeometry(0.16, 1.9, 6, 12), 0).translate(WALL + 1.95, LOW + 1.1, -33 + z));
  const corners = [1, -1].map((side) => rotateZ(box(1.1, 0.3, 1.1), 0.02).translate(WALL + 7.5, LOW + 2.13, -33 + side * 3.5));
  memento('lastTallymen', metal([...covers, ...cords], ledger), leaves, metal(corners, brass), metal([box(6.2, 2.4, 0.5, WALL + 5, LOW + 1.1, -31)]));

  // Swing Shift's sponsor night: a Colateral Cola bottle Crisp left on the counter, a shell casing in the brand's lacquer, its logo round the belly
  const { paint } = brandFinish(10101);
  const profile = [[0, 0], [1.48, 0], [1.5, 0.4], [1.28, 0.5], [1.28, 0.7], [1.5, 0.85], [1.45, 6], [0.7, 7.3], [0.6, 7.7], [0.6, 8.7], [0.75, 8.8], [0.7, 9.3], [0.35, 9.8], [0, 9.9]].map(([r, y]) => new THREE.Vector2(r, y));
  const { material: print, aspect } = logoPaint('cola', stencilColors('#ffffff'));
  const label = wrappedSign(2.6, 2.6 / aspect, 1.52, 1).translate(0, 5.5, 0);
  memento('swingShift', ...[new THREE.Mesh(new THREE.LatheGeometry(profile, 32), paint(0x7a1016)), new THREE.Mesh(label, print)].map((part) => {
    // 30 cm high, as a bottle is
    part.scale.setScalar(0.62);
    return part.translateX(WALL + 5).translateY(LOW).translateZ(-25);
  }));

  // Pilot Episode: Lanes Watch's ON AIR light off the camera drone, the watch's eye before the words
  const onAir = new THREE.Mesh(intoRoom(new THREE.PlaneGeometry(7.6, 1.9)), new THREE.MeshBasicMaterial({ map: logoSign('lanes', { tint: '#ff3b3b', beside: 'ON AIR' }), toneMapped: false }));
  // wired by hand to the cable that runs along the wall, taped to the board on the way
  const flex = tubeRun(sagging(new THREE.Vector3(WALL + 3, HIGH + 1, -48), new THREE.Vector3(WALL + 0.4, HIGH + 9, -44.5), 1.6, 14), 0.14);
  memento('pilotEpisode', metal([box(2, 2.4, 8, WALL + 4, HIGH + 1.2, -52)]), metal(flex, coat(SHELF_SEED + 8, 0x1c1a18)), onAir.translateX(WALL + 5.05).translateY(HIGH + 1.2).translateZ(-52));

  // Flux Tube Race: a cluster of Io's sulfur crystals from the miners
  const crystal = new THREE.MeshStandardMaterial({ color: 0xe0c334, roughness: 0.35, metalness: 0, flatShading: true });
  const prisms = [[0, 3.4, 0, 0], [1.4, 2.4, 0.6, 0.5], [-1.2, 2.6, -0.5, -0.45], [0.4, 1.8, 1.3, 0.3], [-0.6, 2, -1.3, -0.35]].map(([x, h, z, lean]) => rotateX(new THREE.CylinderGeometry(0.01, 0.6, h, 6).translate(0, h / 2, 0), lean).translate(x, 0, z));
  memento('fluxTubeRace', new THREE.Mesh(mergeGeometries(prisms.map((p) => boxUv(p.toNonIndexed(), 4))).translate(WALL + 5, HIGH, -44), crystal));

  // Hollow Jack: the tip of his harpoon, barbed, lying along the board
  // forged, not folded: a four-sided point ground sharp, a collar, two barbs that lie back along the shaft, the eye the cable was spliced to
  const barb = (side: number) => rotateZ(new THREE.CylinderGeometry(0.05, 0.34, 3.2, 10).scale(0.55, 1, 1), -side * 2.55).translate(side * 1.0, 4.3, 0);
  const tip = [rotateY(new THREE.CylinderGeometry(0.02, 0.85, 3.6, 4), Math.PI / 4).translate(0, 7.2, 0), new THREE.CylinderGeometry(0.85, 0.55, 0.7, 24).translate(0, 5.05, 0), new THREE.CylinderGeometry(0.42, 0.42, 6, 24).translate(0, 1.9, 0), ...[0.4, 0.9, 1.4].map((y) => rotateX(new THREE.TorusGeometry(0.44, 0.09, 8, 24), Math.PI / 2).translate(0, y, 0)), barb(1), barb(-1), new THREE.TorusGeometry(0.5, 0.16, 10, 28).translate(0, -1.5, 0)];
  memento('hollowJack', metal(tip.map((p) => rotateX(p, Math.PI / 2))).translateX(WALL + 5).translateY(HIGH + 1).translateZ(-38));

  // First Death: Perihelion's visor, cracked across, the gold film gone dull
  const visor = new THREE.Mesh(new THREE.SphereGeometry(3.4, 48, 28, 0, Math.PI, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0xc89a3c, metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide }));
  // struck once, off its middle: the cracks run out from there over the dome
  const cracks: THREE.BufferGeometry[] = [];
  const dice = new Randomizer(SHELF_SEED + 9);
  const onDome = (phi: number, theta: number) => new THREE.Vector3(-cos(phi) * sin(theta), cos(theta), sin(phi) * sin(theta)).multiplyScalar(3.42);
  for (let k = 0; k < 9; k++) {
    const a = ((k + dice.range(0, 0.7)) / 9) * 2 * Math.PI;
    const run = [onDome(1.35, 1.05)];
    for (let s = 1; s <= 6; s++) {
      const far = s * dice.range(0.1, 0.17);
      const theta = 1.05 + far * sin(a) + dice.range(-0.03, 0.03);
      if (theta > 1.68) break;
      run.push(onDome(1.35 + far * cos(a) * 1.3 + dice.range(-0.04, 0.04), Math.max(0.1, theta)));
    }
    if (run.length > 1) cracks.push(...tubeRun(run, 0.045, 4));
  }
  const crack = new THREE.Mesh(mergeGeometries(cracks.map((part) => (part.index ? part.toNonIndexed() : part))), new THREE.MeshStandardMaterial({ color: 0x17120a, roughness: 0.9, metalness: 0 }));
  memento('firstDeath', ...[visor, crack].map((part) => part.translateX(WALL + 4).translateY(HIGH + 2).translateZ(-25)));

  // Trial IV: a shard of the President's carrier, its polished armor, a gilded edge, leaning below the boards
  const { paint: armor, trim } = brandFinish(4242);
  const shape = new THREE.Shape([new THREE.Vector2(-6, 0), new THREE.Vector2(5, 0), new THREE.Vector2(7, 4), new THREE.Vector2(3, 10), new THREE.Vector2(-2, 8), new THREE.Vector2(-5, 11), new THREE.Vector2(-7, 5)]);
  const shard = new THREE.Mesh(rotateY(new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false }), Math.PI / 2), armor(0x5a606b));
  const edge = new THREE.Mesh(box(0.8, 0.6, 11), trim);
  memento('trialCarrier', shard.translateX(WALL + 2).translateZ(-40), edge.translateX(WALL + 2.2).translateY(0.3).translateZ(-40.5));

  // Kiln: a settler's brochure of the Ninth, pinned to the wall above the boards
  const leaflet = new THREE.Mesh(intoRoom(new THREE.PlaneGeometry(6.4, 8)), new THREE.MeshStandardMaterial({ map: brochure(), roughness: 0.9 }));
  memento('granary', leaflet.translateX(WALL + 0.2).translateY(HIGH + 6.4).translateZ(-36), metal([box(0.4, 0.4, 0.4, WALL + 0.5, HIGH + 10, -36)]));

  // the rail of tags, every tag stamped steel on its chain, shown as far as found
  const railMid = (RAIL_FROM + RAIL_TO) / 2;
  rail.add(metal(RAILS.map((y) => rotateX(new THREE.CylinderGeometry(0.3, 0.3, RAIL_TO - RAIL_FROM, 6), Math.PI / 2).translate(WALL + 1.5, y, railMid))));
  const pieces: THREE.BufferGeometry[] = [];
  // each held off the wall at its ends on a bolted foot
  rail.add(metal(RAILS.flatMap((y) => [RAIL_FROM + 0.4, RAIL_TO - 0.4].flatMap((z) => [
    rotateZ(new THREE.CylinderGeometry(0.28, 0.28, 1.7, 8), Math.PI / 2).translate(WALL + 0.75, y, z),
    rotateZ(new THREE.CylinderGeometry(0.85, 0.95, 0.3, 14), Math.PI / 2).translate(WALL + 0.15, y, z),
    new THREE.SphereGeometry(0.5, 12, 8).translate(WALL + 1.5, y, z),
  ]))));
  const gap = (RAIL_TO - RAIL_FROM - 2) / PER_RAIL;
  for (let k = 0; k < TAG_IDS.length; k++) {
    const y = RAILS[Math.floor(k / PER_RAIL)];
    const z = RAIL_FROM + 1 + gap * ((k % PER_RAIL) + 0.5);
    pieces.push(box(0.1, TAG.chain, 0.1, WALL + 1.5, y - TAG.chain / 2, z), box(0.15, TAG.height, TAG.width, WALL + 1.6, y - TAG.chain - TAG.height / 2, z));
  }
  const tags = mergeGeometries(pieces.map((p) => boxUv(p, 2)));
  tags.setDrawRange(0, 0);
  rail.add(new THREE.Mesh(tags, stainless(SHELF_SEED + 4)));
  // the crew's sign over the rail, stenciled on a scrap of hull plate, and a strip of hazard paint along the wall below it
  // (under the cable tray that runs along the ceiling on this side)
  const words = t('NOT FORGOTTEN');
  // as tall as its words leave it on the rail
  const tall = Math.min(2.7, (RAIL_TO - RAIL_FROM - 3) / numberAspect(words));
  const sign = new THREE.Mesh(intoRoom(new THREE.PlaneGeometry(tall * numberAspect(words), tall)), new THREE.MeshStandardMaterial({ map: numberTexture(words, '#d08a30', '#6a5a44'), transparent: true, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4 }));
  rail.add(laid([box(0.5, 5.4, tall * numberAspect(words) + 3, WALL + 0.35, 42, railMid)], paintedSteel(SHELF_SEED + 7, 0x4a5058), 20));
  rail.add(sign.translateX(WALL + 0.68).translateY(42).translateZ(railMid));
  rail.add(new THREE.Mesh(boxUv(box(0.3, 1.2, RAIL_TO - RAIL_FROM, WALL + 0.2, 13, railMid), 6), new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 0.4) })));

  // the two books on their cords under the lower board: covers, pages between them, a pencil on the logbook's string
  const cloth = coat(SHELF_SEED + 5, 0x3a3a34);
  const paper = new THREE.MeshStandardMaterial({ map: paperTexture(), roughness: 0.95 });
  const pages = new THREE.MeshStandardMaterial({ map: albumPages([]), roughness: 0.6 });
  const book = (at: { z: number; width: number; height: number }, thick: number, front: THREE.Material, ...more: THREE.BufferGeometry[]) => {
    const { z, width, height } = at;
    const y = BOOKS_TOP - height / 2;
    const cords = [-1, 1].map((side) => box(0.15, LOW - 1 - BOOKS_TOP, 0.15, WALL + 1 + thick / 2, (LOW - 1 + BOOKS_TOP) / 2, z + side * width * 0.3));
    const group = new THREE.Group();
    group.add(
      metal([box(0.3, height, width, WALL + 1, y, z), ...cords, ...more], cloth),
      new THREE.Mesh(boxUv(box(thick, height - 0.4, width - 0.4, WALL + 1 + thick / 2, y, z), 6), paper),
      new THREE.Mesh(intoRoom(new THREE.PlaneGeometry(width - 0.2, height - 0.2)).translate(WALL + 1.05 + thick, y, z), front),
    );
    group.visible = false;
    root.add(group);
    return group;
  };
  const pencil = [box(0.1, 5, 0.1, WALL + 2.4, BOOKS_TOP - 2.5, LOGBOOK.z + 3), box(0.35, 3, 0.35, WALL + 2.4, BOOKS_TOP - 6.5, LOGBOOK.z + 3)];
  const logbook = book(LOGBOOK, 1.2, new THREE.MeshStandardMaterial({ map: logbookCover(), roughness: 0.9 }), ...pencil);
  const album = book(ALBUM, 0.8, pages);
  built = { root, rail, mementos, tags, logbook, album, pages };
  return root;
}

/** The rail of tags under its sign, built with the shelf. */
export const tagRail = () => (shelf(), built!.rail);
/** A memento by the job it comes from, or one of the two books; undefined where there is none. */
export const mementoOf = (what: string): THREE.Object3D | undefined => (shelf(), what === 'logbook' || what === 'album' ? built![what] : built!.mementos.get(what));

/** Shows what the campaign `keeps`: the mementos of the jobs done, a tag for every black box found, the logbook once it holds a word, the album with its cards. */
export function showShelf(keeps: ShelfKeeps) {
  shelf();
  const { mementos, tags, logbook, album, pages } = built!;
  for (const [job, memento] of mementos) memento.visible = keeps.done.includes(job);
  tags.setDrawRange(0, Math.min(keeps.tags.length, TAG_IDS.length) * TAG_VERTICES);
  logbook.visible = keeps.lastWords.length > 0;
  album.visible = keeps.album.length > 0;
  if (!album.visible) return;
  pages.map?.dispose();
  pages.map = albumPages(keeps.album);
}
