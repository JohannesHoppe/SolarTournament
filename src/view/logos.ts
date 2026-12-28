import { currentLocale } from '../i18n/i18n';
import { BRAND_LETTERS } from './brandletters';
import { type Brand, ICON_BOX, ICONS, type Shape, type Tone } from './brandicons';
import { canvas } from './textures';

/**
 * The sponsors' logos: an icon on the left (view/brandicons) and the name in the brand's lettering
 * on the right (view/brandletters), drawn at any size as neon, as paint or as inline SVG. A logo
 * keeps its proportions wherever it goes: it is fitted into the place it gets, never stretched.
 */
export type { Brand } from './brandicons';

/** A logo's colors by tone (CSS); a tone without one is cut out, whatever the logo stands on showing through. */
export type LogoColors = Readonly<Record<Tone, string | null>>;

/** What of a logo is drawn: all of it, or its icon or its lettering alone. */
export type LogoPart = 'logo' | 'icon' | 'letters';

/** A brand's house colors: its `ink` and `accent` on the `ground` it prints on, and the `glow` of its neon. */
interface House {
  ground: string;
  ink: string;
  accent: string;
  glow: string;
}
const HOUSES: Record<Brand, House> = {
  cola: { ground: '#c8102e', ink: '#ffffff', accent: '#ffffff', glow: '#ff3b3b' },
  zero: { ground: '#0c0d11', ink: '#e4e9f2', accent: '#d3132f', glow: '#c7d2e8' },
  burger: { ground: '#ffb81c', ink: '#c22a08', accent: '#4c1607', glow: '#ff5a1f' },
  bodypress: { ground: '#f5f8ff', ink: '#1257e0', accent: '#1257e0', glow: '#4d91ff' },
  oxygen: { ground: '#05382f', ink: '#8dffdc', accent: '#ffffff', glow: '#7affd4' },
  bonds: { ground: '#10233f', ink: '#f1cf6b', accent: '#f1cf6b', glow: '#ffcc33' },
  napcaster: { ground: '#3f2080', ink: '#efe2ff', accent: '#ffd9f4', glow: '#c58cff' },
  steaks: { ground: '#2a0f06', ink: '#ff8a24', accent: '#fff0dc', glow: '#ff7a1a' },
  care: { ground: '#0d2a5c', ink: '#ffd24d', accent: '#ffffff', glow: '#ffd24d' },
  network: { ground: '#071a33', ink: '#56c2ff', accent: '#ffffff', glow: '#56c2ff' },
  lanes: { ground: '#ffd21f', ink: '#15130a', accent: '#15130a', glow: '#ffd21f' },
  radio: { ground: '#1c0620', ink: '#ff5fd2', accent: '#ff9d00', glow: '#ff4fc8' },
};
export const BRANDS = Object.keys(HOUSES) as readonly Brand[];

/** The color of a brand's neon (CSS). */
export const brandGlow = (brand: Brand) => HOUSES[brand].glow;

/** A brand's two colors of paint (CSS): its ground and the ink on it. */
export const brandPaint = (brand: Brand) => ({ ground: HOUSES[brand].ground, ink: HOUSES[brand].ink });

/** The dark plate behind the tubes of every lit sign (view/surfaces, signTexture and logoSign). */
export const NEON_PLATE = '#06070c';

/** White tinted by `share` of a color (`#rrggbb`). */
const tinted = (color: string, share: number) =>
  `#${[1, 3, 5].map((at) => Math.round(255 + (parseInt(color.slice(at, at + 2), 16) - 255) * share).toString(16).padStart(2, '0')).join('')}`;

/** A logo in neon: tubes almost white in the gas's color `glow`, its accents deeper in it, the plate dark between them. */
export const neonColors = (glow: string): LogoColors => ({ ink: tinted(glow, 0.25), accent: tinted(glow, 0.72), plate: NEON_PLATE, meat: glow, fat: tinted(glow, 0.12) });

/** A logo in its house colors, what is cut out of it showing the ground it is painted on. */
export function houseColors(brand: Brand): LogoColors {
  const { ink, accent } = HOUSES[brand];
  return { ink, accent, plate: null, meat: ink, fat: accent };
}

/** A logo through a stencil: one paint, what the plate, and the ribeye's fat, show left bare. */
export const stencilColors = (paint: string): LogoColors => ({ ink: paint, accent: paint, plate: null, meat: paint, fat: null });

/** The icon's side in a logo (px); a logo's middle is its y 0. */
const ICON = 150;
/** The lettering's coordinates are whole tenths of a px. */
const TENTH = 0.1;

type Box = readonly [left: number, top: number, right: number, bottom: number];
/** What of its ICON_BOX each icon fills, its strokes' widths included. */
export const ICON_BOUNDS: Record<Brand, Box> = {
  cola: [3, 3, 117, 117],
  zero: [3, 3, 117, 117],
  burger: [-4, 17, 126, 102],
  bodypress: [5, 8, 115, 118],
  oxygen: [6, 8, 112, 114],
  bonds: [1, 1, 119, 119],
  napcaster: [18, 12, 108, 108],
  steaks: [-8, 10, 128, 112],
  care: [-7, 17, 125, 105],
  network: [2, 3, 124, 117],
  lanes: [1, 24, 119, 96],
  radio: [6, -2, 114, 115],
};

