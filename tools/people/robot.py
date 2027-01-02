"""What makes a robot hostess of Warm Hands (docs/campaign/STORY.md) out of a woman's figure: arms of
bare metal built bone by bone, a lit ring in each eye, a floor-length gown of sequins. Used by
rocketbox.py (CAST's `robot`), which hands over what it knows of the figure."""
import math
import re

import bmesh
import numpy as np
from mathutils import Vector

import dress


def cut_away(body, gone):
    """The faces of the body whose every corner `gone` (a set of points' indices) holds, taken out."""
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.index in gone for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()


def weight_of(body, v, pattern):
    return sum(g.weight for g in v.groups if re.search(pattern, body.vertex_groups[g.group].name))


def steel(h, w, seed, color, worn=0.5):
    """Bare machined metal: turned rings, scratches, oil in its corners; color and height."""
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    grain = dress.noise(h, w, 4, seed) * 0.4 + 0.6 * np.random.default_rng(seed).random((1, w))
    marks = dress.scratches(h, w, 160, seed + 1)
    oil = dress.smooth(0.55, 0.8, dress.fbm(h, w, 6, seed + 2)) * worn
    rgb = np.array(color)[None, None] * (0.86 + 0.2 * grain[..., None]) * (1 - 0.65 * oil[..., None])
    rgb = rgb * (1 - 0.35 * marks[..., None]) + 0.35 * marks[..., None] * 0.85
    return np.clip(rgb, 0, 1), grain * 0.15 - marks * 0.6


