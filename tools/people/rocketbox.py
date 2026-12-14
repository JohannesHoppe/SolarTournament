"""A person in the flesh for the campaign's scenes (see src/campaign/scenes.ts) and the bust their
hologram shows, from an avatar of Microsoft Rocketbox (MIT, https://github.com/microsoft/Microsoft-Rocketbox):
the avatar's FBX and its textures (its folder as the repository keeps it, Export/ and Textures/),
shaped and aged as the story has the person (CAST), the parts a person does not carry left out, its
colors made plain textures with their normal maps, rigged, and written as a binary glTF,
<out>/<who>.glb, y up, facing +z and standing on y = 0 as the game reads it; the bust, cut from the
same figure, as <out>/<who>.bin (see bustfile.py); with pictures of it standing and talking for
review. With `moves` for <who>, Rocketbox's motions the people stand, listen and talk in (MOVES)
carried over onto one rig and written as <out>/moves.glb, one animation each, by its name, which
every figure takes (all share Rocketbox's skeleton; see src/view/stage.ts).
Run in Blender: Blender -b --python rocketbox.py -- <who or moves> <avatars> <animations> <out> <review>,
<avatars> holding the avatars' folders by their names, <animations> the motions' FBX files
(all_animations_max_motextr_static) by their names."""
import bpy, bmesh, glob, math, os, re, sys
import numpy as np
from mathutils import Quaternion, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bustfile

args = sys.argv[sys.argv.index('--') + 1:]
WHO, AVATARS, ANIMATIONS, OUT, REVIEW = args[:5]
# the largest side of a color map (px): sharp enough a meter off, light enough for a phone; the
# normal maps at half of it, the cut-out hair and lashes at half too
TEXTURE = 1024
# the old face whose wrinkles, spots and sag age a younger one (the heads' maps share one layout)
OLD_FACE = 'Male_Adult_03'
# each person: the avatar; how much bigger it is printed (`grow`: Pim, a girl of fifteen, from a
# child's avatar); its shape (`belly` and `chin` push out a stomach and a double chin by up to so
# many meters, `broad` widens the torso and thickens the forearms by that share); the avatar's
# parts it does not carry, by their material's name ending (`drop`); and its own colors over the
# avatar's, by material (`dyes`, see dye())
CAST = {
    'rask': dict(avatar='Business_Male_07', shape=dict(belly=0.09, chin=0.018), dyes={'_body': [('pale', (0.84, 0.8, 0.66))], '_head': [('age', 0.6)]}),
    'pim': dict(avatar='Female_Child_01', grow=1.11, dyes={'_body': [('hue', (280, 345), 0.25, (0.24, 0.27, 0.22))]}),
    'hedda': dict(avatar='Security_Female_01', drop=('_hat', '_pistol'), dyes={'_head': [('age', 1.0), ('grey', 0.9)], '_opacity': [('grey', 0.9)]}),
    'quill': dict(avatar='Business_Female_04'),
    'spare': dict(avatar='Male_Adult_11'),
    'crisp': dict(avatar='Business_Male_05'),
    'president': dict(avatar='Business_Male_01', dyes={'_head': [('times', (1.12, 0.9, 0.72))]}),
    'kesh': dict(avatar='Construction_Female_01', drop=('_helmet',), shape=dict(broad=0.08),
                 dyes={'_body': [('hue', (40, 75), 0.35, (0.24, 0.15, 0.09), 30), ('hue', (195, 250), 0.2, (0.2, 0.22, 0.24))],
                       '_head': [('age', 0.7), ('grey', 0.75, (0.13, 0.1, 0.08), 'scalp')]}),
}
# the motions the people stand, listen and talk in, a woman's (f_) and a man's (m_), as Rocketbox
# names them; which person takes which is the game's (src/view/stage.ts, MOTIONS)
MOVES = ['f_idle_neutral_01', 'f_idle_neutral_02', 'f_gestic_listen_neutral_01', 'f_gestic_talk_cool', 'f_gestic_talk_excited_01', 'f_gestic_talk_relaxed_01', 'f_gestic_talk_self-assured_01',
         'm_idle_neutral_01', 'm_idle_neutral_02', 'm_gestic_listen_neutral_01', 'm_gestic_talk_cool', 'm_gestic_talk_excited_01', 'm_gestic_talk_relaxed_01', 'm_gestic_talk_sad_01']