/** A brand's lettering, in the Host's language where that names the brand otherwise. */
function letters(brand: Brand) {
  const locale = currentLocale();
  if (brand === 'bonds') return BRAND_LETTERS[locale === 'es' ? 'bondsEs' : locale === 'fr' ? 'bondsFr' : 'bonds'];
  return BRAND_LETTERS[brand];
}

/** The box around a logo, or a part of it, in its own px. */
export function logoBox(brand: Brand, part: LogoPart = 'logo') {
  const name = letters(brand).box;
  const scale = ICON / ICON_BOX;
  const icon = ICON_BOUNDS[brand].map((side, i) => side * scale - (i % 2 ? ICON / 2 : 0));
  const [left, top, right, bottom] = part === 'icon' ? icon : part === 'letters' ? name : [icon[0], Math.min(icon[1], name[1]), name[2], Math.max(icon[3], name[3])];
  return { left, top, width: right - left, height: bottom - top };
}

/** How much wider than high a logo, or a part of it, is. */
export function logoAspect(brand: Brand, part: LogoPart = 'logo'): number {
  const { width, height } = logoBox(brand, part);
  return width / height;
}

/** The shapes of a logo's part, by the group they are drawn in: its scale and its top. */
function groups(brand: Brand, part: LogoPart): { scale: number; top: number; shapes: readonly Shape[] }[] {
  const icon = { scale: ICON / ICON_BOX, top: -ICON / 2, shapes: ICONS[brand] };
  const name = { scale: TENTH, top: 0, shapes: letters(brand).paths.map(([fill, d]): Shape => ({ d, fill })) };
  return part === 'icon' ? [icon] : part === 'letters' ? [name] : [icon, name];
}

/**
 * Draws a logo, or a part of it, as large as fits into the rectangle, in its middle. A tone cut
 * out erases what is under it, so a logo with one is drawn on a canvas of its own.
 */
export function drawLogo(g: CanvasRenderingContext2D, brand: Brand, colors: LogoColors, x: number, y: number, width: number, height: number, part: LogoPart = 'logo') {
  const box = logoBox(brand, part);
  const fit = Math.min(width / box.width, height / box.height);
  g.save();
  g.translate(x + width / 2 - (box.left + box.width / 2) * fit, y + height / 2 - (box.top + box.height / 2) * fit);
  g.scale(fit, fit);
  for (const { scale, top, shapes } of groups(brand, part)) {
    g.save();
    g.translate(0, top);
    g.scale(scale, scale);
    for (const { d, fill, stroke, width: thick = 1, round, opacity = 1, clip } of shapes) {
      const path = new Path2D(d);
      g.save();
      if (clip) g.clip(new Path2D(clip), 'evenodd');
      const paint = (tone: Tone) => {
        const color = colors[tone];
        g.globalCompositeOperation = color ? 'source-over' : 'destination-out';
        g.globalAlpha = opacity;
        return color ?? '#000';
      };
      if (fill) {
        g.fillStyle = paint(fill);
        g.fill(path);
      }
      if (stroke) {
        g.strokeStyle = paint(stroke);
        g.lineWidth = thick;
        g.lineCap = round ? 'round' : 'butt';
        g.stroke(path);
      }
      g.restore();
    }
    g.restore();
  }
  g.restore();
}

/** A logo, or a part of it, on a transparent canvas of its own, as large as fits, `margin` px from its edges. */
export function logoCanvas(brand: Brand, colors: LogoColors, width: number, height: number, part?: LogoPart, margin = 0): HTMLCanvasElement {
  const [element, g] = canvas(width, height);
  drawLogo(g, brand, colors, margin, margin, width - 2 * margin, height - 2 * margin, part);
  return element;
}

/** A logo in neon, or a part of it, as inline SVG, a picture without words: the page says its name beside it. */
export function logoSvg(brand: Brand, part: LogoPart = 'logo'): string {
  const colors = neonColors(brandGlow(brand));
  const { left, top, width, height } = logoBox(brand, part);
  let clips = '';
  const drawn = groups(brand, part).map(({ scale, top: down, shapes }) => {
    const paths = shapes.map(({ d, fill, stroke, width: thick, round, opacity, clip }, i) => {
      // every copy of a logo on the page cuts alike, so they may share an id
      const id = `logo-${brand}-${i}`;
      if (clip) clips += `<clipPath id="${id}"><path clip-rule="evenodd" d="${clip}"/></clipPath>`;
      const attributes = { fill: fill ? colors[fill] : 'none', stroke: stroke && colors[stroke], 'stroke-width': thick, 'stroke-linecap': round && 'round', opacity, 'clip-path': clip && `url(#${id})`, d };
      return `<path ${Object.entries(attributes).filter(([, value]) => value).map(([name, value]) => `${name}="${value}"`).join(' ')}/>`;
    });
    return `<g transform="translate(0 ${down}) scale(${scale})">${paths.join('')}</g>`;
  });
  return `<svg class="logo" viewBox="${left} ${top} ${width} ${height}" aria-hidden="true"><defs>${clips}</defs>${drawn.join('')}</svg>`;
}
