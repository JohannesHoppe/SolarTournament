"""What rocketbox.py dresses a person in beyond the avatar's own: surfaces drawn in code from fixed
seeds (leather, hair strands, a suit's worn composite, tobacco, enamel and gold, a goggle's rubber, glass and steel, dirt,
sweat, spray paint) and the things built in code that carry them (a leather apron draped over the
body, welding goggles pushed up on the forehead, a cigar,
a lapel pin), each skinned to the bones it moves with. Imported inside Blender; numpy only for the
pictures, so every build draws them alike."""
import bpy, bmesh, math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree


# ---- pictures drawn in code ------------------------------------------------------------------

def noise(h, w, cells, seed):
    """Smooth value noise in [0, 1] over a picture of h × w px, `cells` cells across its width."""
    rng = np.random.default_rng(seed)
    gw = max(1, int(cells))
    gh = max(1, int(round(cells * h / w)))
    grid = rng.random((gh + 2, gw + 2))
    y = np.linspace(0, gh, h, endpoint=False)
    x = np.linspace(0, gw, w, endpoint=False)
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = y - y0, x - x0
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a = grid[y0][:, x0] * (1 - fx) + grid[y0][:, x0 + 1] * fx
    b = grid[y0 + 1][:, x0] * (1 - fx) + grid[y0 + 1][:, x0 + 1] * fx
    return a * (1 - fy)[:, None] + b * fy[:, None]


