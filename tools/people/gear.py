"""What the people only heard wear beyond MakeHuman's clothes and hair, built in code onto a figure of
people.py so their busts each have a look of their own (see tools/people/README.md): a peaked
cap, shoulder boards and ribbons of a uniform, an admiral's fringed epaulettes and medals, a knit
cap, a scarf, a headset, a racer's collar and sponsors' patches, ear defenders, a dust mask and
reading glasses. Each piece is shaped to the figure as it stands (its shape keys and clothes
applied, see surface) and named gear-<piece>, so bust.py cuts it with the clothes. Imported by
people.py inside Blender."""
import bpy, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import dress


def surface(objects):
    """A BVH of the figure's `objects` as they stand, their shape keys mixed in and their masks
    applied (the base mesh's helper geometry left out), in world space."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    verts, faces = [], []
    for obj in objects:
        mesh = obj.evaluated_get(depsgraph).to_mesh()
        start = len(verts)
        verts.extend(obj.matrix_world @ v.co for v in mesh.vertices)
        faces.extend(tuple(start + i for i in p.vertices) for p in mesh.polygons)
        obj.evaluated_get(depsgraph).to_mesh_clear()
    return BVHTree.FromPolygons(verts, faces), verts


def hit(tree, origin, direction):
    at, normal, _, _ = tree.ray_cast(origin, direction.normalized(), 2.0)
    return (at, normal) if at is not None else None


def material(name, shade=0.5):
    """A plain material: the hologram reads only shape, so a grey of `shade`."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (shade, shade, shade, 1)
    return mat


def piece(name, verts, faces, uvs=None):
    """A mesh object of the figure's gear in world space, its faces turned outwards."""
    if uvs is None:
        uvs = [(0.0, 0.0) for f in faces for _ in f]
    return dress.mesh_object(f'gear-{name}', verts, faces, uvs, material(f'gear-{name}'), [{}] * len(verts))


