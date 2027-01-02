"""What people wear in 2584 over the clothes their avatars come in (`garb` in a person's `dress`, see
rocketbox.py): a sleeveless overgarment with a stand-up collar, sewn round the body as it stands, so
it fits whoever wears it, a shirt, a tie or lapels gone under it. Its shell is found by rays cast in
onto the trunk, smoothed as cloth lies over a hollow, open at the arms, closed at the side of the
chest, edged with a cord; a soft inner collar closes it to the neck. What it is made of says who
wears it: `quilt` (padded in channels, for whoever works in the cold), `canvas` (a yard's work
cloth), `foil` (hull foil, creased), `fine` (the elite's new cloth, spotless)."""
import math
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import numpy as np
import dress

# the shell's grid: round the body, and up it from the hem to the collar's foot
ROUND, ROWS = 60, 34
# how far the shell lies off the clothes under it (m), and a padded channel's height and bulge
LIFT, CHANNEL, BULGE = 0.011, 0.055, 0.007
# how much of an arm's turn the cloth at its armhole's edge takes on, and how far in from the edge that fades out (m)
PULL, PULLED = 0.7, 0.11
# how far down the arm the armhole's lining ends on the sleeve, and how far off the arm's bone a sleeve reaches at most: what lies farther out near the shoulder is the web of the armpit (m)
CUFF, SLEEVE = 0.05, 0.075
TRUNK = ['Bip01 Spine2', 'Bip01 Spine1', 'Bip01 Spine', 'Bip01 Pelvis', 'Bip01 L Clavicle', 'Bip01 R Clavicle', 'Bip01 Neck']


def cloth_picture(kind, h, w, seed, color, wear, patches):
    """The garment's picture and height: its weave or creases, `wear` (0 to 1) fading and staining it, `patches` (u, v, half width, half height, color) sewn on with a stitched edge."""
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    base = np.array(color)[None, None]
    if kind == 'foil':
        crease = np.abs(dress.fbm(h, w, 14, seed, 4) - 0.5) * 2
        rgb = base * (0.55 + 0.75 * dress.smooth(0.0, 0.5, crease)[..., None])
        height = crease * 0.9
    else:
        weave = (np.sin(u * w * 1.5) * np.sin(v * h * 1.5)) * 0.5 + 0.5
        rgb = base * (0.9 + (0.1 if kind == 'fine' else 0.14) * weave[..., None])
        height = weave * (0.06 if kind == 'fine' else 0.2)
        # folds pulled across the cloth
        fold = dress.fbm(h, w, 7, seed + 5, 3)
        height = height + fold * (0.5 if kind == 'fine' else 1.6)
    if wear:
        fade = dress.fbm(h, w, 5, seed + 1)
        rgb = rgb * (1 - 0.45 * wear * dress.smooth(0.45, 0.75, fade)[..., None]) + 0.1 * wear * dress.smooth(0.55, 0.3, 1 - fade)[..., None] * 0.5
        dress.grime(rgb, wear, seed + 2)
    for (pu, pv, hw, hh, tone) in patches:
        inside = (np.abs(u - pu) < hw) & (np.abs(v - pv) < hh)
        rim = inside & ((np.abs(u - pu) > hw - 0.006) | (np.abs(v - pv) > hh - 0.012))
        stitch = rim & ((np.floor((u * 1.0 + v * 0.5) * 220).astype(int) % 2) == 0)
        patch = np.array(tone)[None, None] * (0.75 + 0.4 * dress.fbm(h, w, 40, seed + 9)[..., None])
        rgb = np.where(inside[..., None], patch, rgb)
        rgb = np.where(stitch[..., None], np.array([0.5, 0.46, 0.38])[None, None], rgb)
        height = height + inside * 0.8 - rim * 0.4
    return np.clip(rgb, 0, 1), height