def arms(who, body, bone_at, save, above):
    """Both arms in bare metal from `above` of the way down the upper arm on (1: from the elbow): a cuff where the skin ends, the upper arm's rod, the elbow's hinge, the forearm of two rods, a shell over them and its cable, the wrist, a plated palm, every finger of segments with a joint between; each part rigid on its bone. Returns the objects."""
    to_world = body.matrix_world
    gone = set()
    for v in body.data.vertices:
        p = to_world @ v.co
        for side in ('L', 'R'):
            a, b = bone_at(f'{side} UpperArm'), bone_at(f'{side} Forearm')
            axis = b - a
            far = (p - a).dot(axis) / axis.length_squared
            upper = weight_of(body, v, rf'{side} (UpperArm|LUpArmTwist|RUpArmTwist)')
            if weight_of(body, v, rf'{side} (Forearm|Hand|Finger|.*ForeTwist)') > 0.5 or (upper > 0.4 and far > above):
                gone.add(v.index)
    cut_away(body, gone)
    metal = dress.material(f'{who}_steel', *steel(256, 256, 301, (0.62, 0.63, 0.65)), strength=2, roughness=0.32, metallic=1.0, save=save)
    dark = dress.material(f'{who}_joint', *steel(128, 128, 311, (0.16, 0.16, 0.17), 0.8), strength=2, roughness=0.45, metallic=0.9, save=save)
    brass = dress.material(f'{who}_brass', *steel(128, 128, 321, (0.72, 0.5, 0.22), 0.7), strength=2, roughness=0.35, metallic=1.0, save=save)
    made = []

    def add(name, shape, mat, bone):
        v, f, uv = shape
        made.append(dress.mesh_object(f'{name}', v, f, uv, mat, [{f'Bip01 {bone}': 1.0}] * len(v)))

    def turned(start, axis, cut, sides=20):
        """A part turned round `axis` from `start`: its cut as (along, radius) pairs (m), closed at both ends."""
        axis = axis.normalized()
        a = axis.orthogonal().normalized()
        b = axis.cross(a)
        verts = [start + axis * z + (a * math.cos(2 * math.pi * s / sides) + b * math.sin(2 * math.pi * s / sides)) * max(r, 1e-4) for z, r in cut for s in range(sides + 1)]
        faces, uvs = [], []
        for k in range(len(cut) - 1):
            for s in range(sides):
                i = k * (sides + 1) + s
                faces.append((i, i + 1, i + sides + 2, i + sides + 1))
                uvs.extend([(cut[k][0] * 8, s / sides), (cut[k][0] * 8, (s + 1) / sides), (cut[k + 1][0] * 8, (s + 1) / sides), (cut[k + 1][0] * 8, s / sides)])
        return verts, faces, uvs

    def ball(at, r, bone, mat=dark):
        add('joint', turned(at - Vector((0, 0, r)), Vector((0, 0, 1)), [(r - r * math.cos(math.pi * k / 8), r * math.sin(math.pi * k / 8)) for k in range(9)], 14), mat, bone)

    for side in ('L', 'R'):
        shoulder, elbow, wrist = bone_at(f'{side} UpperArm'), bone_at(f'{side} Forearm'), bone_at(f'{side} Hand')
        upper, fore = elbow - shoulder, wrist - elbow
        ua, fa = upper.normalized(), fore.normalized()
        long = upper.length
        start = shoulder + upper * (above - 0.03)
        # the cuff the skin ends in, the rod out of it, two rings on it
        add('cuff', turned(start, ua, [(0, 0.012), (0, 0.047), (0.004, 0.0505), (0.02, 0.0495), (0.024, 0.045), (0.024, 0.02)], 28), brass, f'{side} UpperArm')
        rest = long * (1.03 - above)
        if rest > 0.05:
            add('upper', turned(start + ua * 0.02, ua, [(0, 0.03), (rest * 0.3, 0.034), (rest * 0.6, 0.027), (rest * 0.62, 0.022), (rest - 0.05, 0.022), (rest - 0.045, 0.027), (rest - 0.03, 0.027), (rest - 0.03, 0.01)]), metal, f'{side} UpperArm')
        # the hinge: a drum across the elbow
        across = ua.cross(fa)
        across = (across if across.length > 0.05 else ua.cross(Vector((0, 1, 0)))).normalized()
        add('hinge', turned(elbow - across * 0.034, across, [(0, 0.008), (0, 0.022), (0.003, 0.025), (0.022, 0.025), (0.024, 0.021), (0.044, 0.021), (0.046, 0.025), (0.065, 0.025), (0.068, 0.022), (0.068, 0.008)], 24), dark, f'{side} Forearm')
        add('hinge-pin', turned(elbow - across * 0.037, across, [(0, 0.002), (0, 0.009), (0.074, 0.009), (0.074, 0.002)], 12), brass, f'{side} Forearm')
        # the forearm: a shell over its upper two thirds, two rods and a cable down to the wrist
        fl = fore.length
        beside = fa.cross(across).normalized()
        add('shell', turned(elbow + fa * 0.022, fa, [(0, 0.012), (0, 0.026), (0.02, 0.034), (0.07, 0.037), (fl * 0.5, 0.031), (fl * 0.62, 0.026), (fl * 0.62, 0.012)], 24), metal, f'{side} Forearm')
        for k in (-1, 1):
            add('rod', turned(elbow + fa * fl * 0.55 + across * k * 0.013, fa, [(0, 0.004), (0, 0.0062), (fl * 0.2, 0.0062), (fl * 0.2, 0.0042), (fl * 0.42, 0.0042), (fl * 0.42, 0.001)], 10), brass if k > 0 else metal, f'{side} Forearm')
        cable = [elbow + fa * fl * (0.52 + 0.4 * t) + beside * (0.02 + 0.014 * math.sin(math.pi * t)) for t in (0, 0.2, 0.4, 0.6, 0.8, 1)]
        for p, q in zip(cable, cable[1:]):
            add('cable', dress.tube(p, q - p, (q - p).length + 0.001, 0.0032, sides=8, rings=1), dark, f'{side} Forearm')
        add('wrist', turned(wrist - fa * 0.022, fa, [(0, 0.006), (0, 0.021), (0.004, 0.024), (0.014, 0.024), (0.017, 0.02), (0.03, 0.018), (0.03, 0.004)], 22), dark, f'{side} Hand')
        # the palm: a plate from the wrist to the knuckles
        knuckles = [bone_at(f'{side} Finger{n}') for n in (1, 2, 3, 4)]
        middle = sum(knuckles, Vector()) / 4
        wide = (knuckles[0] - knuckles[3])
        flat = wide.cross(middle - wrist).normalized()
        corners = []
        for along, half in ((0.12, 0.6), (0.35, 0.95), (0.98, 1.0)):
            at = wrist.lerp(middle, along)
            for s, z in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                corners.append(at + wide * 0.5 * s * half * 1.15 + flat * z * (0.0085 + 0.003 * (along < 0.5)))
        faces = [(0, 3, 2, 1), (8, 9, 10, 11)] + [(r * 4 + s, r * 4 + (s + 1) % 4, r * 4 + 4 + (s + 1) % 4, r * 4 + 4 + s) for r in range(2) for s in range(4)]
        add('palm', (corners, faces, [(0.1 + 0.8 * (k % 4 in (1, 2)), 0.1 + 0.8 * (k % 4 in (2, 3))) for k in range(4 * len(faces))]), metal, f'{side} Hand')
        for n in range(5):
            names = [f'{side} Finger{n}', f'{side} Finger{n}1', f'{side} Finger{n}2']
            at = [bone_at(name) for name in names]
            at.append(at[2] + (at[2] - at[1]).normalized() * 0.022)
            thick = 0.0088 if n == 0 else 0.0076 if n < 4 else 0.0066
            for k, name in enumerate(names):
                r = thick * (1 - 0.12 * k)
                along = at[k + 1] - at[k]
                ball(at[k], r * 0.98, name)
                end = [(along.length, r * 0.7), (along.length + 0.003, r * 0.35)] if k == 2 else [(along.length - r * 0.5, r * 0.72)]
                add('finger', turned(at[k] + along.normalized() * r * 0.45, along, [(0, r * 0.6), (0.001, r), (along.length * 0.55, r * 0.95), *end], 12), metal, name)
    return made


