"""A person in the flesh for the campaign's scenes (see src/campaign/scenes.ts) from an avatar of
Microsoft Rocketbox (MIT, https://github.com/microsoft/Microsoft-Rocketbox): the avatar's FBX and
its textures (its folder as the repository keeps it, Export/ and Textures/ or both side by side)
posed (POSES), the pose baked into the mesh, the parts a person does not carry left out (DROP), its
colors made plain textures with their normal maps, and written as a binary glTF,
public/assets/people/<who>.glb, y up, facing +z and standing on y = 0 as the game reads it; with
pictures from the front and the side for review.
Run in Blender: Blender -b --python rocketbox.py -- <who> <avatar folder> <out.glb> <review folder>."""
import bpy, glob, math, os, sys
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
WHO, FOLDER, OUT, REVIEW = args[0], args[1], args[2], args[3]
# the largest side of a color map (px): sharp enough a meter off, light enough for a phone; the
# normal maps at half of it, the cut-out hair and lashes at half too
TEXTURE = 1024
# how each person stands, from the avatar's A-pose (deg): `down` turns the upper arms down towards
# the sides about the axis from front to back, `elbow` bends the forearms forward, `head` tips the
# head (positive looks down): the President's chin up, Spare's eyes down
POSES = {
    'rask': dict(down=46, elbow=18, head=2),
    'pim': dict(down=48, elbow=12, head=0),
    'hedda': dict(down=48, elbow=10, head=0),
    'quill': dict(down=48, elbow=14, head=-2),
    'spare': dict(down=50, elbow=8, head=6),
    'president': dict(down=46, elbow=16, head=-4),
    'crisp': dict(down=46, elbow=16, head=-2),
    'kesh': dict(down=46, elbow=20, head=2),
}
# the avatar's parts a person does not carry, by their material's name ending (the guard's cap and pistol)
DROP = {'hedda': ('_hat', '_pistol')}
# a person's own colors laid over a material's color map, by its name ending: `times` multiplies
# each channel (the President's sprayed-on tan), `pale` dyes only its pale, unsaturated pixels that
# color, keeping their light and dark (Kesh's cook's whites worn to the bar's dark, greasy cloth,
# her skin left as it is), `cap` does so only where the texture colors what lies within its depth
# (m) under the top of the head (her cook's cap a dark cloth cap, her eyes left white)
TINTS = {'president': {'_head': ('times', (1.12, 0.9, 0.72))}, 'kesh': {'_body': ('pale', (0.2, 0.15, 0.11)), '_head': ('cap', (0.16, 0.13, 0.11), 0.13)}}
# how rough each material looks: skin a little glossy, cloth matt
ROUGHNESS = {'_head': 0.55, '_body': 0.8, '_opacity': 0.7}

bpy.ops.wm.read_factory_settings(use_empty=True)
fbx = next(iter(glob.glob(os.path.join(FOLDER, '**', '*.fbx'), recursive=True)))
bpy.ops.import_scene.fbx(filepath=fbx)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')
textures = {os.path.basename(p).lower(): p for p in glob.glob(os.path.join(FOLDER, '**', '*.tga'), recursive=True)}


def texture(stem, kind):
    """The avatar's texture of a material by its kind (`color`, `normal`): <material>_<kind>.tga, or a variant's (material f110_A_head, texture f110_head_<kind>_a.tga)."""
    stem = stem.replace('_a_', '_')
    return next((textures[name] for name in sorted(textures) if name.startswith(f'{stem}_{kind}')), None)


def turn(bone, axis, angle, pivot):
    """Turns a pose bone and all below it by `angle` (rad) about the world `axis` through the world point `pivot`."""
    to_rig = rig.matrix_world.inverted()
    p = to_rig @ pivot
    a = (to_rig.to_3x3() @ axis).normalized()
    bone.matrix = Matrix.Translation(p) @ Matrix.Rotation(angle, 4, a) @ Matrix.Translation(-p) @ bone.matrix
    bpy.context.view_layer.update()


def head(bone):
    return rig.matrix_world @ bone.head


pose = POSES[WHO]
# the avatars face -y in Blender, which the glTF's +z becomes
for side in ('L', 'R'):
    upper = rig.pose.bones[f'Bip01 {side} UpperArm']
    fore = rig.pose.bones[f'Bip01 {side} Forearm']
    out = 1 if head(upper).x > 0 else -1
    turn(upper, Vector((0, 1, 0)), math.radians(pose['down']) * out, head(upper))
    # the elbow bends about the axis across the body at it, so the hand comes forward (towards -y)
    turn(fore, Vector((1, 0, 0)), -math.radians(pose['elbow']), head(fore))
if pose.get('head'):
    neck = rig.pose.bones['Bip01 Head']
    turn(neck, Vector((1, 0, 0)), math.radians(pose['head']), head(neck))

# bake the pose: the mesh as it is seen now, in world space, without the rig
depsgraph = bpy.context.evaluated_depsgraph_get()
baked = bpy.data.meshes.new_from_object(body.evaluated_get(depsgraph))
baked.transform(body.matrix_world)
body.modifiers.clear()
body.parent = None
body.matrix_world = Matrix.Identity(4)
body.data = baked
for obj in [o for o in bpy.data.objects if o is not body]:
    bpy.data.objects.remove(obj)

# leave out what the person does not carry
drop = DROP.get(WHO, ())
if drop:
    gone = {i for i, slot in enumerate(body.material_slots) if slot.material and slot.material.name.endswith(drop)}
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gone], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()