def trunk_tree(body):
    """A BVH of the trunk's faces alone: the arms, the legs and the head left out, so a ray from the side meets the flank."""
    names = {g.index: g.name for g in body.vertex_groups}
    out = []
    for v in body.data.vertices:
        limb = sum(g.weight for g in v.groups if any(k in names[g.group] for k in ('UpperArm', 'Forearm', 'Hand', 'Finger', 'Calf', 'Foot', 'Toe', 'Head')))
        out.append(limb > 0.62)
    cards = {i for i, m in enumerate(body.data.materials) if m and m.name.lower().endswith('_opacity')}
    verts = [body.matrix_world @ v.co for v in body.data.vertices]
    return BVHTree.FromPolygons(verts, [tuple(p.vertices) for p in body.data.polygons if p.material_index not in cards and not all(out[i] for i in p.vertices)])


def cord(line, radius, closed, mat, name, weights, sides=5):
    """A round cord of `radius` along `line`."""
    n = len(line)
    verts, faces, uvs = [], [], []
    for i, p in enumerate(line):
        along = (line[(i + 1) % n] - line[i - 1]) if closed else (line[min(n - 1, i + 1)] - line[max(0, i - 1)])
        along = along.normalized() if along.length > 1e-6 else Vector((0, 0, 1))
        a = along.cross(Vector((0.13, 0.31, 0.94))).normalized()
        b = along.cross(a)
        verts += [p + (a * math.cos(2 * math.pi * k / sides) + b * math.sin(2 * math.pi * k / sides)) * radius for k in range(sides)]
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(sides):
            m = (k + 1) % sides
            faces.append((i * sides + k, j * sides + k, j * sides + m, i * sides + m))
            uvs += [(i * 0.05, k / sides), (i * 0.05 + 0.05, k / sides), (i * 0.05 + 0.05, (k + 1) / sides), (i * 0.05, (k + 1) / sides)]
    return dress.mesh_object(name, verts, faces, uvs, mat, weights(verts))