def box(centre, x, y, z):
    """A box round `centre` with half-axes `x`, `y` and `z` (vectors); vertices and faces."""
    verts = [centre + x * sx + y * sy + z * sz for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return verts, faces


def ring_around(tree, centre, axis, radius, lift):
    """A loop of 32 points round `centre` in the plane across `axis`, each where a ray from
    outside towards the axis meets the figure, `lift` (m) off it, no nearer the axis than
    `radius`; smoothed round, with their outward directions."""
    axis = axis.normalized()
    a = axis.orthogonal().normalized()
    b = axis.cross(a)
    points, outs = [], []
    for i in range(32):
        ang = 2 * math.pi * i / 32
        out = a * math.cos(ang) + b * math.sin(ang)
        found = hit(tree, centre + out * 0.4, -out)
        reach = (found[0] - centre).dot(out) if found else radius
        points.append(centre + out * (max(reach, radius) + lift))
        outs.append(out)
    for _ in range(3):
        points = [(points[i - 1] + 2 * points[i] + points[(i + 1) % 32]) / 4 for i in range(32)]
    return points, outs


def roll(name, points, outs, radius):
    """A closed roll of cloth (a scarf wound round the neck): a tube of `radius` (m) along a loop."""
    n, sides = len(points), 10
    verts, faces = [], []
    for p, out in zip(points, outs):
        up = Vector((0, 0, 1))
        for k in range(sides):
            ang = 2 * math.pi * k / sides
            verts.append(p + out * radius * (1 + math.cos(ang)) + up * radius * math.sin(ang))
    for i in range(n):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            c, d = ((i + 1) % n) * sides + (k + 1) % sides, ((i + 1) % n) * sides + k
            faces.append((a, b, c, d))
    return piece(name, verts, faces)


def band(name, points, outs, height, thick):
    """A closed band (a cap's crown, a scarf, a collar) standing `height` (m) tall on a loop."""
    points, outs = points + points[:1], outs + outs[:1]
    v, f, uv = dress.solid_ribbon(points, outs, height, thick)
    return piece(name, v, f, uv)


def dome(name, tree, centre, top, lift, reach=80):
    """A cap over the head from its top down to `reach` degrees off it, `lift` (m) over the hair: a
    grid of rays towards `centre`, closed at the top."""
    rows, cols = 10, 32
    verts = [top + Vector((0, 0, lift))]
    for r in range(1, rows + 1):
        theta = math.radians(reach * r / rows)
        for c in range(cols):
            phi = 2 * math.pi * c / cols
            out = Vector((math.sin(theta) * math.cos(phi), math.sin(theta) * math.sin(phi), math.cos(theta)))
            found = hit(tree, centre + out * 0.4, -out)
            verts.append((found[0] if found else centre + out * 0.1) + out * lift)
    faces = [(0, 1 + c, 1 + (c + 1) % cols) for c in range(cols)]
    for r in range(rows - 1):
        for c in range(cols):
            a, b = 1 + r * cols + c, 1 + r * cols + (c + 1) % cols
            faces.append((a, b, b + cols, a + cols))
    return piece(name, verts, faces), verts[1 + (rows - 1) * cols:]


class Figure:
    """Where a figure of people.py has its parts as it stands: the top of its hair, the head's
    middle, the eyes, the neck, the shoulders and the chest; and the surface rays meet (the body
    with its clothes and hair)."""

    def __init__(self, objects):
        self.all, verts = surface(objects)
        body = next(o for o in objects if o.name == 'Human')
        _, skin = surface([body])
        self.top = max(verts, key=lambda p: p.z if abs(p.x) < 0.05 else -9).copy()
        eyes = next(o for o in objects if o.name.endswith('low-poly'))
        _, eye_verts = surface([eyes])
        self.eyes = sum(eye_verts, Vector()) / len(eye_verts)
        self.eye_half = max(abs(p.x - self.eyes.x) for p in eye_verts)
        head_top = max(p.z for p in skin)
        self.middle = Vector((0.0, self.eyes.y + 0.09, self.eyes.z + 0.02))
        self.neck = Vector((0.0, self.middle.y + 0.01, head_top - 0.27))

    def shoulder(self, side):
        """The top of a shoulder (side +1 the person's left, towards +x) and its normal."""
        return hit(self.all, Vector((side * 0.12, self.neck.y, self.neck.z + 0.4)), Vector((0, 0, -1)))

    def chest(self, side, dz):
        """A point on the front of the chest, `side` (m) to the person's left and `dz` (m) under the shoulders' line, and its normal."""
        return hit(self.all, Vector((side, self.neck.y - 0.5, self.neck.z - 0.06 - dz)), Vector((0, 1, 0)))


def peaked_cap(fig, braid=False):
    """A uniform's peaked cap: a band round the head at the brow, a crown widening over it to a flat
    oval top tilted back, a visor out over the eyes, a badge on the band's front; `braid`, an
    admiral's oak leaves along the visor's edge."""
    made = []
    centre = Vector((0.0, fig.middle.y, fig.eyes.z + 0.05))
    points, outs = ring_around(fig.all, centre, Vector((0, 0, 1)), 0.08, 0.004)
    made.append(band('cap-band', points, outs, 0.04, 0.006))
    # the crown: from the band's top out and up to the top, 7 cm over the band
    rows = 6
    verts, faces = [], []
    for r in range(rows + 1):
        t = r / rows
        for p in points:
            d = Vector((p.x - centre.x, p.y - centre.y, 0))
            spread = 1 + 0.22 * math.sin(math.pi / 2 * t) - 0.05 * t * t
            back = Vector((0, 0.025 * t, 0))
            verts.append(Vector((centre.x, centre.y, 0)) + d * spread + back + Vector((0, 0, p.z + 0.02 + 0.065 * t - 0.01 * t * (d.y > 0))))
    n = len(points)
    for r in range(rows):
        for c in range(n):
            a, b = r * n + c, r * n + (c + 1) % n
            faces.append((a, b, b + n, a + n))
    top = len(verts)
    verts.append(sum(verts[-n:], Vector()) / n)
    faces.extend((rows * n + c, rows * n + (c + 1) % n, top) for c in range(n))
    made.append(piece('cap-crown', verts, faces))
    # the visor: a half oval sheet out over the eyes, tipped down, 4 mm thick
    front = min(points, key=lambda p: p.y)
    tip = Vector((0, -1, -0.45)).normalized()
    sheet, behind = [], []
    for i in range(13):
        ang = math.pi * i / 12
        x = math.cos(ang) * 0.085
        root = Vector((x, front.y + 0.025 * (1 - math.sin(ang)) + 0.004, front.z + 0.002))
        sheet.extend([root, root + tip * 0.06 * math.sin(ang) ** 0.6 + Vector((0, -0.005, 0))])
    for i in range(len(sheet)):
        behind.append(Vector((0, 0, -0.004)))
    faces = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(12)]
    uvs = [(0.0, 0.0)] * (4 * len(faces))
    v, f, uv = dress.thicken(sheet, faces, uvs, behind)
    made.append(piece('cap-visor', v, f, uv))
    # the badge: a disc on the band's front
    v, f, uv = dress.disc(front + Vector((0, -0.007, 0.018)), Vector((0, -1, 0.15)), 0.016, 0.004)
    made.append(piece('cap-badge', v, f, uv))
    if braid:
        for i in range(1, 12):
            ang = math.pi * i / 12
            p = Vector((math.cos(ang) * 0.085, front.y + 0.025 * (1 - math.sin(ang)) + 0.004, front.z + 0.002)) + tip * 0.045 * math.sin(ang) ** 0.6
            v, f, uv = dress.disc(p + Vector((0, 0, 0.003)), Vector((0, -0.3, 1)), 0.007, 0.003, sides=6)
            made.append(piece(f'cap-braid{i}', v, f, uv))
    return made