# how rough each material looks: skin a little glossy, cloth matt
ROUGHNESS = {'_head': 0.55, '_body': 0.8, '_opacity': 0.7}
# the bust: down to the chest, the arms (out from the shoulders in the rest pose) cut away, the skin
# only of head and neck so the see-through hologram shows no body under the clothes (m under the top)
BUST_BOTTOM, BUST_NECK, BUST_HALF_WIDTH, BUST_TRIANGLES = 0.62, 0.3, 0.23, 3600
# each material's glow and share of white in the hologram (see products.ts, part): skin, clothes,
# hair and lashes, and the eyes, which the head's map holds at its lower left beside the teeth
BUST_TONES = {'_head': (1.0, 0.0), '_body': (0.85, 0.0), '_opacity': (1.1, 0.1), 'eyes': (1.2, 0.2)}

MOVES_ONLY = WHO == 'moves'
# the motions are carried over onto the first person's rig: a bone's whole turn is the same on every rig
person = next(iter(CAST.values())) if MOVES_ONLY else CAST[WHO]
bpy.ops.wm.read_factory_settings(use_empty=True)


def avatar_folder(name):
    return next(p for p in glob.glob(os.path.join(AVATARS, '**', name), recursive=True) if os.path.isdir(p))


FOLDER = avatar_folder(person['avatar'])
fbx = next(f for f in glob.glob(os.path.join(FOLDER, '**', '*.fbx'), recursive=True) if 'facial' not in f)
bpy.ops.import_scene.fbx(filepath=fbx)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')
for obj in [o for o in bpy.data.objects if o not in (rig, body)]:
    bpy.data.objects.remove(obj)
# a child's rig is Bip02; the motions move Bip01
for bone in rig.data.bones:
    bone.name = bone.name.replace('Bip02', 'Bip01')
for group in body.vertex_groups:
    group.name = group.name.replace('Bip02', 'Bip01')
rig.name = 'Bip01'
textures = {os.path.basename(p).lower(): p for p in glob.glob(os.path.join(FOLDER, '**', '*.tga'), recursive=True)}

# leave out what the person does not carry
drop = person.get('drop', ())
if drop:
    gone = {i for i, slot in enumerate(body.material_slots) if slot.material and slot.material.name.endswith(drop)}
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gone], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()
    for i in sorted(gone, reverse=True):
        body.data.materials.pop(index=i)

if person.get('grow'):
    rig.scale *= person['grow']
bpy.context.view_layer.update()


def bone_at(name):
    """A bone's head in world space (m)."""
    return rig.matrix_world @ rig.data.bones[f'Bip01 {name}'].head_local