def sequins(h, w, seed, color):
    """Sequins sewn on in rows, each catching the light at a tilt of its own, a few lost and the cloth showing; color and height."""
    rng = np.random.default_rng(seed)
    n = 48
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None] * n
    row = np.floor(y).astype(int)
    x = x + 0.5 * (row % 2)
    col = np.floor(x).astype(int) % n
    dx, dy = x - np.floor(x) - 0.5, y - row - 0.5
    disc = np.hypot(dx, dy) < 0.47
    tone, tx, ty, lost = rng.random((n, n)), rng.uniform(-1, 1, (n, n)), rng.uniform(-1, 1, (n, n)), rng.random((n, n)) < 0.03
    r = row % n
    light = 0.45 + 0.85 * tone[r, col] ** 2
    seen = disc & ~lost[r, col]
    rgb = np.where(seen[..., None], np.array(color)[None, None] * light[..., None], np.array(color)[None, None] * 0.16)
    return np.clip(rgb, 0, 1), np.where(seen, 1 + dx * tx[r, col] * 1.6 + dy * ty[r, col] * 1.6, 0.0)


def gown(who, body, bone_at, save, near, color, skin_share):
    """A floor-length gown of sequins of `color`: whatever of the body is no skin (`skin_share` of a face's corners in the map, 0 to 1) over the waist takes them, the faces a hem or a strap runs across cut up first so it keeps its line, and from the waist a skirt falls to the floor, close at the hips, wider and in folds towards its hem; the legs and what they wore are taken out under it. Returns the skirt."""
    mat = dress.material(f'{who}_sequins', *sequins(512, 512, 331, color), strength=3, roughness=0.3, metallic=0.75, save=save)
    to_world = body.matrix_world
    pelvis = bone_at('Pelvis')
    waist, hip = pelvis.z + 0.11, pelvis.z - 0.04
    # what covers the trunk is sewn over with them
    slot = next(i for i, m in enumerate(body.data.materials) if m.name == f'{who}_body')
    body.data.materials.append(mat)
    index = len(body.data.materials) - 1
    bm = bmesh.new()
    bm.from_mesh(body.data)
    corners = bm.loops.layers.uv.active
    crossed = {e for f in bm.faces if f.material_index == slot and (to_world @ f.calc_center_median()).z > waist and 0 < skin_share([l[corners].uv for l in f.loops]) < 1 for e in f.edges}
    bmesh.ops.subdivide_edges(bm, edges=list(crossed), cuts=5, use_grid_fill=True)
    bm.to_mesh(body.data)
    bm.free()
    uv = body.data.uv_layers.active.data
    for f in body.data.polygons:
        z = (to_world @ f.center).z
        # under the waist all of the trunk, skin too: a hip that leans presses through the skirt, which hangs from the pelvis alone
        trunk = z < waist and all(weight_of(body, body.data.vertices[i], r'(Hand|Finger|Forearm|UpperArm)') < 0.3 for i in f.vertices)
        if f.material_index == slot and (trunk or (z > hip and skin_share([uv[i].uv for i in f.loop_indices]) < 0.5)):
            f.material_index = index
            for i in f.loop_indices:
                uv[i].uv = uv[i].uv * 2
    # the seam between skin and sequins drawn in one line: the cut faces' corners leave it in teeth
    bm = bmesh.new()
    bm.from_mesh(body.data)
    seam = {}
    for e in bm.edges:
        if {f.material_index for f in e.link_faces} == {slot, index}:
            a, b = e.verts
            seam.setdefault(a, []).append(b)
            seam.setdefault(b, []).append(a)
    before = {v: v.co.copy() for v in seam}
    for _ in range(24):
        moved = {v: v.co * 0.5 + sum((w.co for w in along), Vector()) / len(along) * 0.5 for v, along in seam.items() if len(along) == 2}
        for v, at in moved.items():
            # no farther than a tooth reaches (m), or the cloth painted under it is drawn out over the skin
            off = at - before[v]
            v.co = before[v] + off * min(1, 0.0025 / max(off.length * to_world.to_scale().x, 1e-9))
    bm.to_mesh(body.data)
    bm.free()
    steps = 96
    ways = [Vector((math.sin(2 * math.pi * s / steps), -math.cos(2 * math.pi * s / steps), 0)) for s in range(steps)]
    points = [(to_world @ v.co, weight_of(body, v, r'(Pelvis|Spine|Thigh)')) for v in body.data.vertices]

    def reach(z):
        """How far the trunk reaches each way at a height."""
        ring = [p - pelvis for p, w in points if w > 0.5 and abs(p.z - z) < 0.02]
        return [max(p.dot(way) for p in ring) for way in ways]

    levels = [waist, waist - 0.03, pelvis.z + 0.04, pelvis.z, hip]
    rings = [(z, [r + 0.007 for r in reach(z)]) for z in levels]
    widest = [max(rings[i][1][s] for i in range(2, 5)) for s in range(steps)]
    down = 22
    for k in range(1, down + 1):
        t = k / down
        z = hip + (0.004 - hip) * t
        ring = []
        for s in range(steps):
            a = 2 * math.pi * s / steps
            fold = math.sin(a * 11 + 1.3 * math.sin(a * 3)) * 0.026 * t ** 1.5
            even = 0.145 + (0.27 - 0.145) * t ** 1.4
            ring.append(widest[s] * (1 - min(1, t * 1.6)) + even * min(1, t * 1.6) + fold)
        rings.append((z, ring))
    verts = [Vector((pelvis.x, pelvis.y, z)) + ways[s % steps] * ring[s % steps] for z, ring in rings for s in range(steps + 1)]
    faces, uvs = [], []
    for k in range(len(rings) - 1):
        for s in range(steps):
            i = k * (steps + 1) + s
            faces.append((i, i + 1, i + steps + 2, i + steps + 1))
            uvs.extend([(2 * s / steps, 2 * rings[k][0]), (2 * (s + 1) / steps, 2 * rings[k][0]), (2 * (s + 1) / steps, 2 * rings[k + 1][0]), (2 * s / steps, 2 * rings[k + 1][0])])
    spine = dress.weights_near(near, body, verts[:3 * (steps + 1)], ['Bip01 Pelvis', 'Bip01 Spine', 'Bip01 Spine1'])
    weights = spine + [{'Bip01 Pelvis': 1.0}] * (len(verts) - len(spine))
    skirt = dress.mesh_object('gown', verts, faces, uvs, mat, weights, away=None)
    # the legs under it, and the shoes: nobody sees them
    cut_away(body, {v.index for v in body.data.vertices if (to_world @ v.co).z < hip - 0.01 and weight_of(body, v, r'(Hand|Finger|Forearm|UpperArm)') < 0.3})
    return [skirt]