def shoulder_boards(fig, fringe=False):
    """A uniform's shoulder boards lying on the shoulders, 12 cm long and 5 cm wide; `fringe`, an
    admiral's epaulettes: a padded board and a fringe of bullion hanging off its outer end."""
    made = []
    for side in (1, -1):
        found = fig.shoulder(side)
        if not found:
            continue
        p, n = found
        along = Vector((side, 0, 0))
        along = (along - n * along.dot(n)).normalized()
        across = n.cross(along).normalized()
        thick = 0.012 if fringe else 0.006
        v, f = box(p + n * thick + along * 0.02, along * 0.06, across * (0.035 if fringe else 0.028), n * thick)
        made.append(piece(f'board{side}', v, f))
        if fringe:
            end = p + n * thick + along * 0.075
            # (inside the bust's cut at 23 cm from the middle)
            for k in range(9):
                at = end + across * (-0.032 + 0.008 * k) - n * 0.004
                v, f, uv = dress.tube(at, -n + along * 0.3, 0.05, 0.0035, sides=6, rings=2)
                made.append(piece(f'fringe{side}-{k}', v, f, uv))
    return made


def flat(fig, name, side, dz, w, h):
    """A flat piece 8 mm thick lying on the front of the chest (see Figure.chest), `w` and `h` (m) its half width and height: a ribbon bar, a patch; none where the chest is not met."""
    found = fig.chest(side, dz)
    if not found:
        return []
    p, n = found
    right = Vector((1, 0, 0))
    right = (right - n * right.dot(n)).normalized()
    up = n.cross(right).normalized()
    v, f = box(p + n * 0.004, right * w, up * h, n * 0.004)
    return [piece(name, v, f)]


def ribbons(fig, rows, medals=0):
    """Ribbon bars on the left breast, `rows` rows of three; `medals`, that many medals hanging
    on their ribbons under them."""
    made = []
    for r in range(rows):
        for c in range(3):
            made.extend(flat(fig, f'ribbon{r}-{c}', 0.075 + (c - 1) * 0.036, 0.13 + 0.013 * r, 0.017, 0.0055))
    for m in range(medals):
        found = fig.chest(0.05 + 0.03 * m, 0.13 + 0.013 * rows + 0.045)
        if found:
            p, n = found
            v, f, uv = dress.disc(p + n * 0.003, n, 0.014, 0.004)
            made.append(piece(f'medal{m}', v, f, uv))
            v, f = box(p + n * 0.003 + Vector((0, 0, 0.025)), Vector((0.008, 0, 0)), Vector((0, 0, 0.012)), n * 0.002)
            made.append(piece(f'medal-ribbon{m}', v, f))
    return made