def shape(form):
    """Pushes the rest mesh into the person's shape (see CAST), vertex by vertex by how much each follows the trunk's, neck's and forearms' bones."""
    to_world = body.matrix_world
    to_local = to_world.inverted()
    names = {g.index: g.name.replace('Bip01 ', '') for g in body.vertex_groups}
    pelvis, spine1, spine2, neck, head = (bone_at(n) for n in ('Pelvis', 'Spine1', 'Spine2', 'Neck', 'Head'))
    navel = 0.35 * pelvis.z + 0.65 * spine1.z
    chin = head.z - 0.035
    forearms = [(bone_at(f'{s} Forearm'), bone_at(f'{s} Hand')) for s in ('L', 'R')]
    for v in body.data.vertices:
        w = {names[g.group]: g.weight for g in v.groups}
        p = to_world @ v.co
        out = Vector((p.x, p.y - spine1.y, 0))
        if out.length < 1e-6:
            continue
        out.normalize()
        # the front (towards -y) takes the whole push, the back a fifth of it
        front = 0.2 + 0.8 * max(0.0, -out.y)
        trunk = w.get('Pelvis', 0) + w.get('Spine', 0) + w.get('Spine1', 0) + 0.5 * w.get('Spine2', 0)
        push = Vector()
        if form.get('belly'):
            push += out * form['belly'] * trunk * front * math.exp(-((p.z - navel) / 0.21) ** 2)
        if form.get('chin'):
            under = w.get('Neck', 0) + w.get('Head', 0)
            push += (out + Vector((0, 0, -0.4))) * form['chin'] * under * max(0.0, -out.y) * math.exp(-((p.z - chin) / 0.03) ** 2)
        if form.get('broad'):
            chest = trunk + 0.5 * w.get('Spine2', 0) + w.get('L Clavicle', 0) + w.get('R Clavicle', 0)
            push += Vector((p.x * form['broad'] * min(1.0, chest), 0, 0))
            for a, b in forearms:
                arm = w.get('L Forearm', 0) if a.x > 0 else w.get('R Forearm', 0)
                if arm:
                    axis = (b - a).normalized()
                    along = a + axis * (p - a).dot(axis)
                    push += (p - along) * form['broad'] * 1.5 * arm
        v.co = to_local @ (p + push)


if person.get('shape'):
    shape(person['shape'])

# stand on the floor, centred over the feet (the rest mesh, the rig moved)
bpy.context.view_layer.update()
world = [body.matrix_world @ v.co for v in body.data.vertices]
low = min(p.z for p in world)
xs = [p.x for p in world]
ys = [p.y for p in world if p.z < low + 0.1]
rig.location -= Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, low))
bpy.context.view_layer.update()


# the motions: each Rocketbox motion's bones turned as it turns them, taken over onto this rig. A
# motion keys each bone's turn from its own rest, which is not the avatar's (the motion's first
# frame, the avatar's A-pose): the turn is carried over as the bone's whole turn from its parent
# (its rest's and the motion's together); the face's bones (the game moves the jaw and the lids
# itself), the bones' ends and the fingers' outer joints left out, the fingers bending at their roots
def trunk_bones():
    face = set()
    for bone in rig.data.bones:
        p = bone.parent
        while p:
            if p.name == 'Bip01 Head':
                face.add(bone.name)
            p = p.parent
    return [b.name for b in rig.data.bones if not b.name.endswith('Nub') and b.name not in face and not re.search(r'Finger\d\d', b.name)]


def local_rest(bones, name):
    bone = bones[name]
    return (bone.parent.matrix_local.inverted() @ bone.matrix_local if bone.parent else bone.matrix_local).to_quaternion()


MOVING = trunk_bones()
STEP = 3  # every third of the motions' 30 frames a second: 10 keys a second, the game easing between them