# stand on the floor, centred over the feet
low = min(v.co.z for v in body.data.vertices)
xs = [v.co.x for v in body.data.vertices]
ys = [v.co.y for v in body.data.vertices if v.co.z < low + 0.1]
body.data.transform(Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, -low)))


def image(path, side, color):
    """A texture of the avatar's, scaled down to `side` px at most."""
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
    if max(img.size) > side:
        k = side / max(img.size)
        img.scale(max(1, int(img.size[0] * k)), max(1, int(img.size[1] * k)))
    return img


def save(img, name, fmt):
    img.filepath_raw = f'{bpy.app.tempdir}{name}.{fmt.lower()}'
    img.file_format = fmt
    bpy.context.scene.render.image_settings.quality = 82
    img.save()


import numpy as np


def cap_mask(index, size, depth):
    """Which pixels of a material's texture (`size`, as Blender keeps its rows, bottom first) color a face of it lying within `depth` (m) of the figure's top."""
    w, h = size
    mask = np.zeros((h, w), dtype=bool)
    top = max(v.co.z for v in body.data.vertices)
    uv = body.data.uv_layers.active.data
    for poly in body.data.polygons:
        if poly.material_index != index or min(body.data.vertices[v].co.z for v in poly.vertices) <= top - depth:
            continue
        corners = [(uv[i].uv.x * w, uv[i].uv.y * h) for i in poly.loop_indices]
        # the polygon as a fan of triangles, each filled by its barycentric test over its box
        for a, b, c in ((corners[0], corners[k], corners[k + 1]) for k in range(1, len(corners) - 1)):
            x0, x1 = int(max(0, min(a[0], b[0], c[0]))), int(min(w - 1, max(a[0], b[0], c[0]) + 1))
            y0, y1 = int(max(0, min(a[1], b[1], c[1]))), int(min(h - 1, max(a[1], b[1], c[1]) + 1))
            ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-9:
                continue
            l1 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
            l2 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
            inside = (l1 >= -0.01) & (l2 >= -0.01) & (1 - l1 - l2 >= -0.01)
            mask[y0:y1 + 1, x0:x1 + 1] |= inside
    return mask.reshape(-1)


for slot_index, slot in enumerate(body.material_slots):
    old = slot.material
    name = old.name
    stem = name.lower()
    end = next((e for e in ROUGHNESS if stem.endswith(e)), '_body')
    plain = bpy.data.materials.new(f'{WHO}{end}')
    plain.use_nodes = True
    nodes, links = plain.node_tree.nodes, plain.node_tree.links
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = ROUGHNESS[end]
    color_path = texture(stem, 'color')
    cut = end == '_opacity'
    if color_path:
        img = image(color_path, TEXTURE // 2 if cut else TEXTURE, True)
        tint = TINTS.get(WHO, {}).get(end)
        if tint:
            px = np.empty(len(img.pixels), dtype=np.float32)
            img.pixels.foreach_get(px)
            rgba = px.reshape(-1, 4)
            how, color = tint[:2]
            color = np.array(color, dtype=np.float32)
            if how in ('pale', 'cap'):
                rgb = rgba[:, :3]
                light = rgb.mean(axis=1)
                pale = (light > 0.45) & (rgb.max(axis=1) - rgb.min(axis=1) < 0.08)
                if how == 'cap':
                    pale &= cap_mask(slot_index, img.size, tint[2])
                rgb[pale] = color * (light[pale] / light[pale].mean())[:, None]
            else:
                rgba[:, :3] *= color
            rgba[:, :3] = np.minimum(1.0, rgba[:, :3])
            img.pixels.foreach_set(px)
            img.update()
        save(img, f'{WHO}{end}', 'PNG' if cut else 'JPEG')
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = img
        links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
        if cut:
            # hair and lashes cut out where their alpha is under a half (glTF's MASK)
            clip = nodes.new('ShaderNodeMath')
            clip.operation = 'ROUND'
            links.new(tex.outputs['Alpha'], clip.inputs[0])
            links.new(clip.outputs[0], bsdf.inputs['Alpha'])
    normal_path = texture(stem, 'normal')
    if normal_path and not cut:
        img = image(normal_path, TEXTURE // 2, False)
        save(img, f'{WHO}{end}_normal', 'JPEG')
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = img
        tex.image.colorspace_settings.name = 'Non-Color'
        bump = nodes.new('ShaderNodeNormalMap')
        links.new(tex.outputs['Color'], bump.inputs['Color'])
        links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    slot.material = plain

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False, export_yup=True, export_apply=True, export_animations=False, export_skins=False, export_morph=False, export_image_format='AUTO', export_materials='EXPORT')
print('FIGURE', WHO, OUT, len(body.data.polygons), 'faces')

# pictures for review: from the front and from the side
os.makedirs(REVIEW, exist_ok=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x, scene.render.resolution_y = 600, 900
world = bpy.data.worlds.new('w')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.25, 0.25, 0.27, 1)
scene.world = world
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3
sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-30))
scene.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.lens = 85
scene.collection.objects.link(cam)
scene.camera = cam
top = max(v.co.z for v in body.data.vertices)
for view, at, look in (('front', Vector((0.6, -6.5, 1.0)), Vector((0, 0, 0.88))), ('side', Vector((6.5, -0.6, 1.0)), Vector((0, 0, 0.88))), ('face', Vector((0.25, -1.2, top - 0.08)), Vector((0, 0, top - 0.14)))):
    cam.location = at
    cam.rotation_euler = (look - at).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(REVIEW, f'{WHO}-{view}.png')
    bpy.ops.render.render(write_still=True)
