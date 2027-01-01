import * as THREE from 'three';
import { type Cabin, CABIN_THINGS, type CabinThing, type Look } from '../campaign/cabin';
import { t } from '../i18n/i18n';
import { bunkBox, bunkView } from '../world/bunk';
import { viewport } from './screen';
import type { Stage } from './stage';

const $ = (id: string) => document.getElementById(id)!;
const text = (tag: string, words: string) => Object.assign(document.createElement(tag), { textContent: words });

/** Something to touch on the screen: its button and the box round it in the world; `named` with its name over it, else its outline. */
interface Spot {
  button: HTMLButtonElement;
  box: THREE.Box3;
  named: boolean;
}
/** How near a name comes to the screen's side (px). */
const MARGIN = 6;

/**
 * The Host's own cabin on the screen (campaign/cabin decides, world/bunk builds it): from the door
 * every thing is named where it stands; before the wall of photographs and the shelf each piece is
 * touched by itself; the eyes go close to what is touched, and what there is to read about it
 * stands at the lower left over the answers.
 */
export class CabinView {
  private cabin: Cabin | null = null;
  private stage: Stage | null = null;
  private spots: Spot[] = [];
  /** What the eyes are on (thing and item), so they set out only once. */
  private seen = '';
  private readonly corner = new THREE.Vector3();

  /** `changed`: something was touched, the answers are others now. */
  constructor(
    private readonly camera: THREE.Camera,
    private readonly changed: () => void,
  ) {}

  enter(cabin: Cabin, stage: Stage) {
    this.cabin = cabin;
    this.stage = stage;
    this.seen = '';
  }

  leave() {
    this.cabin = null;
    this.clear();
    $('cabin-look').hidden = true;
    $('school-panel').classList.remove('heard');
  }

  private clear() {
    for (const { button } of this.spots) button.remove();
    this.spots = [];
  }

  /** The eyes on what the Host has turned to, its text beside it, and what can be touched from there. */
  show() {
    const { cabin, stage } = this;
    if (!cabin || !stage) return;
    this.read(cabin.reading());
    const { thing, item } = cabin;
    const now = `${thing}:${item}`;
    if (now === this.seen) return;
    this.seen = now;
    // what was said on coming in has been heard once the Host turns to something
    if (thing) {
      $('school-panel').classList.add('heard');
      $('parlor-said').replaceChildren();
    }
    const view = thing && bunkView(thing, item);
    stage.walk(view ? view.eye : null);
    stage.watch(view ? view.at : null);
    this.clear();
    if (!thing) this.spots = cabin.things().map((id) => this.spot(bunkBox(id), t(CABIN_THINGS[id]), true, () => cabin.touch(id as CabinThing)));
    else if (!item) this.spots = cabin.items().map((id, k) => this.spot(bunkBox(thing, id), `${t(CABIN_THINGS[thing])} ${k + 1}`, false, () => cabin.look(id)));
  }

  private spot(box: THREE.Box3, name: string, named: boolean, touch: () => void): Spot {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: named ? 'parlor-mark' : 'cabin-spot', hidden: true });
    if (named) button.textContent = name;
    else button.setAttribute('aria-label', name);
    button.addEventListener('click', () => {
      touch();
      this.changed();
    });
    $('parlor-marks').append(button);
    return { button, box: box.clone(), named };
  }

  private read(look: Look | null) {
    const panel = $('cabin-look');
    panel.hidden = !look;
    if (!look) return;
    panel.replaceChildren(text('b', look.title), text('p', look.text));
    if (!look.rows?.length) return;
    const list = document.createElement('ul');
    for (const { name, note, count } of look.rows) {
      const row = text('li', '');
      row.append(text('span', name));
      if (note) row.append(text('small', note));
      if (count) {
        row.className = 'progress-row';
        const bar = Object.assign(text('span', ''), { className: 'money-bar rank' });
        const share = document.createElement('i');
        share.style.width = `${count[1] ? (count[0] / count[1]) * 100 : 100}%`;
        bar.append(share);
        row.append(bar, text('b', `${count[0]}/${count[1]}`));
      }
      list.append(row);
    }
    panel.append(list);
  }

  /** One frame: every button where its thing is seen, once the eyes have got there. */
  step() {
    if (!this.cabin || !this.stage) return;
    for (const spot of this.spots) this.place(spot);
  }

  private place({ button, box, named }: Spot) {
    const { corner, camera } = this;
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    let behind = !this.stage!.arrived;
    for (let k = 0; k < 8 && !behind; k++) {
      corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z);
      behind = this.corner.applyMatrix4(camera.matrixWorldInverse).z > 0;
      corner.applyMatrix4((camera as THREE.PerspectiveCamera).projectionMatrix);
      left = Math.min(left, corner.x);
      right = Math.max(right, corner.x);
      top = Math.min(top, -corner.y);
      bottom = Math.max(bottom, -corner.y);
    }
    const [x, y] = [(left + right) / 2, (top + bottom) / 2];
    button.hidden = behind || Math.abs(x) > 1 || Math.abs(y) > 1;
    if (button.hidden) return;
    const [w, h] = [viewport.width / 2, viewport.height / 2];
    if (named) {
      const half = button.offsetWidth / 2 + MARGIN;
      button.style.transform = `translate(${Math.min(Math.max((x + 1) * w, half), viewport.width - half).toFixed(1)}px, ${((y + 1) * h).toFixed(1)}px) translate(-50%, -50%)`;
      return;
    }
    button.style.width = `${((right - left) * w).toFixed(1)}px`;
    button.style.height = `${((bottom - top) * h).toFixed(1)}px`;
    button.style.transform = `translate(${((left + 1) * w).toFixed(1)}px, ${((top + 1) * h).toFixed(1)}px)`;
  }
}