def motion(clip):
    """The motion `clip` carried over onto the rig as an action of its own."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(ANIMATIONS, f'{clip}.max.fbx'))
    new = [o for o in bpy.data.objects if o not in before]
    source = next(o for o in new if o.type == 'ARMATURE')
    taken = source.animation_data.action
    slot = taken.slots[0]
    curves = {}
    for fc in taken.layers[0].strips[0].channelbag(slot).fcurves:
        if fc.data_path.endswith('rotation_quaternion'):
            curves[(fc.data_path.split('"')[1], fc.array_index)] = fc
    first, last = (int(f) for f in taken.frame_range)
    frames = list(range(first, last + 1, STEP))
    action = bpy.data.actions.new(clip)
    slot_here = action.slots.new('OBJECT', rig.name)
    channels = action.layers.new('motion').strips.new(type='KEYFRAME').channelbag(slot_here, ensure=True)
    for name in MOVING:
        if (name, 0) not in curves or name not in source.data.bones:
            continue
        theirs = local_rest(source.data.bones, name)
        ours = local_rest(rig.data.bones, name).inverted()
        keys = []
        for f in frames:
            # the whole turn from the parent is their rest's and the motion's; ours⁻¹ of it is our key
            whole = theirs @ Quaternion([curves[(name, i)].evaluate(f) for i in range(4)])
            keys.append(ours @ whole)
        for i in range(4):
            fc = channels.fcurves.new(f'pose.bones["{name}"].rotation_quaternion', index=i)
            fc.keyframe_points.add(len(frames))
            fc.keyframe_points.foreach_set('co', [x for f, k in zip(frames, keys) for x in (f - first + 1, k[i])])
            fc.update()
    for obj in new:
        bpy.data.objects.remove(obj)
    return action, slot_here, len(frames) * STEP


def pack(path):
    """Rewrites the exported motions (path, a GLB) lean: of every animation only the turns of the bones that move (MOVING), sampled down to STEP's 10 keys a second and eased linearly between them, each turn a quaternion of normalized 16-bit integers (glTF allows them for a rotation's keys); the bones' rest and the rest of the file as they were."""
    import json, struct
    data = open(path, 'rb').read()
    size = struct.unpack('<I', data[12:16])[0]
    doc = json.loads(data[20:20 + size])
    blob = data[20 + size + 8:]

    def floats(index):
        acc = doc['accessors'][index]
        view = doc['bufferViews'][acc['bufferView']]
        width = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[acc['type']]
        start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
        return np.frombuffer(blob, dtype='<f4', count=acc['count'] * width, offset=start).reshape(acc['count'], width)

    moving = set(MOVING)
    out, accessors, views = bytearray(), [], []

    def add(array, kind, component, normalized=False, bounds=False):
        while len(out) % 4:
            out.append(0)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': array.nbytes})
        out.extend(array.tobytes())
        accessor = {'bufferView': len(views) - 1, 'componentType': component, 'count': len(array), 'type': kind}
        if normalized:
            accessor['normalized'] = True
        if bounds:
            accessor['min'], accessor['max'] = [float(array.min())], [float(array.max())]
        accessors.append(accessor)
        return len(accessors) - 1

    for animation in doc['animations']:
        channels, samplers, times = [], [], {}
        for channel in animation['channels']:
            node = doc['nodes'][channel['target']['node']]
            if channel['target']['path'] != 'rotation' or node.get('name') not in moving:
                continue
            sampler = animation['samplers'][channel['sampler']]
            t = floats(sampler['input'])[:, 0]
            q = floats(sampler['output'])
            # the keys at every STEP-th frame of the motion's 30 a second, and its last
            keep = sorted(set(np.flatnonzero(np.isclose((t * 30) % STEP, 0, atol=1e-3) | np.isclose((t * 30) % STEP, STEP, atol=1e-3)).tolist()) | {len(t) - 1})
            t, q = t[keep].astype('<f4'), q[keep]
            key = t.tobytes()
            if key not in times:
                times[key] = add(t.reshape(-1, 1), 'SCALAR', 5126, bounds=True)
            shorts = np.round(np.clip(q, -1, 1) * 32767).astype('<i2')
            samplers.append({'input': times[key], 'output': add(shorts, 'VEC4', 5122, normalized=True), 'interpolation': 'LINEAR'})
            channels.append({'sampler': len(samplers) - 1, 'target': channel['target']})
        animation['channels'], animation['samplers'] = channels, samplers
    doc.pop('skins', None)
    doc['accessors'], doc['bufferViews'] = accessors, views
    doc['buffers'] = [{'byteLength': len(out)}]
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    out += b'\0' * (-len(out) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(text) + 8 + len(out)))
        f.write(struct.pack('<I4s', len(text), b'JSON') + text)
        f.write(struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))


rig.animation_data_create()
bpy.context.scene.render.fps = 30
if MOVES_ONLY:
    # one NLA track a motion, named by it; the rig's bones alone, no body
    for clip in MOVES:
        action, slot, _ = motion(clip)
        track = rig.animation_data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, 1, action)
        strip.action_slot = slot
    bpy.data.objects.remove(body)
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'moves.glb'), export_format='GLB', use_selection=False, export_yup=True, export_apply=False,
                              export_skins=True, export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=False,
                              export_optimize_animation_size=False, export_morph=False, export_materials='NONE')
    pack(os.path.join(OUT, 'moves.glb'))
    print('MOVES', len(MOVES), os.path.getsize(os.path.join(OUT, 'moves.glb')), 'bytes')
    sys.exit(0)
