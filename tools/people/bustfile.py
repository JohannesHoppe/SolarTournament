"""A person's bust as the game's hologram reads it (see src/view/products.ts, bustParts): parts of a
figure cut to the bust, thinned out to a budget of triangles together, cleaned of what a see-through
hologram would show wrongly, turned to the game's axes and written as public/assets/people/<who>.bin.
Used by bust.py (a figure of people.py) and rocketbox.py (a person in the flesh); imported inside Blender."""
import bpy, bmesh, struct
import numpy as np

# a part whose glow is under this is clothing, a whole surface: pieces of it smaller than LOOSE
# triangles are scraps the cut left (a strap's end under the chest, a sleeve's rim at a shoulder);
# skin is one piece anyway, and hair, brows and eyes are made of small pieces and keep them
WHOLE_GLOW, LOOSE = 1.0, 12
# the directions a triangle is looked out of to tell whether its own part shuts it in
LOOK = 26


def cut(mesh, floor, half_width, keep=None):
    """Leaves of a mesh (in place, world space, z up) only what `keep(face)` keeps, cut straight along the planes at `floor` (m) and `half_width` either side of the middle, so its edges there run clean instead of in the jags of the triangles along them."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    if keep:
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f, bm)], context='FACES')
    for co, no in (((0, 0, floor), (0, 0, -1)), ((half_width, 0, 0), (1, 0, 0)), ((-half_width, 0, 0), (-1, 0, 0))):
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=True)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-10], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(mesh)
    bm.free()
    return len(mesh.polygons) > 0


def _hits(origins, directions, triangles):
    """Whether each ray (origins, directions: (r, 3)) meets any of `triangles` (t, 3, 3) ahead of it."""
    a = triangles[:, 0]
    e1, e2 = triangles[:, 1] - a, triangles[:, 2] - a
    out = np.zeros(len(origins), bool)
    for s in range(0, len(origins), 256):
        o, d = origins[s:s + 256, None], directions[s:s + 256, None]
        p = np.cross(d, e2[None])
        det = (e1[None] * p).sum(-1)
        ok = np.abs(det) > 1e-12
        inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
        tv = o - a[None]
        u = (tv * p).sum(-1) * inv
        q = np.cross(tv, e1[None])
        v = (d * q).sum(-1) * inv
        t = (e2[None] * q).sum(-1) * inv
        out[s:s + 256] = (ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-6)).any(1)
    return out


def shut_in(triangles):
    """Which of `triangles` (t, 3, 3) their own part shuts in, every way out of them meeting another of it: the inside of a mouth behind closed lips, a fold of a shell under itself. The hologram draws a body see-through, so whatever lies inside it glows through its face."""
    k = np.arange(LOOK) + 0.5
    polar, turn = np.arccos(1 - 2 * k / LOOK), np.pi * (1 + 5 ** 0.5) * k
    ways = np.stack([np.cos(turn) * np.sin(polar), np.sin(turn) * np.sin(polar), np.cos(polar)], 1)
    n = len(triangles)
    d = np.tile(ways, (n, 1))
    o = np.repeat(triangles.mean(1), LOOK, 0) + d * 1e-5
    return _hits(o, d, triangles).reshape(n, LOOK).all(1)


def pieces(triangles):
    """Each triangle's piece (triangles joined by their corners) and the pieces' sizes."""
    corners = {}
    index = np.array([[corners.setdefault(tuple(np.round(v, 6)), len(corners)) for v in t] for t in triangles])
    parent = list(range(len(corners)))

    def root(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b, c in index:
        parent[root(b)] = root(a)
        parent[root(c)] = root(a)
    piece = np.array([root(a) for a in index[:, 0]])
    names, sizes = np.unique(piece, return_counts=True)
    return piece, dict(zip(names, sizes))


def clean(tone, triangles):
    """What of a part's triangles (t, 3, 3, its corners' places) the bust keeps: none its own part shuts in, and of clothing (see WHOLE_GLOW) no scrap smaller than LOOSE triangles."""
    keep = ~shut_in(triangles)
    if tone[0] < WHOLE_GLOW:
        piece, sizes = pieces(triangles)
        keep &= np.array([sizes[p] >= LOOSE for p in piece])
    return keep


# the faces under which a part is kept whole (see write)
SMALL = 40


def write(out_path, parts, budget):
    """Writes the bust of `parts`, each (name, (glow, white), mesh in world space with z up and the face towards -y), thinned out alike to `budget` triangles at most (a small part kept whole) and cleaned (see clean)."""
    # a small part (a badge, a ribbon, a patch: fewer than SMALL faces) is kept whole, thinned out
    # it would fall apart into shards; the others share what is left of the budget
    small = sum(len(m.polygons) for _, _, m in parts if len(m.polygons) < SMALL)
    total = sum(len(m.polygons) for _, _, m in parts) - small
    ratio = min(1.0, max(0.05, (budget - small) / max(total, 1)))
    out = []
    for name, tone, mesh in parts:
        holder = bpy.data.objects.new(name + '-bust', mesh)
        bpy.context.scene.collection.objects.link(holder)
        decimate = holder.modifiers.new('thin', 'DECIMATE')
        decimate.ratio = 1.0 if len(mesh.polygons) < SMALL else ratio
        thin = bpy.data.meshes.new_from_object(holder.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(holder)
        bm = bmesh.new()
        bm.from_mesh(thin)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.normal_update()
        tris = []
        for face in bm.faces:
            for v in face.verts:
                n = v.normal if face.smooth else face.normal
                # Blender: z up, the face towards -y; the game: y up, the face towards +z
                tris.append((v.co.x, v.co.z, -v.co.y, n.x, n.z, -n.y))
        bm.free()
        if not tris:
            continue
        corners = np.array(tris).reshape(-1, 3, 6)
        corners = corners[clean(tone, corners[..., :3])]
        if len(corners):
            out.append((tone, [tuple(c) for c in corners.reshape(-1, 6)]))
    xs = [t[0] for _, ts in out for t in ts]
    ys = [t[1] for _, ts in out for t in ts]
    zs = [t[2] for _, ts in out for t in ts]
    center = ((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, (max(zs) + min(zs)) / 2)
    half = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)) / 2

    def q(value, middle):
        return max(-32767, min(32767, round((value - middle) / half * 32767)))

    with open(out_path, 'wb') as f:
        f.write(b'BUST')
        f.write(struct.pack('<H', len(out)))
        for (glow, white), tris in out:
            f.write(struct.pack('<ffI', glow, white, len(tris)))
            for x, y, z, nx, ny, nz in tris:
                f.write(struct.pack('<hhhbbb', q(x, center[0]), q(y, center[1]), q(z, center[2]), round(nx * 127), round(ny * 127), round(nz * 127)))
    print('BUST', out_path, 'parts', len(out), 'triangles', sum(len(t) for _, t in out) // 3, 'of', total)