def garment(body, near, bone_at, who, spec, save):
    """The overgarment of `spec`: `kind` (see above), `color`, `trim` (its cord's and collar band's color), `hem` (how far under the pelvis's bone it ends, m), `collar` (how high it stands, m), `ring` (how wide its foot lies round the neck, its radius, m; less for a slight neck), `wear` (0 to 1), `patches`, `thick` (a fat neck, which its collar makes room for), `closing` (where it closes at the chest, radians from the front to the left; None for a closed front), `lit` (the color of a thin lit line along the collar and the closing). Returns its objects."""
    kind, seed = spec.get('kind', 'canvas'), spec.get('seed', 7)
    tree = trunk_tree(body)
    whole = BVHTree.FromPolygons([body.matrix_world @ v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons])
    pelvis, spine2, neck = bone_at('Pelvis'), bone_at('Spine2'), bone_at('Neck')
    arms = {s: bone_at(f'{s} UpperArm') for s in 'LR'}
    chest_z = (arms['L'].z + arms['R'].z) / 2 - 0.1
    hem_z = pelvis.z - spec.get('hem', 0.06)
    foot = Vector((neck.x, neck.y - 0.012, neck.z + 0.012))
    high = spec.get('collar', 0.045)

    def middle(z):
        t = min(1.0, max(0.0, (z - pelvis.z) / (neck.z - pelvis.z)))
        return Vector((neck.x, pelvis.y * (1 - t) + (neck.y - 0.01) * t, z))

    def round_at(k):
        a = 2 * math.pi * k / ROUND
        return Vector((math.sin(a), -math.cos(a), 0))

    # the rows: level rings up to the chest, then a fan rising over the shoulders to the collar's foot
    level = int(ROWS * 0.6)
    heart = middle(chest_z)
    reach = np.full((ROWS, ROUND), np.nan)
    ways = []
    for r in range(ROWS):
        row = []
        for k in range(ROUND):
            out = round_at(k)
            rim = foot + Vector((out.x * 0.078, out.y * 0.082, 0.012 * out.y))
            if r < level:
                at, way = middle(hem_z + (chest_z - hem_z) * r / level), out
            else:
                rise = (r - level) / (ROWS - 1 - level)
                last = (rim - heart).normalized()
                top = math.asin(max(-1.0, min(1.0, last.z)))
                e = top * rise
                at, way = heart, Vector((out.x * math.cos(e), out.y * math.cos(e), math.sin(e)))
            row.append((at, way))
            found, normal, _, _ = tree.ray_cast(at + way * 0.55, -way, 0.55)
            # the throat and the chin over the collar's foot are no trunk
            if found is not None and normal.dot(way) > -0.2 and (found - at).length > 0.05 and found.z < foot.z + 0.015 and not (r > level and (found - rim).length > (heart - rim).length):
                reach[r, k] = (found - at).length
        ways.append(row)
    # the last row is the collar's foot itself
    reach[ROWS - 1] = [(foot + Vector((round_at(k).x * 0.078, round_at(k).y * 0.082, 0.012 * round_at(k).y)) - heart).length for k in range(ROUND)]
    # where an arm leaves the trunk no ray meets it: the shell goes on across as cloth does
    known = ~np.isnan(reach)
    filled = np.where(known, reach, np.nanmedian(reach))
    for _ in range(400):
        spread = (np.roll(filled, 1, 1) + np.roll(filled, -1, 1) + np.vstack([filled[:1], filled[:-1]]) + np.vstack([filled[1:], filled[-1:]])) / 4
        filled = np.where(known, filled, spread)
    # smoothed as cloth bridges a hollow: never under what it lies on
    lay = filled.copy()
    for _ in range(spec.get('ease', 14)):
        spread = (np.roll(lay, 1, 1) + np.roll(lay, -1, 1) + np.vstack([lay[:1], lay[:-1]]) + np.vstack([lay[1:], lay[-1:]]) + 2 * lay) / 6
        lay = np.maximum(spread, np.where(known, filled, 0))
    for _ in range(2):
        lay = (np.roll(lay, 1, 1) + np.roll(lay, -1, 1) + np.vstack([lay[:1], lay[:-1]]) + np.vstack([lay[1:], lay[-1:]]) + 2 * lay) / 6
    points = []
    for r in range(ROWS):
        for k in range(ROUND):
            at, way = ways[r][k]
            puff = 0.0
            if kind == 'quilt':
                run = (at + way * lay[r, k]).z if r < level else chest_z + (r - level) / (ROWS - 1 - level) * 0.2
                puff = BULGE * abs(math.sin(math.pi * (run - hem_z) / CHANNEL)) ** 0.6
            points.append(at + way * (lay[r, k] + LIFT + puff))

    # the armholes: an oval round each shoulder, the cloth's edge drawn onto it
    def inside(p):
        s = 'L' if (arms['L'].x - neck.x) * (p.x - neck.x) > 0 else 'R'
        a = arms[s]
        # over the shoulder the oval closes in a round, well out on it, never in a corner by the neck
        inward = max(0.0, (abs(a.x - neck.x) * 0.9 - abs(p.x - neck.x)) / 0.05)
        return ((p.y - a.y) / 0.082) ** 2 + ((p.z - (a.z - 0.03)) / 0.108) ** 2 + inward ** 2 - 1
    f = [inside(p) for p in points]
    neighbours = lambda i: [i // ROUND * ROUND + (i % ROUND + 1) % ROUND, i // ROUND * ROUND + (i % ROUND - 1) % ROUND] + ([i + ROUND] if i + ROUND < len(points) else []) + ([i - ROUND] if i >= ROUND else [])
    moved = {}
    for i in range(len(points)):
        if f[i] < 0:
            beside = [j for j in neighbours(i) if f[j] >= 0]
            if beside:
                at = Vector()
                for j in beside:
                    at += points[i].lerp(points[j], f[i] / (f[i] - f[j]))
                moved[i] = at / len(beside)
    for i, p in moved.items():
        points[i] = p
    holds = lambda i: f[i] >= 0 or i in moved
    # the stand-up collar: from the shell's last row in to the neck's foot and up, leaning out a little
    ring = points[(ROWS - 1) * ROUND:]
    rows = [points[r * ROUND:(r + 1) * ROUND] for r in range(ROWS)]
    rim_at = lambda up, wide: [Vector((foot.x + round_at(k).x * wide, foot.y + round_at(k).y * (wide + 0.004), foot.z + up + 0.02 * round_at(k).y)) for k in range(ROUND)]
    first = rim_at(0.006, spec.get('ring', 0.079))
    first = [Vector((p.x, p.y, max(p.z, q.z + 0.002))) for p, q in zip(first, ring)]
    stand = [first] + [[p + Vector((round_at(k).x * 0.004 * t, round_at(k).y * 0.004 * t, high * t)) for k, p in enumerate(first)] for t in (0.33, 0.67, 1.0)]
    heads = {i for i, m in enumerate(body.data.materials) if m and m.name.lower().endswith('_head')}
    skin = BVHTree.FromPolygons([body.matrix_world @ v.co for v in body.data.vertices], [tuple(p.vertices) for p in body.data.polygons if p.material_index in heads])
    if spec.get('thick'):
        # a fat neck pushes its collar out, and the shoulders' cloth at the collar's foot: nowhere does the skin stand before the cloth
        for row in [rows[-3], rows[-2], rows[-1], *stand]:
            need = []
            for k, p in enumerate(row):
                # a chin's underside runs out steeply: the skin a little above a row counts for it too
                far = 0.0
                for up in (0, 0.007, 0.014):
                    axis = Vector((foot.x, foot.y, p.z + up))
                    found = skin.ray_cast(axis + round_at(k) * 0.3, -round_at(k), 0.3)[0]
                    if found is not None:
                        far = max(far, (found - axis).length + 0.008)
                need.append(min(0.14, far))
            need = [max(need[(k + d) % ROUND] for d in range(-3, 4)) for k in range(ROUND)]
            for _ in range(3):
                need = [(need[k - 1] + 2 * need[k] + need[(k + 1) % ROUND]) / 4 for k in range(ROUND)]
            for k, p in enumerate(row):
                has = Vector((p.x - foot.x, p.y - foot.y, 0)).length
                if need[k] > has:
                    row[k] = p + round_at(k) * (need[k] - has)
        points[(ROWS - 3) * ROUND:] = [p for row in rows[-3:] for p in row]
    seam = len(rows)
    rows = rows + stand
    flat = [p for row in rows for p in row]
    ok = [holds(i) for i in range(len(points))] + [True] * (len(flat) - len(points))
    faces, uvs = [], []
    for r in range(len(rows) - 1):
        for k in range(ROUND):
            j = (k + 1) % ROUND
            quad = (r * ROUND + k, r * ROUND + j, (r + 1) * ROUND + j, (r + 1) * ROUND + k)
            if all(ok[i] for i in quad) and not all(i in moved for i in quad):
                faces.append(quad)
                uvs += [((k + a) / ROUND * 2, (r + b) / (len(rows) - 1)) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
    h, w = 512, 1024
    color, height = cloth_picture(kind, h, w, seed, spec['color'], spec.get('wear', 0.0), spec.get('patches', ()))
    # one tile goes round the body twice; the patches' u is a share of half the round
    rough = spec.get('rough', {'fine': 0.5, 'foil': 0.42}.get(kind, 0.85))
    mat = dress.material(f'{who}_garb', color, height, strength=2.5, roughness=rough, metallic=0.5 if kind == 'foil' else 0.0, save=save)
    trim = dress.material(f'{who}_trim', *(dress.fine_cloth(64, 256, spec['trim'], 0.1) if kind == 'fine' else dress.fabric(64, 256, seed + 3, spec['trim'])), strength=1.5, roughness=spec.get('rough', 0.4 if kind == 'fine' else 0.7), save=save)
    # the collar stands on the shoulders and stays there when the head turns
    # cloth goes over a shoulder in one piece: next to an arm the nearest skin belongs to the arm, and what little it holds of the trunk jumps from point to point, so the shell's hold is evened out over its grid, and whatever is sewn onto it goes as the shell does there
    held = np.array([[w.get(b, 0.0) for b in TRUNK] for w in dress.weights_near(near, body, points, TRUNK)]).reshape(ROWS, ROUND, len(TRUNK))
    for _ in range(24):
        held = (np.roll(held, 1, 1) + np.roll(held, -1, 1) + np.concatenate([held[:1], held[:-1]]) + np.concatenate([held[1:], held[-1:]]) + 2 * held) / 6
    held = held.reshape(-1, len(TRUNK))
    sewn = KDTree(len(points))
    for i, p in enumerate(points):
        sewn.insert(p, i)
    sewn.balance()

    def hold_at(p):
        found = sewn.find_n(p, 4)
        share = np.array([1 / (d + 1e-4) for _, _, d in found])
        w = (held[[i for _, i, _ in found]] * share[:, None]).sum(0) / share.sum()
        return {b: float(x) for b, x in zip(TRUNK, w) if x > 0.01}
    trunk = lambda verts: [{'Bip01 Spine2': 1.0} if p.z > foot.z - 0.005 else hold_at(p) for p in verts]
    # a long skirt goes with the thighs the lower it hangs, half with each in the middle, so a leg set forward never comes through it
    def skirt(p, w):
        share = 0.85 * min(1.0, max(0.0, (pelvis.z - 0.02 - p.z) / 0.1))
        if not share:
            return w
        left = min(1.0, max(0.0, 0.5 + (p.x - pelvis.x) * (1 if arms['L'].x > neck.x else -1) / 0.14))
        return {**{k: x * (1 - share) for k, x in w.items()}, 'Bip01 L Thigh': share * left, 'Bip01 R Thigh': share * (1 - left)}
    # the cloth round an armhole goes with the arm, most of the way at the edge and nothing a hand's breadth in: a raised arm draws the edge along and the hole stays closed on the sleeve
    edges = {side: [p for i, p in moved.items() if ((arms['L'].x - neck.x) * (p.x - neck.x) > 0) == (side == 'L')] for side in 'LR'}

    def sleeve(p, w):
        side = 'L' if (arms['L'].x - neck.x) * (p.x - neck.x) > 0 else 'R'
        off = min(((p - q).length for q in edges[side]), default=1.0)
        share = PULL * max(0.0, 1 - off / PULLED) ** 1.5
        if share < 0.01:
            return w
        bone = f'Bip01 {side} UpperArm'
        moved_with = {k: x * (1 - share) for k, x in w.items()}
        moved_with[bone] = moved_with.get(bone, 0) + share
        return moved_with
    weigh = lambda verts: [sleeve(p, skirt(p, w)) for p, w in zip(verts, trunk(verts))]
    # one layer: its edges lie under the cords, and what it covers is taken out of the body (see bare)
    made = [dress.mesh_object('garb', flat, faces, uvs, mat, weigh(flat), away=heart - Vector((0, 0, 0.12)))]
    # the cords along its edges: hem, collar's top, armholes
    made.append(cord(rows[0], 0.0045, True, trim, 'garb-hem', weigh))
    made.append(cord(rows[-1], 0.0035, True, trim, 'garb-top', weigh))
    links = {}
    count = {}
    for q in faces:
        for a, b in zip(q, q[1:] + q[:1]):
            key = (min(a, b), max(a, b))
            count[key] = count.get(key, 0) + 1
    for (a, b), n in count.items():
        if n == 1 and min(a, b) >= ROUND and max(a, b) < seam * ROUND:
            links.setdefault(a, []).append(b)
            links.setdefault(b, []).append(a)
    left = set(links)
    while left:
        loop = [left.pop()]
        while True:
            on = next((j for j in links[loop[-1]] if j in left), None)
            if on is None:
                break
            left.discard(on)
            loop.append(on)
        if len(loop) > 8:
            line = [flat[i] for i in loop]
            for _ in range(2):
                line = [(line[i - 1] + 2 * line[i] + line[(i + 1) % len(line)]) / 4 for i in range(len(line))]
            # hemmed in its own cloth: a cord of another color there reads as a hoop of its own the moment the arm is raised
            made.append(cord(line, 0.0032, True, mat, f'garb-arm{len(left)}', weigh))
            # the lining from the armhole's edge to the sleeve: it lies on the sleeve and at its end goes
            # with it as the sleeve's own points do, so no raised arm opens it or comes through it
            side = 'L' if (arms['L'].x - neck.x) * (sum(p.x for p in line) / len(line) - neck.x) > 0 else 'R'
            joint, along = arms[side], (bone_at(f'{side} Forearm') - arms[side]).normalized()

            def on_sleeve(p, lift):
                axis = joint + along * (p - joint).dot(along)
                out = (p - axis).normalized()
                found = whole.ray_cast(axis, out, SLEEVE)[0]
                return axis + out * ((found - axis).length + lift if found is not None else min((p - axis).length, SLEEVE))
            n, parts = len(line), (0.0, 0.35, 0.7, 1.0, 1.0)
            ends = [on_sleeve(p + along * (CUFF - (p - joint).dot(along)), 0.004) for p in line]
            v = []
            for q, t in enumerate(parts):
                for p, end in zip(line, ends):
                    at = p.lerp(end, t)
                    if 0 < t < 1:
                        lying = on_sleeve(at, 0.008)
                        axis = joint + along * (at - joint).dot(along)
                        at = lying if (lying - axis).length > (at - axis).length else at
                    # its last edge is tucked deep into the sleeve, its first a finger's breadth under the garment, so neither opens beside the seam
                    v.append(at.lerp(joint + along * CUFF, 0.45) if q == len(parts) - 1 else at - along * 0.008 if q == 0 else at)
            fs = [(q * n + i, q * n + (i + 1) % n, (q + 1) * n + (i + 1) % n, (q + 1) * n + i) for q in range(len(parts) - 1) for i in range(n)]
            uv = [((i + a) / n, 0.1 * (q + b)) for q in range(len(parts) - 1) for i in range(n) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
            edge, own = weigh(line), dress.weights_near(near, body, ends)
            hold = [{k: edge[i].get(k, 0) * (1 - t) + own[i].get(k, 0) * t for k in {*edge[i], *own[i]}} for t in parts for i in range(n)]
            made.append(dress.mesh_object(f'garb-lining{len(left)}', v, fs, uv, mat, hold, away=joint))
    # the closing: a flat band from the collar down to the hem at the side of the chest
    if spec.get('closing') is not None:
        k0 = spec['closing'] / (2 * math.pi) * ROUND
        line, outs = [], []
        for r in range(len(rows)):
            slant = k0 * (0.35 + 0.65 * min(1.0, (len(rows) - 1 - r) / 9))
            k = int(math.floor(slant)) % ROUND
            line.append(rows[r][k].lerp(rows[r][(k + 1) % ROUND], slant - math.floor(slant)))
            outs.append(round_at(slant))
        line = [p + o * 0.0015 for p, o in zip(line, outs)]
        # of the garment's own cloth, a shade darker: a band as dark as the trim reads as a slot in the chest
        shade = tuple(0.85 * c + 0.2 * t for c, t in zip(spec['color'], spec['trim']))
        placket = dress.material(f'{who}_placket', *dress.fabric(64, 256, seed + 5, shade), strength=1.5, roughness=0.75, save=save)
        v, fs, uv = dress.solid_ribbon(line, outs, spec.get('band', 0.022), 0.004)
        made.append(dress.mesh_object('garb-closing', v, fs, uv, placket, weigh(v)))
        if spec.get('lit'):
            lamp = dress.material(f'{who}_seam', np.ones((16, 16, 3)) * np.array(spec['lit']), roughness=0.4, save=save)
            made.append(cord([p + o * 0.005 for p, o in zip(line, outs)], 0.0016, False, lamp, 'garb-lit', weigh))
    # the soft inner collar: from inside the stand-up collar in to the neck, so no shirt shows in it
    top_z = first[0].z + high
    inner = []
    for k in range(ROUND):
        o = round_at(k)
        z = rows[-1][k].z + 0.004
        found = skin.ray_cast(Vector((foot.x, foot.y, z)) + o * 0.3, -o, 0.3)[0]
        inner.append((found - Vector((foot.x, foot.y, z))).dot(o) if found is not None else np.nan)
    usual = float(np.nanmedian(inner)) if not all(r != r for r in inner) else 0.062
    inner = [usual if (r != r or r > (0.13 if spec.get('thick') else 0.085)) else r for r in inner]
    for _ in range(4):
        inner = [(inner[k - 1] + 2 * inner[k] + inner[(k + 1) % ROUND]) / 4 for k in range(ROUND)]
    v = []
    steps = ((0.0, -0.012), (0.3, -0.004), (0.65, 0.0), (0.92, 0.004), (1.0, 0.012), (1.0, 0.018))
    for t, up in steps:
        for k in range(ROUND):
            o = round_at(k)
            edge = rows[-1][k]
            wide = (edge - Vector((foot.x, foot.y, edge.z))).dot(o) - 0.004
            r = wide * (1 - t) + (inner[k] + 0.003) * t
            v.append(Vector((foot.x + o.x * r, foot.y + o.y * r, edge.z + up)))
    fs, uv = [], []
    for r in range(len(steps) - 1):
        for k in range(ROUND):
            j = (k + 1) % ROUND
            fs.append((r * ROUND + k, r * ROUND + j, (r + 1) * ROUND + j, (r + 1) * ROUND + k))
            uv += [(k / ROUND, r / 5), ((k + 1) / ROUND, r / 5), ((k + 1) / ROUND, (r + 1) / 5), (k / ROUND, (r + 1) / 5)]
    soft = dress.material(f'{who}_inner', *dress.fabric(64, 512, seed + 4, spec.get('inner', (0.05, 0.052, 0.055)), ribs=90), strength=2, roughness=0.9, save=save)
    # a collar goes with the neck, less the lower it stands
    made.append(dress.mesh_object('garb-inner', v, fs, uv, soft, [{'Bip01 Spine2': 0.55, 'Bip01 Neck': 0.45}] * len(v), away=Vector((foot.x, foot.y, top_z - 0.1))))
    tuck(body, lay, level, hem_z, chest_z, middle, heart, foot)
    return made


def tuck(body, lay, level, hem_z, chest_z, middle, heart, foot):
    """Draws in what stands out of the shell (`lay`, its reach by row and way round) or hangs out under its hem: a shirt collar's points, a coat's tails, a skirt's gathers."""
    names = {g.index: g.name for g in body.vertex_groups}
    back = body.matrix_world.inverted()
    drawn = 0
    for v in body.data.vertices:
        p = body.matrix_world @ v.co
        if not hem_z - 0.14 < p.z < foot.z:
            continue
        if sum(g.weight for g in v.groups if any(k in names[g.group] for k in ('UpperArm', 'Forearm', 'Hand', 'Finger'))) > 0.25:
            continue
        if p.z < chest_z:
            from_, row = middle(max(p.z, hem_z)), max(0.0, (p.z - hem_z) / (chest_z - hem_z) * level)
            off = Vector((p.x - from_.x, p.y - from_.y, 0))
        else:
            from_ = heart
            off = p - heart
            row = level + (ROWS - 1 - level) * min(1.0, math.asin(max(-1.0, min(1.0, off.z / max(1e-6, off.length)))) / math.asin((foot - heart).normalized().z))
        k = int(round((math.atan2(off.x, -off.y) % (2 * math.pi)) / (2 * math.pi) * ROUND)) % ROUND
        # under the hem a skirt may flare out again
        most = float(lay[min(ROWS - 1, int(round(row))), k]) + LIFT - 0.008 + max(0.0, hem_z - p.z) * 0.35
        if off.length > most:
            v.co = back @ (p - off * (1 - most / off.length))
            drawn += 1
    body.data.update()
    print('TUCK', drawn)


def bare(body, bone_at, spec, first):
    """Takes what the garment covers out of the body (its vertices before `first`): the trunk between the hem and the collar's foot, clear of the armholes, so nothing under it is drawn or comes through it."""
    pelvis, neck = bone_at('Pelvis'), bone_at('Neck')
    wide = abs(bone_at('L UpperArm').x - neck.x) * 0.55
    names = {g.index: g.name for g in body.vertex_groups}
    slot = {i for i, m in enumerate(body.data.materials) if m and m.name.lower().endswith('_body')}
    top = neck.z + 0.012 + 0.006 + spec.get('collar', 0.045)
    under, throat, web = set(), set(), {}
    arms = {s: (bone_at(f'{s} UpperArm'), (bone_at(f'{s} Forearm') - bone_at(f'{s} UpperArm')).normalized()) for s in 'LR'}
    for v in body.data.vertices:
        if v.index >= first:
            break
        p = body.matrix_world @ v.co
        limb = sum(g.weight for g in v.groups if names[g.group] not in TRUNK)
        # a shirt's collar inside the garment's, its points on the chest too
        if neck.z - 0.04 < p.z < top + 0.03 and Vector((p.x - neck.x, p.y - neck.y)).length < 0.115 or neck.z - 0.12 < p.z < top + 0.03 and abs(p.x - neck.x) < 0.095:
            throat.add(v.index)
        # out to where the sleeve begins, on which the armhole's lining ends, and the web of the armpit with
        # it: a raised arm swings what is left of either out through the garment
        joint, along = min(arms.values(), key=lambda a: abs(a[0].x - p.x))
        far = (p - joint).dot(along)
        off = (p - joint - along * far).length
        arm = sum(g.weight for g in v.groups if 'UpperArm' in names[g.group])
        # the sleeve's own beginning too, all of it that the lining covers: it turns with the arm inside the garment and would come out at the back
        lined = arm > 0.12 and -0.12 < far < CUFF - 0.006
        webbed = lined or arm > 0.12 and off > SLEEVE and far < 0.1 and p.z < joint.z
        # the flank under the armpit stands still while the garment's edge goes with the arm: none of it may be left there
        low = webbed or limb - arm < 0.12 and (far < 0.02 or arm < 0.12 and p.z < joint.z - 0.04)
        if webbed:
            web[v.index] = body.matrix_world.inverted() @ (joint + along * far + (p - joint - along * far) * (min(SLEEVE / off, 1) * (0.8 if lined else 1)))
        if (low or limb < 0.12) and p.z > pelvis.z - spec.get('hem', 0.06) + 0.05 and (p.z < neck.z - 0.035 or lined) and (low or abs(p.x - neck.x) < wide):
            under.add(v.index)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    # what a face at the sleeve's edge still holds of the web is drawn in to the sleeve; before anything is deleted, which numbers the points anew
    for v in bm.verts:
        if v.index in web:
            v.co = web[v.index]
    gone = [f for f in bm.faces if all(v.index in under for v in f.verts) or f.material_index in slot and all(v.index in throat or v.index in under for v in f.verts)]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()
