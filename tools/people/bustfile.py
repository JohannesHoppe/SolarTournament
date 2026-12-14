"""A person's bust as the game's hologram reads it (see src/view/products.ts, bustParts): parts of a
figure cut to the bust, thinned out to a budget of triangles together, turned to the game's axes
and written as public/assets/people/<who>.bin. Used by bust.py (a figure of people.py) and
rocketbox.py (a person in the flesh); imported inside Blender."""
import bpy, bmesh, struct


def cut(mesh, floor, half_width, keep=None):
    """Leaves of a mesh (in place, world space, z up) only the triangles above `floor` (m) and within `half_width` of the middle, and of those only what `keep(face)` keeps."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    gone = [f for f in bm.faces if any(v.co.z < floor or abs(v.co.x) > half_width for v in f.verts) or (keep and not keep(f, bm))]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(mesh)
    bm.free()
    return len(mesh.polygons) > 0


def write(out_path, parts, budget):
    """Writes the bust of `parts`, each (name, (glow, white), mesh in world space with z up and the face towards -y), thinned out alike to `budget` triangles at most."""
    total = sum(len(m.polygons) for _, _, m in parts)
    ratio = min(1.0, budget / total)
    out = []
    for name, tone, mesh in parts:
        holder = bpy.data.objects.new(name + '-bust', mesh)
        bpy.context.scene.collection.objects.link(holder)
        decimate = holder.modifiers.new('thin', 'DECIMATE')
        decimate.ratio = ratio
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
        out.append((tone, tris))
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