def knit_cap(fig):
    """A knit cap pulled over the head down to the ears, its brim turned up."""
    made = []
    cap, rim = dome('knit', fig.all, fig.middle, fig.top + Vector((0, 0.01, 0.015)), 0.008, reach=75)
    made.append(cap)
    outs = [(p - fig.middle).normalized() for p in rim]
    made.append(roll('knit-brim', [p - Vector((0, 0, 0.008)) for p in rim], outs, 0.009))
    return made


def scarf(fig):
    """A thick scarf wound round the neck, its ends hanging down the chest."""
    made = []
    centre = Vector((0.0, fig.neck.y, fig.neck.z + 0.04))
    for k, dz in enumerate((0.0, 0.035)):
        points, outs = ring_around(fig.all, centre - Vector((0, 0, dz)), Vector((0, 0, 1)), 0.06, 0.002 + 0.004 * k)
        made.append(roll(f'scarf{k}', points, outs, 0.018))
    found = fig.chest(-0.04, 0.02)
    if found:
        p, n = found
        v, f = box(p + n * 0.012 + Vector((0, 0, -0.08)), Vector((0.035, 0, 0)), Vector((0, 0, 0.1)), n * 0.008)
        made.append(piece('scarf-end', v, f))
    return made


def headset(fig, boom=True):
    """A headset: a band over the head from ear to ear, a cup over each ear and a microphone's boom
    to the mouth's corner."""
    made = []
    ears = [Vector((side * 0.085, fig.middle.y + 0.005, fig.eyes.z - 0.03)) for side in (1, -1)]
    cups = []
    for side, ear in zip((1, -1), ears):
        found = hit(fig.all, ear + Vector((side * 0.3, 0, 0)), Vector((-side, 0, 0)))
        at = found[0] if found else ear
        v, f, uv = dress.tube(at - Vector((side * 0.004, 0, 0)), Vector((side, 0, 0)), 0.028, 0.034, sides=16, rings=2)
        made.append(piece(f'cup{side}', v, f, uv))
        cups.append(at + Vector((side * 0.02, 0, 0)))
    arc = []
    for i in range(17):
        ang = math.pi * i / 16
        out = Vector((math.cos(ang), 0, math.sin(ang)))
        centre = Vector((0.0, fig.middle.y + 0.005, fig.eyes.z - 0.02))
        found = hit(fig.all, centre + out * 0.4, -out)
        arc.append((found[0] if found else centre + out * 0.11) + out * 0.008)
    arc[0], arc[-1] = cups[0] + Vector((0, 0, 0.02)), cups[1] + Vector((0, 0, 0.02))
    v, f, uv = dress.solid_ribbon(arc, [(p - Vector((0, p.y, fig.eyes.z - 0.02))).normalized() for p in arc], 0.022, 0.006)
    made.append(piece('headband', v, f, uv))
    if boom:
        start = cups[0]
        mouth = Vector((0.03, fig.eyes.y - 0.01, fig.eyes.z - 0.085))
        v, f, uv = dress.tube(start, mouth - start, (mouth - start).length, 0.0035, sides=6, rings=4)
        made.append(piece('boom', v, f, uv))
        v, f, uv = dress.tube(mouth - (mouth - start).normalized() * 0.01, mouth - start, 0.02, 0.008, sides=10, rings=2)
        made.append(piece('mic', v, f, uv))
    return made


