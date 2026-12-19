"""A laced work boot built in code, as a real one is made (see `boots` in rocketbox.py): the upper
lofted from level outlines (the foot's outline at the sole, its toe box rounding off into the
nose, the instep rising to the ankle, a straight shaft round the shin above it), a toe cap and a
heel counter stitched over it, a tongue down its front, eyelets up the instep and speed hooks up
the shaft with the lace crossing between them, a padded collar round the top; under it a rubber
sole with a welt, lugs round its edge and the step of the heel's breast before the arch, and on
the floor two slim iron plates (heel and ball) with the magnet's drum across the back of the heel.
Pure geometry in the foot's frame, no Blender: each part as points (world space, m), faces, the
corners' (u, v) and the share of the toe and of the calf at each point, for skinning.

The proportions follow a work boot's: the sole 22 mm (the heel's breast 11 mm over the floor
under the arch), the toe box 78 mm high, the ankle's front at 145 mm, the shaft to mid-shin."""
import math
from mathutils import Vector

# heights over the floor (m): the iron plates, the rubber sole on them, the top of the toe box,
# where the outline is the shaft's, the arch's lift under the sole between heel and ball
IRON, SOLE, TOE_H, ANKLE_H, ARCH = 0.005, 0.022, 0.078, 0.145, 0.011
UP0 = IRON + SOLE
# the nose's rounding along the foot, the heel's in plan, how far the welt stands out round the
# upper, the lugs' depth, the caps' and the tongue's stand off the upper (m)
NOSE, HEEL_ROUND, WELT, LUG, CAP = 0.05, 0.04, 0.0035, 0.0028, 0.0016
# where the heel block ends and the ball's tread begins (shares of the boot's length from the heel)
HEEL_END, BALL = 0.28, 0.6
# samples along each side of an outline, and the levels of the upper
SIDE = 26


