"""A ready-made head of hair (a mesh and its picture in hair/, see hair/README.md) set on an avatar's
head: made for MakeHuman's head, so carried over from that head to this one, direction by
direction from the middle of the skull, its strands cut finer and rounded, its ends frayed."""
import math, os

import bmesh, bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

import dress

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.expanduser('~/Library/Application Support/Blender/5.2/extensions/blender_org/mpfb/data/3dobjs/base.obj')
# MakeHuman's head (dm, y up, facing +z): between its eyes' middles, its crown, its skull's middle
EYES, CROWN, SKULL = Vector((0.0, 7.285, 1.245)), 8.49, Vector((0.0, 7.45, 0.45))
BODY = 13380
# how far a strand of another color runs either way in a picture of hair (px)
STREAK = 90
# a scalp taken in lies this share of the skull under the hair, so nothing of it shows through
UNDER = 0.95


def read(path):
    """An OBJ's points, map points and faces (each a list of (point, map point))."""
    points, uvs, faces = [], [], []
    with open(path) as f:
        for line in f:
            part = line.split()
            if not part:
                continue
            if part[0] == 'v':
                points.append(Vector(map(float, part[1:4])))
            elif part[0] == 'vt':
                uvs.append((float(part[1]), float(part[2])))
            elif part[0] == 'f':
                faces.append([tuple(int(i) - 1 for i in c.split('/')[:2]) for c in part[1:]])
    return points, uvs, faces


def fitted(path, base):
    """Where the hair's points lie on MakeHuman's head, by its fitting file (.mhclo): each by three of the head's points, their weights and a way off them, that way sized by the head. The mesh's own points are only near it."""
    size, points, listed = {}, [], False
    for line in open(path):
        part = line.split()
        if not part or part[0].startswith('#'):
            continue
        if part[0] in ('x_scale', 'y_scale', 'z_scale'):
            axis = 'xyz'.index(part[0][0])
            size[axis] = abs(base[int(part[1])][axis] - base[int(part[2])][axis]) / float(part[3])
        elif part[0] == 'verts':
            listed = True
        elif listed and part[0].isdigit():
            if len(part) == 1:
                points.append(base[int(part[0])].copy())
                continue
            w, off = [float(x) for x in part[3:6]], [float(x) for x in part[6:9]]
            points.append(sum((base[int(i)] * k for i, k in zip(part[:3], w)), Vector()) + Vector([off[a] * size.get(a, 1) for a in range(3)]))
    return points


def turned(p):
    """MakeHuman's axes to the avatars': up z, facing -y."""
    return Vector((p.x, -p.z, p.y))


def around(a, r):
    """The mean of `a` over the square of `r` px round each pixel."""
    for axis in (0, 1):
        s = np.cumsum(np.pad(a, [(r + 1, r) if k == axis else (0, 0) for k in (0, 1)]), axis=axis, dtype=np.float64)
        a = (np.take(s, range(2 * r + 1, s.shape[axis]), axis) - np.take(s, range(0, s.shape[axis] - 2 * r - 1), axis)) / (2 * r + 1)
    return a