def ear_defenders(fig):
    """Ear defenders over a hat: big cups over the ears on a band round the back of the head."""
    made = []
    for side in (1, -1):
        ear = Vector((side * 0.085, fig.middle.y + 0.005, fig.eyes.z - 0.03))
        found = hit(fig.all, ear + Vector((side * 0.3, 0, 0)), Vector((-side, 0, 0)))
        at = found[0] if found else ear
        v, f, uv = dress.tube(at - Vector((side * 0.004, 0, 0)), Vector((side, 0, 0)), 0.04, 0.045, sides=18, rings=2, taper=0.15)
        made.append(piece(f'defender{side}', v, f, uv))
    centre = Vector((0.0, fig.middle.y + 0.01, fig.eyes.z - 0.03))
    points, outs = ring_around(fig.all, centre, Vector((0, 0, 1)), 0.09, 0.01)
    back = [(p, o) for p, o in zip(points, outs) if o.y > 0.2]
    back.sort(key=lambda q: math.atan2(q[1].x, q[1].y))
    if len(back) > 2:
        v, f, uv = dress.solid_ribbon([p for p, _ in back], [o for _, o in back], 0.02, 0.008)
        made.append(piece('defender-band', v, f, uv))
    return made


def dust_mask(fig):
    """A dust mask pulled down off the face, hanging under the chin on its strap."""
    made = []
    chin = Vector((0.0, fig.eyes.y + 0.01, fig.eyes.z - 0.16))
    found = hit(fig.all, chin + Vector((0, -0.3, 0)), Vector((0, 1, 0)))
    at = found[0] if found else chin
    v, f, uv = dress.tube(at - Vector((0, 0.01, 0)), Vector((0, -1, -0.2)), 0.035, 0.04, sides=16, rings=3, taper=0.45)
    made.append(piece('mask', v, f, uv))
    return made


def glasses(fig):
    """Reading glasses: two round rims before the eyes on a bridge, their arms back to the ears."""
    made = []
    rims = []
    for side in (1, -1):
        centre = Vector((fig.eyes.x + side * fig.eye_half * 0.62, fig.eyes.y - 0.022, fig.eyes.z - 0.003))
        ring = [centre + Vector((math.cos(a) * 0.019, 0, math.sin(a) * 0.015)) for a in (2 * math.pi * i / 20 for i in range(21))]
        v, f, uv = dress.solid_ribbon(ring, [Vector((0, -1, 0))] * len(ring), 0.004, 0.003)
        made.append(piece(f'rim{side}', v, f, uv))
        rims.append(centre)
        out = centre + Vector((side * 0.019, 0, 0))
        ear = Vector((side * 0.075, fig.middle.y + 0.02, fig.eyes.z))
        v, f, uv = dress.tube(out, ear - out, (ear - out).length, 0.0018, sides=5, rings=2)
        made.append(piece(f'arm{side}', v, f, uv))
    a, b = rims[1] + Vector((0.019, 0, 0.004)), rims[0] - Vector((0.019, 0, -0.004))
    v, f, uv = dress.tube(a, b - a, (b - a).length, 0.002, sides=5, rings=2)
    made.append(piece('bridge', v, f, uv))
    return made


def racer(fig):
    """A racer's suit over the shirt: a standing collar round the neck and sponsors' patches on the chest and shoulders."""
    made = []
    centre = Vector((0.0, fig.neck.y, fig.neck.z + 0.02))
    points, outs = ring_around(fig.all, centre, Vector((0, 0, 1)), 0.065, 0.004)
    made.append(band('collar', points, outs, 0.035, 0.005))
    for k, (side, dz, w, h) in enumerate(((0.07, 0.1, 0.035, 0.018), (-0.075, 0.09, 0.03, 0.022), (-0.07, 0.16, 0.04, 0.015), (0.075, 0.16, 0.03, 0.03), (0.0, 0.22, 0.05, 0.02))):
        made.extend(flat(fig, f'patch{k}', side, dz, w, h))
    for side in (1, -1):
        found = fig.shoulder(side)
        if found:
            p, n = found
            v, f = box(p + n * 0.003 + Vector((side * 0.06, 0, -0.03)), Vector((0, 0.03, 0)), Vector((0, 0, 0.025)), Vector((side * 0.004, 0, 0)))
            made.append(piece(f'arm-patch{side}', v, f))
    return made