def smoothstep(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


class Boot:
    """The boot of one foot: `foot` the foot's bone (world, m), `ahead` and `across` its directions
    on the floor, `back` and `front` how far the boot reaches behind and before the bone along
    `ahead`, `width(a)` the middle and half width across of the shoe at `a` (along, from the bone),
    `shin(z)` the shin's axis at height `z` (world point), `leg` the shaft's radius round it, `top`
    the shaft's height."""

    def __init__(self, foot, ahead, across, back, front, width, shin, leg, top):
        self.foot, self.ahead, self.across = foot, ahead, across
        self.up = Vector((0, 0, 1))
        self.base = Vector((foot.x, foot.y, 0))
        self.back, self.front, self.width, self.shin, self.top = back, front, width, shin, top
        self.ra, self.rc = leg, leg * 0.9
        # the instep meets the shaft's front at the ankle
        ca, _ = self.shaft_centre(ANKLE_H)
        self.instep = ca + self.ra
        self.nose = front - NOSE

    def at(self, a, c, z):
        """The world point `a` along, `c` across, `z` over the floor."""
        return self.base + self.ahead * a + self.across * c + self.up * z

    def shaft_centre(self, z):
        p = self.shin(z) - self.base
        return p.dot(self.ahead), p.dot(self.across)

    def height(self, a):
        """The upper's top over the foot at `a` along: the toe box's nose rounding off, the instep rising to the ankle, the shaft behind it."""
        if a >= self.nose:
            return UP0 + (TOE_H - UP0) * math.sqrt(max(0.0, 1 - ((a - self.nose) / NOSE) ** 2))
        if a >= self.instep:
            t = (self.nose - a) / max(1e-3, self.nose - self.instep)
            # a little full over the instep, as a foot is
            return TOE_H + (ANKLE_H - TOE_H) * (t + 0.25 * t * (1 - t))
        return self.top

    def front_at(self, z):
        """How far forward the upper reaches at height `z`."""
        if z <= UP0:
            return self.front
        if z <= TOE_H:
            return self.nose + NOSE * math.sqrt(max(0.0, 1 - ((z - UP0) / (TOE_H - UP0)) ** 2))
        lo, hi = self.instep, self.nose
        for _ in range(30):
            mid = (lo + hi) / 2
            if self.height(mid) > z:
                lo = mid
            else:
                hi = mid
        return lo

    def foot_outline(self, z, s):
        """The foot's outline at height `z` at shares `s` from heel to toe: the point's along, its middle across and its half width."""
        a0, a1 = self.back, max(self.back + 0.02, self.front_at(z))
        out = []
        for t in s:
            a = a0 + (a1 - a0) * t
            m, h = self.width(a)
            top = self.height(a)
            u = min(1.0, max(0.0, (z - UP0) / max(1e-4, top - UP0)))
            round_top = (1 - u ** 3) ** (1 / 3)
            d = (a - a0) / HEEL_ROUND
            round_heel = math.sqrt(max(0.0, 1 - (1 - d) ** 2)) if d < 1 else 1.0
            # the toe box's tip rounds off in plan too
            e = (a1 - a) / (0.6 * NOSE)
            round_toe = math.sqrt(max(0.0, 1 - (1 - e) ** 2)) if e < 1 else 1.0
            out.append((a, m, h * round_top * round_heel * round_toe))
        return out

    def shaft_outline(self, z, s):
        ca, cc = self.shaft_centre(z)
        return [(ca - self.ra + 2 * self.ra * t, cc, self.rc * math.sqrt(max(0.0, 1 - (2 * t - 1) ** 2))) for t in s]

    def outline(self, z, s):
        """The upper's outline at `z`: the foot's below the toe box's top, the shaft's from the ankle up, eased between."""
        b = smoothstep(TOE_H - 0.02, ANKLE_H, z)
        if b >= 1:
            return self.shaft_outline(z, s)
        foot = self.foot_outline(z, s)
        if b <= 0:
            return foot
        shaft = self.shaft_outline(z, s)
        return [tuple(f[i] * (1 - b) + g[i] * b for i in range(3)) for f, g in zip(foot, shaft)]

    def ring(self, z, s, grow=0.0, lift=None):
        """An outline as a closed ring of world points: up the right side from the heel, back down the left; `grow` out from it; `lift(a)` over `z` where given."""
        line = self.outline(z, s)
        right = [self.at(a, m + h + grow, z + (lift(a) if lift else 0)) for a, m, h in line]
        left = [self.at(a, m - h - grow, z + (lift(a) if lift else 0)) for a, m, h in line]
        heel = self.at(line[0][0] - grow, line[0][1], z + (lift(line[0][0]) if lift else 0))
        toe = self.at(line[-1][0] + grow, line[-1][1], z + (lift(line[-1][0]) if lift else 0))
        return [heel] + right[1:-1] + [toe] + list(reversed(left[1:-1]))

    def shares(self, a, z):
        """The share of the toe's bone and of the calf's at a point `a` along, `z` high."""
        toe = smoothstep(0.62, 0.82, (a - self.back) / (self.front - self.back))
        calf = smoothstep(0.1, 0.2, z)
        return toe, calf

    def along(self, p):
        return (p - self.base).dot(self.ahead)


def cosine(n):
    return [(1 - math.cos(math.pi * i / (n - 1))) / 2 for i in range(n)]


def loft(rings, v_of):
    """Quads between consecutive closed rings of equal length; the corners' (u, v): u round the ring, v by `v_of(level)`."""
    verts = [p for r in rings for p in r]
    n = len(rings[0])
    faces, uvs = [], []
    for k in range(len(rings) - 1):
        for j in range(n):
            j1 = (j + 1) % n
            faces.append((k * n + j, k * n + j1, (k + 1) * n + j1, (k + 1) * n + j))
            u0, u1 = j / n, (j + 1) / n
            uvs += [(u0, v_of(k)), (u1, v_of(k)), (u1, v_of(k + 1)), (u0, v_of(k + 1))]
    return verts, faces, uvs


def loft_open(rows):
    """Quads between consecutive open lines of equal length; the corners' (u, v) by their places in the grid."""
    verts = [p for r in rows for p in r]
    n = len(rows[0])
    faces, uvs = [], []
    for k in range(len(rows) - 1):
        for j in range(n - 1):
            faces.append((k * n + j, k * n + j + 1, (k + 1) * n + j + 1, (k + 1) * n + j))
            uvs += [(j / (n - 1), k / (len(rows) - 1)), ((j + 1) / (n - 1), k / (len(rows) - 1)), ((j + 1) / (n - 1), (k + 1) / (len(rows) - 1)), (j / (n - 1), (k + 1) / (len(rows) - 1))]
    return verts, faces, uvs


def sweep(points, radius, sides=8):
    """A tube swept round a closed ring of `points`: vertices, faces, corners' (u, v)."""
    n = len(points)
    centre = sum(points, Vector()) / n
    verts, faces, uvs = [], [], []
    for i, p in enumerate(points):
        tangent = (points[(i + 1) % n] - points[i - 1]).normalized()
        out = (p - centre)
        out = (out - tangent * out.dot(tangent)).normalized()
        up = tangent.cross(out).normalized()
        for s in range(sides):
            ang = 2 * math.pi * s / sides
            verts.append(p + (out * math.cos(ang) + up * math.sin(ang)) * radius)
    for i in range(n):
        for s in range(sides):
            a, b = i * sides + s, i * sides + (s + 1) % sides
            c, d = ((i + 1) % n) * sides + (s + 1) % sides, ((i + 1) % n) * sides + s
            faces.append((a, b, c, d))
            uvs += [(i / n, s / sides), (i / n, (s + 1) / sides), ((i + 1) / n, (s + 1) / sides), ((i + 1) / n, s / sides)]
    return verts, faces, uvs


def rod(a, b, radius, sides=6):
    """A thin round rod from `a` to `b`, open at its ends."""
    axis = (b - a)
    length = axis.length
    axis = axis.normalized()
    x = axis.orthogonal().normalized()
    y = axis.cross(x)
    verts, faces, uvs = [], [], []
    for t in (0.0, 1.0):
        for s in range(sides):
            ang = 2 * math.pi * s / sides
            verts.append(a + axis * length * t + (x * math.cos(ang) + y * math.sin(ang)) * radius)
    for s in range(sides):
        s1 = (s + 1) % sides
        faces.append((s, s1, sides + s1, sides + s))
        uvs += [(0, s / sides), (0, (s + 1) / sides), (1, (s + 1) / sides), (1, s / sides)]
    return verts, faces, uvs


def build(boot):
    """Every part of `boot` (a Boot): a dict of part name to (vertices, faces, corners' (u, v)), the parts: 'upper' (leather), 'cap' (the toe cap, the heel counter and the tongue, darker leather stitched over it), 'sole' (rubber, with the lace), 'iron' (the plates, the drum, the eyelets and the speed hooks)."""
    parts = {}
    # the upper: levels from the sole up, denser in the toe box
    levels = [UP0 + (TOE_H - UP0) * t for t in (0, 0.15, 0.32, 0.5, 0.66, 0.8, 0.91, 1.0)]
    levels += [TOE_H + (ANKLE_H - TOE_H) * t for t in (0.14, 0.3, 0.46, 0.62, 0.78, 0.9, 1.0)]
    levels += [ANKLE_H + (boot.top - ANKLE_H) * t for t in (0.2, 0.4, 0.6, 0.8, 1.0)]
    s = cosine(SIDE)
    rings = [boot.ring(z, s) for z in levels]
    verts, faces, uvs = loft(rings, lambda k: (levels[k] - UP0) / (boot.top - UP0))
    # the bottom closed under the foot, strip by strip from the heel to the toe
    n = len(rings[0])
    for i in range(SIDE - 1):
        r0, r1 = i, i + 1
        l0, l1 = (n - i) % n, n - i - 1
        if i == 0:
            faces.append((r0, r1, l1))
        elif i == SIDE - 2:
            faces.append((r0, r1, l0))
        else:
            faces.append((r0, r1, l1, l0))
        uvs += [(0.5, 0.0)] * len(faces[-1])
    parts['upper'] = (verts, faces, uvs)

    # the caps over the upper, each lofted from its own strips of the outline, CAP off it, so its
    # edge runs smooth: the toe cap over the toe box's front, its edge a curve across the foot; the
    # heel counter round the heel, high at the back and lower towards the arch; the tongue down
    # the front between the laces
    length = boot.front - boot.back
    lace_lo, lace_hi = TOE_H + 0.006, boot.top - 0.012
    cv, cf, cu = [], [], []

    def strip(z, s0, s1, grow, n=14):
        """The outline at `z` between the shares s0 and s1 of the way from the heel to the toe, on both sides, `grow` out: one open line from the right side round the end to the left."""
        ss = [s0 + (s1 - s0) * t for t in cosine(n)]
        line = boot.outline(z, ss)
        right = [boot.at(a, m + h + grow, z) for a, m, h in line]
        left = [boot.at(a, m - h - grow, z) for a, m, h in line]
        if s1 >= 1.0:
            return right + list(reversed(left[:-1]))
        return list(reversed(left[1:])) + right if s0 <= 0.0 else right + list(reversed(left))

    def add_loft(rows):
        v, f, u = loft_open(rows)
        b = len(cv)
        cv.extend(v)
        cf.extend(tuple(i + b for i in q) for q in f)
        cu.extend(u)

    def share(z, a):
        a0, a1 = boot.back, max(boot.back + 0.02, boot.front_at(z))
        return min(1.0, max(0.0, (a - a0) / (a1 - a0)))

    # the toe cap: up to the toe box's top, its edge 55 mm behind the nose at the sole, curving forward over the top
    toe_levels = [UP0 + (TOE_H - UP0) * t for t in (0.0, 0.25, 0.5, 0.7, 0.85, 0.95)]
    add_loft([strip(z, share(z, boot.front - 0.06 + 0.03 * ((z - UP0) / (TOE_H - UP0)) ** 2), 1.0, CAP) for z in toe_levels])
    # the heel counter: 80 mm up at the back, its edge sloping down to the sole 95 mm forward
    heel_levels = [UP0 + (0.11 - UP0) * t for t in (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)]
    add_loft([strip(z, 0.0, share(z, boot.back + 0.1 - 0.075 * ((z - UP0) / (0.11 - UP0))), CAP) for z in heel_levels])
    # the tongue: the front strip as wide as the laces stand apart
    tongue_levels = [lace_lo - 0.008 + (lace_hi + 0.01 - lace_lo) * t for t in cosine(10)]

    def tongue_from(z):
        line = boot.outline(z, [t / 60 for t in range(61)])
        for k in range(60, 0, -1):
            if line[k][2] >= 0.019:
                return k / 60
        return 0.9

    add_loft([strip(z, tongue_from(z), 1.0, CAP * 0.5, n=8) for z in tongue_levels])
    parts['cap'] = (cv, cf, cu)

    # the sole: the upper's outline at its foot grown by the welt, from the iron up to a little
    # over the upper's foot; its bottom lifted under the arch (the heel's breast a step), lugs
    # round its edge on the heel and the ball
    sole_s = sorted(set(cosine(SIDE + 10) + [HEEL_END - 0.004, HEEL_END + 0.004, BALL - 0.03, BALL]))

    def lift(a):
        u = (a - boot.back) / length
        if u <= HEEL_END:
            return 0.0
        if u <= HEEL_END + 0.004:
            return ARCH * (u - HEEL_END) / 0.004
        if u <= BALL - 0.03:
            return ARCH
        if u <= BALL:
            return ARCH * (BALL - u) / 0.03
        return 0.0

    def tread(ring, depth):
        # every other point of the edge on the heel and the ball drawn in: the lugs
        out = []
        for j, p in enumerate(ring):
            u = (boot.along(p) - boot.back) / length
            middle = boot.at(boot.along(p), boot.width(boot.along(p))[0], p.z)
            d = (p - middle)
            d.z = 0
            on_tread = u <= HEEL_END - 0.01 or u >= BALL + 0.01
            out.append(p - d.normalized() * depth if (on_tread and j % 2 and d.length > 1e-4) else p)
        return out

    bottom = [p for p in boot.ring(UP0, sole_s, WELT - 0.001)]
    sole_rings = [
        [p + Vector((0, 0, 0.003)) for p in boot.ring(UP0, sole_s, WELT - 0.001)],
        boot.ring(UP0 - 0.004, sole_s, WELT),
        boot.ring(UP0 - 0.0065, sole_s, WELT - 0.0015),
        [p + Vector((0, 0, lift(boot.along(p)) - (UP0 - 0.0065 - IRON - 0.007))) for p in boot.ring(UP0 - 0.0065, sole_s, WELT - 0.0015)],
        tread([p + Vector((0, 0, lift(boot.along(p)) - (UP0 - 0.0065 - IRON - 0.007))) for p in boot.ring(UP0 - 0.0065, sole_s, WELT - 0.002)], LUG),
        tread([Vector((p.x, p.y, IRON + lift(boot.along(p)))) for p in boot.ring(UP0, sole_s, WELT - 0.002)], LUG),
    ]
    del bottom
    sv, sf, su = loft(sole_rings, lambda k: k / (len(sole_rings) - 1))
    n = len(sole_rings[0])
    last = (len(sole_rings) - 1) * n
    m = len(sole_s)
    for i in range(m - 1):
        r0, r1 = last + i, last + i + 1
        l0, l1 = last + (n - i) % n, last + n - i - 1
        face = (r0, r1, l1) if i == 0 else (r0, r1, l0) if i == m - 2 else (r0, r1, l1, l0)
        sf.append(face)
        su += [(0.5, 1.0)] * len(face)
    # the lace: crossing from each eyelet to the next one up on the other side, and a speed hook's lace round the hook
    holes = 7
    eyelets = []
    for j in range(holes):
        z = lace_lo + (lace_hi - lace_lo) * j / (holes - 1)
        a, m_, h = boot.outline(z, [1.0])[0]
        pair = []
        for side in (1, -1):
            c = m_ + side * 0.016
            # the surface's point there: the outline's point at that place across, near its front
            line = boot.outline(z, [t / 40 for t in range(41)])
            best = min(line[20:], key=lambda q: abs(q[2] - 0.016) if q[0] > a - 0.06 else 9)
            p = boot.at(best[0], best[1] + side * best[2], z)
            pair.append(p)
        eyelets.append(pair)
    lv, lf, lu = [], [], []
    for j in range(holes - 1):
        for x, y in ((0, 1), (1, 0)):
            a_, b_ = eyelets[j][x], eyelets[j + 1][y]
            out_a = (a_ - boot.at(boot.outline(a_.z, [0.5])[0][0], boot.outline(a_.z, [0.5])[0][1], a_.z))
            out_a.z = 0
            out_b = (b_ - boot.at(boot.outline(b_.z, [0.5])[0][0], boot.outline(b_.z, [0.5])[0][1], b_.z))
            out_b.z = 0
            v, f, u = rod(a_ + out_a.normalized() * 0.0035, b_ + out_b.normalized() * 0.0035, 0.0017)
            base = len(lv)
            lv += v
            lf += [tuple(i + base for i in q) for q in f]
            lu += u
    base = len(sv)
    sv += lv
    sf += [tuple(i + base for i in q) for q in lf]
    su += lu
    parts['sole'] = (sv, sf, su)

    # the iron: a plate under the heel and one under the ball, the drum across the back of the
    # heel, the eyelets' rims and the speed hooks up the shaft
    iv, i_f, iu = [], [], []

    def add(v, f, u):
        b = len(iv)
        iv.extend(v)
        i_f.extend(tuple(i + b for i in q) for q in f)
        iu.extend(u)

    for lo, hi in ((0.02, HEEL_END - 0.02), (BALL + 0.03, 0.97)):
        ps = [lo + (hi - lo) * t for t in cosine(10)]
        line = boot.foot_outline(UP0, ps)
        r = [boot.at(a, mm + hh - 0.003, 0) for a, mm, hh in line]
        l = [boot.at(a, mm - hh + 0.003, 0) for a, mm, hh in line]
        ring = r + list(reversed(l))
        rings_ = [ring, [p + Vector((0, 0, IRON)) for p in ring]]
        v, f, u = loft(rings_, lambda k: k)
        nn = len(ring)
        for i in range(len(ps) - 1):
            for z0 in (0, nn):
                f.append((z0 + i, z0 + i + 1, z0 + nn - i - 2, z0 + nn - i - 1))
                u += [(0.5, 0.5)] * 4
        add(v, f, u)
    heel_line = boot.foot_outline(UP0, [0.04])[0]
    m0, h0 = heel_line[1], max(0.02, heel_line[2])
    start = boot.at(boot.back - 0.006, m0 - h0, 0.0055)
    v, f, u = rod(start, start + boot.across * (2 * h0), 0.0055, sides=10)
    add(v, f, u)
    for j, pair in enumerate(eyelets):
        for p in pair:
            centre = boot.at(*boot.shaft_centre(p.z), p.z) if p.z > ANKLE_H else boot.at(boot.outline(p.z, [0.5])[0][0], boot.outline(p.z, [0.5])[0][1], p.z)
            out = p - centre
            out.z = 0
            out = out.normalized()
            if j >= holes - 3:
                # a speed hook: a short post standing off the shaft, bent up at its end
                add(*rod(p, p + out * 0.006, 0.0016))
                add(*rod(p + out * 0.006, p + out * 0.006 + Vector((0, 0, 0.004)), 0.0015))
            else:
                add(*rod(p - out * 0.0005, p + out * 0.0022, 0.0032, sides=8))
    parts['iron'] = (iv, i_f, iu)
    # the padded collar round the shaft's top, in the caps' leather
    v, f, u = sweep(rings[-1], 0.0065)
    b = len(parts['cap'][0])
    parts['cap'] = (parts['cap'][0] + v, parts['cap'][1] + [tuple(i + b for i in q) for q in f], parts['cap'][2] + u)
    return parts