def fbm(h, w, cells, seed, octaves=4):
    """Fractal noise: `octaves` of noise, each twice as fine and half as strong, in [0, 1]."""
    total, weight, norm = np.zeros((h, w)), 1.0, 0.0
    for o in range(octaves):
        total += noise(h, w, cells * 2 ** o, seed + 101 * o) * weight
        norm += weight
        weight *= 0.5
    return total / norm


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def normal_map(height, strength):
    """A tangent-space normal map (0 to 1) from a height field (rows bottom first, as Blender keeps pictures)."""
    gy, gx = np.gradient(height)
    n = np.stack([-gx * strength, -gy * strength, np.ones_like(height)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def crack_ways(rng, n=15):
    """The directions the long cracks of a struck pane run in from the blow (rad), the first thing drawn from its dice (see cracked_glass)."""
    return np.sort((np.arange(n) + rng.uniform(-0.36, 0.36, n)) / n * 2 * math.pi - math.pi)


def cracked_glass(h, w, seed, struck):
    """A pane of nearly black glass struck at `struck` (shares of its width and height), and its height:
    a small crushed white star where it was hit, long jagged cracks running out from it, some forking,
    short ones across between them in rough rings near the middle; each shard tilted a hair its own
    way, so each mirrors another part of the room; the cracks light grey, since they scatter light."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    dx, dy = xx - struck[0] * w, yy - struck[1] * h
    far, turn = np.hypot(dx, dy) / w, np.arctan2(dy, dx)
    ways = crack_ways(rng)
    n = len(ways)
    reach = np.where(rng.random(n) < 0.45, rng.uniform(0.5, 0.9, n), rng.uniform(0.22, 0.36, n))
    light, tilt = np.zeros((h, w)), np.zeros((h, w))

    def stroke(line, wide, bright):
        """A crack along `line` ([x, y] in px), `wide` px at its start, thinning to nothing at its end, only as bright as light catches it."""
        total = len(line) - 1
        for i in range(total):
            (x0, y0), (x1, y1) = line[i], line[i + 1]
            pad = wide + 3
            a0, a1 = int(max(0, min(x0, x1) - pad)), int(min(w, max(x0, x1) + pad))
            b0, b1 = int(max(0, min(y0, y1) - pad)), int(min(h, max(y0, y1) + pad))
            if a1 <= a0 or b1 <= b0:
                continue
            px, py = xx[b0:b1, a0:a1] - x0, yy[b0:b1, a0:a1] - y0
            ex, ey = x1 - x0, y1 - y0
            t = np.clip((px * ex + py * ey) / max(ex * ex + ey * ey, 1e-6), 0, 1)
            off = np.hypot(px - t * ex, py - t * ey)
            half = np.maximum(0.55, wide * (1 - (i + t) / total * 0.85))
            here = np.clip(half - off + 0.6, 0, 1) * bright * rng.uniform(0.6, 1)
            light[b0:b1, a0:a1] = np.maximum(light[b0:b1, a0:a1], here)

    def run(x, y, way, long, wide, bright, fork=0.0):
        """A crack from (x, y) towards `way` (rad) for `long` (share of the width): straight stretches, small sudden turns, now and then a fork."""
        line, gone = [(x, y)], 0.0
        heading = way
        while gone < long:
            step = rng.uniform(0.012, 0.045)
            heading = way + rng.normal(0, 0.13)
            x, y = x + math.cos(heading) * step * w, y + math.sin(heading) * step * w
            line.append((x, y))
            gone += step
            if rng.random() < fork and gone < long * 0.8:
                run(x, y, heading + rng.choice((-1, 1)) * rng.uniform(0.35, 0.75), (long - gone) * rng.uniform(0.25, 0.6), wide * 0.6, bright * 0.8)
        stroke(line, wide, bright)
        return line

    cx, cy = struck[0] * w, struck[1] * h
    lines = [run(cx, cy, ways[k], reach[k], rng.uniform(2.6, 4.4), rng.uniform(0.8, 1.0), 0.16) for k in range(n)]

    def along(line, r):
        """Where a crack is `r` px from the middle."""
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            r0, r1 = math.hypot(x0 - cx, y0 - cy), math.hypot(x1 - cx, y1 - cy)
            if r0 <= r <= r1:
                t = (r - r0) / max(r1 - r0, 1e-6)
                return x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        return None

    # the short cracks across, from one long one to the next: close together at the middle, fewer farther out
    for k in range(n):
        for ring in (0.017, 0.031, 0.052, 0.085, 0.135):
            if rng.random() < 0.25 + ring * 3.2:
                continue
            a, b = along(lines[k], ring * rng.uniform(0.85, 1.2) * w), along(lines[(k + 1) % n], ring * rng.uniform(0.85, 1.2) * w)
            if a and b:
                bow = rng.uniform(-0.12, 0.2)
                mid = ((a[0] + b[0]) / 2 + (cx - (a[0] + b[0]) / 2) * -bow, (a[1] + b[1]) / 2 + (cy - (a[1] + b[1]) / 2) * -bow)
                stroke([a, mid, b], rng.uniform(1.5, 2.6), rng.uniform(0.6, 0.95))
    # each shard's own tilt, within a hand's breadth of the middle
    sector = np.searchsorted(ways, turn) % n
    band = np.searchsorted((0.017, 0.031, 0.052, 0.085, 0.135), far)
    lean = rng.uniform(-1, 1, (n, 6, 2)) * 0.05
    held = 1 - smooth(0.16, 0.3, far)
    tilt = (lean[sector, band, 0] * dx + lean[sector, band, 1] * dy) * held
    crushed = np.clip(1 - far / (0.011 + 0.008 * (fbm(h, w, 60, seed + 1) - 0.5)), 0, 1)
    light = np.maximum(light, np.clip(crushed * 1.6, 0, 1.0) * (0.8 + 0.7 * (noise(h, w, 300, seed + 2) - 0.3)))
    # behind it nothing to be seen, and a thin rime that crept up from the lower edge
    rime = smooth(0.42, 0.1, yy / h + 0.22 * (fbm(h, w, 14, seed + 3) - 0.5)) * fbm(h, w, 70, seed + 4)
    dark = np.array((0.012, 0.014, 0.017))[None, None]
    color = dark + rime[..., None] * 0.16 * np.array((0.8, 0.9, 1.0))
    color = color * (1 - light[..., None]) + np.array((0.9, 0.92, 0.94))[None, None] * light[..., None]
    return np.clip(color, 0, 1), tilt - light * 1.2


def scratches(h, w, count, seed, length=(0.03, 0.12), width=1.0):
    """Thin straight scratches (0 to 1) at random places and angles."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w))
    yy, xx = np.mgrid[0:h, 0:w]
    for _ in range(count):
        cx, cy = rng.random() * w, rng.random() * h
        angle = rng.random() * math.pi
        half = rng.uniform(*length) * w / 2
        dx, dy = math.cos(angle), math.sin(angle)
        x0, x1 = int(max(0, cx - half - 2)), int(min(w, cx + half + 2))
        y0, y1 = int(max(0, cy - half - 2)), int(min(h, cy + half + 2))
        if x1 <= x0 or y1 <= y0:
            continue
        px, py = xx[y0:y1, x0:x1] - cx, yy[y0:y1, x0:x1] - cy
        along = px * dx + py * dy
        across = np.abs(-px * dy + py * dx)
        line = np.clip(1 - across / width, 0, 1) * (np.abs(along) < half) * rng.uniform(0.4, 1)
        out[y0:y1, x0:x1] = np.maximum(out[y0:y1, x0:x1], line)
    return out


def leather(h, w, seed, color=(0.36, 0.22, 0.12), stitch=True):
    """Worn leather: its grain, darker where hands and grease have been, scuffed pale, scratched, darkened at its edges, stitched along them; color and height."""
    grain = noise(h, w, w / 3, seed) * 0.5 + noise(h, w, w / 7, seed + 1) * 0.5
    mottle = fbm(h, w, 6, seed + 2)
    scuff = smooth(0.62, 0.8, fbm(h, w, 10, seed + 3))
    stain = smooth(0.6, 0.78, fbm(h, w, 4, seed + 4))
    marks = scratches(h, w, int(w * h / 2500), seed + 5, width=1.2)
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    edge = np.minimum(np.minimum(u, 1 - u) * w, np.minimum(v, 1 - v) * h)
    rim = 1 - smooth(0, 10, edge)
    base = np.array(color)[None, None] * (0.75 + 0.45 * mottle[..., None]) * (0.88 + 0.24 * grain[..., None])
    pale = np.array([0.42, 0.33, 0.25])[None, None]
    rgb = base * (1 - 0.55 * scuff[..., None]) + pale * 0.55 * scuff[..., None] * (0.8 + 0.4 * grain[..., None])
    rgb *= (1 - 0.45 * stain[..., None]) * (1 - 0.35 * rim[..., None])
    rgb = rgb * (1 - 0.6 * marks[..., None]) + pale[0, 0] * 1.2 * 0.6 * marks[..., None]
    height = grain * 0.6 - marks * 0.8 - rim * 0.5
    if stitch:
        inset = 7
        dots = ((np.abs(edge - inset) < 1.2) & (((u * w + v * h).astype(int) // 5) % 2 == 0))
        rgb[dots] = (0.5, 0.42, 0.3)
        height[dots] += 0.5
    return np.clip(rgb, 0, 1), height


def strands(h, w, seed, color, spread=0.35, grease=0.0, sparse=0.0, contrast=0.6, edges=True):
    """Hair as cards draw it: strands along the picture's width (u along their length), each a little lighter or darker, ragged at the ends and along the edges, `sparse` of them left out (thin hair, the skin showing between), `contrast` how far one strand's light differs from the next; without `edges` the picture tiles across its strands, never thinning at its sides; RGBA."""
    rng = np.random.default_rng(seed)
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    lines = rng.random(h)
    row = np.minimum((v * h).astype(int), h - 1)
    shade = 1 - contrast / 2 + contrast * lines[row]
    shade *= 0.85 + 0.3 * noise(h, w, 40, seed + 1)
    rgb = np.array(color)[None, None] * shade[..., None] * (1 + spread * (noise(h, w, 3, seed + 2)[..., None] - 0.5))
    if grease:
        rgb += grease * smooth(0.55, 0.9, noise(h, w, 8, seed + 3))[..., None] * 0.2
    # ragged ends and sides: each strand ends at its own length, the card thins out at its edges
    ends = rng.uniform(0.85, 1.0, h)[row]
    starts = rng.uniform(0.0, 0.08, h)[row]
    side = 1 - np.abs(v - 0.5) * 2
    # strands lie together in clumps, as combed greasy hair does: thick in a clump, few between
    knots = rng.random(15)
    clump = smooth(0.3, 0.7, np.interp(v[:, :1], np.linspace(0, 1, 15), knots))
    # thinner towards the card's edges and its ends, each strand ending on its own
    thin = (1 - smooth(0.0, 0.35, side)) * 0.5 * edges + (1 - smooth(0.0, 0.15, u)) * 0.4
    alpha = (u < ends) & (u > starts) & (lines[row] > 0.12 + sparse * (1 - 0.8 * clump) + thin)
    return np.concatenate([np.clip(rgb, 0, 1), alpha[..., None].astype(float)], -1)


def tobacco(h, w, seed):
    """A cigar's wrapper leaf along u (the lit end at u = 1): brown with its veins running round it, a red and gold band near the mouth end, ash and an ember at the tip."""
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    leaf = fbm(h, w, 12, seed)
    veins = smooth(0.48, 0.5, np.abs(((u * 9 + v * 2.5 + 0.2 * leaf) % 1) - 0.5))
    rgb = np.array([0.3, 0.18, 0.09])[None, None] * (0.75 + 0.5 * leaf[..., None]) * (1 - 0.25 * veins[..., None])
    band = (u > 0.12) & (u < 0.2)
    rgb[band] = np.array([0.55, 0.06, 0.05]) * (0.85 + 0.3 * leaf[band, None])
    rgb[band & ((np.abs(u - 0.125) < 0.006) | (np.abs(u - 0.195) < 0.006))] = (0.8, 0.62, 0.25)
    ash = u > 0.93
    rgb[ash] = np.array([0.42, 0.4, 0.38]) * (0.7 + 0.6 * leaf[ash, None])
    ember = (u > 0.975)
    rgb[ember] = np.array([1.0, 0.35, 0.05]) * (0.7 + 0.5 * leaf[ember, None])
    chewed = u < 0.04
    rgb[chewed] *= 0.6
    return np.clip(rgb, 0, 1), leaf * 0.5 - veins * 0.4


def emblem(h, w, seed, field, rays, rim=(0.85, 0.66, 0.28)):
    """A round pin's face: a rim of gold round a field, a sun with its rays in the middle and a ring of five stars (the regime's sun and stars); color and height."""
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    x, y = u * 2 - 1, v * 2 - 1
    r = np.hypot(x, y)
    a = np.arctan2(y, x)
    grain = noise(h, w, 30, seed)
    rgb = np.array(field)[None, None] * (0.9 + 0.2 * grain[..., None])
    height = np.zeros((h, w))
    sun = (r < 0.22) | ((r < 0.42) & (np.cos(a * 12) > 0.55))
    stars = np.zeros((h, w), bool)
    for k in range(5):
        c = a - (k * 2 * math.pi / 5 + math.pi / 2)
        sx, sy = 0.66 * math.cos(k * 2 * math.pi / 5 + math.pi / 2), 0.66 * math.sin(k * 2 * math.pi / 5 + math.pi / 2)
        dx, dy = x - sx, y - sy
        rr, aa = np.hypot(dx, dy), np.arctan2(dy, dx)
        star = rr < 0.11 * (0.55 + 0.45 * np.cos(5 * (aa - math.pi / 2))) ** 2 + 0.03
        stars |= star
    metal = np.array(rays)[None, None] * (0.85 + 0.3 * grain[..., None])
    rgb[sun | stars] = metal[sun | stars]
    height[sun | stars] = 1
    edge = r > 0.86
    rgb[edge] = np.array(rim) * (0.85 + 0.3 * grain[edge, None])
    height[edge] = 1.2
    return np.clip(rgb, 0, 1), height


def wave_pin(h, w, seed):
    """Colateral Cola's pin: red enamel, a white wave across it, a rim of polished gold."""
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    x, y = u * 2 - 1, v * 2 - 1
    r = np.hypot(x, y)
    grain = noise(h, w, 30, seed)
    rgb = np.array([0.72, 0.03, 0.04])[None, None] * (0.92 + 0.16 * grain[..., None])
    wave = np.abs(y - 0.28 * np.sin(x * 3.2)) < 0.12
    rgb[wave] = (0.95, 0.94, 0.92)
    rgb[r > 0.86] = (0.86, 0.68, 0.3)
    height = wave * 0.6 + (r > 0.86) * 1.0
    return np.clip(rgb, 0, 1), height


def fabric(h, w, seed, color, ribs=0):
    """A woven strap: its threads, ribs across it (`ribs` along u), a little worn; color and height."""
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    weave = (np.sin(u * w * 1.6) * np.sin(v * h * 1.6)) * 0.5 + 0.5
    rib = (np.sin(u * ribs * 2 * math.pi) * 0.5 + 0.5) if ribs else np.zeros((h, w))
    wear = fbm(h, w, 6, seed)
    rgb = np.array(color)[None, None] * (0.75 + 0.25 * weave[..., None]) * (0.8 + 0.4 * wear[..., None]) * (0.85 + 0.15 * rib[..., None])
    return np.clip(rgb, 0, 1), weave * 0.3 + rib * 0.6


def fine_cloth(h, w, color, twill=0.0):
    """A rich man's new cloth, even and clean: one color, its fine diagonal weave as deep as `twill` (silk's; 0 a plain shirt's); color and height."""
    v, u = np.mgrid[0:h, 0:w]
    weave = np.sin((u + v) * 2 * math.pi / 16) * 0.5 + 0.5
    return np.clip(np.array(color)[None, None] * (1 - twill * weave[..., None]), 0, 1), weave * twill


def composite(h, w, seed, color):
    """A suit's hard composite: its paint worn to the grey core at the edges and scratched, dulled by dirt; color and height."""
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    wear = fbm(h, w, 8, seed)
    scratch = scratches(h, w, 60, seed + 1, length=(0.02, 0.08))
    worn = smooth(0.62, 0.8, wear) + scratch * 0.8
    base = np.array(color)[None, None] * (0.85 + 0.25 * noise(h, w, 30, seed + 2)[..., None])
    core = np.array([0.32, 0.31, 0.3])[None, None]
    rgb = base * (1 - np.clip(worn, 0, 1)[..., None]) + core * np.clip(worn, 0, 1)[..., None]
    rgb *= 1 - 0.25 * smooth(0.4, 0.9, fbm(h, w, 4, seed + 3))[..., None]
    return np.clip(rgb, 0, 1), -scratch * 0.5 - worn * 0.2


def knocked(h, w, seed, color):
    """A hard shell's paint after years of knocks (a square picture, laid on evenly): fine scuffs every way, a few gouges, chips broken out of it in clusters, a pale primer round each and the grey core within; dirt only as a faint cloud, never in runs. Color and height."""
    rub = smooth(0.5, 0.85, fbm(h, w, 7, seed))
    fine = scratches(h, w, 260, seed + 1, length=(0.01, 0.05), width=0.6) * (0.25 + 0.75 * rub)
    gouge = scratches(h, w, 14, seed + 2, length=(0.04, 0.14), width=1.6)
    # chips: broken edges, thick only where the shell was knocked
    grain = 0.6 * noise(h, w, 46, seed + 3) + 0.4 * noise(h, w, 120, seed + 4)
    where = 0.86 - 0.2 * smooth(0.45, 0.8, fbm(h, w, 5, seed + 5, octaves=3))
    primer, core = smooth(where - 0.05, where - 0.035, grain), smooth(where, where + 0.012, grain)
    rgb = np.array(color)[None, None] * (0.93 + 0.1 * noise(h, w, 24, seed + 6)[..., None])
    rgb = rgb * (1 - 0.16 * smooth(0.45, 0.9, fbm(h, w, 3, seed + 7))[..., None])
    for share, tone in ((0.35 * fine, (0.5, 0.49, 0.46)), (0.75 * primer, (0.62, 0.6, 0.55)), (np.maximum(core, gouge * 0.85), (0.2, 0.19, 0.185))):
        share = np.clip(share, 0, 1)[..., None]
        rgb = rgb * (1 - share) + np.array(tone)[None, None] * share
    return np.clip(rgb, 0, 1), -0.12 * fine - 0.5 * gouge - 0.35 * primer - 0.35 * core


def goggles_map(h, w, seed):
    """The goggles' atlas: its left half along a cup its rubber, then its steel ring, sooted and scratched; its right half their glass, dark green, pitted by sparks."""
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    soot = fbm(h, w, 8, seed)
    marks = scratches(h, w, 60, seed + 1, width=1.0)
    pits = noise(h, w, 90, seed + 2) > 0.88
    rubber = np.array([0.07, 0.07, 0.065])[None, None] * (0.8 + 0.5 * soot[..., None])
    steel = np.array([0.5, 0.49, 0.46])[None, None] * (0.6 + 0.5 * soot[..., None])
    # along a cup (u 0 to 0.5): its rubber, then the steel ring that holds the glass
    rgb = np.where(((u > 0.33) & (u < 0.5))[..., None], steel, rubber)
    rgb = rgb * (1 - 0.5 * marks[..., None]) + 0.5 * marks[..., None] * 0.6
    glass = np.array([0.06, 0.2, 0.11])[None, None] * (0.7 + 0.6 * soot[..., None])
    rgb = np.where((u > 0.5)[..., None], glass, rgb)
    rgb[(u > 0.5) & pits] = (0.35, 0.33, 0.28)
    height = marks * -0.5 + soot * 0.3
    return np.clip(rgb, 0, 1), height


def picture(name, array, alpha=False, data=False):
    """A picture of Blender's from an array (rows bottom first, RGB or RGBA, 0 to 1); `data` for values that are no colors (a normal map), its color space set before its pixels, since setting it after blanks a picture made in code."""
    h, w = array.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=alpha)
    if data:
        img.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :array.shape[2]] = array
    img.pixels.foreach_set(rgba.reshape(-1))
    img.update()
    return img


# ---- dirt and paint on a person's own maps ---------------------------------------------------

def region(shape, box):
    """A soft mask (0 to 1) of a box (u0, v0, u1, v1) of a map, its edges eased over 1 % of the map."""
    h, w = shape
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    u0, v0, u1, v1 = box
    return smooth(u0 - 0.01, u0 + 0.01, u) * smooth(-u1 - 0.01, -u1 + 0.01, -u) * smooth(v0 - 0.01, v0 + 0.01, v) * smooth(-v1 - 0.01, -v1 + 0.01, -v)


def grime(rgb, share, seed, boxes=None, tint=(0.16, 0.13, 0.1)):
    """Lays dirt over cloth (`rgb`, in place): blotches of a grimy tint, a fine speckle and a duller, faded weave, by `share`; within `boxes` (u0, v0, u1, v1) only, where given."""
    h, w = rgb.shape[:2]
    where = np.ones((h, w)) if not boxes else np.clip(sum(region((h, w), b) for b in boxes), 0, 1)
    # soft, broad dirt that darkens the cloth towards the tint, never a pattern of its own
    blotch = smooth(0.35, 1.0, fbm(h, w, 5, seed, octaves=5)) * share * 0.7 * where
    speck = smooth(0.8, 0.95, noise(h, w, w / 2, seed + 1)) * 0.3 * share * where
    grey = rgb.mean(-1, keepdims=True)
    faded = rgb * (1 - 0.3 * share * where[..., None]) + grey * 0.3 * share * where[..., None]
    dirty = faded * 0.55 + np.array(tint) * faded.mean(-1, keepdims=True) * 1.6
    rgb[...] = faded * (1 - blotch[..., None]) + dirty * blotch[..., None]
    rgb[...] *= (1 - speck[..., None] * 0.5)


def stains(rgb, spots, seed, tint=(0.84, 0.76, 0.5)):
    """Stains on cloth (`rgb`, in place): each spot (u, v, radius, strength) a ragged blot of a yellowed tint, darker at its tide line (sweat under the arms, grease down a shirt's front)."""
    h, w = rgb.shape[:2]
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    rag = fbm(h, w, 20, seed)
    for i, (cu, cv, radius, strength) in enumerate(spots):
        d = np.hypot(u - cu, v - cv) / radius + (rag - 0.5) * 0.8
        blot = (1 - smooth(0.7, 1.0, d)) * strength
        tide = np.exp(-((d - 0.95) / 0.07) ** 2) * strength * 0.6
        rgb[...] = rgb * (1 - blot[..., None]) + rgb * np.array(tint) * blot[..., None]
        rgb[...] *= (1 - 0.2 * tide[..., None])


def spray(rgb, tags, seed):
    """Spray-painted tags (`rgb`, in place): each (u, v, size, color) a scrawl of a few looping strokes with a soft overspray, the paint thinner where the can moved fast."""
    h, w = rgb.shape[:2]
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w]
    for cu, cv, size, color in tags:
        paint = np.zeros((h, w))
        px, py = cu * w, cv * h
        r = size * w
        x0, x1 = int(max(0, px - 1.5 * r)), int(min(w, px + 1.5 * r))
        y0, y1 = int(max(0, py - 1.5 * r)), int(min(h, py + 1.5 * r))
        sx, sy = xx[y0:y1, x0:x1], yy[y0:y1, x0:x1]
        # a few loops and a slash: points along a wandering path, each a soft dot
        t = np.linspace(0, 1, 160)
        k = rng.uniform(2, 4)
        path_x = px + r * (t * 2 - 1) * 0.9 + r * 0.35 * np.sin(t * k * 2 * math.pi + rng.random() * 6)
        path_y = py + r * 0.45 * np.cos(t * k * 2 * math.pi * 1.5 + rng.random() * 6) + r * 0.2 * (t - 0.5)
        width = max(1.2, r * 0.09)
        for qx, qy in zip(path_x, path_y):
            d = np.hypot(sx - qx, sy - qy)
            paint[y0:y1, x0:x1] = np.maximum(paint[y0:y1, x0:x1], np.clip(1.2 - d / width, 0, 1))
            over = np.exp(-(d / (width * 3)) ** 2) * 0.25
            paint[y0:y1, x0:x1] = np.maximum(paint[y0:y1, x0:x1], over)
        paint *= 0.75 + 0.25 * noise(h, w, w / 6, seed + 7)
        rgb[...] = rgb * (1 - paint[..., None]) + np.array(color) * (0.8 + 0.2 * rgb.mean(-1, keepdims=True)) * paint[..., None]


# ---- things built in code ----------------------------------------------------------------------

def body_tree(body):
    """A BVH of the body as it stands (world space), without its hair cards (a strap pulled over hair presses it down to the head), and its vertices' places, for hanging things on it."""
    mesh = body.data
    to_world = body.matrix_world
    verts = [to_world @ v.co for v in mesh.vertices]
    cards = {i for i, m in enumerate(mesh.materials) if m and m.name.lower().endswith('_opacity')}
    tree = BVHTree.FromPolygons(verts, [tuple(p.vertices) for p in mesh.polygons if p.material_index not in cards])
    near = KDTree(len(verts))
    for i, p in enumerate(verts):
        near.insert(p, i)
    near.balance()
    return tree, near, verts


def material(name, color, height=None, strength=4.0, roughness=0.6, metallic=0.0, cut=False, save=None):
    """A material of a picture drawn in code (`color`, RGB or RGBA) with a normal map from `height`; cut out at half its alpha where `cut`."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    img = picture(name, color, alpha=cut)
    if save:
        save(img, name, 'PNG' if cut else 'JPEG')
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = img
    links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if cut:
        clip = nodes.new('ShaderNodeMath')
        clip.operation = 'ROUND'
        links.new(tex.outputs['Alpha'], clip.inputs[0])
        links.new(clip.outputs[0], bsdf.inputs['Alpha'])
    if height is not None:
        nimg = picture(name + '_normal', normal_map(height, strength), data=True)
        if save:
            save(nimg, name + '_normal', 'JPEG')
        ntex = nodes.new('ShaderNodeTexImage')
        ntex.image = nimg
        bump = nodes.new('ShaderNodeNormalMap')
        links.new(ntex.outputs['Color'], bump.inputs['Color'])
        links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


def mesh_object(name, verts, faces, uvs, mat, weights, away=None):
    """A mesh object in world space: its faces' corners' (u, v) in `uvs` (one per face corner, in order), skinned by `weights` (per vertex a dict of bone name to weight); each face turned to look away from the point `away` where given (a sheet off the body), else outwards as a closed body's would."""
    verts = [Vector(v) for v in verts]
    faces = [tuple(f) for f in faces]
    turned = []
    k = 0
    for f in faces:
        corners = uvs[k:k + len(f)]
        k += len(f)
        a, b, c = verts[f[0]], verts[f[1]], verts[f[2]]
        normal = (b - a).cross(c - a)
        middle = sum((verts[i] for i in f), Vector()) / len(f)
        if away is not None:
            flip = normal.dot(middle - away) < 0
        else:
            flip = False
        turned.append((tuple(reversed(f)), list(reversed(corners))) if flip else (f, corners))
    faces = [f for f, _ in turned]
    uvs = [uv for _, cs in turned for uv in cs]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    if away is None:
        bm = bmesh.new()
        bm.from_mesh(mesh)
        before = [tuple(v.index for v in f.verts) for f in bm.faces]
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        after = [tuple(v.index for v in f.verts) for f in bm.faces]
        bm.free()
        # the corners' (u, v) follow a face that was turned over
        k, fixed = 0, []
        for f0, f1 in zip(before, after):
            corners = uvs[k:k + len(f0)]
            k += len(f0)
            fixed.extend(corners[f0.index(i)] for i in f1)
        uvs = fixed
        bpy.data.meshes.remove(mesh)
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(v) for v in verts], [], after)
    layer = mesh.uv_layers.new(name='UVMap')
    k = 0
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            layer.data[li].uv = uvs[k]
            k += 1
    for poly in mesh.polygons:
        poly.use_smooth = True
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    groups = {}
    for i, wmap in enumerate(weights):
        for bone, weight in wmap.items():
            if bone not in groups:
                groups[bone] = obj.vertex_groups.new(name=bone)
            groups[bone].add([i], weight, 'REPLACE')
    return obj