def tunic(fig):
    """A Navy officer's tunic closed over the suit's opening, no tie: a front of cloth lying over
    the chest from the collar down past the bust's cut, smoothed over what lay under it (the tie,
    the lapels), its double-breasted flap's edge down the person's right of the middle, two rows of
    three buttons, and a standing collar round the neck."""
    made = []
    cols, rows = 15, 14
    xs = [-0.17 + 0.34 * c / (cols - 1) for c in range(cols)]
    zs = [fig.neck.z + 0.04 - 0.48 * r / (rows - 1) for r in range(rows)]
    depth = []
    for z in zs:
        row = []
        for x in xs:
            found = hit(fig.all, Vector((x, fig.neck.y - 0.5, z)), Vector((0, 1, 0)))
            row.append(found[0].y if found else None)
        depth.append(row)
    # where a ray met nothing, the row's nearest; then smoothed across and down, so the cloth lies flat over the tie
    for row in depth:
        known = [d for d in row if d is not None] or [fig.neck.y - 0.1]
        for c, d in enumerate(row):
            if d is None:
                row[c] = known[0] if c < cols / 2 else known[-1]
    # smoothed, but never behind what it covers (rays come from the front, -y: nearer is smaller)
    raw = [row[:] for row in depth]
    for _ in range(4):
        depth = [[(row[max(0, c - 1)] + 2 * row[c] + row[min(cols - 1, c + 1)]) / 4 for c in range(cols)] for row in depth]
        depth = [[(depth[max(0, r - 1)][c] + 2 * depth[r][c] + depth[min(rows - 1, r + 1)][c]) / 4 for c in range(cols)] for r in range(rows)]
        depth = [[min(depth[r][c], raw[r][c]) for c in range(cols)] for r in range(rows)]
    front = lambda r, c: Vector((xs[c], depth[r][c] - 0.01, zs[r]))
    verts = [front(r, c) for r in range(rows) for c in range(cols)]
    faces = [(r * cols + c, r * cols + c + 1, (r + 1) * cols + c + 1, (r + 1) * cols + c) for r in range(rows - 1) for c in range(cols - 1)]
    v, f, uv = dress.thicken(verts, faces, [(0.0, 0.0)] * (len(faces) * 4), [Vector((0, 0.004, 0))] * len(verts))
    made.append(piece('tunic', v, f, uv))
    # the flap's edge, a fold of cloth down from the collar, a little to the person's right
    edge_c = cols // 2 - 2
    edge = [front(r, edge_c) - Vector((0, 0.004, 0)) for r in range(rows)]
    for k in range(rows - 1):
        a, b = edge[k], edge[k + 1]
        v, f = box((a + b) / 2, Vector((0.004, 0, 0)), Vector((0, 0.003, 0)), (b - a) / 2)
        made.append(piece(f'tunic-edge{k}', v, f))
    # two rows of three buttons
    for side in (-1, 1):
        for k in range(3):
            r = 3 + 3 * k
            c = cols // 2 + side * 3
            p = front(r, c)
            v, f, uv = dress.disc(p - Vector((0, 0.005, 0)), Vector((0, -1, 0)), 0.009, 0.004)
            made.append(piece(f'button{side}-{k}', v, f, uv))
    # the standing collar, 4 cm, round the neck
    points, outs = ring_around(fig.all, Vector((0.0, fig.neck.y, fig.neck.z - 0.02)), Vector((0, 0, 1)), 0.055, 0.006)
    made.append(band('tunic-collar', points, outs, 0.04, 0.006))
    return made


GEAR = {'tunic': tunic, 'cap': peaked_cap, 'boards': shoulder_boards, 'ribbons': ribbons, 'knit': knit_cap, 'scarf': scarf, 'headset': headset,
        'defenders': ear_defenders, 'mask': dust_mask, 'glasses': glasses, 'racer': racer}


def wear(objects, pieces):
    """Builds the gear `pieces` (each a name of GEAR and its arguments) onto the figure of `objects`."""
    fig = Figure(objects)
    made = []
    for name, *args in pieces:
        made.extend(GEAR[name](fig, *args))
        # what lies on the tunic (boards, ribbons, medals) lies on it, not under it
        if name == 'tunic':
            fig.all, _ = surface([*objects, *made])
    for obj in made:
        obj.data.update()
    return made