def rings(who, pupils, save, color):
    """The lit ring round each pupil: a thin annulus standing just before the eye, on the eye's own bone, its material (`<who>_iris`) a light of its own."""
    mat = dress.material(f'{who}_iris', np.ones((8, 8, 3)) * np.array(color)[None, None], roughness=0.4, save=save)
    shine = mat.node_tree.nodes['Principled BSDF']
    shine.inputs['Emission Color'].default_value = (*color, 1)
    shine.inputs['Emission Strength'].default_value = 1.0
    made = []
    for side, eye in zip(('L', 'R'), pupils):
        verts, faces, uvs = [], [], []
        for s in range(24):
            a = 2 * math.pi * s / 24
            for r in (0.0036, 0.0048):
                verts.append(Vector((eye.x + math.cos(a) * r, eye.y - 0.0008, eye.z + math.sin(a) * r)))
        for s in range(24):
            n = (s + 1) % 24
            faces.append((s * 2, s * 2 + 1, n * 2 + 1, n * 2))
            uvs.extend([(0.5, 0.5)] * 4)
        made.append(dress.mesh_object(f'iris-{side}', verts, faces, uvs, mat, [{'Bip01 Head': 1.0}] * len(verts), away=Vector((eye.x, eye.y + 0.05, eye.z))))
    return made