def grid_faces(rows, cols, ok=None):
    """Quads of a grid of rows × cols points (index r * cols + c), each corner's (u, v) by its place in the grid; only quads whose corners are all `ok`."""
    faces, uvs = [], []
    for r in range(rows - 1):
        for c in range(cols - 1):
            quad = (r * cols + c, r * cols + c + 1, (r + 1) * cols + c + 1, (r + 1) * cols + c)
            if ok is not None and not all(ok[i] for i in quad):
                continue
            faces.append(quad)
            uvs.extend([(c / (cols - 1), r / (rows - 1)), ((c + 1) / (cols - 1), r / (rows - 1)), ((c + 1) / (cols - 1), (r + 1) / (rows - 1)), (c / (cols - 1), (r + 1) / (rows - 1))])
    return faces, uvs


def thicken(verts, faces, uvs, behind):
    """A sheet (`verts`, quads `faces`, their corners' `uvs`) given a thickness: a back layer `behind` (a vector per vertex) from the front, the back's faces turned round, and a strip along every open edge joining the two; the back takes the front's (u, v), an edge's strip a thin band of it. Vertices, faces and corners' (u, v)."""
    n = len(verts)
    out_v = [Vector(v) for v in verts] + [Vector(v) + Vector(b) for v, b in zip(verts, behind)]
    out_f, out_uv = [], []
    corner_uv = {}
    k = 0
    for f in faces:
        corners = uvs[k:k + len(f)]
        k += len(f)
        out_f.append(tuple(f))
        out_uv.extend(corners)
        out_f.append(tuple(i + n for i in reversed(f)))
        out_uv.extend(reversed(corners))
        for i, uv in zip(f, corners):
            corner_uv[i] = uv
    count = {}
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            key = (min(a, b), max(a, b))
            count[key] = count.get(key, 0) + 1
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            if count[(min(a, b), max(a, b))] == 1:
                out_f.append((b, a, a + n, b + n))
                ua, ub = corner_uv[a], corner_uv[b]
                out_uv.extend([ub, ua, ua, ub])
    return out_v, out_f, out_uv