# the motions of the review's pictures: a woman's or a man's, standing and talking
SEX = 'f' if 'Female' in person['avatar'] else 'm'
MOTIONS = [(role, *motion(clip)) for role, clip in (('idle', f'{SEX}_idle_neutral_01'), ('talk', f'{SEX}_gestic_talk_relaxed_01'))]


def texture(stem, kind):
    """The avatar's texture of a material by its kind (`color`, `normal`): <material>_<kind>.tga, or a variant's (material f110_A_head, texture f110_head_<kind>_a.tga)."""
    stem = stem.replace('_a_', '_')
    return next((textures[name] for name in sorted(textures) if name.startswith(f'{stem}_{kind}')), None)


def image(path, side, color):
    """A texture of an avatar's, scaled down to `side` px at most."""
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


def pixels(img):
    px = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(img.size[1], img.size[0], 4)


def blur(a, r, axes=(0, 1)):
    """A box blur of radius `r` px along `axes` of a 2D array (both by default), edges held."""
    for axis in axes:
        pad = [(0, 0), (0, 0)]
        pad[axis] = (r + 1, r)
        c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis)
        a = (np.take(c, range(2 * r + 1, c.shape[axis]), axis=axis) - np.take(c, range(0, c.shape[axis] - 2 * r - 1), axis=axis)) / (2 * r + 1)
    return a


def hsv(rgb):
    mx, mn = rgb.max(axis=-1), rgb.min(axis=-1)
    d = np.maximum(mx - mn, 1e-6)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, (mx - mn) / np.maximum(mx, 1e-6), mx


def head_regions(shape_):
    """Where the heads' shared map holds what (rows bottom first): the head's own skin and hair above, the eyes, teeth and hair cards below; the skin's color is read on a cheek."""
    h, w = shape_
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    atlas = v < 0.3
    return u, v, atlas


def hair_mask(rgb):
    """The hair a head's map paints, told from the skin by its color: off the cheek's color, or yellower than it (fair hair is near a skin's light), and never on the face's middle below the brows; and the hair cards at the map's lower right."""
    u, v, atlas = head_regions(rgb.shape[:2])
    cheek = (u > 0.38) & (u < 0.45) & (v > 0.55) & (v < 0.6)
    skin = np.median(rgb[cheek], axis=0)
    h, s, _ = hsv(rgb)
    skin_hue = np.median(h[cheek])
    off = np.linalg.norm(rgb - skin, axis=-1)
    fair = (h - skin_hue > 9) & (h < 70) & (s > 0.2)
    # the face up to over the brows, and the neck below the ears in front, are skin
    face = (np.abs(u - 0.5) < 0.2) & (v < 0.77)
    neck = (np.abs(u - 0.5) < 0.3) & (v < 0.5)
    cards = atlas & (u > 0.5) & (rgb.max(axis=-1) > 0.05)
    return (((off > 0.16) | fair) & ~atlas & ~face & ~neck & (rgb.max(axis=-1) > 0.05)) | cards