def streaks(light, hair, share):
    """Which strands of a picture of hair (its `light`, where `hair` is 1) have gone another color: that `share` of them, 0 to 1 at every pixel. Grains of noise are drawn out along the way the strands run there, told by how the light changes about it, and the brightest of the streaks that makes are taken."""
    h, w = light.shape
    gy, gx = np.gradient(around(light * hair, 1))
    # (over a wide neighbourhood: combed hair runs in long even sweeps, a single strand's kink is no way)
    broad = max(5, w // 64)
    turn = 0.5 * np.arctan2(2 * around(gx * gy, broad), around(gx * gx - gy * gy, broad)) + np.pi / 2
    way = np.cos(turn), np.sin(turn)
    rng = np.random.default_rng(29)
    noise = np.repeat(np.repeat(rng.random((h // 2 + 1, w // 2 + 1)), 2, axis=0), 2, axis=1)[:h, :w]
    run = noise.copy()
    for side in (1, -1):
        y, x = (c.astype(np.float64) for c in np.mgrid[:h, :w])
        dx, dy = side * way[0], side * way[1]
        for _ in range(STREAK):
            x, y = np.clip(x + dx, 0, w - 1), np.clip(y + dy, 0, h - 1)
            at = y.astype(int), x.astype(int)
            run += noise[at]
            # on along the strand it is on, never back
            back = np.where(way[0][at] * dx + way[1][at] * dy < 0, -1, 1)
            dx, dy = way[0][at] * back, way[1][at] * back
    run = (run - run.mean()) / run.std()
    return np.clip((run - np.quantile(run[hair > 0], 1 - share)) / 1.1 + 0.5, 0, 1)


def picture(path, color, roots, ends, line=None, combed=None):
    """The hair's picture dyed `color`, each strand lighter or darker as it is, its roots darker by `roots`; its last `ends` (share of its length) frayed strand by strand in the alpha. `line` (v from, v to, share): where the cap's two halves have their hairline at the picture's left and right edge, the strands running in from it, each begins up to that share of the width farther in, so the hairline is no cut. `combed` (v): what the picture shows above it, a smooth dark root without a strand, is covered by the strands below it, mirrored there."""
    img = bpy.data.images.load(path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    if combed:
        cut = int(combed * h)
        px[cut:] = px[2 * cut - h:cut][::-1]
    light = px[..., :3].mean(axis=-1)
    mean = float(light[px[..., 3] > 0.5].mean())
    out = np.ones((h, w, 4), dtype=np.float32)
    strand = np.clip(light / mean, 0.25, 1.9) ** 0.75
    v = (np.arange(h) + 0.5) / h
    out[..., :3] = np.array(color)[None, None] * (strand * (1 - roots * np.clip((v - 0.72) / 0.28, 0, 1)[:, None]))[..., None]
    # a strand of 2 to 5 px ends where it ends
    rng = np.random.default_rng(17)
    lengths = np.repeat(rng.random(w), rng.integers(2, 6, w))[:w] * 0.6 + np.repeat(rng.random(w // 24 + 1), 24)[:w] * 0.4
    out[..., 3] = px[..., 3] * (v[:, None] > ends * lengths[None, :])
    if line:
        # a strand is 1 or 2 px wide and lies as the picture's hair does, falling by half its way in from the edge
        ids = h + w
        far = (np.repeat(rng.random(ids), rng.integers(1, 3, ids))[:ids] ** 1.4 * 0.75 + np.repeat(rng.random(ids // 24 + 1), 24)[:ids] * 0.25) * line[2] * w
        col = np.arange(w // 4)
        span = range(int(line[0] * h), int(line[1] * h))
        for side in (out[:, :, 3], out[:, ::-1, 3]):
            starts = [int(np.argmax(side[y, : w // 4] > 0.5)) for y in span]
            for k, y in enumerate(span):
                # where the hair begins about here: a stray pixel before it is no root
                start = np.median(starts[max(0, k - 8):k + 9])
                # each strand thins towards its root
                side[y, : w // 4] *= np.clip((col - start - far[(y + 0.5 * col).astype(int)]) / (0.016 * w) + 0.35, 0, 1)
    return np.clip(out, 0, 1)


def tail_of(points, faces, tie):
    """The points of a ponytail: every loose part reaching below `tie` (y, dm) behind the head."""
    part = loose(points, faces)
    tails = {r for i, r in enumerate(part) if points[i].z < -0.45 and points[i].y < tie - 1.2}
    return [i for i, r in enumerate(part) if r in tails]


def knotted(points, faces, tie, coil):
    """A ponytail wound into a knot: every loose part reaching below `tie` (y, dm) behind the head is laid along a spiral round the tie, `coil` dm wide, going inwards as the tail runs out."""
    tail = tail_of(points, faces, tie)
    if not tail:
        return
    top, low = max(points[i].y for i in tail), min(points[i].y for i in tail)
    rows = [[i for i in tail if abs(points[i].y - (top + (low - top) * k / 19)) < 0.12] for k in range(20)]
    line = [Vector((sum(points[i].x for i in r), 0, sum(points[i].z for i in r))) / len(r) if r else None for r in rows]
    for k in range(1, 20):
        line[k] = line[k] or line[k - 1]
    anchor = Vector((0, tie, line[0].z - 0.02))
    for i in tail:
        p = points[i]
        t = (top - p.y) / (top - low)
        at = min(18.999, t * 19)
        middle = line[int(at)].lerp(line[int(at) + 1], at % 1)
        radius = coil * (1 - 0.72 * t)
        angle = 2.3 * 2 * math.pi * t
        thin = 0.5 * (1 - 0.35 * t)
        out = radius + (p.x - middle.x) * thin
        points[i] = anchor + Vector((math.sin(angle) * out, math.cos(angle) * out, (p.z - middle.z) * thin - 0.16 * t))


def loose(points, faces):
    """Which loose part each point belongs to (a point standing for the part)."""
    part = list(range(len(points)))

    def root(i):
        while part[i] != i:
            i = part[i]
        return i
    for f in faces:
        for i, _ in f[1:]:
            part[root(i)] = root(f[0][0])
    return [root(i) for i in range(len(points))]


# the chains loose hair hangs on, round the skull: how many, how far out, where their roots lie and
# how far down each joint lies under the last (m, from the head's bone)
ROUND, OUT, ROOT, DROP = 10, 0.095, 0.1, 0.062
# a tail's: its root behind the head, and how far down each of its joints lies under the last (m)
TAIL_AT, TAIL_DROP = (0.125, 0.095), 0.055


def chains(spec):
    """The chains of bones the hair of `spec` hangs on, by name, each joint's place from the head's bone (m; -y is ahead): one for a tail, a ring of them for loose hair, none for what is wound up."""
    if spec.get('knot'):
        return {}
    if spec.get('tail'):
        return {'0': [Vector((0, TAIL_AT[0] + 0.006 * k, TAIL_AT[1] - TAIL_DROP * k)) for k in range(5)]}
    return {str(c): [Vector((math.sin(a) * OUT, 0.005 - math.cos(a) * OUT, ROOT - DROP * k)) for k in range(4)] for c in range(ROUND) for a in (2 * math.pi * c / ROUND,)}


def strands(rig, spec):
    """The bones the loose hair of `spec` hangs on (`Bip01 Hair0a`, `b` … down the first chain), each chain at the skull: the game swings them as the head turns (src/view/locks.ts). To be set before anything else is made on the figure."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    head = rig.data.edit_bones['Bip01 Head']
    into = rig.matrix_world.to_3x3().inverted()
    for name, joints in chains(spec).items():
        above = head
        for k, at in enumerate(joints[:-1]):
            bone = rig.data.edit_bones.new(f'Bip01 Hair{name}{'abcd'[k]}')
            bone.head, bone.tail = head.head + into @ at, head.head + into @ joints[k + 1]
            bone.parent = above
            above = bone
    bpy.ops.object.mode_set(mode='OBJECT')


def hung(obj, spec, head, only=None):
    """The points of the hair `obj` given to the chains it hangs on, the head's bone at `head`: held at the roots, a joint taking over from the one above it on the way down to the next. `only`: those of its points alone, the rest left as they are (a ponytail that is one with a figure)."""
    def group(name):
        return obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)

    made = chains(spec)
    drop, root = (TAIL_DROP, TAIL_AT[1]) if spec.get('tail') else (DROP, ROOT)
    place = obj.matrix_world if only is not None else None
    for v in obj.data.vertices:
        if only is not None:
            if v.index not in only:
                continue
            for g in [g.group for g in v.groups]:
                obj.vertex_groups[g].remove([v.index])
        off = (place @ v.co if place else v.co) - head
        hangs = bool(made)
        u = max(0.0, (root - off.z) / drop) if hangs else 0.0
        joint = min(int(u), len(next(iter(made.values()))) - 2) if made else 0
        s = min(1.0, u - joint)
        s = s * s * (3 - 2 * s)
        if len(made) > 1:
            turn = math.atan2(off.x, 0.005 - off.y) / (2 * math.pi) * ROUND % ROUND
            beside = [(str(int(turn) % ROUND), 1 - turn % 1), (str((int(turn) + 1) % ROUND), turn % 1)]
        else:
            beside = [(name, 1.0) for name in made]
        if not hangs or joint == 0:
            group('Bip01 Head').add([v.index], 1 - s if hangs else 1.0, 'REPLACE')
        if hangs:
            for name, share in beside:
                if joint:
                    group(f'Bip01 Hair{name}{'abcd'[joint - 1]}').add([v.index], share * (1 - s), 'REPLACE')
                group(f'Bip01 Hair{name}{'abcd'[joint]}').add([v.index], share * s, 'REPLACE')


def wig(who, body, head, spec, eyes, crown, save):
    """The hair of `spec`: `file` (its folder in hair/), `mesh` and `map` (its files), `color`, `roots`, `ends` (see picture), `full` (how far it stands off beyond its make, share), `tousle` (how far its strands stray, m), `layers` (it is laid over itself once for each: how far that layer is turned round the head, degrees; every second one mirrored, each a little wider and strayed anew: thick hair; what a turned one hangs before the face ends over the eyes, a fringe), `front` (how far over the eyes the hair before the face ends, m), `bulk` (how far the avatar's own hair stands over its skull at the crown, m: taken in), `clear` (how far it stays off the skin, m), `long` (how far below the eyes it hangs, m), `knot` (its tail wound up, see knotted; nothing of it swings), `tail` (it hangs free: where it is tied, y in dm, see tail_of), `line` (its hairline frayed, see picture), `combed` (its bare roots covered, see picture), `without` (loose parts of the mesh left out, by how many points they have: a tail)."""
    folder = os.path.join(HERE, 'hair', spec['file'])
    points, uvs, faces = read(os.path.join(folder, spec['mesh']))
    base, _, base_faces = read(BASE)
    fit = fitted(os.path.join(folder, os.path.splitext(spec['mesh'])[0] + '.mhclo'), base)
    if len(fit) != len(points):
        raise ValueError(f'{spec["file"]}: {len(points)} points, {len(fit)} fitted')
    points = fit
    if spec.get('without'):
        part = loose(points, faces)
        count = np.bincount(part, minlength=len(points))
        faces = [f for f in faces if count[part[f[0][0]]] not in spec['without']]
    if spec.get('knot'):
        knotted(points, faces, *spec['knot'])
    theirs = BVHTree.FromPolygons([turned(p) for p in base[:BODY]], [[i for i, _ in f] for f in base_faces if all(i < BODY for i, _ in f)])
    # an avatar's own hair is a mass on its skull (`bulk`): the crown lies that much lower
    scale = (crown.z - spec.get('bulk', 0.0) - eyes.z) / (CROWN - EYES.y)
    middle = eyes + turned(SKULL - EYES) * scale
    skull = turned(SKULL)

    def reach(tree, at, way, far):
        found = tree.ray_cast(at + way * far, -way, far)[0]
        return (found - at).length if found is not None else None

    if spec.get('bulk'):
        # and is taken in to a skull's shape: whatever stands out over it above the brow and behind
        # the ears
        to_world, back = body.matrix_world, body.matrix_world.inverted()
        skin = body.vertex_groups['Bip01 Head'].index
        for v in body.data.vertices:
            if not any(g.group == skin and g.weight > 0.5 for g in v.groups):
                continue
            off = to_world @ v.co - middle
            way = off.normalized()
            over = max(0.0, min(1.0, (off.z + middle.z - eyes.z - 0.045) / 0.02), min(1.0, (way.y - 0.25) / 0.2))
            bone = reach(theirs, skull, way, 4.0)
            if over and bone and off.length > bone * scale * UNDER:
                v.co = back @ (middle + way * (off.length + (bone * scale * UNDER - off.length) * over))
        body.data.update()
    ours = dress.body_tree(body)[0]

    # how much wider this head is than theirs, by direction, evened out
    steps = (24, 48)
    wider = np.ones(steps)
    for i in range(steps[0]):
        for k in range(steps[1]):
            up, round_ = math.radians(-35 + 125 * i / (steps[0] - 1)), 2 * math.pi * k / steps[1]
            way = Vector((math.sin(round_) * math.cos(up), -math.cos(round_) * math.cos(up), math.sin(up)))
            a, b = reach(theirs, skull, way, 4.0), reach(ours, middle, way, 0.4)
            if a and b:
                wider[i, k] = min(1.35, max(0.85, b / (a * scale)))
    for _ in range(6):
        wider = (np.roll(wider, 1, 1) + np.roll(wider, -1, 1) + np.vstack([wider[:1], wider[:-1]]) + np.vstack([wider[1:], wider[-1:]]) + 2 * wider) / 6

    def carried(p):
        off = turned(p) - skull
        way = off.normalized()
        up = (math.degrees(math.asin(max(-1, min(1, way.z)))) + 35) / 125 * (steps[0] - 1)
        i = int(max(0, min(steps[0] - 1, round(up))))
        k = int(round(math.atan2(way.x, -way.y) / (2 * math.pi) * steps[1])) % steps[1]
        return middle + off * scale * wider[i, k]

    mesh = bpy.data.meshes.new(f'{who}_wig')
    all_points, all_faces, all_uvs = [], [], []
    deepest = min((carried(p) - middle).z for p in points)
    for layer, turn in enumerate(spec.get('layers', (0,))):
        side, start = (-1 if layer % 2 else 1), len(all_points)
        wide = 1 + spec.get('full', 0.0) + 0.035 * layer
        for p in points:
            q = carried(Vector((side * p.x, p.y, p.z)))
            off = (q - middle) * wide
            a = math.radians(turn)
            off = Vector((off.x * math.cos(a) - off.y * math.sin(a), off.x * math.sin(a) + off.y * math.cos(a), off.z))
            # what hangs before the face is drawn up to a fringe
            over = eyes.z + spec.get('front', 0.012) - middle.z
            front = max(0.0, min(1.0, (math.cos(math.atan2(off.x, -off.y)) - 0.62) / 0.12))
            if (turn or 'front' in spec) and front and off.z < over + 0.03:
                off.z += (over + 0.03 - 0.03 * (1 - math.exp((off.z - over - 0.03) / 0.06)) - off.z) * front
            # nothing hangs longer than to the collar: what would is drawn up, so no strand runs into it
            # (evenly, so its ends keep their shape and never lie flat on each other)
            low = eyes.z - spec.get('long', 0.15) - middle.z
            if off.z < low + 0.13:
                off.z = low + 0.13 - (low + 0.13 - off.z) * min(1, 0.13 / max(1e-3, low + 0.13 - deepest))
            all_points.append(middle + off)
        for f in faces:
            f = f[::-1] if side < 0 else f
            all_faces.append([start + i for i, _ in f])
            all_uvs.extend((uvs[t][0] + 0.37 * layer, uvs[t][1]) for _, t in f)
    mesh.from_pydata([tuple(p) for p in all_points], [], all_faces)
    layer = mesh.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv', [c for uv in all_uvs for c in uv])
    obj = bpy.data.objects.new(f'{who}-wig', mesh)
    bpy.context.scene.collection.objects.link(obj)
    if spec.get('fine', 1):
        rounder = obj.modifiers.new('fine', 'SUBSURF')
        rounder.levels = rounder.render_levels = spec.get('fine', 1)
        rounder.boundary_smooth = 'PRESERVE_CORNERS'
        fine = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        obj.modifiers.clear()
        obj.data = mesh = fine
    # strands stray, the more the farther down they hang; none runs into the head or the shoulders
    stray, clear = spec.get('tousle', 0.0), spec.get('clear', 0.004)
    for v in mesh.vertices:
        p = v.co.copy()
        hang = min(1.0, max(0.15, (crown.z - p.z) / 0.22))
        off = Vector((math.sin(p.x * 95 + p.z * 61) + math.sin(p.y * 143 - p.z * 37), math.sin(p.y * 88 + p.z * 73 + 1.7) + math.sin(p.x * 131 + p.z * 41), 0.6 * math.sin(p.x * 77 - p.y * 69)))
        p += off * (stray * hang / 2)
        near, normal, _, distance = ours.find_nearest(p)
        # hair runs behind an ear and over its top, never pushed out by it
        ear = near is not None and abs((near - middle).normalized().x) > 0.7 and -0.065 < near.z - eyes.z < 0.03
        # a head bared under its wig has skin on the face and the neck alone: over the crown and behind there is none to lift it off
        aside = 'bared' in spec and (p.y > middle.y - 0.05 or p.z > eyes.z + 0.06)
        if aside and p.z < eyes.z - 0.02:
            # but round the neck, level by level: the hair hangs over it, and already a little above where its skin begins
            around = Vector((p.x - middle.x, p.y - middle.y, 0))
            skin = [reach(ours, Vector((middle.x, middle.y, p.z - down)), around.normalized(), 0.2) for down in (0, 0.012, 0.024)]
            least = max((s for s in skin if s), default=0) + 0.007
            if around.length < least:
                p += around.normalized() * (least - around.length)
        if near is not None and not ear and not aside and ((p - near).dot(normal) < clear) and distance < 0.05:
            p = near + normal * clear
        v.co = p
    mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    color = picture(os.path.join(folder, spec['map']), spec['color'], spec.get('roots', 0.0), spec.get('ends', 0.12), spec.get('line'), spec.get('combed'))
    mat = dress.material(f'{who}_wig_opacity', color, roughness=0.55, cut=True, save=save)
    mesh.materials.clear()
    mesh.materials.append(mat)
    hung(obj, spec, head)
    print('WIG', who, len(mesh.vertices), 'points')
    return obj