def solid_ribbon(points, normals, width, thick):
    """A strap of `width` (m) and `thick` (m) along `points` lying on a surface with `normals`: its top, bottom, edges and ends; vertices, faces and their corners' (u, v), u along it."""
    n = len(points)
    verts = []
    for i in range(n):
        p, nrm = points[i], normals[i]
        along = (points[min(n - 1, i + 1)] - points[max(0, i - 1)]).normalized()
        side = along.cross(nrm).normalized()
        for s, t in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
            verts.append(p + side * s * width / 2 + nrm * t * thick)
    faces, uvs = [], []
    length = sum((points[i + 1] - points[i]).length for i in range(n - 1))
    at = [0.0]
    for i in range(n - 1):
        at.append(at[-1] + (points[i + 1] - points[i]).length)
    for i in range(n - 1):
        for a, b, va, vb in ((3, 2, 1.0, 0.0), (0, 3, 0.0, 0.0), (1, 0, 0.0, 1.0), (2, 1, 0.0, 0.0)):
            faces.append((i * 4 + a, i * 4 + b, (i + 1) * 4 + b, (i + 1) * 4 + a))
            u0, u1 = at[i] / length, at[i + 1] / length
            v0, v1 = (0.0, 1.0) if (a, b) in ((3, 2), (1, 0)) else (0.0, 0.08)
            uvs.extend([(u0, v0), (u0, v1), (u1, v1), (u1, v0)])
    # its two ends closed: Blender turns an open strap's faces inwards, and shade.ts then finds it dark all over
    k = (n - 1) * 4
    faces.extend([(0, 1, 2, 3), (k + 3, k + 2, k + 1, k)])
    uvs.extend([(0.0, 0.0), (0.0, 1.0), (0.0, 1.0), (0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (1.0, 1.0), (1.0, 0.0)])
    return verts, faces, uvs


def tube(start, axis, length, radius, sides=12, rings=8, cap=True, taper=0.0):
    """A closed tube from `start` along `axis` (unit) of `length` and `radius`, its far end narrowed by `taper`; vertices, faces and corners' (u, v), u along it and v round it."""
    axis = axis.normalized()
    a = axis.orthogonal().normalized()
    b = axis.cross(a)
    verts, faces, uvs = [], [], []
    for r in range(rings + 1):
        t = r / rings
        rad = radius * (1 - taper * t)
        for s in range(sides + 1):
            ang = 2 * math.pi * s / sides
            verts.append(start + axis * length * t + (a * math.cos(ang) + b * math.sin(ang)) * rad)
    for r in range(rings):
        for s in range(sides):
            i = r * (sides + 1) + s
            faces.append((i, i + 1, i + sides + 2, i + sides + 1))
            uvs.extend([(r / rings, s / sides), (r / rings, (s + 1) / sides), ((r + 1) / rings, (s + 1) / sides), ((r + 1) / rings, s / sides)])
    if cap:
        for r, u in ((0, 0.0), (rings, 1.0)):
            centre = len(verts)
            verts.append(start + axis * length * (r / rings))
            for s in range(sides):
                i = r * (sides + 1) + s
                faces.append((i, i + 1, centre) if r else (i + 1, i, centre))
                uvs.extend([(u, s / sides), (u, (s + 1) / sides), (u, 0.5)] if r else [(u, (s + 1) / sides), (u, s / sides), (u, 0.5)])
    return verts, faces, uvs


def disc(centre, normal, radius, thick, sides=20):
    """A flat round pin: its face (u, v across it), its edge and its back; vertices, faces, corners' (u, v)."""
    normal = normal.normalized()
    a = normal.orthogonal().normalized()
    # its picture upright: a along the world's x as far as the normal allows
    x = Vector((1, 0, 0))
    a = (x - normal * x.dot(normal)).normalized()
    b = normal.cross(a)
    verts, faces, uvs = [], [], []
    for z in (thick, 0.0):
        for s in range(sides):
            ang = 2 * math.pi * s / sides
            verts.append(centre + normal * z + (a * math.cos(ang) + b * math.sin(ang)) * radius)
    top = len(verts)
    verts.append(centre + normal * thick)
    for s in range(sides):
        t = (s + 1) % sides
        faces.append((s, t, top))
        ang0, ang1 = 2 * math.pi * s / sides, 2 * math.pi * t / sides
        uvs.extend([(0.5 + 0.5 * math.cos(ang0), 0.5 + 0.5 * math.sin(ang0)), (0.5 + 0.5 * math.cos(ang1), 0.5 + 0.5 * math.sin(ang1)), (0.5, 0.5)])
        faces.append((t, s, sides + s, sides + t))
        uvs.extend([(0.98, 0.5), (0.98, 0.5), (0.99, 0.5), (0.99, 0.5)])
    return verts, faces, uvs


def weights_near(near, body, verts, bones=None):
    """Each of `verts` skinned as the body's nearest vertex is, by the bones in `bones` only where given (renormalized), else to the first of them."""
    names = {g.index: g.name for g in body.vertex_groups}
    out = []
    for p in verts:
        _, i, _ = near.find(p)
        w = {names[g.group]: g.weight for g in body.data.vertices[i].groups if g.weight > 0.01}
        if bones:
            w = {k: v for k, v in w.items() if k in bones}
            if not w:
                w = {bones[0]: 1.0}
        total = sum(w.values())
        out.append({k: v / total for k, v in w.items()})
    return out


def join(body, objects):
    """Joins `objects` into the body, so one skinned mesh carries them."""
    if not objects:
        return
    # one map for all: a joined mesh keeps only the (u, v) of a layer of the body's own name
    for obj in objects:
        obj.data.uv_layers[0].name = body.data.uv_layers.active.name
    with bpy.context.temp_override(active_object=body, selected_editable_objects=[body, *objects], object=body):
        bpy.ops.object.join()