def dye(img, how, head):
    """Lays one of the person's colors over a texture: `times` multiplies each channel (the President's sprayed-on tan); `pale` dyes the pale, unsaturated pixels (Rask's yellowed shirt); `hue` dyes the pixels within a range of hue and over a saturation (Kesh's vest a leather apron, her coverall a worn grey; Pim's shirt a work shirt), each keeping its light and dark; `grey` greys the hair by a share, towards a color where one is given (salt and pepper), over the whole scalp with `scalp` (fair hair near the skin's color); `age` lays the wrinkles, spots and sag of an old face over the skin by a share."""
    px = pixels(img)
    rgb = px[..., :3]
    kind = how[0]
    if kind == 'times':
        rgb *= np.array(how[1], dtype=np.float32)
    elif kind in ('pale', 'hue'):
        h, s, light = hsv(rgb)
        if kind == 'pale':
            mask = (rgb.mean(axis=-1) > 0.45) & (s < 0.12)
            color = how[1]
        else:
            lo, hi = how[1]
            mask = (h >= lo) & (h <= hi) & (s > how[2])
            color = how[3]
            if len(how) > 4:
                # the pale pixels among them too (a vest's reflective stripes), as far as `fill` px
                mask |= (blur(mask.astype(np.float32), how[4]) > 0.2) & (s < 0.3) & (light > 0.3)
        if mask.any():
            rgb[mask] = np.array(color, dtype=np.float32) * (light[mask] / light[mask].mean())[:, None]
    elif kind == 'grey':
        mask = hair_mask(rgb) if head else rgb.max(axis=-1) > 0.02
        if head and len(how) > 3:
            # fair hair a head's map paints over its whole scalp, too near the skin's color to
            # be told from it: the scalp as the heads' shared map lays it out, ears left out
            u, v, atlas = head_regions(rgb.shape[:2])
            ears = (np.abs(np.abs(u - 0.5) - 0.25) < 0.05) & (v > 0.55) & (v < 0.72)
            mask |= ~atlas & ~((np.abs(u - 0.5) < 0.2) & (v < 0.77)) & ~((np.abs(u - 0.5) < 0.3) & (v < 0.5)) & ~ears & (rgb.max(axis=-1) > 0.05)
            # and a fringe of it over the forehead, above the brows
            h, s, _ = hsv(rgb)
            cheek = (u > 0.38) & (u < 0.45) & (v > 0.55) & (v < 0.6)
            mask |= ~atlas & (v > 0.72) & (h - np.median(h[cheek]) > 6) & (s > 0.15)
        light = rgb.mean(axis=-1)
        # the strands as the map draws them, their light against the hair's own mean
        strand = np.clip((light - light[mask].mean()) / max(float(light[mask].std()), 1e-3), -2.5, 2.5)
        # grey hair: silver strands, lighter and darker as they were
        white = np.clip(0.55 + 0.15 * strand, 0.15, 0.9)[..., None] * np.array([1.0, 0.99, 0.97], dtype=np.float32)
        if len(how) > 2 and how[2]:
            # salt and pepper: the dark color, its lighter strands grey, blended strand by strand
            pepper = np.array(how[2], dtype=np.float32) * np.clip(1 + 0.35 * strand, 0.4, 2)[..., None]
            salt = np.clip(0.5 + 0.5 * strand, 0, 1)[..., None]
            white = pepper * (1 - salt) + white * salt
        # the hair's edge eased into the skin over a few pixels
        share = np.clip(blur(mask.astype(np.float32), 2) * 1.6 - 0.3, 0, 1)[..., None] * how[1]
        rgb[...] = rgb * (1 - share) + white * share
    elif kind == 'age':
        old = image(texture_of(OLD_FACE, '_head', 'color'), max(img.size), True)
        if tuple(old.size) != tuple(img.size):
            old.scale(*img.size)
        theirs = pixels(old)[..., :3]
        o = theirs.mean(axis=-1)
        r = max(2, img.size[0] // 110)
        # the old face's fine creases and spots: its light against its own surroundings, only
        # where it shows skin, and only what darkens (its grey brows and hairline would whiten)
        detail = np.where(hair_mask(theirs), 1.0, np.clip(o / np.maximum(blur(o, r), 1e-3), 0.6, 1.0))
        u, v, atlas = head_regions(rgb.shape[:2])
        skin = ~hair_mask(rgb) & ~atlas & (rgb.max(axis=-1) > 0.05)
        # the skin a shade sallower and less flushed with the years
        grey = rgb.mean(axis=-1, keepdims=True)
        aged = (rgb * (1 - 0.2 * how[1]) + grey * 0.2 * how[1]) * detail[..., None] ** (2.4 * how[1])
        rgb[skin] = aged[skin]
    np.minimum(rgb, 1.0, out=rgb)
    img.pixels.foreach_set(px.reshape(-1))
    img.update()


def texture_of(avatar, end, kind):
    """A texture of another avatar's (the old face), by its material's ending and its kind."""
    folder = avatar_folder(avatar)
    return next(p for p in sorted(glob.glob(os.path.join(folder, '**', '*.tga'), recursive=True)) if f'{end}_{kind}' in os.path.basename(p).lower())


for slot in body.material_slots:
    old = slot.material
    stem = old.name.lower()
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
        for how in person.get('dyes', {}).get(end, []):
            dye(img, how, end == '_head')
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

# the bust, from the rest pose (the arms out from the shoulders, cut away with them)
os.makedirs(OUT, exist_ok=True)
depsgraph = bpy.context.evaluated_depsgraph_get()
rest = bpy.data.meshes.new_from_object(body.evaluated_get(depsgraph))
rest.transform(body.matrix_world)
top = max(v.co.z for v in rest.vertices)
ends = [next((e for e in BUST_TONES if m.name.endswith(e)), '_body') for m in rest.materials]


def atlas_part(f, bm):
    """What a face of the head's material shows by where its map holds it: 'eyes', 'mouth' (the teeth and tongue, at the map's lower left) or the head itself."""
    uv = bm.loops.layers.uv.active
    u = sum(loop[uv].uv.x for loop in f.loops) / len(f.loops)
    v = sum(loop[uv].uv.y for loop in f.loops) / len(f.loops)
    if v > 0.4 or u > 0.36:
        return '_head'
    return 'eyes' if u > 0.2 and v < 0.16 else 'mouth'


parts = []
for index, end in enumerate(ends):
    for tone in (('_head', 'eyes') if end == '_head' else (end,)):
        mesh = rest.copy()
        keep = (lambda f, bm, i=index, t=tone: f.material_index == i and atlas_part(f, bm) == t) if end == '_head' else (lambda f, bm, i=index: f.material_index == i)
        if bustfile.cut(mesh, top - (BUST_NECK if tone == '_head' else BUST_BOTTOM), BUST_HALF_WIDTH, keep):
            parts.append((tone, BUST_TONES[tone], mesh))
bustfile.write(os.path.join(OUT, f'{WHO}.bin'), parts, BUST_TRIANGLES)

# pictures for review: standing and talking, from the front, the side and of the face
os.makedirs(REVIEW, exist_ok=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x, scene.render.resolution_y = 600, 900
world_ = bpy.data.worlds.new('w')
world_.use_nodes = True
world_.node_tree.nodes['Background'].inputs['Color'].default_value = (0.25, 0.25, 0.27, 1)
scene.world = world_
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 3
sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-30))
scene.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.lens = 85
scene.collection.objects.link(cam)
scene.camera = cam
scene.render.use_motion_blur = False
scene.render.motion_blur_shutter = 0
for role, action, slot, frames in MOTIONS:
    rig.animation_data.action = action
    rig.animation_data.action_slot = slot
    scene.frame_set(frames // 3)
    for view, at, look in (('front', Vector((0.6, -6.5, 1.0)), Vector((0, 0, 0.88))), ('side', Vector((6.5, -0.6, 1.0)), Vector((0, 0, 0.88))), ('face', Vector((0.25, -1.2, top - 0.08)), Vector((0, 0, top - 0.14)))):
        cam.location = at
        cam.rotation_euler = (look - at).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(REVIEW, f'{WHO}-{role}-{view}.png')
        bpy.ops.render.render(write_still=True)
rig.animation_data.action = None
scene.frame_set(1)
for role, action, slot, frames in MOTIONS:
    bpy.data.actions.remove(action)
for obj in (sun, cam):
    bpy.data.objects.remove(obj)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{WHO}.glb'), export_format='GLB', use_selection=False, export_yup=True, export_apply=False,
                          export_skins=True, export_def_bones=True, export_animations=False, export_morph=False, export_image_format='AUTO', export_materials='EXPORT')
print('FIGURE', WHO, len(body.data.polygons), 'faces')
