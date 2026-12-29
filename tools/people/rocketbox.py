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
import bpy, bmesh, glob, json, math, os, re, sys
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.kdtree import KDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import boot, bustfile, dress, extras

args = sys.argv[sys.argv.index('--') + 1:]
WHO, AVATARS, ANIMATIONS, OUT, REVIEW = args[:5]
# the largest side of a color map (px): sharp enough a meter off, light enough for a phone; the
# normal maps at half of it, the cut-out hair and lashes at half too (as PNG they weigh most), their
# colors carried out under their cut (see bleed) so a card's edge shows no dark fringe
TEXTURE = 1024
# the old face whose wrinkles, spots and sag age a younger one (the heads' maps share one layout)
OLD_FACE = 'Male_Adult_03'
# each person: the avatar; another's head on its body (`head`, see take_head()); how much bigger it is printed (`grow`: Pim, a girl of fifteen, printed a
# little smaller than the young woman's avatar, in its hoodie and shorts); its shape (see shape(): `belly` and `chin` push out
# a stomach and a double chin by up to so many meters, `fat` lays that much on the neck, jowls,
# arms and hips, `gaunt` hollows the cheeks by that much, `older` lays the face's shape towards OLD_FACE's by that share, `loose` a coat that much too wide, `smug` the President's square jaw, small nose and sleepy lids, `broad` widens the torso and thickens the
# forearms by that share); its head shaved at the sides to a strip on top (`shave`, see shave(); the President's with a strip
# as wide as the head, his hair pulled in to his skull under the coiffure built over it);
# the avatar's parts it does not carry, by their material's name ending (`drop`) or as small loose
# parts by where its map holds them (`unclip`, see unclip); its own colors
# over the avatar's, by material (`dyes`, see dye()); how glossy its materials are where it differs
# (`rough`: Rask's greasy skin, the elite's pressed cloth); and what it wears or carries built in
# code (`dress`, see dress(); `boots`, every person's magnetic boots, their leather's color and
# whether it is polished, see boots()). Under "Beauty belongs to the elite" (CLAUDE.md) the worn
# people's clothes take dirt, stains and fading, the elite's a polish and gold.
CAST = {
    'rask': dict(avatar='Business_Male_07', shape=dict(belly=0.1, chin=0.022, fat=0.012), rough={'_head': 0.38},
                 dyes={'_body': [('pale', (0.8, 0.75, 0.58)), ('stains', [(0.36, 0.33, 0.07, 0.5), (0.47, 0.26, 0.06, 0.55), (0.07, 0.48, 0.06, 0.6), (0.93, 0.48, 0.06, 0.6), (0.5, 0.52, 0.05, 0.5), (0.4, 0.66, 0.07, 0.4)]), ('grime', 0.55, 11)],
                       '_head': [('age', 0.75), ('bald',), ('tooth', (0.9, 0.6, 0.12))]},
                 dress=dict(cigar=True, boots=((0.3, 0.2, 0.12), False))),
    'pim': dict(avatar='Female_Adult_12', grow=0.96,
                dyes={'_body': [('cover', (0.42, 0.45, 0.57, 0.6), (0.2, 0.21, 0.19)), ('hue', (90, 160), 0.3, (0.3, 0.32, 0.26)), ('hue', (250, 330), 0.25, (0.22, 0.2, 0.2)), ('grime', 0.85, 21),
                                 ('spray', [(0.555, 0.43, 0.045, (0.95, 0.25, 0.65)), (0.5, 0.85, 0.06, (0.2, 0.85, 0.9)), (0.12, 0.43, 0.045, (0.98, 0.8, 0.1)), (0.87, 0.41, 0.04, (0.95, 0.25, 0.65))]), ('soot', 0.7, 22)],
                      '_head': [('tint', (0.74, 0.24, 0.45), 'hair'), ('soot', 0.35, 23)], '_opacity': [('tint', (0.74, 0.24, 0.45), 'cards')]},
                dress=dict(goggles=True, boots=((0.16, 0.11, 0.09), False))),
    'hedda': dict(avatar='Security_Female_01', drop=('_hat', '_pistol'),
                  dyes={'_body': [('stamp', (0.418, 0.718, 0.592, 0.786), (0.0, -0.085)), ('stamp', (0.372, 0.494, 0.443, 0.539), (0.0, -0.05)),
                                  ('hue', (0, 360), -1.0, (0.3, 0.25, 0.17), 0, (0.29, 0.27, 0.71, 1.0)), ('hue', (0, 360), -1.0, (0.3, 0.25, 0.17), 0, (0.0, 0.17, 0.3, 0.57)), ('hue', (0, 360), -1.0, (0.3, 0.25, 0.17), 0, (0.7, 0.17, 1.0, 0.57)),
                                  ('patches', [(0.07, 0.3, 0.17, 0.4, (0.26, 0.28, 0.2)), (0.83, 0.32, 0.93, 0.41, (0.2, 0.22, 0.25)), (0.33, 0.42, 0.41, 0.5, (0.22, 0.18, 0.13)), (0.55, 0.8, 0.66, 0.9, (0.26, 0.28, 0.2))]),
                                  ('grime', 0.8, 31), ('soot', 0.35, 32)],
                        '_head': [('age', 0.9), ('grey', 0.9)], '_opacity': [('grey', 0.9)]},
                  shape=dict(fat=0.004), dress=dict(boots=((0.09, 0.085, 0.08), False))),
    'quill': dict(avatar='Business_Female_04', rough={'_body': 0.62},
                  dyes={'_body': [('plain', (0.17, 0.17, 0.18), 4), ('smooth', [(0.0, 0.0, 1.0, 1.0)], 0.003), ('hue', (0, 360), 0.0, (0.03, 0.03, 0.035), 0, (0.17, 0.75, 0.3, 0.87)), ('hue', (0, 360), 0.0, (0.03, 0.03, 0.035), 0, (0.7, 0.75, 0.83, 0.87))]},
                  dress=dict(pin='ministry', boots=((0.05, 0.05, 0.07), True))),
    'spare': dict(avatar='Construction_Male_05', drop=('_helmet',), shape=dict(gaunt=0.006),
                  dyes={'_body': [('hue', (0, 360), 0.0, (0.15, 0.19, 0.18), 0, (0.0, 0.27, 1.0, 1.0)), ('hue', (190, 240), 0.25, (0.15, 0.19, 0.18)), ('hue', (20, 60), 0.2, (0.13, 0.14, 0.14), 0, (0.21, 0.0, 0.42, 0.27), 'boots'), ('hue', (20, 60), 0.2, (0.13, 0.14, 0.14), 0, (0.6, 0.0, 0.8, 0.27), 'boots'), ('pale', (0.15, 0.19, 0.18)),
                                  ('hue', (0, 360), 0.0, (0.09, 0.08, 0.07), 0, (0.2, 0.0, 0.33, 0.27)), ('hue', (0, 360), 0.0, (0.09, 0.08, 0.07), 0, (0.67, 0.0, 0.8, 0.27)),
                                  ('stamp', (0.825, 0.835, 0.86, 0.895), (0.04, 0.0)), ('stamp', (0.62, 0.41, 0.65, 0.45), (0.0, 0.05)),
                                  ('smooth', [(0.28, 0.27, 0.72, 0.61), (0.31, 0.6, 0.7, 0.92), (0.0, 0.55, 0.3, 1.0), (0.7, 0.55, 1.0, 1.0)], 0.006), ('level', 0.2),
                                  ('plates', (0.6, 0.59, 0.56), (0.72, 0.36, 0.12), [('Spine2', 'front', -0.12, 0.12, -0.1, 0.015), ('Spine2', 'back', -0.13, 0.13, -0.08, 0.14),
                                                                                    ('Pelvis', 'front', -0.17, 0.17, 0.03, 0.075), ('Pelvis', 'back', -0.17, 0.17, 0.03, 0.075), ('L Calf', 'front', -0.055, 0.055, -0.04, 0.09, 'pair')]),
                                  ('grime', 0.7, 51)], '_head': [('age', 0.35), ('soot', 0.25, 52)]},
                  dress=dict(seals=((0.3, 0.31, 0.32), [(0.29, 0.9, 0.71, 1.0), (0.31, 0.17, 0.69, 0.3), (0.43, 0.48, 0.57, 0.61, 'front')]), helmet=(0.6, 0.59, 0.56), boots=((0.13, 0.14, 0.14), False))),
    'crisp': dict(avatar='Business_Male_05', rough={'_body': 0.62},
                  dyes={'_body': [('hue', (250, 320), 0.2, (0.72, 0.03, 0.05))]},
                  dress=dict(pin='cola', boots=((0.4, 0.05, 0.05), True))),
    'president': dict(avatar='Business_Male_01', shape=dict(older=0.85, belly=0.075, chin=0.018, fat=0.009, loose=0.016, smug=1.0), rough={'_body': 0.62, '_head': 0.45}, drop=('_opacity',), shave=dict(strip=0.3, low=-1.0, stubble=0.002, hair=0.004, whole=1, nape=-0.03),
                      dyes={'_head': [('tint', (0.8, 0.66, 0.38), 'hair'), ('oldface', 0.95), ('age', 0.9), ('times', (1.08, 0.93, 0.55)), ('goggled', 0.75)],
                            '_body': [('skin', (1.08, 0.93, 0.55)), ('hue', (340, 20), 0.45, (0.72, 0.5, 0.14), 0, (0.33, 0.0, 0.6, 0.15)), ('hue', (0, 360), 0.0, (0.05, 0.07, 0.17), 0, 'dark'), ('hue', (0, 360), 0.0, (0.03, 0.03, 0.035), 0, (0.21, 0.07, 0.34, 0.3)), ('hue', (0, 360), 0.0, (0.03, 0.03, 0.035), 0, (0.65, 0.07, 0.78, 0.3))]},
                      dress=dict(pin='ministry', opencoat=dict(coat=(0.05, 0.07, 0.17), tie=(0.95, 0.76, 0.33)), coif=(0.86, 0.68, 0.34), boots=((0.22, 0.08, 0.06), True))),
    'kesh': dict(avatar='Construction_Female_01', drop=('_helmet',), unclip=[(0.4, 0.0, 0.62, 0.14), (0.47, 0.52, 0.53, 0.575)], shape=dict(broad=0.08), shave=dict(strip=0.035, low=0.08, stubble=0.002, hair=0.02, whole=1),
                 dyes={'_body': [('stamp', (0.45, 0.525, 0.555, 0.59), (-0.1, 0.0)), ('hue', (40, 75), 0.35, (0.2, 0.22, 0.24), 30), ('hue', (195, 250), 0.2, (0.2, 0.22, 0.24)), ('grime', 0.6, 41)],
                       '_head': [('age', 0.7), ('grey', 0.75, (0.13, 0.1, 0.08), 'scalp'), ('shave', (0.13, 0.1, 0.08), 0.7)]},
                 dress=dict(apron=True, boots=((0.26, 0.17, 0.1), False))),
    'yelka': dict(avatar='Female_Adult_02', grow=0.87, drop=('_opacity',), tail=True, shape=dict(older=0.5, kind=1.5, belly=0.055, chin=0.01, fat=0.01, broad=0.05),
                  stoop={'Spine': 12, 'Spine1': 14, 'Spine2': 12, 'Neck': -10, 'Head': -12, 'L UpperArm': -32, 'R UpperArm': -32, 'L Thigh': -12, 'R Thigh': -12},
                  dyes={'_body': [('hue', (30, 170), 0.0, (0.34, 0.15, 0.1), 0, (0.0, 0.2, 1.0, 1.0)), ('hue', (0, 360), 0.0, (0.11, 0.1, 0.1), 0, (0.0, 0.23, 0.325, 0.49)), ('hue', (0, 360), 0.0, (0.11, 0.1, 0.1), 0, (0.675, 0.23, 1.0, 0.49)),
                                  ('hue', (0, 360), 0.0, (0.2, 0.19, 0.2), 0, (0.0, 0.0, 0.3, 0.24), 'legs'), ('hue', (0, 360), 0.0, (0.2, 0.19, 0.2), 0, (0.7, 0.0, 1.0, 0.24), 'legs'), ('grime', 0.35, 61)],
                        '_head': [('grey', 1.0), ('age', 0.9), ('wrinkles', 0.36)]},
                  dress=dict(bun=(0.6, 0.59, 0.57), boots=((0.2, 0.13, 0.08), False))),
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
# hair and lashes, the eyes, which the head's map holds at its lower left beside the teeth (dimmer
# than the skin, so a face reads as a face and not as two rings of light), and what is built in
# code (see dressed()): the things that make a silhouette (a cigar, goggles, a pin) a little brighter
BUST_TONES = {'_head': (1.0, 0.0), '_body': (0.85, 0.0), '_opacity': (1.1, 0.1), 'eyes': (0.6, 0.0),
              '_cigar': (1.2, 0.15), '_goggles': (1.2, 0.2), '_lens': (1.25, 0.25), '_strap': (1.0, 0.0), '_pin': (1.3, 0.35), '_apron': (0.9, 0.0), '_apronstrap': (0.9, 0.0), '_coif': (1.1, 0.1), '_tie': (1.1, 0.1), '_shirt': (1.0, 0.1), '_coat': (0.85, 0.0), '_belt': (0.9, 0.0), '_buckle': (1.3, 0.3), '_seal': (1.2, 0.15), '_helmet': (1.1, 0.1), '_visor': (1.3, 0.3)}

# the plain stretch of a sleeve on the body's map (u0, v0, u1, v1) that a suit's neck cloth is
# mapped onto (see neck_seal), round the neck from the throat to the nape, mirrored on both sides
NECK_MAP = (0.1, 0.36, 0.22, 0.44)

# Spare with his helmet off, and so the Host's own face, which every clone of his wears: a man in his
# early thirties with a short beard, good-looking enough that his charm is believed, a little hollow
# in the cheeks, tired and not quite clean, in the same suit
CAST['bare'] = {**CAST['spare'], 'head': 'Police_Male_07', 'shape': dict(gaunt=0.003),
                'dyes': {**CAST['spare']['dyes'], '_head': [('age', 0.12), ('soot', 0.22, 52)]},
                'dress': {k: v for k, v in CAST['spare']['dress'].items() if k != 'helmet'}}

# the silent people of the scenes (see extras.py), dressed alike, posed and written as figures of their own
CAST.update(extras.CAST)
MOVES += extras.DANCES
if WHO in extras.CAST:
    TEXTURE = extras.TEXTURE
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


# how far under the neck's bone a head taken from another avatar ends (m)
NECK_END = 0.045


def take_head(avatar):
    """Puts another avatar's head with its neck, hair and lashes on this body in place of its own: the head's bone of the one laid on the other's, the face's bones (jaw, lids, lips) moved to where they lie in that head. Its skin ends NECK_END under the neck's bone, inside the suit's collar: what reaches farther down (a bare chest) is cut off, and a neck a shirt's collar hid is drawn down to there."""
    global body
    skin = ('_head', '_opacity')
    old = set(bpy.data.objects)
    folder = avatar_folder(avatar)
    bpy.ops.import_scene.fbx(filepath=next(f for f in glob.glob(os.path.join(folder, '**', '*.fbx'), recursive=True) if 'facial' not in f))
    new = [o for o in bpy.data.objects if o not in old]
    theirs = next(o for o in new if o.type == 'ARMATURE')
    donor = next(o for o in new if o.type == 'MESH')
    for item in (*theirs.data.bones, *donor.vertex_groups):
        item.name = item.name.replace('Bip02', 'Bip01')
    shift = rig.matrix_world @ rig.data.bones['Bip01 Head'].head_local - theirs.matrix_world @ theirs.data.bones['Bip01 Head'].head_local
    to_rig = rig.matrix_world.inverted() @ Matrix.Translation(shift) @ theirs.matrix_world
    face = {b.name: (to_rig @ b.head_local, to_rig @ b.tail_local) for b in theirs.data.bones['Bip01 Head'].children_recursive}
    for obj, gone in ((body, lambda end: end.endswith(skin)), (donor, lambda end: not end.endswith(skin))):
        slots = {i for i, s in enumerate(obj.material_slots) if s.material and gone(s.material.name.lower())}
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in slots], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bm.to_mesh(obj.data)
        bm.free()
        for i in sorted(slots, reverse=True):
            obj.data.materials.pop(index=i)
    neck = theirs.matrix_world @ theirs.data.bones['Bip01 Neck'].head_local
    to_world, back = donor.matrix_world.copy(), donor.matrix_world.inverted()
    bm = bmesh.new()
    bm.from_mesh(donor.data)
    uv = bm.loops.layers.uv.active
    low = lambda v: (to_world @ v.co).z < neck.z - NECK_END
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(low(v) for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    slot = next(i for i, s in enumerate(donor.material_slots) if s.material.name.lower().endswith('_head'))
    edges = [e for e in bm.edges if e.is_boundary and e.link_faces[0].material_index == slot
             and all((to_world @ v.co).z < neck.z + 0.09 and ((to_world @ v.co).xy - neck.xy).length > 0.03 for v in e.verts)]
    held = {v: next(l[uv].uv.copy() for l in v.link_loops if l.face.material_index == slot) for e in edges for v in e.verts}
    grown = bmesh.ops.extrude_edge_only(bm, edges=edges)['geom']
    for v in [g for g in grown if isinstance(g, bmesh.types.BMVert)]:
        source = min(held, key=lambda o: (o.co - v.co).length)
        at = to_world @ v.co
        out = (at.xy - neck.xy) * 1.06
        for l in v.link_loops:
            l[uv].uv = held[source]
        v.co = back @ Vector((neck.x + out.x, neck.y + out.y, min(at.z, neck.z - NECK_END)))
    for f in [g for g in grown if isinstance(g, bmesh.types.BMFace)]:
        f.material_index, f.smooth = slot, True
        for l in f.loops:
            if l.vert in held:
                l[uv].uv = held[l.vert]
    bmesh.ops.recalc_face_normals(bm, faces=[g for g in grown if isinstance(g, bmesh.types.BMFace)])
    bm.to_mesh(donor.data)
    bm.free()
    donor.data.transform(body.matrix_world.inverted() @ Matrix.Translation(shift) @ donor.matrix_world)
    donor.parent = body.parent
    donor.matrix_world = body.matrix_world
    donor.data.uv_layers.active.name = body.data.uv_layers.active.name
    bpy.ops.object.select_all(action='DESELECT')
    donor.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (head, tail) in face.items():
        if name in rig.data.edit_bones:
            bone = rig.data.edit_bones[name]
            roll = bone.roll
            bone.head, bone.tail, bone.roll = head, tail, roll
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.data.objects.remove(theirs)
    textures.update({os.path.basename(p).lower(): p for p in glob.glob(os.path.join(folder, '**', '*.tga'), recursive=True)})


if person.get('head'):
    take_head(person['head'])


def leave_out(gone):
    """Takes the faces of the body's materials `gone` (their indices) out of it, and the materials too."""
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gone], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()
    for i in sorted(gone, reverse=True):
        body.data.materials.pop(index=i)


# leave out what the person does not carry
drop = person.get('drop', ())
if drop:
    leave_out({i for i, slot in enumerate(body.material_slots) if slot.material and slot.material.name.endswith(drop)})


# small loose parts of the avatar the person does not carry (Kesh's radio, its cord and clips, and
# the vest's clasp, under her apron)
def unclip(boxes):
    """Takes out of the body the small loose parts (fewer than 500 faces, apart from the rest of its mesh) whose map lies within one of `boxes` (u0, v0, u1, v1): gear clipped on that the person does not carry."""
    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    seen, gone = set(), []
    for start in bm.faces:
        if start.index in seen:
            continue
        part, stack = [], [start]
        seen.add(start.index)
        while stack:
            f = stack.pop()
            part.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g.index not in seen:
                        seen.add(g.index)
                        stack.append(g)
        us = [l[uv].uv for f in part for l in f.loops]
        if len(part) < 500 and any(all(u0 <= p.x <= u1 and v0 <= p.y <= v1 for p in us) for u0, v0, u1, v1 in boxes):
            gone.extend(part)
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()


if person.get('unclip'):
    unclip(person['unclip'])

if person.get('grow'):
    rig.scale *= person['grow']
bpy.context.view_layer.update()


def bone_at(name):
    """A bone's head in world space (m)."""
    return rig.matrix_world @ rig.data.bones[f'Bip01 {name}'].head_local


def atlas_faces():
    """The head material's faces whose map lies in its atlas at the lower left (the eyes, the teeth, the tongue), each with the middle (u, v) of its corners."""
    slot = next(i for i, s in enumerate(body.material_slots) if s.material and s.material.name.lower().endswith('_head'))
    uv = body.data.uv_layers.active.data
    for f in body.data.polygons:
        if f.material_index != slot:
            continue
        u = sum(uv[li].uv.x for li in f.loop_indices) / f.loop_total
        v = sum(uv[li].uv.y for li in f.loop_indices) / f.loop_total
        if v <= 0.4 and u <= 0.36:
            yield f, u, v


def untail():
    """Takes out a ponytail that is one with the head's mesh (its map lies in the atlas under the face's), for a bun in its place: the head's faces there behind the skull."""
    slot = next(i for i, s in enumerate(body.material_slots) if s.material and s.material.name.lower().endswith('_head'))
    behind = bone_at('Head').y + 0.05
    to_world = body.matrix_world.copy()
    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == slot and all(l[uv].uv.y < 0.4 for l in f.loops) and (to_world @ f.calc_center_median()).y > behind], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()


if person.get('tail'):
    untail()


def face_marks():
    """Where the face's parts lie in the rest pose (world space, m): the eyes' middles (the person's left first) and the mouth's (the teeth's), found by where the heads' shared map holds them (see atlas_part)."""
    to_world = body.matrix_world
    eyes, mouth = [], []
    for f, u, v in atlas_faces():
        (eyes if u > 0.2 and v < 0.16 else mouth).append(to_world @ f.center)
    middle = bone_at('Head').x
    left = [p for p in eyes if p.x > middle]
    right = [p for p in eyes if p.x <= middle]
    mean = lambda ps: sum(ps, Vector()) / len(ps)
    return mean(left), mean(right), mean(mouth), mouth


def older_face(share):
    """How far each vertex of the face moves (world space, m) towards the old face (OLD_FACE) laid onto this head, by `share`: the heads' maps share one layout, so a point of the map is the same place on both. The brow, cheeks, mouth and chin take it, the lids nothing (the eyes' balls stay where they are), eased out towards the hair and the ears."""
    slot = next(i for i, s in enumerate(body.material_slots) if s.material and s.material.name.lower().endswith('_head'))
    uv = body.data.uv_layers.active.data
    maps = {}
    for f in body.data.polygons:
        if f.material_index == slot:
            for li in f.loop_indices:
                q = tuple(uv[li].uv)
                if abs(q[0] - 0.5) < 0.24 and 0.42 < q[1] < 0.86:
                    maps.setdefault(body.data.loops[li].vertex_index, q)
    left_eye, right_eye, _, _ = face_marks()
    at = [vi for vi in maps]
    world = np.array([tuple(body.matrix_world @ body.data.vertices[vi].co) for vi in at])
    uvs, points = other_head(OLD_FACE)
    theirs = at_uv(uvs, points, np.array([maps[vi] for vi in at]))
    found = ~np.isnan(theirs[:, 0])
    onto = similarity(theirs[found], world[found])
    moved = np.zeros_like(world)
    moved[found] = onto(theirs[found]) - world[found]
    out = {}
    for vi, p, m in zip(at, world, moved):
        q = maps[vi]
        edge = min(1.0, (0.24 - abs(q[0] - 0.5)) / 0.08) * min(1.0, (q[1] - 0.42) / 0.08) * min(1.0, (0.86 - q[1]) / 0.06)
        eye = min((Vector(p) - e).length for e in (left_eye, right_eye))
        out[vi] = Vector(m) * share * max(0.0, edge) * min(1.0, max(0.0, (eye - 0.02) / 0.012))
    return out


def shape(form):
    """Pushes the rest mesh into the person's shape (see CAST), vertex by vertex by how much each follows the trunk's, neck's, head's and limbs' bones and along its own normal: `belly` mostly forward and sagging a little, so the arms hanging at the sides stay clear of it; `fat` over the neck, the jowls, the upper arms, the hips and the thighs; `gaunt` hollows the cheeks under the cheekbones."""
    to_world = body.matrix_world
    to_local = to_world.inverted()
    turn = to_world.to_3x3().normalized()
    names = {g.index: g.name.replace('Bip01 ', '') for g in body.vertex_groups}
    pelvis, spine1, spine2, neck, head = (bone_at(n) for n in ('Pelvis', 'Spine1', 'Spine2', 'Neck', 'Head'))
    navel = 0.35 * pelvis.z + 0.65 * spine1.z
    chin = head.z - 0.035
    forearms = [(bone_at(f'{s} Forearm'), bone_at(f'{s} Hand')) for s in ('L', 'R')]
    left_eye, right_eye, mouth, _ = face_marks()
    eye_z, face_x = (left_eye.z + right_eye.z) / 2, (left_eye.x + right_eye.x) / 2
    atlas = {vi for f, _, _ in atlas_faces() for vi in f.vertices}
    older = older_face(form['older']) if form.get('older') else {}
    for v in body.data.vertices:
        w = {names[g.group]: g.weight for g in v.groups}
        p = to_world @ v.co
        if v.index in older:
            p = p + older[v.index]
        normal = (turn @ v.normal).normalized()
        out = Vector((p.x, p.y - spine1.y, 0))
        if out.length < 1e-6:
            continue
        out.normalize()
        # the front (towards -y) takes the whole push, the back a fifth of it
        front = 0.2 + 0.8 * max(0.0, -out.y)
        trunk = w.get('Pelvis', 0) + w.get('Spine', 0) + w.get('Spine1', 0) + 0.5 * w.get('Spine2', 0)
        push = Vector()
        if form.get('belly'):
            # forward far more than to the sides, and down a little below the navel
            ahead = Vector((out.x * 0.4, out.y, -0.25 * max(0.0, navel - p.z) / 0.1))
            push += ahead * form['belly'] * trunk * front * math.exp(-((p.z - navel) / 0.21) ** 2)
        if form.get('fat'):
            soft = 0.6 * w.get('Neck', 0) * (p.y < neck.y) + 0.8 * (w.get('L UpperArm', 0) + w.get('R UpperArm', 0)) + 0.4 * (w.get('L Forearm', 0) + w.get('R Forearm', 0))
            soft += 0.9 * (w.get('L Thigh', 0) + w.get('R Thigh', 0)) * math.exp(-((p.z - pelvis.z + 0.08) / 0.18) ** 2)
            soft += w.get('Pelvis', 0) * (1 - front) * 0.8
            # the jowls: the head's skin below the mouth's corners and along the front of the jaw
            # (the neck's front is the double chin's, `chin`); never behind the jaw's angle
            jowl = w.get('Head', 0) * math.exp(-((p.z - (mouth.z - 0.02)) / 0.025) ** 2) * min(1.0, abs(p.x - face_x) / 0.035) * (p.y < mouth.y + 0.04)
            push += normal * form['fat'] * (soft + 1.4 * jowl)
        if form.get('gaunt'):
            # under the cheekbones, between the eyes' height and the mouth's, beside the nose
            across = abs(p.x - face_x)
            cheek = w.get('Head', 0) * math.exp(-((p.z - (0.45 * eye_z + 0.55 * mouth.z)) / 0.018) ** 2) * math.exp(-((across - 0.045) / 0.015) ** 2) * (normal.y < 0.3)
            push -= normal * form['gaunt'] * cheek
        if form.get('loose'):
            # a coat cut too wide: standing off the body all round, more towards its hem, its sleeves and the trousers half as much
            coat = min(1.0, trunk + 0.5 * w.get('Spine2', 0)) * (0.6 + 0.8 * min(1.0, max(0.0, (spine2.z - p.z) / (spine2.z - pelvis.z))))
            limbs = sum(w.get(f'{s} {part}', 0) for s in ('L', 'R') for part in ('UpperArm', 'Forearm', 'Thigh', 'Calf'))
            push += Vector((out.x, out.y, 0)) * form['loose'] * coat + Vector((normal.x, normal.y, 0)) * form['loose'] * 0.5 * limbs
        if form.get('smug') and w.get('Head', 0) > 0.3 and v.index not in atlas:
            # a square, heavy jaw; a small nose; a small pursed mouth; the lids half down over sleepy eyes
            across = p.x - face_x
            side = math.copysign(1, across)
            jaw = math.exp(-((p.z - (mouth.z - 0.012)) / 0.028) ** 2) * min(1.0, max(0.0, (abs(across) - 0.03) / 0.025)) * (p.y < mouth.y + 0.06)
            push += Vector((side * 0.009 * jaw, 0, 0))
            tip_z = 0.38 * eye_z + 0.62 * mouth.z
            nose = math.exp(-(across / 0.016) ** 2) * math.exp(-((p.z - tip_z) / 0.016) ** 2) * min(1.0, max(0.0, (mouth.y - 0.012 - p.y) / 0.012))
            push += Vector((-across * 0.3, 0.007, 0.002)) * nose
            lips = math.exp(-((p.z - mouth.z) / 0.011) ** 2) * math.exp(-(across / 0.03) ** 2) * (p.y < mouth.y)
            push += Vector((-across * 0.2, -0.003, 0)) * lips
            for eye in (left_eye, right_eye):
                lid = math.exp(-((p.x - eye.x) / 0.015) ** 2) * math.exp(-(((p.z - eye.z) - 0.006) / 0.006) ** 2) * (p.y < eye.y)
                low = math.exp(-((p.x - eye.x) / 0.015) ** 2) * math.exp(-(((p.z - eye.z) + 0.007) / 0.005) ** 2) * (p.y < eye.y)
                push += Vector((0, 0, -0.0032 * lid + 0.0014 * low)) * form['smug']
        if form.get('kind') and w.get('Head', 0) > 0.3 and v.index not in atlas:
            # a mild face: the mouth's corners lifted and drawn out, the cheeks round over them, the brows' inner ends up
            across = p.x - face_x
            side = math.copysign(1, across)
            corner = math.exp(-((p.z - mouth.z) / 0.012) ** 2) * math.exp(-((abs(across) - 0.024) / 0.012) ** 2) * (p.y < mouth.y + 0.02)
            cheek = math.exp(-((p.z - (0.4 * eye_z + 0.6 * mouth.z)) / 0.014) ** 2) * math.exp(-((abs(across) - 0.036) / 0.014) ** 2) * (normal.y < 0.3)
            brow = math.exp(-((p.z - eye_z - 0.018) / 0.01) ** 2) * math.exp(-((abs(across) - 0.014) / 0.012) ** 2) * (p.y < mouth.y + 0.02)
            push += (Vector((side * 0.002, 0.001, 0.007)) * corner + normal * 0.004 * cheek + Vector((0, 0, 0.006)) * brow) * form['kind']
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


def scalp_region(u, v):
    """The scalp as the heads' shared map lays it out: above the atlas, the face up to over the brows and the forehead between the hair's two halves, the neck in front and the ears left out."""
    face = ((np.abs(u - 0.5) < 0.2) & (v < 0.77)) | ((np.abs(u - 0.5) < 0.12) & (v < 0.845))
    neck = (np.abs(u - 0.5) < 0.3) & (v < 0.5)
    ears = (np.abs(np.abs(u - 0.5) - 0.25) < 0.05) & (v > 0.55) & (v < 0.72)
    return (v >= 0.3) & ~face & ~neck & ~ears


# the shaved sides of the head where its map holds them: the head's triangles, each corner its
# (u, v), how far it lies on a shaved side (0 on the strip and on the face, 1 on a side), how far
# behind the hairline over the brow (0 to 1) and where it lies (m); the head's bone (m); and the
# cropped head laid onto it, its triangles' corners' (u, v) and places
SHAVED = []
SHAVED_HEAD = None
CROPPED = None
# a shaven head (Business_Male_04's): the skull under a shaved head's stubble, its map's skin for
# the scalp's pores; and a head cropped short all over (Business_Male_05's): where stubble grows on
# a scalp, its hairline soft at the temples, round the ears and down the nape, and its relief. The
# heads' maps share one layout, so a point of the map is the same place on every head
SKULL, CROP = 'Business_Male_04', 'Business_Male_05'


def corner_triangles(mesh, slot):
    """The faces of a mesh's material `slot` as triangles, each three of its loops' indices (a fan from the face's first corner)."""
    for f in mesh.polygons:
        if f.material_index != slot:
            continue
        loops = list(f.loop_indices)
        for i in range(1, len(loops) - 1):
            yield (loops[0], loops[i], loops[i + 1])


def other_head(avatar):
    """Another avatar's head as its map lays it out: the corners of its head's triangles, their (u, v) and where they lie from its head's bone (m), as arrays (n, 3, 2) and (n, 3, 3); the avatar is imported for it and removed again."""
    before = set(bpy.data.objects)
    meshes, armatures, materials = set(bpy.data.meshes), set(bpy.data.armatures), set(bpy.data.materials)
    path = next(f for f in glob.glob(os.path.join(avatar_folder(avatar), '**', '*.fbx'), recursive=True) if 'facial' not in f)
    bpy.ops.import_scene.fbx(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE')
    obj = max((o for o in new if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
    bone = next(b for b in arm.data.bones if b.name.endswith(' Head'))
    origin = arm.matrix_world @ bone.head_local
    slot = next(i for i, s in enumerate(obj.material_slots) if s.material and s.material.name.lower().endswith('_head'))
    uv = obj.data.uv_layers.active.data
    at = [obj.matrix_world @ v.co - origin for v in obj.data.vertices]
    uvs, points = [], []
    for corners in corner_triangles(obj.data, slot):
        uvs.append([tuple(uv[li].uv) for li in corners])
        points.append([tuple(at[obj.data.loops[li].vertex_index]) for li in corners])
    for o in new:
        bpy.data.objects.remove(o)
    for block, kept in ((bpy.data.meshes, meshes), (bpy.data.armatures, armatures), (bpy.data.materials, materials)):
        for item in [b for b in block if b not in kept]:
            block.remove(item)
    return np.array(uvs), np.array(points)


def at_uv(uvs, points, queries):
    """The point of a head (other_head's arrays) at each (u, v) of `queries` (n, 2), within the triangle whose map holds it; NaN where none does."""
    a, b, c = uvs[:, 0], uvs[:, 1], uvs[:, 2]
    lo, hi = np.minimum(np.minimum(a, b), c), np.maximum(np.maximum(a, b), c)
    ab, ac = b - a, c - a
    det = ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0]
    out = np.full((len(queries), 3), np.nan)
    for i, q in enumerate(queries):
        k = np.flatnonzero((lo <= q).all(axis=1) & (hi >= q).all(axis=1) & (np.abs(det) > 1e-12))
        if not len(k):
            continue
        aq = q - a[k]
        s = (aq[:, 0] * ac[k, 1] - aq[:, 1] * ac[k, 0]) / det[k]
        r = (ab[k, 0] * aq[:, 1] - ab[k, 1] * aq[:, 0]) / det[k]
        inside = np.minimum(np.minimum(1 - s - r, s), r)
        j = int(np.argmax(inside))
        if inside[j] > -1e-3:
            t = points[k[j]]
            out[i] = t[0] * (1 - s[j] - r[j]) + t[1] * s[j] + t[2] * r[j]
    return out


def similarity(source, target):
    """The turn, scale and shift that lay the points `source` best onto `target` (least squares), as a function of points."""
    sc, tc = source.mean(axis=0), target.mean(axis=0)
    a, b = source - sc, target - tc
    u, s, vt = np.linalg.svd(a.T @ b)
    flip = np.diag([1.0, 1.0, np.sign(np.linalg.det(u @ vt))])
    turn = (u @ flip @ vt).T
    scale = (s * np.diag(flip)).sum() / (a ** 2).sum()
    return lambda p: (scale * (turn @ (p - sc).T)).T + tc


if person.get('shape'):
    shape(person['shape'])


def shave(form):
    """Shaves the head at the sides to a strip on top (Kesh). The avatar's hair is a shell over its skull (the scalp of the heads' map and wherever the avatar's map paints hair), its swept fringe a flap of it: the flap is cut off and its gap closed with a patch. The shaven head's skull (SKULL) is laid under the shell, fitted on the face both heads share, and the shell drawn along its outward direction to `stubble` (m) over the skull on the sides, while the strip, `strip` m either side of the head's middle and reaching back to `low` m over the head's bone behind the crown, stands `hair` m high; a smooth minimum keeps whatever on the sides already lies closer, the strip's edge and its front over the brow ease in over 1.5 and 2.5 cm. The half the fringe covered (the other one is `whole`: +1 towards +x) takes the whole half's shell and heights across the middle, the heights are smoothed where the shell does not meet the skin, and the normals there follow the new shape. A head without a fringe (the President's) has no flap; below `nape` (m over the head's bone, where given) the shell keeps its own place, eased in over 4 cm. SHAVED keeps where everything lies on the map, for the dye (see dye's `shave`); CROPPED the cropped head (CROP) laid onto this one."""
    slot = next(i for i, s in enumerate(body.material_slots) if s.material and s.material.name.lower().endswith('_head'))
    mesh = body.data
    to_world = body.matrix_world
    to_local = to_world.inverted()
    # the swept fringe, a flap of the shell whose map lies at the map's lower right, hangs from
    # the shell where the strip's front is: it is cut off, and the gap it leaves closed with a
    # patch, triangles split twice inside it, its map the part of the map the flap held (laid
    # out from above); the patch is laid on the skull below
    bm = bmesh.new()
    bm.from_mesh(mesh)
    layer = bm.loops.layers.uv.active
    patch = bm.faces.layers.int.new('patch')

    def card(f):
        return f.material_index == slot and all(l[layer].uv.x > 0.5 and l[layer].uv.y < 0.3 for l in f.loops)

    cut = [f for f in bm.faces if card(f)]
    edge = {v for f in cut for v in f.verts if not all(card(g) for g in v.link_faces)}
    bmesh.ops.delete(bm, geom=cut, context='FACES')
    # (a head without a fringe has no flap)
    made = []
    if cut:
        gap = [e for e in bm.edges if len(e.link_faces) == 1 and all(v in edge for v in e.verts)]
        made = bmesh.ops.holes_fill(bm, edges=gap, sides=0)['faces']
        made = bmesh.ops.triangulate(bm, faces=made)['faces']
        for f in made:
            f.material_index = slot
            f.smooth = True
            f[patch] = 1
        inside = [e for e in bm.edges if len(e.link_faces) == 2 and all(f[patch] for f in e.link_faces)]
        bmesh.ops.subdivide_edges(bm, edges=inside, cuts=2, use_grid_fill=True)
        made = [f for f in bm.faces if f[patch]]
        at = [to_world @ v.co for f in made for v in f.verts]
        lo, hi = Vector((min(p.x for p in at), min(p.y for p in at))), Vector((max(p.x for p in at), max(p.y for p in at)))
        for f in made:
            for l in f.loops:
                p = to_world @ l.vert.co
                l[layer].uv = (0.52 + 0.21 * (p.x - lo.x) / max(hi.x - lo.x, 1e-6), 0.02 + 0.26 * (p.y - lo.y) / max(hi.y - lo.y, 1e-6))
    bm.verts.index_update()
    flap = {v.index for f in made for v in f.verts}
    bm.faces.layers.int.remove(patch)
    bm.to_mesh(mesh)
    bm.free()
    uv = mesh.uv_layers.active.data
    # the shell is the scalp as the heads' map lays it out and wherever else the avatar's map
    # paints hair (at the temples, in front of the ears, down the nape)
    painted = hair_mask(pixels(image(texture(body.material_slots[slot].material.name.lower(), 'color'), TEXTURE, True))[..., :3], temples=True, nape=True)
    painted = np.clip(blur(painted.astype(np.float32), max(2, painted.shape[1] // 128)) * 2.5 - 0.5, 0, 1)
    h, w = painted.shape
    scalp, inner, maps = {}, set(), {}
    for f in mesh.polygons:
        if f.material_index != slot:
            continue
        for li in f.loop_indices:
            u, v = uv[li].uv
            vi = mesh.loops[li].vertex_index
            if u > 0.5 and v < 0.3:
                scalp.setdefault(vi, True)
                continue
            scalp[vi] = scalp.get(vi, True) and bool(scalp_region(u, v) or painted[min(h - 1, int(v * h)), min(w - 1, int(u * w))] > 0.5)
            maps.setdefault(vi, []).append((u, v))
            if v < 0.3:
                inner.add(vi)
    # the flap's own vertices, which hang free of the rest of the shell
    hanging = {vi for vi in flap if vi not in maps}
    world = {vi: to_world @ mesh.vertices[vi].co for vi in scalp}
    # on the half the fringe covered, the map's skin reaches up under it: whatever lies across
    # the head's middle from the whole half's shell is shell too
    middle_x = bone_at('Head').x
    outer = [vi for vi in scalp if vi not in inner]
    every = KDTree(len(outer))
    for i, vi in enumerate(outer):
        every.insert(world[vi], i)
    every.balance()
    for vi in outer:
        p = world[vi]
        if not scalp[vi] and (p.x - middle_x) * form['whole'] < 0:
            scalp[vi] = scalp[outer[every.find(Vector((2 * middle_x - p.x, p.y, p.z)))[1]]]
    # the skin around the scalp (the eyes and teeth inside the head left out)
    skin = [vi for vi, s in scalp.items() if not s and vi not in inner]
    rim = KDTree(len(skin))
    for i, vi in enumerate(skin):
        rim.insert(world[vi], i)
    rim.balance()
    head = bone_at('Head')
    shell = [vi for vi, s in scalp.items() if s and vi not in inner]
    middle = (min(world[vi].y for vi in shell if vi not in hanging) + max(world[vi].y for vi in shell if vi not in hanging)) / 2

    # the shaven skull and the cropped head, each laid onto this head by the face their maps
    # share with it (brows to chin)
    face = [(vi, q) for vi, qs in maps.items() if vi not in inner for q in qs if abs(q[0] - 0.5) < 0.18 and 0.45 < q[1] < 0.76]
    laid = {}
    for avatar in (SKULL, CROP):
        uvs, points = other_head(avatar)
        theirs = at_uv(uvs, points, np.array([q for _, q in face]))
        found = ~np.isnan(theirs[:, 0])
        laid[avatar] = uvs, points, similarity(theirs[found], np.array([tuple(world[vi]) for (vi, _), ok in zip(face, found) if ok]))
    global CROPPED
    uvs, points, onto = laid[CROP]
    CROPPED = uvs, onto(points.reshape(-1, 3)).reshape(points.shape)
    uvs, points, onto = laid[SKULL]
    asked = [(vi, q) for vi in shell for q in maps.get(vi, [])]
    hits = at_uv(uvs, points, np.array([q for _, q in asked]))
    sums = {}
    for (vi, _), p in zip(asked, hits):
        if not np.isnan(p[0]):
            sums.setdefault(vi, []).append(p)
    skull = {vi: Vector(onto(np.array(ps)).mean(axis=0)) for vi, ps in sums.items()}
    # the shell's vertices its map does not find on the skull's take their neighbours' place; then
    # the skull is smoothed (Taubin's two steps, so it does not shrink) over the shell's seams
    near = {vi: set() for vi in shell}
    rimmed = set()
    for e in mesh.edges:
        a, b = e.vertices
        if a in near and b in near:
            near[a].add(b)
            near[b].add(a)
        elif a in near or b in near:
            rimmed.add(a if a in near else b)
    while len(skull) < len(shell):
        filled = {vi: sum((skull[n] for n in near[vi] if n in skull), Vector()) / k for vi in shell if vi not in skull for k in [sum(n in skull for n in near[vi])] if k}
        if not filled:
            break
        skull.update(filled)
    # the flap spread over the gap it hangs from, as a membrane held by its edge (each of its
    # vertices at its neighbours' mean, over and over), then laid onto the skull's surface
    for step in range(200):
        skull.update({vi: sum((skull[n] for n in near[vi] if n in skull), Vector()) / k for vi in hanging if vi in skull for k in [sum(n in skull for n in near[vi])]})
    if hanging:
        n = 6
        weights = np.array([(1 - (i + j) / n, i / n, j / n) for i in range(n + 1) for j in range(n + 1 - i)])
        surface = onto(np.einsum('sk,tkd->tsd', weights, points).reshape(-1, 3))
        tree = KDTree(len(surface))
        for i, p in enumerate(surface):
            tree.insert(p, i)
        tree.balance()
        # (a piece of it not joined to the shell laid onto the skull where it hangs)
        skull.update({vi: tree.find(skull.get(vi, world[vi]))[0] for vi in hanging})
    for step in range(16):
        weight = 0.5 if step % 2 == 0 else -0.53
        skull = {vi: p + (sum((skull[n] for n in near[vi] if n in skull), Vector()) / max(1, len(near[vi])) - p) * weight if near[vi] else p for vi, p in skull.items()}
    centre = sum(skull.values(), Vector()) / len(skull)
    global SHAVED_HEAD
    SHAVED_HEAD = head

    def smooth(a, b, x):
        t = min(1.0, max(0.0, (x - a) / (b - a)))
        return t * t * (3 - 2 * t)

    def least(a, b, k=0.003):
        """The smaller of a and b, eased over k (m)."""
        return min(a, b) - k * math.log1p(math.exp(-abs(a - b) / k))

    shorn, front, lowest = {}, {}, {}
    for vi in scalp:
        if vi in inner:
            continue
        # the flap's own vertices lie where it was laid on the skull
        p = skull[vi] if vi in hanging else world[vi]
        # the strip runs from the brow over the crown and ends above the back of the head
        behind = smooth(-0.01, 0.03, p.y - middle)
        shorn[vi] = side = max(smooth(form['strip'], form['strip'] + 0.015, abs(p.x - head.x)), behind * (1 - smooth(head.z + form['low'], head.z + form['low'] + 0.04, p.z)))
        if vi not in skull:
            continue
        s = skull[vi]
        out = (s - centre).normalized()
        over = (p - s).dot(out)
        # the strip's hair rises from the hairline over the brow, as far from it as on the half
        # the fringe did not cover (`whole`, see dye), whose map's skin ends where the hair begins
        whole = p if (p.x - head.x) * form['whole'] >= 0 else Vector((2 * head.x - p.x, p.y, p.z))
        front[vi] = smooth(0, 0.025, rim.find(whole)[2])
        top = form['stubble'] + (form['hair'] - form['stubble']) * front[vi]
        target = form['stubble'] * side + top * (1 - side)
        # the strip stands at its height (its hair combed up), the sides no farther out than their
        # stubble, and whatever lies closer stays
        keep = target if vi in hanging else target * (1 - side) + least(over, target) * side
        # below `nape` (m over the head's bone) the shell keeps its own place, eased in over 4 cm
        if 'nape' in form:
            low_ = smooth(head.z + form['nape'], head.z + form['nape'] + 0.04, p.z)
            keep = over * (1 - low_) + keep * low_
        mesh.vertices[vi].co = to_local @ (p - out * (over - keep))
        if vi in hanging and near[vi]:
            lowest[vi] = (s, out, form['stubble'])
    # the patch's height over the skull eased into the shell's around it (each of its vertices at
    # its neighbours' mean), never under the skull's stubble
    height = {vi: (to_world @ mesh.vertices[vi].co - skull[vi]).dot((skull[vi] - centre).normalized()) for vi in near if vi in skull}
    for step in range(40):
        for vi, (s, out, least_) in lowest.items():
            height[vi] = max(least_, sum(height[n] for n in near[vi] if n in height) / max(1, sum(n in height for n in near[vi])))
    for vi, (s, out, least_) in lowest.items():
        mesh.vertices[vi].co = to_local @ (s + out * height[vi])
    # and every height over the skull smoothed (Taubin's two steps) where the shell does not meet
    # the skin, so no step stands where the strip meets the sides or the patch the shell
    height.update({vi: height[vi] for vi in lowest})
    # the half the fringe covered as high over its skull as the other half across the middle
    whole_half = [vi for vi in height if (skull[vi].x - head.x) * form['whole'] > 0]
    across_ = KDTree(len(whole_half))
    for i, vi in enumerate(whole_half):
        across_.insert(skull[vi], i)
    across_.balance()
    for vi in height:
        x = skull[vi].x - head.x
        if x * form['whole'] < 0:
            found = across_.find_n(Vector((head.x - x, skull[vi].y, skull[vi].z)), 4)
            weight = [1 / (d + 1e-4) for _, _, d in found]
            mirrored_ = sum(height[whole_half[i]] * w for (_, i, _), w in zip(found, weight)) / sum(weight)
            ease = min(1.0, abs(x) / 0.008)
            height[vi] = height[vi] * (1 - ease) + mirrored_ * ease
    edge ={vi for vi in height if any(n not in height for n in near[vi]) or vi in rimmed}
    for step in range(12):
        weight = 0.5 if step % 2 == 0 else -0.53
        height = {vi: h if vi in edge else h + (sum(height[n] for n in near[vi]) / len(near[vi]) - h) * weight for vi, h in height.items()}
    for vi, h in height.items():
        if vi in edge:
            continue
        out = (skull[vi] - centre).normalized()
        p = to_world @ mesh.vertices[vi].co
        mesh.vertices[vi].co = to_local @ (p + out * (h - (p - skull[vi]).dot(out)))
    # the avatar's own normals where the shell moved, and round it, are its new shape's
    mesh.update()
    moved = {mesh.loops[li].vertex_index for f in mesh.polygons if any(mesh.loops[k].vertex_index in near for k in f.loop_indices) for li in f.loop_indices}
    normals = [tuple(n.vector) for n in mesh.corner_normals]
    for li, loop in enumerate(mesh.loops):
        if loop.vertex_index in moved:
            normals[li] = tuple(mesh.vertex_normals[loop.vertex_index].vector)
    mesh.normals_split_custom_set(normals)
    for f in mesh.polygons:
        if f.material_index != slot:
            continue
        corners = [(*uv[li].uv, shorn.get(mesh.loops[li].vertex_index, 0.0), front.get(mesh.loops[li].vertex_index, 0.0), float(any(mesh.loops[k].vertex_index in hanging for k in f.loop_indices)), *(to_world @ mesh.vertices[mesh.loops[li].vertex_index].co)) for li in f.loop_indices]
        SHAVED.extend((corners[0], corners[i], corners[i + 1]) for i in range(1, len(corners) - 1))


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


def bent(name):
    """How a stooped person's bone is turned further than any motion turns it (CAST's `stoop`, degrees about the axis across the body, forward positive), in its parent's frame: the back bowed, the head lifted again to look ahead, the arms hanging down. The game does the same (src/view/stage.ts), reading the angles from the figure's file."""
    angle = person.get('stoop', {}).get(name.replace('Bip01 ', ''))
    if not angle:
        return Quaternion()
    parent = rig.data.bones[name].parent
    axis = (rig.matrix_world @ parent.matrix_local).to_quaternion().inverted() @ Vector((1, 0, 0))
    return Quaternion(axis, math.radians(angle))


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
        ours = local_rest(rig.data.bones, name).inverted() @ bent(name)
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


def blur_rgb(rgb, r):
    """blur() of each channel of an image (rows, columns, channels)."""
    return np.stack([blur(rgb[..., c], r) for c in range(rgb.shape[-1])], axis=-1)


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


def hair_mask(rgb, temples=False, nape=False):
    """The hair a head's map paints, told from the skin by its color: off the cheek's color, or yellower than it (fair hair is near a skin's light), and never on the face's middle below the brows (with `temples`, only its middle between the eyes' outer corners, so the hair at the temples counts) nor on the neck below the ears (with `nape`, only its front, so the hair down the nape counts); and the hair cards at the map's lower right."""
    u, v, atlas = head_regions(rgb.shape[:2])
    # the face up to over the brows, and the neck below the ears in front, are skin
    face = (np.abs(u - 0.5) < (0.12 if temples else 0.2)) & (v < (0.9 if temples else 0.77))
    neck = (np.abs(u - 0.5) < (0.2 if nape else 0.3)) & (v < 0.5)
    cards = atlas & (u > 0.5) & (rgb.max(axis=-1) > 0.05)
    return (~skin_like(rgb) & ~atlas & ~face & ~neck & (rgb.max(axis=-1) > 0.05)) | cards


def skin_like(rgb):
    """The pixels of a head's map near the cheek's color and not fair hair: its skin wherever the map lays it out (see hair_mask)."""
    u, v, _ = head_regions(rgb.shape[:2])
    cheek = (u > 0.38) & (u < 0.45) & (v > 0.55) & (v < 0.6)
    h, s, _ = hsv(rgb)
    off = np.linalg.norm(rgb - np.median(rgb[cheek], axis=0), axis=-1)
    fair = (h - np.median(h[cheek]) > 9) & (h < 70) & (s > 0.2)
    return (off <= 0.16) & ~fair


def painted_hair(before, brow=0.845):
    """The hair a head's map paints (its colors `before` any dye) and the scalp under the cards (fair hair is too near the skin's color to be told from it), never the forehead below `brow` (v) nor the neck below the ears; the cards' hair at the map's lower right, never the chest's skin the map lays out beside them (dyed, it shows as a patch of paint at the collar), told from the skin as hair_mask tells it; and a fringe the map paints over the forehead, above the brows: told by its hue, yellower than the skin's, or, dark, by its light, far under the skin's."""
    u, v, atlas = head_regions(before.shape[:2])
    cards = atlas & (u > 0.5) & (before.max(axis=-1) > 0.02) & ~skin_like(before)
    forehead = (np.abs(u - 0.5) < 0.12) & (v < brow)
    mask = (((hair_mask(before, temples=True, nape=True) | scalp_region(u, v)) & (v > 0.56) & ~atlas) | cards) & ~forehead
    hue, sat, light = hsv(before)
    cheek = (u > 0.38) & (u < 0.45) & (v > 0.55) & (v < 0.6)
    return mask | (~atlas & (v > 0.77) & (((hue - np.median(hue[cheek]) > 7) & (hue < 70) & (sat > 0.2)) | (light < 0.55 * np.median(light[cheek]))))


def surface_map(end, size):
    """Where each pixel of the map of the body's material `end` (`_body`) lies on the body as it stands, and which way the body faces there (world space): arrays (rows, columns, 3) of places and normals, NaN where the map holds no face."""
    h, w = size
    slot = next(i for i, s in enumerate(body.material_slots) if s.material and s.material.name.lower().endswith(end))
    mesh = body.data
    uv = mesh.uv_layers.active.data
    to_world = body.matrix_world
    turn = to_world.to_3x3()
    at = np.full((h, w, 3), np.nan, dtype=np.float32)
    facing = np.full((h, w, 3), np.nan, dtype=np.float32)
    for corners in corner_triangles(mesh, slot):
        covered = raster([tuple(uv[li].uv) for li in corners], h, w, grow=1, slack=0.05)
        if covered is None:
            continue
        gy, gx, a, b = covered
        weights = np.stack([a, b, 1 - a - b], axis=-1)
        verts = [mesh.loops[li].vertex_index for li in corners]
        at[gy, gx] = weights @ np.array([tuple(to_world @ mesh.vertices[v].co) for v in verts])
        facing[gy, gx] = weights @ np.array([tuple((turn @ mesh.vertices[v].normal).normalized()) for v in verts])
    return at, facing / np.maximum(np.linalg.norm(facing, axis=-1, keepdims=True), 1e-6)


def plates(rgb, color, trim, boxes):
    """Hard plates over a suit (`rgb`, in place), laid by where the map lies on the body (see surface_map): each box (a bone, the side it faces: `front`, `back` or `up`, and the box from the bone in m: x0, x1, z0, z1; with `pair` its mirror across the body's middle too) a plate of `color` edged 7 mm wide in `trim`, keeping the cloth's light and dark, its corners rounded."""
    at, facing = surface_map('_body', rgb.shape[:2])
    light = rgb.mean(axis=-1)
    shade = np.clip(light / max(float(np.nanmedian(light[~np.isnan(at[..., 0])])), 1e-3), 0.6, 1.3)[..., None]
    middle = bone_at('Pelvis').x
    known = ~np.isnan(at[..., 0])
    x, y, z = (np.nan_to_num(at[..., k], nan=-9.0) for k in range(3))
    relief = np.zeros(rgb.shape[:2], dtype=np.float32)
    for bone, side, x0, x1, z0, z1, *pair in boxes:
        origin = bone_at(bone)
        faces = {'front': facing[..., 1] < -0.35, 'back': facing[..., 1] > 0.35, 'up': facing[..., 2] > 0.35}[side] & known
        for mirror in ((1, -1) if pair else (1,)):
            rx = (x if mirror == 1 else 2 * middle - x) - origin.x
            rz = z - origin.z
            # how far inside the box (m), its corners rounded by 2 cm
            dx = np.minimum(rx - x0, x1 - rx)
            dz = np.minimum(rz - z0, z1 - rz)
            r = 0.02
            inside = np.where((dx < r) & (dz < r), r - np.hypot(r - np.minimum(dx, r), r - np.minimum(dz, r)), np.minimum(dx, dz))
            plate = faces & (inside > 0)
            edge = plate & (inside < 0.007)
            rgb[plate] = (np.array(color, dtype=np.float32) * shade[plate])
            rgb[edge] = (np.array(trim, dtype=np.float32) * shade[edge])
            # the plate stands off the cloth: its edge a bevel 4 mm wide in the relief
            relief = np.maximum(relief, np.where(faces, np.clip(inside / 0.004, 0, 1), 0))
    global PLATED
    PLATED = relief


def smoothed(rgb, boxes, radius):
    """Smooths a map (`rgb`, in place) within `boxes` (u0, v0, u1, v1) by a blur `radius` wide (a share of the map's width): the cloth's seams, pockets and their edges gone, its broad folds kept; only the map's faces are read, never the black between them, so no dark rim creeps in at their edges."""
    h, w = rgb.shape[:2]
    r = max(1, int(round(radius * w)))
    face = (rgb.max(axis=-1) > 0.02).astype(np.float32)
    held = blur(face, r)
    soft = blur_rgb(rgb * face[..., None], r) / np.maximum(held, 1e-3)[..., None]
    where = (np.clip(sum(dress.region((h, w), b) for b in boxes), 0, 1) * face)[..., None]
    rgb[...] = rgb * (1 - where) + soft * where


def levelled(rgb, reach):
    """Lifts the shade an avatar's map has baked in round its neck (`rgb`, in place): within `reach` (m) of the neck, from just under the collarbones up, the cloth's broad light and dark (over 2 % of the map) brought to the cloth's middle light, its fine grain kept; where a collar and lapels lay, their shadow goes with them (see open_neck); and so the stretch of sleeve the suit's neck cloth wears (NECK_MAP), so cloth and chest meet in one tone."""
    h, w = rgb.shape[:2]
    at, _ = surface_map('_body', (h, w))
    neck, spine2 = bone_at('Neck'), bone_at('Spine2')
    known = ~np.isnan(at[..., 0])
    x, y, z = (np.nan_to_num(at[..., k], nan=-9.0) for k in range(3))
    away = np.hypot(x - neck.x, y - neck.y)
    near = np.clip((reach - away) / 0.05, 0, 1) * np.clip((z - spine2.z + 0.06) / 0.05, 0, 1) * known
    # and the stretch of sleeve the suit's neck cloth wears (see neck_seal), so it meets the chest in one tone
    near = np.maximum(near, dress.region((h, w), NECK_MAP))
    light = rgb.mean(axis=-1)
    cloth = (light > 0.02) & ~skin_mask(rgb)
    face = cloth.astype(np.float32)
    r = max(1, int(round(0.02 * w)))
    broad = blur(light * face, r) / np.maximum(blur(face, r), 1e-3)
    gain = np.clip(float(np.median(light[cloth & known])) / np.maximum(broad, 1e-3), 0.7, 1.6)
    rgb *= (1 + (gain - 1) * near * face)[..., None]


def skin_mask(rgb):
    """The skin a body's map paints (the hands, bare arms, a neck in a collar's opening), told by its hue, saturation and light."""
    h, s, light = hsv(rgb)
    return (h > 5) & (h < 40) & (s > 0.15) & (s < 0.65) & (light > 0.22)


def stamp(rgb, box, shift):
    """Paints out a box (u0, v0, u1, v1) of a map (a print, a badge, a radio clipped on) with the cloth beside it, the box's content taken from `shift` (du, dv) away, eased in at its edges."""
    h, w = rgb.shape[:2]
    dy, dx = int(round(shift[1] * h)), int(round(shift[0] * w))
    moved = np.roll(rgb, (-dy, -dx), axis=(0, 1))
    u0, v0, u1, v1 = box
    soft = dress.region((h, w), (u0 + 0.008, v0 + 0.008, u1 - 0.008, v1 - 0.008))[..., None]
    rgb[...] = rgb * (1 - soft) + moved * soft


def raster(tri, h, w, grow=0, slack=1e-3):
    """The pixels of a map of h × w that a triangle (three corners whose first two values are (u, v)) covers, grown by `grow` pixels and by `slack` of its barycentric weights: their rows, columns and two of the weights (the third is what is left), or None where it covers none."""
    t = np.array(tri, dtype=np.float32)
    x, y = t[:, 0] * w - 0.5, t[:, 1] * h - 0.5
    x0, x1 = max(0, int(np.floor(x.min())) - grow), min(w - 1, int(np.ceil(x.max())) + grow)
    y0, y1 = max(0, int(np.floor(y.min())) - grow), min(h - 1, int(np.ceil(y.max())) + grow)
    area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
    if x1 < x0 or y1 < y0 or abs(area) < 1e-9:
        return None
    gy, gx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
    a = ((x[1] - gx) * (y[2] - gy) - (x[2] - gx) * (y[1] - gy)) / area
    b = ((x[2] - gx) * (y[0] - gy) - (x[0] - gx) * (y[2] - gy)) / area
    inside = (a > -slack) & (b > -slack) & (1 - a - b > -slack)
    return gy[inside], gx[inside], a[inside], b[inside]


def triangles_mask(size, triangles):
    """The pixels of a map of `size` (rows, columns) that `triangles` (each three (u, v)) cover, grown by a pixel."""
    h, w = size
    out = np.zeros((h, w), bool)
    for tri in triangles:
        covered = raster(tri, h, w, grow=1, slack=0.1)
        if covered is not None:
            out[covered[0], covered[1]] = True
    return out


# the gold tooth's triangles on the head's map, each three (u, v) (see gold_tooth)
TOOTH = []


def gold_tooth():
    """Finds one of the upper front teeth (the person's left incisor beside the middle): the mouth's faces (see face_marks) above the mouth's middle, most forward, a little left of it; keeps their corners' (u, v) in TOOTH."""
    uv = body.data.uv_layers.active.data
    to_world = body.matrix_world
    _, _, mouth, _ = face_marks()
    middle = bone_at('Head').x
    teeth = []
    for f, u, v in atlas_faces():
        if u > 0.2 and v < 0.16:
            continue
        c = to_world @ f.center
        if c.z > mouth.z - 0.004 and 0.003 < c.x - middle < 0.013:
            teeth.append((c.y, f))
    if not teeth:
        return
    front = min(y for y, _ in teeth)
    for y, f in teeth:
        if y < front + 0.004:
            corners = [tuple(uv[li].uv) for li in f.loop_indices]
            TOOTH.extend((corners[0], corners[i], corners[i + 1]) for i in range(1, len(corners) - 1))


def wrinkles(rgb, share):
    """An old woman's wrinkles drawn onto a head's map, dark creases with the skin rising pale beside them: across the forehead, fanning out from the eyes' corners, the bags under them, from the nose past the mouth, down the cheeks, round the lips and across the neck."""
    rng = np.random.default_rng(71)
    lines = []

    def line(points, width, depth):
        points = np.array(points, dtype=np.float64)
        t = np.linspace(0, len(points) - 1, 24)
        u, v = (np.interp(t, range(len(points)), points[:, k]) for k in (0, 1))
        # a hand's unsteadiness along it, faded in and out at its ends
        wave = np.convolve(rng.normal(0, 1, 32), np.ones(5) / 5, 'same')[4:28]
        lines.append((np.stack([u, v + 0.0016 * wave], axis=1), width, depth * np.clip(np.sin(np.pi * np.linspace(0.04, 0.96, 24)) * 1.6, 0, 1)))

    for k, v in enumerate((0.788, 0.803, 0.819, 0.836)):
        line([(0.425 + 0.006 * k, v - 0.004), (0.46, v + 0.003), (0.5, v - 0.001), (0.54, v + 0.003), (0.575 - 0.006 * k, v - 0.004)], 0.0016, 0.8)
    for side in (-1, 1):
        at = lambda du, v, s=side: (0.5 + s * du, v)
        for k, dv in enumerate((0.022, 0.011, 0.0, -0.011, -0.022)):
            line([at(0.107, 0.713 + dv * 0.3), at(0.125, 0.713 + dv * 0.8), at(0.146 - 0.004 * abs(k - 2), 0.711 + dv * 1.6)], 0.0013, 0.9)
        for dv, depth in ((0.0, 1.0), (-0.009, 0.7), (-0.017, 0.4)):
            line([at(0.035, 0.7 + dv), at(0.055, 0.692 + dv), at(0.078, 0.691 + dv), at(0.1, 0.699 + dv)], 0.0016, depth)
        line([at(0.028, 0.652), at(0.043, 0.632), at(0.055, 0.606), at(0.058, 0.585)], 0.0026, 1.2)
        line([at(0.046, 0.587), at(0.051, 0.572), at(0.05, 0.555)], 0.002, 1.0)
        for k in range(4):
            line([at(0.09 + 0.013 * k, 0.665 - 0.004 * k), at(0.087 + 0.013 * k, 0.63), at(0.072 + 0.014 * k, 0.585 - 0.003 * k)], 0.0014, 0.65 - 0.08 * k)
    for k in range(9):
        u = 0.5 + (k - 4) * 0.0082
        line([(u, 0.606), (0.5 + (u - 0.5) * 1.15, 0.614), (0.5 + (u - 0.5) * 1.25, 0.622)], 0.0009, 0.75)
        line([(u, 0.582), (0.5 + (u - 0.5) * 1.1, 0.574)], 0.0009, 0.5)
    for v in (0.5, 0.482, 0.462, 0.44):
        line([(0.36, v + 0.012), (0.43, v), (0.5, v - 0.004), (0.57, v), (0.64, v + 0.012)], 0.0018, 0.6)
    h, w = rgb.shape[:2]
    crease = np.zeros((h, w), dtype=np.float32)
    ridge = np.zeros((h, w), dtype=np.float32)
    for points, width, depth in lines:
        lo, hi = points.min(axis=0) - 5 * width, points.max(axis=0) + 5 * width
        x0, x1, y0, y1 = int(lo[0] * w), int(hi[0] * w) + 1, int(lo[1] * h), int(hi[1] * h) + 1
        vs, us = (np.mgrid[y0:y1, x0:x1] + 0.5) / np.array([h, w])[:, None, None]
        near, deep = np.full(us.shape, 1e9), np.zeros(us.shape)
        for a, b, d in zip(points[:-1], points[1:], depth):
            along = b - a
            t = np.clip(((us - a[0]) * along[0] + (vs - a[1]) * along[1]) / max(along @ along, 1e-12), 0, 1)
            far = np.hypot(us - a[0] - t * along[0], vs - a[1] - t * along[1])
            deep = np.where(far < near, d, deep)
            near = np.minimum(near, far)
        crease[y0:y1, x0:x1] = np.maximum(crease[y0:y1, x0:x1], deep * np.exp(-(near / width) ** 2))
        ridge[y0:y1, x0:x1] = np.maximum(ridge[y0:y1, x0:x1], deep * np.exp(-((near - 2.4 * width) / (1.3 * width)) ** 2))
    rgb *= 1 - share * crease[..., None] * np.array([0.8, 1.0, 1.05], dtype=np.float32) + (0.18 * share * ridge * (1 - np.minimum(crease, 1)))[..., None]
    np.clip(rgb, 0, 1, out=rgb)


def dye(img, how, head, before):
    """Lays one of the person's colors over a texture (`before`, its colors as the avatar has them): `times` multiplies each channel (the President's sprayed-on orange); `skin` multiplies the skin a body's map paints (his hands); `pale` dyes the pale, unsaturated pixels (Rask's yellowed shirt); `hue` dyes the pixels within a range of hue (wrapping past 360) and over a saturation, each keeping its light and dark, and, given a sixth value, only cloth: the dark cloth (`dark`: a suit, not the shirt under it) or the cloth within a box of the map (Kesh's vest her coverall's grey, Crisp's shirt Colateral Cola's red, the President's tie gold and his suit the regime's navy, Quill's suit navy; a seventh value takes every pixel within the box, the skin's colors too: Spare's tan boots); `plates` lays a suit's hard plates by where the map lies on the body (see plates); `smooth` smooths the cloth within boxes of the map (see smoothed: Spare's suit without its jacket's pockets, placket and seams); `level` lifts the shade baked in round the neck (see levelled: where Spare's collar lay); `cover` paints bare skin within a box as a top worn under the clothes (Pim's, under her open hoodie); `stamp` paints a box out with the cloth beside it (Hedda's SECURITY print and badge, Kesh's radio); `grime`, `soot`, `stains` and `spray` lay dirt, a welder's soot, sweat and grease, and spray-painted tags (see dress.py); `tint` dyes hair a color, strand by strand (Pim's pink, the President's gold), on a head's map (`hair`, its fringe, scalp and the cards at its lower right, never the chest's skin the map lays out beside them; a fourth value moves the forehead's edge up to that v) or on a map of hair cards (`cards`, a box of it left out where given); `tooth` gilds one upper front tooth (see gold_tooth); `grey` greys the hair by a share, each strand against the light around it, towards a color where one is given (salt and pepper), over the whole scalp with `scalp` (fair hair near the skin's color); `age` lays the wrinkles, spots and sag of an old face over the skin by a share; `wrinkles` draws an old woman's wrinkles (see wrinkles); `bald` takes the stubble off a scalp (Rask's), its skin the forehead's; `shave` lays the shaved head over the hair (see shave): the strip's hair, the scalp's skin carried in from the head's own and the stubble the cropped head grows, the dark color's and grey, at most at a density."""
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
            mask = ((h >= lo) & (h <= hi) if lo <= hi else (h >= lo) | (h <= hi)) & (s > how[2])
            color = how[3]
            if len(how) > 4 and how[4]:
                # the pale pixels among them too (a vest's reflective stripes), as far as `fill` px
                mask |= (blur(mask.astype(np.float32), how[4]) > 0.2) & (s < 0.3) & (light > 0.3)
            if len(how) > 5:
                # only cloth: never skin, never the map's black between its parts; and only the
                # dark cloth (a suit, not the shirt under it) or only within a box of the map
                mask &= (light > 0.02) if len(how) > 6 else ~skin_mask(rgb) & (light > 0.02)
                if how[5] == 'dark':
                    mask &= light < 0.3
                else:
                    mask &= dress.region(rgb.shape[:2], how[5]) > 0.5
        if mask.any():
            rgb[mask] = np.array(color, dtype=np.float32) * (light[mask] / light[mask].mean())[:, None]
    elif kind == 'plain':
        # a suit's dark cloth dyed one plain color, its pinstripes (the pale threads in it) taken
        # out with it: the dark cloth and what lies within `reach` px of it, its shading softened so
        # only the folds show, no stripe
        h, s, light = hsv(rgb)
        dark = ~skin_mask(rgb) & (light > 0.02) & (light < 0.3)
        mask = (blur(dark.astype(np.float32), how[2]) > 0.3) & ~skin_mask(rgb) & (light > 0.02) & (light < 0.78)
        if mask.any():
            # the cloth's own shading under the stripes: its darker threads spread over them
            soft = np.minimum(blur(np.where(dark, light, 0.12), how[2] * 3), 0.25)
            rgb[mask] = np.array(how[1], dtype=np.float32) * (soft[mask] / soft[mask].mean())[:, None]
    elif kind == 'cover':
        # bare skin within a box covered by a garment worn under the clothes: a top's dark knit
        skin = skin_mask(rgb) & (dress.region(rgb.shape[:2], how[1]) > 0.5)
        knit = dress.noise(rgb.shape[0], rgb.shape[1], rgb.shape[1] / 3, 5)
        rgb[skin] = np.array(how[2], dtype=np.float32) * (0.85 + 0.3 * knit[skin])[:, None]
    elif kind == 'stamp':
        stamp(rgb, how[1], how[2])
    elif kind == 'patches':
        # patches sewn over worn cloth: each box of the map (u0, v0, u1, v1) a cloth of its color
        # keeping the folds under it, a darker seam of stitches round its edge
        _, _, light = hsv(rgb)
        cloth = ~skin_mask(rgb) & (light > 0.02)
        weave = dress.noise(rgb.shape[0], rgb.shape[1], rgb.shape[1] / 4, 7)
        for (*box, color) in how[1]:
            inner = dress.region(rgb.shape[:2], box)
            u0, v0, u1, v1 = box
            core = dress.region(rgb.shape[:2], (u0 + 0.012, v0 + 0.012, u1 - 0.012, v1 - 0.012))
            seam = (inner > 0.5) & (core < 0.5) & cloth
            patch = (inner > 0.5) & cloth
            shade = np.clip(light / max(1e-3, light[cloth].mean()), 0.4, 1.6) if cloth.any() else light
            rgb[patch] = np.array(color, dtype=np.float32) * (shade[patch] * (0.85 + 0.3 * weave[patch]))[:, None]
            stitches = seam & ((np.indices(light.shape).sum(axis=0) // 3) % 2 == 0)
            rgb[stitches] *= 0.45
    elif kind == 'plates':
        plates(rgb, how[1], how[2], how[3])
    elif kind == 'smooth':
        smoothed(rgb, how[1], how[2])
    elif kind == 'level':
        levelled(rgb, how[1])
    elif kind == 'grime':
        cloth = (~skin_mask(rgb) & (rgb.max(axis=-1) > 0.02)).astype(np.float32)
        dirty = rgb.copy()
        dress.grime(dirty, how[1], how[2], how[3] if len(how) > 3 else None)
        rgb[...] = rgb * (1 - cloth[..., None]) + dirty * cloth[..., None]
    elif kind == 'soot':
        # a welder's soot and a pilot's fatigue: dark smudges over skin and cloth alike
        dirty = rgb.copy()
        dress.grime(dirty, how[1], how[2], tint=(0.05, 0.045, 0.04))
        rgb[...] = np.where((rgb.max(axis=-1) > 0.02)[..., None], dirty, rgb)
    elif kind == 'stains':
        cloth = (~skin_mask(rgb)).astype(np.float32)[..., None]
        stained = rgb.copy()
        dress.stains(stained, how[1], 7)
        rgb[...] = rgb * (1 - cloth) + stained * cloth
    elif kind == 'spray':
        dress.spray(rgb, how[1], 9)
    elif kind == 'skin':
        skin = skin_mask(rgb)
        rgb[skin] *= np.array(how[1], dtype=np.float32)
    elif kind == 'tint':
        # hair dyed a color, each strand keeping its light against the hair's mean: on a head's
        # map the hair it paints, on a map of hair cards all of it (a box of it left out: lashes)
        if how[2] == 'hair':
            mask = painted_hair(before, how[3] if len(how) > 3 else 0.845)
        else:
            # every texel a card shows, by its alpha: a strand painted near black too
            mask = px[..., 3] > 0.02
            if len(how) > 3:
                mask &= dress.region(rgb.shape[:2], how[3]) < 0.5
        # each strand lighter or darker by its light against the light around it, so dark hair
        # and the skin a map paints under the cards take the same even color, never a blotch
        light = rgb.mean(axis=-1)
        strand = light - blur(light, max(2, rgb.shape[1] // 100))
        strand /= max(float(strand[mask].std()), 1e-3)
        share = np.clip(blur(mask.astype(np.float32), max(2, rgb.shape[1] // 250)) * 1.6 - 0.3, 0, 1)[..., None]
        dyed = np.array(how[1], dtype=np.float32) * np.clip(1 + 0.3 * strand, 0.4, 1.6)[..., None]
        rgb[...] = rgb * (1 - share) + dyed * share
    elif kind == 'tooth':
        # one of the upper front teeth gold (see TOOTH), its own shading kept
        mask = triangles_mask(rgb.shape[:2], TOOTH)
        light = rgb.mean(axis=-1)
        rgb[mask] = np.array(how[1], dtype=np.float32) * np.clip(light[mask] / max(float(light[mask].mean()), 1e-3), 0.5, 1.5)[:, None]
    elif kind == 'grey':
        # told on the map as it came: the age's spots are no hair; and the hair at the temples
        # beside the face's middle, where most around a pixel is hair (never a brow's end)
        mask = hair_mask(before) if head else rgb.max(axis=-1) > 0.02
        if head:
            u, v, _ = head_regions(rgb.shape[:2])
            beside = hair_mask(before, temples=True) & (np.abs(u - 0.5) > 0.14) & (v > 0.58)
            mask |= beside & (blur(beside.astype(np.float32), max(2, rgb.shape[1] // 100)) > 0.5)
        if head and len(how) > 3:
            # fair hair a head's map paints over its whole scalp, too near the skin's color to
            # be told from it: the scalp as the heads' shared map lays it out, ears left out
            u, v, atlas = head_regions(rgb.shape[:2])
            mask |= scalp_region(u, v) & (rgb.max(axis=-1) > 0.05)
            # never on the forehead below the hairline, which a fringe's shadow yellows
            mask &= ~((np.abs(u - 0.5) < 0.12) & (v < 0.845))
        light = rgb.mean(axis=-1)
        # the strands as the map draws them, their light against the light around them, so a
        # shadow painted into the hair stays grey and a pale patch of it (a lighter band painted
        # along a hairline) turns the hair's grey, never white
        mean = blur(light, max(2, rgb.shape[1] // 40))
        strand = np.clip((light - mean) / max(float(light[mask].std()), 1e-3), -2.5, 2.5)
        # grey hair: silver strands, lighter and darker as they were
        white = np.clip(0.55 + 0.15 * strand, 0.15, 0.9)[..., None] * np.array([1.0, 0.99, 0.97], dtype=np.float32)
        if len(how) > 2 and how[2]:
            # salt and pepper: the dark color, its lighter strands grey, blended strand by strand
            pepper = np.array(how[2], dtype=np.float32) * np.clip(1 + 0.35 * strand, 0.4, 2)[..., None]
            salt = np.clip(0.6 + 0.4 * strand, 0, 1)[..., None]
            white = pepper * (1 - salt) + white * salt
        # the hair's edge eased into the skin over a few pixels
        share = np.clip(blur(mask.astype(np.float32), 2) * 1.6 - 0.3, 0, 1)[..., None] * how[1]
        rgb[...] = rgb * (1 - share) + white * share
    elif kind == 'goggled':
        # the pale rings the tanner's goggles left round the eyes
        u, v, _ = head_regions(rgb.shape[:2])
        ring = sum(np.exp(-(((u - at) / 0.05) ** 2 + ((v - 0.712) / 0.032) ** 2) ** 2) for at in (0.432, 0.568))[..., None] * how[1]
        rgb[...] = np.clip(rgb * (1 + ring * np.array([0.05, 0.16, 0.5], dtype=np.float32)), 0, 1)
    elif kind == 'oldface':
        # the face the old man's own (OLD_FACE), brows, folds, bags and spots, brought to this
        # skin's tone; from the brow's hairline to under the chin, eased out before the ears
        old = image(texture_of(OLD_FACE, '_head', 'color'), max(img.size), True)
        if tuple(old.size) != tuple(img.size):
            old.scale(*img.size)
        theirs = pixels(old)[..., :3]
        u, v, _ = head_regions(rgb.shape[:2])
        within = np.clip((0.2 - np.abs(u - 0.5)) / 0.035, 0, 1) * np.clip((v - 0.5) / 0.05, 0, 1) * np.clip((0.885 - v) / 0.02, 0, 1)
        # and his ears, which this one's hair covers
        within = np.maximum(within, np.clip((0.335 - np.abs(u - 0.5)) / 0.02, 0, 1) * np.clip((v - 0.5) / 0.05, 0, 1) * np.clip((0.715 - v) / 0.02, 0, 1))
        cheek = (within > 0.95) & ~hair_mask(rgb) & (v < 0.68)
        tone = rgb[cheek].mean(axis=0) / np.maximum(theirs[cheek].mean(axis=0), 1e-3)
        share = (within * how[1])[..., None]
        rgb[...] = rgb * (1 - share) + np.clip(theirs * tone, 0, 1) * share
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
    elif kind == 'wrinkles':
        wrinkles(rgb, how[1])
    elif kind == 'bald':
        # the stubble a head's map paints over its scalp taken out: the forehead's tone, a third
        # of the scalp's own broad blotches, and the grain of the skin at the side of the neck,
        # laid mirrored so no seam shows; eased in behind the hairline and round the ears
        h, w = rgb.shape[:2]
        u, v, atlas = head_regions((h, w))
        r = max(2, w // 90)
        head = ~atlas & (rgb.max(axis=-1) > 0.05)
        bare = blur((scalp_region(u, v) & (v > 0.6)).astype(np.float32), r) * head
        brow = head & (np.abs(u - 0.5) < 0.08) & (v > 0.85) & (v < 0.87)
        tone = np.median(rgb[brow], axis=0)
        broad = blur_rgb(rgb, r * 3)
        broad = 1 + (broad / np.maximum(np.median(broad[bare > 0.9], axis=0), 1e-3) - 1) * 0.33
        rows, cols = np.nonzero((u > 0.2) & (u < 0.34) & (v > 0.41) & (v < 0.49))
        patch = rgb[rows.min():rows.max() + 1, cols.min():cols.max() + 1]
        grain = patch / np.maximum(blur_rgb(patch, max(2, w // 200)), 1e-3)
        grain = np.concatenate([grain, grain[::-1]], axis=0)
        grain = np.concatenate([grain, grain[:, ::-1]], axis=1)
        grain = grain[np.arange(h) % grain.shape[0]][:, np.arange(w) % grain.shape[1]]
        rgb[...] = rgb * (1 - bare[..., None]) + np.clip(tone * broad * grain, 0, 1) * bare[..., None]
    elif kind == 'shave':
        # the shaved head (see shave): the strip's hair, eased in behind the hairline over the
        # brow; everywhere else the head's own skin where its map shows it, else the skin nearest
        # on the head, with the shaven head's pores (SKULL), and over it the stubble as thick as
        # the cropped head (CROP) grows it where this head lies on it (see read_at), its hairline
        # soft at the temples, round the ears and down the nape, hair by hair the dark color or
        # grey by the cropped head's strands, covering at most a share; the half the fringe
        # covered takes the whole half's colors, mirrored, where the fringe left its map wrong
        global SHAVED_SHARE, SHAVED_AT
        u, v, atlas = head_regions(rgb.shape[:2])
        share, fade, patched, SHAVED_AT = shaved(rgb.shape[:2])
        rim = fade.copy()
        # the head's own part of the map and its fringe's, laid on the skull (see shave)
        head = (~atlas | ((u > 0.5) & (v < 0.3))) & ~np.isnan(SHAVED_AT[..., 0])
        r = max(2, rgb.shape[1] // 128)
        # the hair the avatar's map paints, told by its color (its fair strands near the skin's
        # color speckle the mask, so it is blurred and raised)
        grown = hair_mask(before, temples=True) & head
        # the front of the strip's half whose skin the fringe covered is the whole half's front
        # (`whole`: +1 the head's left, towards +x) mirrored, eased over 8 mm across the head's
        # middle and over 3 cm towards the crown, behind which each half keeps its own hair
        across = np.nan_to_num(SHAVED_AT[..., 0] - SHAVED_HEAD.x)
        ahead = np.clip(-np.nan_to_num(SHAVED_AT[..., 1] - SHAVED_HEAD.y) / 0.03, 0, 1)
        take = np.clip(0.5 - person['shave']['whole'] * across / 0.008, 0, 1) * ahead * (head & (share < 1))
        mirror = SHAVED_AT.copy()
        mirror[..., 0] = 2 * SHAVED_HEAD.x - mirror[..., 0]
        corners = np.array(SHAVED, dtype=np.float32)
        # (the head itself without its patch, which takes its colors from it last)
        corners = corners[corners[:, :, 4].max(axis=1) < 0.5]
        mirrored = read_at(mirror, take > 0, np.concatenate([rgb, fade[..., None]], axis=-1), (corners[..., :2], corners[..., 5:]))
        strip = rgb * (1 - take[..., None]) + mirrored[..., :3] * take[..., None]
        # the hairline too, as the fringe's skin on the map reaches back farther on that half
        fade = fade * (1 - take) + mirrored[..., 3] * take
        light = strip.mean(axis=-1)
        strand = light - blur(light, r)
        strand = np.clip(strand / max(float(strand[grown].std()), 1e-3), -1, 1)
        # the strip all hair behind its hairline, which its strands break up
        hairline = np.clip((fade - 0.15) / 0.5 + 0.3 * strand, 0, 1)
        on = ((1 - share) * hairline * head)[..., None]
        # the skin under the hair: the head's own skin carried in from around it, with the
        # shaven head's pores
        shaven, crop = (pixels(head_map(avatar, 'color', img))[..., :3].mean(axis=-1) for avatar in (SKULL, CROP))
        pores = np.clip(shaven / np.maximum(blur(shaven, r), 1e-3), 0.85, 1.15)[..., None]
        # (the hair as the avatar painted it, and as the grey dye left it)
        covered = np.clip(blur(((hair_mask(before, temples=True, nape=True) | hair_mask(rgb, temples=True, nape=True)) & head).astype(np.float32), r) * 2.5 - 0.5, 0, 1)
        covered = np.maximum(covered, blur((scalp_region(u, v) & head).astype(np.float32), r))
        # on the half the fringe covered, as far as on the other half (its map's skin under the
        # fringe is lit otherwise)
        bad = head & (across * person['shave']['whole'] < 0)
        covered = np.maximum(covered, read_at(mirror, bad, covered[..., None], (corners[..., :2], corners[..., 5:]))[..., 0])[..., None]
        known = (blur(covered[..., 0], 2 * r) < 0.02) & head & ~atlas
        # (by where the pixels lie on the head, so the parts of the map meet without a seam: each
        # the mean of the known skin nearest to it, by the square of the distance)
        smooth_rgb = blur_rgb(rgb, r)
        ks, kt = np.nonzero(known)
        ks, kt = ks[::7], kt[::7]
        skin_at = KDTree(len(ks))
        for i, (a, b) in enumerate(zip(ks, kt)):
            skin_at.insert(SHAVED_AT[a, b], i)
        skin_at.balance()
        colors = smooth_rgb[ks, kt]
        scalp = rgb.copy()
        rows, cols = np.nonzero(head & (covered[..., 0] > 0))
        for a, b in zip(rows, cols):
            found = skin_at.find_n(SHAVED_AT[a, b], 12)
            weight = np.array([1 / (d * d + 1e-6) for _, _, d in found])
            scalp[a, b] = (colors[[i for _, i, _ in found]] * weight[:, None]).sum(axis=0) / weight.sum()
        scalp = blur_rgb(scalp, r) * pores
        bare = rgb * (1 - covered) + scalp * covered
        cheek = (u > 0.38) & (u < 0.45) & (v > 0.55) & (v < 0.6)
        theirs = np.median(crop[cheek])
        dark = np.percentile(crop[scalp_region(u, v)], 3)
        grows = np.clip((theirs - blur(crop, r)) / max(theirs - dark, 1e-3), 0, 1)
        lighter = crop - blur(crop, r)
        lighter = np.clip(0.5 + lighter / max(float(lighter[scalp_region(u, v)].std()), 1e-3) * 0.3, 0, 1)
        # the stubble's reach: about the hair the avatar had, eased out over a few centimeters
        # so the cropped head's brows and beard stay off this face
        reach = np.clip(blur(covered[..., 0], 4 * r) * 2, 0, 1)
        density, salt = np.moveaxis(read_at(SHAVED_AT, head & (reach > 0.01), np.stack([grows, lighter], axis=-1), CROPPED), -1, 0)
        # how thick it grows, eased over its hairline (the cropped head's own, and thinning out
        # over 1.5 cm towards the skin of the face, ears and neck); the nape's hairline above the
        # ears' lobes, and none in front of the ears below their tops, where a man's sideburns grow
        at = np.nan_to_num(SHAVED_AT, nan=-9.0) - np.array(SHAVED_HEAD, dtype=np.float32)
        nape = np.clip((at[..., 2] - 0.005) / 0.03, 0, 1)
        burns = 1 - (1 - np.clip((at[..., 1] + 0.04) / 0.02, 0, 1)) * (1 - np.clip((at[..., 2] - 0.06) / 0.02, 0, 1))
        thins = np.clip(blur(rim, r) / 0.6, 0, 1)
        density = np.clip(blur(density, 2 * r) / 0.8, 0, 1) * (0.75 + 0.5 * salt) * how[2] * nape * burns * reach * thins
        density = density[..., None]
        salt = salt[..., None]
        stubble = np.array(how[1], dtype=np.float32) * (1 - salt) + np.array([0.5, 0.49, 0.48], dtype=np.float32) * salt
        shorn = bare * (1 - density) + stubble * density
        rgb[head] = (shorn * (1 - on) + strip * on)[head]
        # the patch where the fringe was (see shave): the other half of the head as laid above, mirrored
        patch = head & (patched > 0.5)
        rgb[patch] = read_at(mirror, patch, rgb.copy(), (corners[..., :2], corners[..., 5:]))[patch]
        # and the front of that half above the brows, whose skin the fringe's shadow lights
        # otherwise, eased in over 2 cm above the brows, and beside the eyes down to the ears' tops
        brow = 0.105 - 0.05 * np.clip((np.abs(across) - 0.04) / 0.02, 0, 1)
        above = np.clip((np.nan_to_num(SHAVED_AT[..., 2], nan=-9.0) - SHAVED_HEAD.z - brow) / 0.02, 0, 1)
        front_half = (np.clip(0.5 - person['shave']['whole'] * across / 0.008, 0, 1) * ahead * above * (head & ~patch))[..., None]
        rgb[...] = rgb * (1 - front_half) + read_at(mirror, front_half[..., 0] > 0, rgb.copy(), (corners[..., :2], corners[..., 5:])) * front_half
        # the head's parts carried a few pixels out over their edges on the map, which the GPU
        # reads into them when it filters
        inside = head.astype(np.float32)
        weight = blur(inside, 3)
        edge = ~head & (weight > 0.01) & ~(atlas & ~((u > 0.5) & (v < 0.3)))
        for c in range(3):
            rgb[..., c][edge] = (blur(rgb[..., c] * inside, 3) / np.maximum(weight, 1e-6))[edge]
        # where the hair's strands leave the relief (see the normal map)
        SHAVED_SHARE = (1 - on[..., 0]) * covered[..., 0]
        # the map's black between its parts filled from their edges a few pixels out, so the
        # bared hairline draws no black seam
        empty = rgb.max(axis=-1) < 0.02
        r = max(2, rgb.shape[1] // 256)
        weight = blur((~empty).astype(np.float32), r)
        near = empty & (weight > 0.05)
        for c in range(3):
            rgb[..., c][near] = (blur(rgb[..., c] * ~empty, r) / np.maximum(weight, 1e-3))[near]
    np.minimum(rgb, 1.0, out=rgb)
    img.pixels.foreach_set(px.reshape(-1))
    img.update()


def shaved(size):
    """How far each pixel of a head's map of `size` (rows, columns) lies on a shaved side, how far behind the hairline over the brow, whether on the patch where the fringe was, and where it lies (see shave): SHAVED's triangles drawn into it (where the map lays two parts of the head over each other, the one of the lesser share: the forehead's skin before the back's stubble); an array of shares (the strip's edge sharpened), one of the hairline's fade, one of the patch and one of places (NaN where no triangle lies)."""
    h, w = size
    share = np.full((h, w), np.inf, dtype=np.float32)
    where = np.full((h, w, 5), np.nan, dtype=np.float32)
    for tri in SHAVED:
        t = np.array(tri, dtype=np.float32)
        covered = raster(tri, h, w)
        if covered is None:
            continue
        gy, gx, a, b = covered
        c = 1 - a - b
        theirs = a * t[0, 2] + b * t[1, 2] + c * t[2, 2]
        less = theirs < share[gy, gx]
        share[gy[less], gx[less]] = theirs[less]
        where[gy[less], gx[less]] = (a[:, None] * t[0, 3:] + b[:, None] * t[1, 3:] + c[:, None] * t[2, 3:])[less]
    share[np.isinf(share)] = 1
    return blur(np.clip((share - 0.15) / 0.35, 0, 1), 1), np.nan_to_num(where[..., 0]), np.nan_to_num(where[..., 1]), where[..., 2:]


def read_at(where, mask, theirs, head):
    """A head's map `theirs` (rows, columns, channels) read at the point of its surface nearest to each place of `where` (a head's map's places, see shaved) within `mask`, the head as its triangles' corners' (u, v) and places (`head`, see CROPPED): what that head shows where this one lies; zero elsewhere."""
    uvs, points = head
    # the head's triangles sampled every few millimeters, each sample with its (u, v)
    n = 6
    weights = np.array([(i / n, j / n) for i in range(n + 1) for j in range(n + 1 - i)], dtype=np.float32)
    w3 = np.stack([1 - weights.sum(axis=1), weights[:, 0], weights[:, 1]], axis=1)
    at = np.einsum('sk,tkd->tsd', w3, points).reshape(-1, 3)
    uv = np.einsum('sk,tkd->tsd', w3, uvs).reshape(-1, 2)
    tree = KDTree(len(at))
    for i, p in enumerate(at):
        tree.insert(p, i)
    tree.balance()
    rows, cols = np.nonzero(mask & ~np.isnan(where[..., 0]))
    q = where[rows, cols]
    tri = np.array([tree.find(p)[1] for p in q]) // len(weights)
    # the point laid into its triangle's plane, its (u, v) by its barycentric weights there
    a, b, c = points[tri, 0], points[tri, 1], points[tri, 2]
    ab, ac, aq = b - a, c - a, q - a
    d00, d01, d11 = (ab * ab).sum(1), (ab * ac).sum(1), (ac * ac).sum(1)
    d20, d21 = (aq * ab).sum(1), (aq * ac).sum(1)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-12)
    s = np.clip((d11 * d20 - d01 * d21) / den, 0, 1)
    t = np.clip((d00 * d21 - d01 * d20) / den, 0, 1 - s)
    uv = uvs[tri, 0] * (1 - s - t)[:, None] + uvs[tri, 1] * s[:, None] + uvs[tri, 2] * t[:, None]
    h, w = theirs.shape[:2]
    # read bilinearly
    x, y = np.clip(uv[:, 0] * w - 0.5, 0, w - 1.001), np.clip(uv[:, 1] * h - 0.5, 0, h - 1.001)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    read = (theirs[y0, x0] * (1 - fx) + theirs[y0, x0 + 1] * fx) * (1 - fy) + (theirs[y0 + 1, x0] * (1 - fx) + theirs[y0 + 1, x0 + 1] * fx) * fy
    out = np.zeros(mask.shape + theirs.shape[2:], dtype=np.float32)
    out[rows, cols] = read
    return out


# the shaved sides' share of each pixel of the head's color map and where it lies (see shaved), for
# its normal map
SHAVED_SHARE = SHAVED_AT = None
# where plates stand off a suit's cloth (see plates), for its relief
PLATED = None
# the head's map's colors before any dye, for what is built over its hair (see coif)
HEAD_BEFORE = None


def texture_of(avatar, end, kind):
    """A texture of another avatar's (the old face), by its material's ending and its kind."""
    folder = avatar_folder(avatar)
    return next(p for p in sorted(glob.glob(os.path.join(folder, '**', '*.tga'), recursive=True)) if f'{end}_{kind}' in os.path.basename(p).lower())


def head_map(avatar, kind, like):
    """Another avatar's head map of a kind (`color`, `normal`) at the size of the image `like`."""
    other = image(texture_of(avatar, '_head', kind), max(like.size), kind == 'color')
    if tuple(other.size) != tuple(like.size):
        other.scale(*like.size)
    return other


if person.get('shave'):
    shave(person['shave'])
if any(how[0] == 'tooth' for how in person.get('dyes', {}).get('_head', [])):
    gold_tooth()


def comb_normals():
    """The hair cards' normals turned outwards from the middle of the head: an avatar's cards are turned every way, and one whose normal looks into the head is lit from inside and shows as a dark band across the hair; hair lit as one mass reads as hair."""
    cards = {i for i, s in enumerate(body.material_slots) if s.material and s.material.name.lower().endswith('_opacity')}
    if not cards:
        return
    mesh = body.data
    to_world = body.matrix_world
    to_local = to_world.to_3x3().inverted()
    left_eye, right_eye, _, _ = face_marks()
    middle = (left_eye + right_eye) / 2 + Vector((0, 0.09, 0.03))
    # each card's front turned outwards too: a renderer turns the normal of a face seen from
    # behind round, and would light it from inside again
    keep = [tuple(n.vector) for n in mesh.corner_normals]
    bm = bmesh.new()
    bm.from_mesh(mesh)
    middle_local = to_world.inverted() @ middle
    inward = [f for f in bm.faces if f.material_index in cards and f.normal.dot(f.calc_center_median() - middle_local) < 0]
    bmesh.ops.reverse_faces(bm, faces=inward, flip_multires=False)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    # the other faces keep their own normals (the reversed ones are set below anyway)
    normals = [tuple(n.vector) for n in mesh.corner_normals]
    if len(normals) == len(keep):
        for f in mesh.polygons:
            if f.material_index not in cards:
                for li in f.loop_indices:
                    normals[li] = keep[li]
    for f in mesh.polygons:
        if f.material_index in cards:
            for li in f.loop_indices:
                out = (to_world @ mesh.vertices[mesh.loops[li].vertex_index].co - middle).normalized()
                normals[li] = tuple((to_local @ out).normalized())
    mesh.normals_split_custom_set(normals)


comb_normals()


def bleed(img):
    """Carries a cut-out map's colors a few pixels out under its transparent texels, so the GPU's filtering at a card's edge mixes in the hair's color and never the black around it."""
    px = pixels(img)
    solid = (px[..., 3] > 0.5).astype(np.float32)
    rgb = px[..., :3]
    for r in (2, 4, 8):
        weight = blur(solid, r)
        empty = (solid < 0.5) & (weight > 0.01)
        for c in range(3):
            rgb[..., c][empty] = (blur(rgb[..., c] * solid, r) / np.maximum(weight, 1e-6))[empty]
        solid = np.maximum(solid, (weight > 0.01).astype(np.float32))
    img.pixels.foreach_set(px.reshape(-1))
    img.update()


for slot in body.material_slots:
    old = slot.material
    stem = old.name.lower()
    end = next((e for e in ROUGHNESS if stem.endswith(e)), '_body')
    plain = bpy.data.materials.new(f'{WHO}{end}')
    plain.use_nodes = True
    nodes, links = plain.node_tree.nodes, plain.node_tree.links
    bsdf = nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = person.get('rough', {}).get(end, ROUGHNESS[end])
    color_path = texture(stem, 'color')
    cut = end == '_opacity'
    if color_path:
        img = image(color_path, TEXTURE // 2 if cut else TEXTURE, True)
        before = pixels(img)[..., :3].copy()
        if end == '_head':
            HEAD_BEFORE = before
        for how in person.get('dyes', {}).get(end, []):
            dye(img, how, end == '_head', before)
        if cut:
            bleed(img)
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
        if end == '_head' and SHAVED_SHARE is not None:
            # the shaved sides in the cropped head's relief (CROP, read where this head lies on it,
            # see read_at) eased most of the way to flat, without the hair's strands
            px = pixels(img)
            rows = np.linspace(0, SHAVED_SHARE.shape[0] - 1, px.shape[0]).astype(int)
            cols = np.linspace(0, SHAVED_SHARE.shape[1] - 1, px.shape[1]).astype(int)
            side = SHAVED_SHARE[np.ix_(rows, cols)][..., None]
            relief = read_at(SHAVED_AT[np.ix_(rows, cols)], side[..., 0] > 0, pixels(head_map(CROP, 'normal', img))[..., :3], CROPPED)
            relief = relief * 0.3 + np.array([0.35, 0.35, 0.7], dtype=np.float32)
            px[..., :3] = px[..., :3] * (1 - side) + relief * side
            # the fringe's part of the map, which the patch takes (see shave), flat: its relief
            # belongs to the fringe's shape
            v_, u_ = (np.mgrid[0:px.shape[0], 0:px.shape[1]] + 0.5) / np.array(px.shape[:2])[:, None, None]
            px[(u_ > 0.5) & (v_ < 0.3), :3] = (0.5, 0.5, 1.0)
            img.pixels.foreach_set(px.reshape(-1))
            img.update()
        if end == '_body' and PLATED is not None:
            # the plates' bevels over the cloth's relief, which a plate's flat face smooths out
            px = pixels(img)
            rows = np.linspace(0, PLATED.shape[0] - 1, px.shape[0]).astype(int)
            cols = np.linspace(0, PLATED.shape[1] - 1, px.shape[1]).astype(int)
            plated = PLATED[np.ix_(rows, cols)]
            bevel = dress.normal_map(plated * 3.0, 1.0)
            flat = (plated > 0.99)[..., None]
            edge = ((plated > 0) & (plated < 0.99))[..., None]
            px[..., :3] = np.where(flat, px[..., :3] * 0.3 + np.array([0.35, 0.35, 0.7], dtype=np.float32), np.where(edge, bevel, px[..., :3]))
            img.pixels.foreach_set(px.reshape(-1))
            img.update()
        for how in person.get('dyes', {}).get(end, []):
            if how[0] == 'smooth':
                # what is smoothed out of the colors is smoothed out of the relief too
                px = pixels(img)
                smoothed(px[..., :3], how[1], how[2])
                img.pixels.foreach_set(px.reshape(-1))
                img.update()
        stamps = [how for how in person.get('dyes', {}).get(end, []) if how[0] == 'stamp']
        if stamps:
            # what is painted out of the colors is painted out of the relief too
            px = pixels(img)
            for how in stamps:
                stamp(px[..., :3], how[1], how[2])
            img.pixels.foreach_set(px.reshape(-1))
            img.update()
        save(img, f'{WHO}{end}_normal', 'JPEG')
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = img
        tex.image.colorspace_settings.name = 'Non-Color'
        bump = nodes.new('ShaderNodeNormalMap')
        links.new(tex.outputs['Color'], bump.inputs['Color'])
        links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    slot.material = plain

def hit(tree, origin, direction):
    """Where a ray from `origin` along `direction` first meets the body (place and normal), or None."""
    at, normal, _, _ = tree.ray_cast(origin, direction.normalized(), 2.0)
    return (at, normal) if at is not None else None


def open_neck(boxes):
    """Takes the jacket's collar and lapels and the shirt in its opening out of the body: the faces of its `_body` material above the chest whose map lies within one of `boxes` (u0, v0, u1, v1; with a fifth value `front`, only those before the neck). Returns the opening's rim, the indices of the vertices round it in order, round the neck."""
    slot = next(i for i, s in enumerate(body.material_slots) if s.material and s.material.name.lower().endswith('_body'))
    neck, spine2 = bone_at('Neck'), bone_at('Spine2')
    to_world = body.matrix_world
    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    gone = []
    for f in bm.faces:
        if f.material_index != slot:
            continue
        c = to_world @ f.calc_center_median()
        u = sum(loop[uv].uv.x for loop in f.loops) / len(f.loops)
        v = sum(loop[uv].uv.y for loop in f.loops) / len(f.loops)
        if c.z > spine2.z and any(b[0] <= u <= b[2] and b[1] <= v <= b[3] and (len(b) < 5 or c.y < neck.y - 0.03) for b in boxes):
            gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.verts.index_update()
    edges = [e for e in bm.edges if e.is_boundary and e.link_faces[0].material_index == slot and (to_world @ e.verts[0].co).z > spine2.z]
    links = {}
    for e in edges:
        for v in e.verts:
            links.setdefault(v.index, []).append(e.other_vert(v).index)
    rim = [edges[0].verts[0].index]
    while True:
        step = next((n for n in links[rim[-1]] if len(rim) < 2 or n != rim[-2]), None)
        if step is None or step == rim[0]:
            break
        rim.append(step)
    bm.to_mesh(body.data)
    bm.free()
    # round the neck one way: from the left side over the front to the right
    at = [to_world @ body.data.vertices[i].co for i in rim]
    turn = sum((at[k].x - neck.x) * (at[k - 1].y - neck.y) - (at[k - 1].x - neck.x) * (at[k].y - neck.y) for k in range(len(at)))
    return rim if turn > 0 else rim[::-1]


# the suit's neck (see neck_seal): the helmet's ring lies on the shoulders, its middle this far over
# the neck's bone and before it (m), how much lower it runs at the throat and higher at the nape, as
# the shoulders do, its inner half width and half depth, wide enough for a head to pass, and the
# steps round it
SEAL_RISE, SEAL_AHEAD, SEAL_TILT, SEAL_STEPS = 0.004, 0.016, 0.026, 64
SEAL_WIDE, SEAL_DEEP = 0.096, 0.1
# the ring's cut, outward from its inner face and up (m): a turned band 24 mm high with the groove
# the helmet's lock runs in, its edges broken
SEAL_CUT = ((0, 0), (0.011, 0), (0.0135, 0.002), (0.0135, 0.009), (0.0105, 0.0105), (0.0105, 0.0145), (0.0135, 0.016), (0.0135, 0.022), (0.0115, 0.024), (0.002, 0.024), (0, 0.022))
# the lock's catches round the ring: where (radians from the front towards the left) and how wide (m); the first is the lever
SEAL_CATCHES = ((0.62, 0.034), (-0.62, 0.016), (2.4, 0.016), (-2.4, 0.016))


def blend(a, b, t):
    """Two skinnings (dicts of bone name to weight) mixed, `t` of the second."""
    out = {k: (1 - t) * a.get(k, 0.0) + t * b.get(k, 0.0) for k in set(a) | set(b)}
    total = sum(out.values())
    return {k: w / total for k, w in out.items() if w > 0}


def neck_seal(tree, near, rim, mat):
    """The suit's neck: its cloth from the opening's rim (see open_neck) up to the helmet's ring; the ring, a turned band of metal lying on the shoulders with room for a head to pass, low at the throat and high at the nape, with the groove, the lever and the catches the helmet locks into; and inside it the soft dark collar that closes round the neck. The cloth is the body's own material, mapped onto a plain stretch of a sleeve; the ring lies still on the chest while the head turns in it, the collar follows the neck. Returns the objects."""
    neck = bone_at('Neck')
    to_world = body.matrix_world
    mesh = body.data
    names = {g.index: g.name for g in body.vertex_groups}
    cloth = next(s.material for s in body.material_slots if s.material and s.material.name.lower().endswith('_body'))

    def weights_of(i):
        w = {names[g.group]: g.weight for g in mesh.vertices[i].groups if g.weight > 0.01}
        total = sum(w.values())
        return {k: x / total for k, x in w.items()}

    # the cloth's lowest row is the rim itself, welded to it once joined (see weld_rim)
    bottoms = [to_world @ mesh.vertices[i].co for i in rim]
    below = [weights_of(i) for i in rim]
    centre = Vector((neck.x, neck.y - SEAL_AHEAD, neck.z + SEAL_RISE))
    outs_at = [Vector((math.sin(2 * math.pi * k / SEAL_STEPS), -math.cos(2 * math.pi * k / SEAL_STEPS), 0)) for k in range(SEAL_STEPS)]
    # the ring's inner lower edge, at even steps of its angle (from the front, towards the left)
    line = [centre + Vector((SEAL_WIDE * o.x, SEAL_DEEP * o.y, SEAL_TILT * o.y)) for o in outs_at]
    up = Vector((0, -SEAL_TILT, SEAL_DEEP)).normalized()
    chest = {'Bip01 Spine2': 1.0}
    circle = [p + o * 0.006 + up * 0.003 for p, o in zip(line, outs_at)]
    # each of the rim's columns ends on the ring's line at its own angle
    outs = [Vector((p.x - centre.x, p.y - centre.y, 0)).normalized() for p in bottoms]
    tops = []
    for o in outs:
        at = (math.atan2(o.x, -o.y) / (2 * math.pi) % 1.0) * SEAL_STEPS
        k = int(at) % SEAL_STEPS
        tops.append(circle[k].lerp(circle[(k + 1) % SEAL_STEPS], at - int(at)))
    n = len(tops)
    above = [chest] * n
    # the cloth: from the rim up off the chest, then rounding in to the ring (a quadratic curve)
    rows = 6
    verts, faces, uvs, weights = [], [], [], []
    for r in range(rows + 1):
        t = r / rows
        for i in range(n):
            low, high = bottoms[i], tops[i]
            mid = Vector((0.7 * low.x + 0.3 * high.x, 0.7 * low.y + 0.3 * high.y, 0.4 * low.z + 0.6 * high.z))
            verts.append(low * (1 - t) ** 2 + mid * 2 * t * (1 - t) + high * t * t)
            weights.append(blend(below[i], above[i], t * t * (3 - 2 * t)))
    for r in range(rows):
        for i in range(n):
            j = (i + 1) % n
            faces.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
            for rr, ii in ((r, i), (r, j), (r + 1, j), (r + 1, i)):
                o = outs[ii]
                u0, v0, u1, v1 = NECK_MAP
                uvs.append((u0 + (u1 - u0) * abs(math.atan2(o.x, -o.y)) / math.pi, v0 + (v1 - v0) * rr / rows))
    made = [dress.mesh_object('neck-cloth', verts, faces, uvs, cloth, weights, away=centre - Vector((0, 0, 0.05)))]
    # the ring, its cut turned round the line
    m = len(SEAL_CUT)
    v = [p + o * a + up * h for p, o in zip(line, outs_at) for a, h in SEAL_CUT]
    f, uv = [], []
    for k in range(SEAL_STEPS):
        for i in range(m):
            f.append((k * m + i, (k + 1) % SEAL_STEPS * m + i, (k + 1) % SEAL_STEPS * m + (i + 1) % m, k * m + (i + 1) % m))
            for kk, ii in ((k, i), (k + 1, i), (k + 1, i + 1), (k, i + 1)):
                uv.append((kk / SEAL_STEPS * 3, ii / m))
    metal = dress.material(f'{WHO}_ring', *dress.composite(64, 512, 71, (0.5, 0.5, 0.49)), strength=2, roughness=0.34, metallic=0.6, save=save)
    made.append(dress.mesh_object('neck-ring', v, f, uv, metal, [chest] * len(v)))
    # the lock: a lever and three catches standing on the band
    for number, (angle, wide) in enumerate(SEAL_CATCHES):
        o = Vector((math.sin(angle), -math.cos(angle), 0))
        along = Vector((math.cos(angle), math.sin(angle), 0))
        at = centre + Vector((SEAL_WIDE * o.x, SEAL_DEEP * o.y, SEAL_TILT * o.y)) + o * 0.012 + up * 0.0125
        corners = [at + along * (x * wide / 2) + o * (y * 0.0065) + up * (z * (0.0085 if y > 0 else 0.0105)) for x in (-1, 1) for y in (0, 1) for z in (-1, 1)]
        sides = ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))
        made.append(dress.mesh_object(f'neck-catch{number}', corners, sides, [(0.1, 0.1), (0.2, 0.1), (0.2, 0.3), (0.1, 0.3)] * 6, mat if number == 0 else metal, [chest] * 8))
    # the soft collar: from the ring's inner face in to the neck and a finger's breadth up it
    skin = []
    for p, o in zip(line, outs_at):
        start = Vector((centre.x, centre.y, p.z + 0.03))
        found = hit(tree, start + o * 0.3, -o)
        reach = (found[0] - start).dot(o) if found else None
        skin.append(reach if reach is not None and reach < 0.092 else None)
    usual = sorted(r for r in skin if r is not None)[len([r for r in skin if r is not None]) // 2]
    skin = [usual if r is None else r for r in skin]
    for _ in range(3):
        skin = [(skin[k - 1] + 2 * skin[k] + skin[(k + 1) % SEAL_STEPS]) / 4 for k in range(SEAL_STEPS)]
    verts, weights, rows = [], [], ((0.0, 0.014, None), (0.35, 0.0165, None), (0.7, 0.017, None), (0.93, 0.021, None), (1.0, 0.029, 0.0035), (1.0, 0.037, 0.003), (1.0, 0.0385, 0.0005))
    for share, high, off in rows:
        for p, o, r in zip(line, outs_at, skin):
            ring_at = (p - centre).xy.length
            out = ring_at * (1 - share) + (r + (0.0035 if off is None else off)) * share + (0.002 if share == 0 else 0)
            verts.append(Vector((centre.x + o.x * out, centre.y + o.y * out, p.z + high)))
            weights.append(blend(chest, {'Bip01 Neck': 1.0}, share * 0.9))
    f, uv = [], []
    for r in range(len(rows) - 1):
        for k in range(SEAL_STEPS):
            f.append((r * SEAL_STEPS + k, r * SEAL_STEPS + (k + 1) % SEAL_STEPS, (r + 1) * SEAL_STEPS + (k + 1) % SEAL_STEPS, (r + 1) * SEAL_STEPS + k))
            for rr, kk in ((r, k), (r, k + 1), (r + 1, k + 1), (r + 1, k)):
                uv.append((kk / SEAL_STEPS, rr / (len(rows) - 1)))
    soft = dress.material(f'{WHO}_collar', *dress.fabric(64, 512, 72, (0.075, 0.08, 0.08), ribs=90), strength=2, roughness=0.9, save=save)
    made.append(dress.mesh_object('neck-collar', verts, f, uv, soft, weights, away=centre - Vector((0, 0, 0.1))))
    return made


def weld_rim(rim, first):
    """Welds the suit's neck cloth (see neck_seal), joined into the body as vertices from index `first` on, to the opening's rim it starts from, and evens out the normals along the seam, so the cloth runs on from the jacket without a crease of light."""
    mesh = body.data
    at = KDTree(len(rim))
    for k, i in enumerate(rim):
        at.insert(mesh.vertices[i].co, k)
    at.balance()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    targets = {}
    for v in bm.verts[first:]:
        _, k, d = at.find(v.co)
        if d is not None and d < 1e-4:
            targets[v] = bm.verts[rim[k]]
    bmesh.ops.weld_verts(bm, targetmap=targets)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    normals = [n.vector.copy() for n in mesh.corner_normals]
    around = {}
    for li, loop in enumerate(mesh.loops):
        around.setdefault(loop.vertex_index, []).append(li)
    for i in rim:
        mean = sum((normals[li] for li in around[i]), Vector()).normalized()
        for li in around[i]:
            normals[li] = mean
    # the front of the trunk lit as one smooth suit: each vertex's normal the mean of the
    # vertices' within FRONT_EVEN, so the jacket's placket and pockets cast no lines of shade
    to_world = body.matrix_world
    scale = to_world.to_scale().x
    pelvis, spine1, spine2 = bone_at('Pelvis'), bone_at('Spine1'), bone_at('Spine2')
    slot = next(i for i, s in enumerate(body.material_slots) if s.material and s.material.name.lower().endswith('_body'))
    cloth = {i for f in mesh.polygons if f.material_index == slot for i in f.vertices}
    trunk = [i for i in cloth if (lambda p: p.y < spine1.y - 0.03 and pelvis.z + 0.06 < p.z < spine2.z + 0.2 and abs(p.x - pelvis.x) < 0.2)(to_world @ mesh.vertices[i].co)]
    near = KDTree(len(trunk))
    for i in trunk:
        near.insert(mesh.vertices[i].co, i)
    near.balance()
    vertex = [v.normal.copy() for v in mesh.vertices]
    for i in trunk:
        mean = sum((vertex[j] for _, j, _ in near.find_range(mesh.vertices[i].co, FRONT_EVEN / scale)), Vector()).normalized()
        for li in around[i]:
            normals[li] = mean
    mesh.normals_split_custom_set([tuple(n) for n in normals])


# how far (m) the suit's front is smoothed in its light (see weld_rim)
FRONT_EVEN = 0.04


def dressed(spec):
    """What the person wears or carries built in code (CAST's `dress`), joined into the body so one skinned mesh carries it: `boots`, the magnetic boots in place of the shoes (see unshod, boots); `seals`, a pressure suit's seals in its first value's color: the jacket's collar, lapels and the shirt in its opening taken out where its second value's boxes of the map lie (see open_neck), the suit's cloth closing over the chest and rising into the helmet's ring snug round the base of the neck (see neck_seal), the gloves' rings at the cuffs and the air and gel ports on the chest; `cigar`, a cigar in the mouth's left corner (the bust's alone: in person it smoulders in the office's ashtray); `goggles`, welding goggles pushed up onto the forehead, their cups tipped up against it, their thin strap lying on the head; `coif`, hair of that color lacquered into one combed-back piece (see coif); `bun`, hair of that color wound into a bun at the back of the head (see bun); `pin`, a round pin on the left lapel (`ministry`: gold, the regime's sun and stars in its navy enamel; `cola`: Colateral Cola's red with its white wave); `apron`, a leather apron draped over the front from the chest to above the knees, hanging straight across the legs, with a strap round the neck and ties round the waist. Returns the names of the materials only the bust shows."""
    # the shoes out first: what follows counts the body's vertices as they then are
    feet = unshod() if spec.get('boots') else None
    opening = open_neck(spec['seals'][1]) if spec.get('seals') else None
    tree, near, verts = dress.body_tree(body)
    left_eye, right_eye, mouth, _ = face_marks()
    head = bone_at('Head')
    eye_z = (left_eye.z + right_eye.z) / 2
    face_x = (left_eye.x + right_eye.x) / 2
    crown = max((p for p, g in zip(verts, body.data.vertices) if any(body.vertex_groups[x.group].name == 'Bip01 Head' and x.weight > 0.5 for x in g.groups)), key=lambda p: p.z)
    made, bust_only = [], []
    head_only = lambda points: [{'Bip01 Head': 1.0}] * len(points)
    if spec.get('cigar'):
        # in the left corner of the mouth, pointing forward, out and down, 14 cm long
        corner = Vector((face_x + 0.022, mouth.y - 0.06, mouth.z + 0.004))
        found = hit(tree, corner, Vector((0, 1, 0)))
        start = (found[0] if found else Vector((corner.x, mouth.y - 0.01, corner.z))) + Vector((0, 0.012, 0))
        axis = Vector((0.35, -0.9, -0.22)).normalized()
        color, height = dress.tobacco(128, 512, 62)
        mat = dress.material(f'{WHO}_cigar', color, height, strength=3, roughness=0.7, save=save)
        v, f, uv = dress.tube(start, axis, 0.14, 0.0095, sides=14, rings=12, taper=0.08)
        made.append(dress.mesh_object('cigar', v, f, uv, mat, head_only(v)))
        bust_only.append(mat.name)
    if spec.get('goggles'):
        # pushed up off the eyes: the strap a thin elastic band lying on the head, round the
        # forehead at the hairline and down behind over the widest of the skull, pressing the
        # hair to it (the cards poke out over it); smoothed so it runs in one even curve
        strap = []
        for i in range(48):
            a = 2 * math.pi * i / 48
            z = eye_z + 0.068 - 0.07 * (1 - math.cos(a)) / 2
            centre = Vector((face_x, head.y + 0.005, z))
            ray = Vector((math.sin(a), -math.cos(a), 0))
            found = hit(tree, centre + ray * 0.25, -ray)
            if found:
                strap.append([found[0], found[1].normalized(), a])
        for _ in range(3):
            strap = [[(strap[i - 1][0] + 2 * strap[i][0] + strap[(i + 1) % len(strap)][0]) / 4, ((strap[i - 1][1] + 2 * strap[i][1] + strap[(i + 1) % len(strap)][1]) / 4).normalized(), strap[i][2]] for i in range(len(strap))]
        ring = [p + n * 0.0025 for p, n, _ in strap]
        ring.append(ring[0])
        normals = [n for _, n, _ in strap] + [strap[0][1]]
        color, height = dress.fabric(64, 512, 63, (0.12, 0.13, 0.1), ribs=60)
        mat = dress.material(f'{WHO}_strap', color, height, roughness=0.85, save=save)
        v, f, uv = dress.solid_ribbon(ring, normals, 0.013, 0.0015)
        made.append(dress.mesh_object('goggle-strap', v, f, uv, mat, head_only(v)))
        color, height = dress.goggles_map(256, 512, 64)
        rubber = dress.material(f'{WHO}_goggles', color, height, strength=2, roughness=0.55, metallic=0.3, save=save)
        glass = dress.material(f'{WHO}_lens', color, height, strength=1, roughness=0.08, save=save)
        # the two cups on the strap either side of the forehead's middle, tipped up against the
        # head so their glass looks up at the ceiling, joined by a bridge of steel
        centres = []
        for side in (1, -1):
            p, n, _ = min(strap, key=lambda s_: abs(((s_[2] - side * 0.34) + math.pi) % (2 * math.pi) - math.pi))
            normal = (n + Vector((0, 0, 1.6))).normalized()
            base = p + n * 0.004
            v, f, uv = dress.tube(base, normal, 0.016, 0.02, sides=18, rings=2, cap=False, taper=-0.1)
            made.append(dress.mesh_object(f'goggle-cup{side}', v, f, [(u * 0.5, w) for u, w in uv], rubber, head_only(v)))
            v, f, uv = dress.disc(base + normal * 0.015, normal, 0.0215, 0.001)
            made.append(dress.mesh_object(f'goggle-glass{side}', v, f, [(0.5 + 0.5 * u, w) for u, w in uv], glass, head_only(v)))
            centres.append(base + normal * 0.008)
        if len(centres) == 2:
            v, f, uv = dress.tube(centres[0], centres[1] - centres[0], (centres[1] - centres[0]).length, 0.003, sides=8, rings=2)
            made.append(dress.mesh_object('goggle-bridge', v, f, [(0.34 + 0.15 * u, w) for u, w in uv], rubber, head_only(v)))
    if spec.get('seals'):
        # a pressure suit's seals: the helmet's ring snug round the base of the neck, the gloves'
        # rings at the cuffs, 2.5 cm, in the suit's hard composite, its paint worn; the suit's
        # cloth closes over the chest and rises into the neck ring (see neck_seal)
        color, height = dress.composite(64, 512, 67, spec['seals'][0])
        mat = dress.material(f'{WHO}_seal', color, height, strength=2, roughness=0.45, save=save)

        def ring(centre, axis, radius_at, name, band, weights):
            axis = axis.normalized()
            a = axis.orthogonal().normalized()
            b = axis.cross(a)
            points, normals = [], []
            for i in range(32):
                ang = 2 * math.pi * i / 32
                out = a * math.cos(ang) + b * math.sin(ang)
                found = hit(tree, centre + out * 0.3, -out)
                reach = (found[0] - centre).dot(out) if found else radius_at
                points.append(centre + out * (max(reach, radius_at) + 0.002))
                normals.append(out)
            # smoothed round, so it stands as one even ring
            for _ in range(3):
                points = [(points[i - 1] + 2 * points[i] + points[(i + 1) % len(points)]) / 4 for i in range(len(points))]
            points.append(points[0])
            normals.append(normals[0])
            v, f, uv = dress.solid_ribbon(points, normals, band, 0.01)
            made.append(dress.mesh_object(name, v, f, uv, mat, weights(v)))

        made.extend(neck_seal(tree, near, opening, mat))
        # the air and the gel's ports on the chest plate's left, where the seat's lines plug in
        spine2 = bone_at('Spine2')
        for k, dz in enumerate((-0.02, -0.06)):
            found = hit(tree, Vector((spine2.x + 0.075, spine2.y - 0.4, spine2.z + dz)), Vector((0, 1, 0)))
            if found:
                v, f, uv = dress.tube(found[0] - found[1] * 0.004, found[1], 0.02, 0.014 - 0.003 * k, sides=16, rings=2)
                made.append(dress.mesh_object(f'port{k}', v, f, uv, mat, dress.weights_near(near, body, v, ['Bip01 Spine2', 'Bip01 Spine1'])))
        for side in ('L', 'R'):
            hand, fore = bone_at(f'{side} Hand'), bone_at(f'{side} Forearm')
            along = (hand - fore).normalized()
            ring(hand - along * 0.045, along, 0.035, f'cuff-{side}', 0.025, lambda v, s=side: dress.weights_near(near, body, v, [f'Bip01 {s} Forearm']))
    if spec.get('coif'):
        made.append(coif(tree, spec['coif'], face_x, eye_z, head_only))
    if spec.get('bun'):
        made.append(bun(tree, spec['bun'], head, crown, face_x, head_only))
    if spec.get('pin'):
        # on the left lapel, a hand's breadth below the collarbone
        spine2 = bone_at('Spine2')
        found = hit(tree, Vector((spine2.x + 0.085, spine2.y - 0.4, bone_at('Neck').z - 0.085)), Vector((0, 1, 0)))
        if found:
            if spec['pin'] == 'ministry':
                color, height = dress.emblem(256, 256, 65, (0.8, 0.6, 0.22), (0.06, 0.08, 0.22))
            else:
                color, height = dress.wave_pin(256, 256, 66)
            mat = dress.material(f'{WHO}_pin', color, height, strength=3, roughness=0.35, metallic=0.0, save=save)
            v, f, uv = dress.disc(found[0] + found[1] * 0.001, found[1], 0.014, 0.003)
            made.append(dress.mesh_object('pin', v, f, uv, mat, dress.weights_near(near, body, v, ['Bip01 Spine2', 'Bip01 Spine1'])))
    if spec.get('opencoat'):
        made.extend(opencoat(tree, near, spec['opencoat']))
    if spec.get('apron'):
        made.extend(apron(tree, near))
    if spec.get('gloves'):
        gloves(spec['gloves'])
    if spec.get('helmet'):
        made.extend(helmet(spec['helmet'], verts))
    if feet:
        made.extend(boots(tree, feet, *spec['boots']))
    for obj in made:
        obj.data.update()
    first = len(body.data.vertices)
    dress.join(body, made)
    if opening:
        weld_rim(opening, first)
    return bust_only


def bun(tree, color, head, crown, face_x, head_only):
    """An old woman's hair wound into a small bun at the back of the head: one thick strand in a coil of two and a half turns, lying on the skull and rising to its middle."""
    axis = Vector((0, 0.97, 0.22)).normalized()
    # on the skull either side of where a ponytail may have left a hole
    middle = Vector((face_x, head.y, 0.45 * head.z + 0.55 * crown.z))
    beside = [hit(tree, middle + Vector((dx, 0, 0)) + axis * 0.3, -axis) for dx in (-0.032, 0.032)]
    base = middle + axis * (sum((p[0] - middle).dot(axis) for p in beside if p) / max(1, sum(1 for p in beside if p)) - 0.002)
    a = Vector((1, 0, 0))
    b = axis.cross(a)
    turns, rings, sides = 2.5, 60, 10
    path = []
    for i in range(rings + 1):
        t = i / rings
        out = 0.026 * (1 - t) + 0.002
        angle = 2 * math.pi * turns * t
        path.append((base + (a * math.cos(angle) + b * math.sin(angle)) * out + axis * (0.006 + 0.02 * t), 0.0125 * (1 - 0.25 * t)))
    verts = []
    for i, (p, r) in enumerate(path):
        along = (path[min(i + 1, rings)][0] - path[max(i - 1, 0)][0]).normalized()
        side = axis.cross(along).normalized()
        up = along.cross(side)
        verts += [p + (side * math.cos(2 * math.pi * k / sides) + up * math.sin(2 * math.pi * k / sides)) * r for k in range(sides)]
    faces, uvs = [], []
    for i in range(rings):
        for k in range(sides):
            n = (k + 1) % sides
            faces.append((i * sides + k, i * sides + n, (i + 1) * sides + n, (i + 1) * sides + k))
            # to and fro along the strands' middle, never over their ragged ends
            u0, u1 = (0.25 + 0.5 * abs((j / 12) % 2 - 1) for j in (i, i + 1))
            uvs += [(u0, k / sides), (u0, (k + 1) / sides), (u1, (k + 1) / sides), (u1, k / sides)]
    faces.append(tuple(range(rings * sides, (rings + 1) * sides)))
    uvs += [(0.5, 0.5)] * sides
    mat = dress.material(f'{WHO}_bun', dress.strands(256, 256, 83, color, spread=0.12, contrast=0.2, edges=False), roughness=0.6, save=save)
    return dress.mesh_object('bun', verts, faces, uvs, mat, head_only(verts))


def coif(tree, color, face_x, eye_z, head_only):
    """The President's hair, dyed gold and lacquered into one sculpted piece combed across the brow and back: a shell over the hair his head's map paints (see painted_hair), as far as it paints it, lying along the head (pulled in to his skull by `shave`) 2 mm over it at the sides and the nape, 6 mm on top and lifted by up to 14 mm more in a swept wave over the brow, thinning to nothing at its hairline, smoothed so no lump of the head under it shows, then parted into locks with shallow furrows between them; its strands running from the brow over the top and down the back of the head to the nape, ending raggedly there, smooth and glossy; skinned to the head."""
    slot = next(i for i, m in enumerate(body.data.materials) if m.name.endswith('_head'))
    mesh = body.data
    uv = mesh.uv_layers.active.data
    hair = painted_hair(HEAD_BEFORE)
    h, w = hair.shape
    covered = lambda q: bool(hair[min(h - 1, int(q[1] * h)), min(w - 1, int(q[0] * w))])
    # the head's faces where its map paints hair at a corner (above the atlas: no cards, no eyes),
    # so the shell reaches over the painted hairline
    # over the forehead the hairline is drawn even, whatever the map's fringe painted: an arc
    # 4 cm over the eyes in the middle (over the fringe the map paints), falling away round the temples
    centre = Vector((face_x, bone_at('Head').y + 0.01, eye_z + 0.03))

    def hair_at(f):
        p = body.matrix_world @ f.center
        phi = math.atan2(p.x - centre.x, centre.y - p.y)
        if abs(phi) < math.radians(55):
            return p.z > eye_z + 0.054 - 0.018 * (1 - math.cos(phi)) / (1 - math.cos(math.radians(55)))
        if abs(phi) < math.radians(112):
            # round the temples and over the ears, no sideburns: falling to the ears' tops
            return p.z > eye_z + 0.024 - 0.026 * min(1.0, (abs(phi) - math.radians(55)) / math.radians(30))
        return any(covered(uv[li].uv) for li in f.loop_indices)
    faces = [f for f in mesh.polygons if f.material_index == slot and all(uv[li].uv.y > 0.3 for li in f.loop_indices) and hair_at(f)]
    # (only the piece joined to the crown: stray specks the mask finds on the face stay bare)
    links = {}
    for f in faces:
        for vi in f.vertices:
            links.setdefault(vi, []).append(f.index)
    top = max(links, key=lambda vi: (body.matrix_world @ mesh.vertices[vi].co).z)
    keep, stack = set(), [top]
    by_index = {f.index: f for f in faces}
    seen = {top}
    while stack:
        vi = stack.pop()
        for fi in links[vi]:
            keep.add(fi)
            for wi in by_index[fi].vertices:
                if wi not in seen:
                    seen.add(wi)
                    stack.append(wi)
    faces = [by_index[fi] for fi in sorted(keep)]
    index = {}
    for f in faces:
        for vi in f.vertices:
            index.setdefault(vi, len(index))
    base = [None] * len(index)
    normal = [None] * len(index)
    for vi, i in index.items():
        base[i] = body.matrix_world @ mesh.vertices[vi].co
        normal[i] = (body.matrix_world.to_3x3() @ mesh.vertices[vi].normal).normalized()
    near = [set() for _ in index]
    count = {}
    for f in faces:
        ids = [index[vi] for vi in f.vertices]
        for a_, b_ in zip(ids, ids[1:] + ids[:1]):
            near[a_].add(b_)
            near[b_].add(a_)
            key = (min(a_, b_), max(a_, b_))
            count[key] = count.get(key, 0) + 1
    rim = {i for key, n in count.items() if n == 1 for i in key}
    # how far each point lies from the hairline, over the head's surface (edges counted)
    gap = [math.inf if i not in rim else 0.0 for i in range(len(index))]
    for _ in range(60):
        for i in range(len(index)):
            for j in near[i]:
                gap[i] = min(gap[i], gap[j] + (base[i] - base[j]).length)
    thick = []
    for i, p in enumerate(base):
        d = p - centre
        up = max(0.0, d.z / max(d.length, 1e-6))
        front = max(0.0, -d.y / max(d.length, 1e-6))
        side = abs(d.x) / max(d.length, 1e-6)
        # 5 mm at the back, 12 mm on top, 10 mm more in the wings combed back over the ears, and
        # the quiff blown up off the brow, 32 mm, fuller on the side it is swept to
        quiff = min(1.0, max(0.0, (front - 0.05) / 0.6)) * min(1.0, max(0.0, up / 0.35))
        t = 0.005 + 0.007 * up ** 2 + 0.017 * side ** 2 * (1 - up) + 0.036 * quiff * (1 + 0.3 * d.x / max(d.length, 1e-6))
        # rising from the hairline within 2.5 cm, the quiff steeply within 1 cm
        thick.append(0.0004 + t * min(1.0, gap[i] / (0.025 - 0.015 * front)) ** 0.6)
        # the quiff stands forward over the brow
        normal[i] = (normal[i] + Vector((0, -1.0, 0.25)) * quiff).normalized()
    # the hairline smoothed along itself (the faces' steps taken out), kept on the head
    for step in range(40):
        weight = 0.5 if step % 2 == 0 else -0.53
        moved = {}
        for i in rim:
            along = [j for j in near[i] if j in rim]
            if len(along) == 2:
                moved[i] = base[i] + ((base[along[0]] + base[along[1]]) / 2 - base[i]) * weight
        for i, p in moved.items():
            found = tree.find_nearest(p)
            base[i] = found[0] if found[0] is not None else p
    # each point out along the head's normal, then the shell smoothed (Taubin's two steps, so it
    # does not shrink), the hairline held, and never closer to the head than its thickness
    grid = [p + n * t for p, n, t in zip(base, normal, thick)]
    for step in range(20):
        weight = 0.5 if step % 2 == 0 else -0.53
        grid = [p if i in rim or not near[i] else p + (sum((grid[j] for j in near[i]), Vector()) / len(near[i]) - p) * weight for i, p in enumerate(grid)]
    for i, p in enumerate(grid):
        out = (p - base[i]).dot(normal[i])
        if out < thick[i] * 0.8 + 0.0003:
            grid[i] = p + normal[i] * (thick[i] * 0.8 + 0.0003 - out)
    polys = [tuple(index[vi] for vi in f.vertices) for f in faces]

    def mapped(p):
        # along a strand: its angle about the head's side axis, from the brow (-90 degrees) over
        # the top to the nape (130), about an axis through the ears' lobes so the strands over the
        # ears run back level; across: how far to the side, as an angle from the middle, the
        # picture repeated every 4 cm
        d = p - centre + Vector((0, 0, 0.08))
        along = math.degrees(math.atan2(d.y, d.z))
        back = min(1.0, max(0.0, (along + 90) / 220))
        # combed across as it goes back: off the brow the strands run over to one side, and turn back towards the nape
        return (0.08 + 0.9 * back, math.asin(max(-1.0, min(1.0, d.x / max(d.length, 1e-6)))) * 0.1 / 0.04 + 5 * (1 - math.exp(-6 * back)))
    # each face cut in four, the shell's new points smoothed between the old, so the strands'
    # picture bends smoothly over it; each point's (u, v) where it lies over the head
    shell = bmesh.new()
    points = [shell.verts.new(p) for p in grid]
    for f in polys:
        shell.faces.new([points[i] for i in f])
    bmesh.ops.subdivide_edges(shell, edges=shell.edges[:], cuts=1, smooth=1.0, use_grid_fill=True)
    shell.verts.index_update()
    grid = [v.co.copy() for v in shell.verts]
    polys = [tuple(v.index for v in f.verts) for f in shell.faces]
    shell.free()
    # locks: the hair lies in strands 1 to 2 cm wide along the comb's way, up to 2 mm proud of the
    # furrows between them, flat at the hairline
    line = [base[i] for i in rim]
    for i, p in enumerate(grid):
        back, across = mapped(p)
        lock = 0.6 * math.sin(across * 2 * math.pi * 2.3 + 2 * math.sin(back * 7)) + 0.4 * math.sin(across * 2 * math.pi * 3.7 + 1.3)
        free = min(1.0, min((p - q).length for q in line) / 0.02)
        grid[i] = p + (p - centre).normalized() * (0.001 * (1 + lock) * free)
    uvs = [mapped(grid[i]) for f in polys for i in f]
    mat = dress.material(f'{WHO}_coif', dress.strands(256, 256, 81, color, spread=0.15, grease=0.1, contrast=0.35, edges=False), roughness=0.5, cut=True, save=save)
    return dress.mesh_object('coif', grid, polys, uvs, mat, head_only(grid), away=centre)


# the magnetic boots: laced work boots built in code (see boot.py), each fitted to a foot of the
# avatar: as long as the shoe it replaces and BOOT_ROOM more at heel and toe, as wide, its
# straight shaft up to BOOT_SHAFT over the floor (mid-shin) round the leg in it, SHAFT_ROOM off it (m)
SHOE_TOP = 0.11
BOOT_ROOM, BOOT_SHAFT, SHAFT_ROOM = 0.006, 0.25, 0.005
# the least and the widest leg a shaft is laced round (its radius at the shaft's top, m; a wider
# trouser is tucked in, see tuck), how far from the shin the leg is looked for (the other leg lies
# beyond) and how far over the shaft a tucked trouser falls back to its own width
SHAFT_LEG, LEG_REACH, TUCK = (0.04, 0.056), 0.105, 0.09


def unshod():
    """Takes the avatar's shoes out of the body: the faces whose every corner is skinned more than half to a foot's bones (Foot, Toe0) and lies below SHOE_TOP. Returns for each foot ('L', 'R') the shoe's points (world space, m), which the boot is fitted to."""
    names = {g.index: g.name for g in body.vertex_groups}
    to_world = body.matrix_world
    side_of = {}
    for v in body.data.vertices:
        weights = {'L': 0.0, 'R': 0.0}
        for g in v.groups:
            name = names[g.group]
            for side in weights:
                if name in (f'Bip01 {side} Foot', f'Bip01 {side} Toe0'):
                    weights[side] += g.weight
        side = max(weights, key=weights.get)
        if weights[side] > 0.5 and (to_world @ v.co).z < SHOE_TOP:
            side_of[v.index] = side
    feet = {'L': [], 'R': []}
    for i, side in side_of.items():
        feet[side].append(to_world @ body.data.vertices[i].co)
    # and whatever else the boot's shaft will hold, a trouser's hem, the leg in it: below the
    # shaft's top, near either ankle
    ankles = [bone_at(f'{s} Foot') for s in ('L', 'R')]
    held = set(side_of)
    for v in body.data.vertices:
        p = to_world @ v.co
        if p.z < BOOT_SHAFT - 0.006 and any(math.hypot(p.x - a.x, p.y - a.y) < 0.2 for a in ankles):
            held.add(v.index)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v.index in held for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()
    return feet


def tuck(shin, leg):
    """A trouser's leg tucked into the boot's shaft: the cloth round the axis `shin(z)` drawn in to
    `leg` (m) at the shaft's top and below, less and less up to TUCK over it, where it falls as wide
    as it was cut. A leg no wider than `leg` stays as it is."""
    to_world, to_local = body.matrix_world, body.matrix_world.inverted()
    for v in body.data.vertices:
        p = to_world @ v.co
        if p.z > BOOT_SHAFT + TUCK:
            continue
        centre = shin(p.z)
        away = Vector((p.x - centre.x, p.y - centre.y, 0))
        wide = away.length
        if not leg < wide < LEG_REACH:
            continue
        t = max(0.0, p.z - BOOT_SHAFT) / TUCK
        share = t * t * (3 - 2 * t)
        v.co = to_local @ (p + away * ((leg + (wide - leg) * share) / wide - 1))


def boots(tree, feet, color, polished):
    """The person's magnetic boots: laced work boots built in code (see boot.py) fitted to each foot
    (see unshod), along the foot, as long as the shoe it replaces and as wide, the straight shaft
    up the shin round the leg in it; in leather of `color` (`polished` for the elite: smooth and
    glossy, else worn, scuffed and stained), the toe cap, the heel counter, the tongue and the
    collar in a darker leather of the same, the sole and the lace black rubber, the slim iron
    plates, the drum, the eyelets and the speed hooks iron; skinned to the foot's bones (the toe to
    Toe0, the shaft to the calf). Returns the objects to join into the body."""
    seed = 81 if polished else 82
    leather_rgb, leather_h = dress.leather(256, 512, seed, color, stitch=True)
    cap_rgb, cap_h = dress.leather(256, 256, seed + 4, tuple(0.72 * c for c in color), stitch=True)
    if polished:
        leather_rgb = np.clip(np.array(color)[None, None] * 0.85 + leather_rgb * 0.15, 0, 1)
        cap_rgb = np.clip(np.array(color)[None, None] * 0.62 + cap_rgb * 0.12, 0, 1)
        leather_h, cap_h = leather_h * 0.3, cap_h * 0.3
    leather = dress.material(f'{WHO}_boot', leather_rgb, leather_h, strength=2, roughness=0.32 if polished else 0.62, save=save)
    cap = dress.material(f'{WHO}_bootcap', cap_rgb, cap_h, strength=2, roughness=0.28 if polished else 0.55, save=save)
    rubber = dress.material(f'{WHO}_bootsole', *dress.composite(64, 256, seed + 2, (0.06, 0.06, 0.06)), strength=2, roughness=0.85, save=save)
    iron = dress.material(f'{WHO}_bootiron', *dress.composite(64, 256, seed + 3, (0.2, 0.2, 0.21)), strength=2, roughness=0.45, metallic=0.85, save=save)
    made = []
    up = Vector((0, 0, 1))
    for side, points in feet.items():
        if len(points) < 20:
            continue
        foot, toe, calf = bone_at(f'{side} Foot'), bone_at(f'{side} Toe0'), bone_at(f'{side} Calf')
        ahead = Vector((toe.x - foot.x, toe.y - foot.y, 0)).normalized()
        across = ahead.cross(up).normalized()
        along = [(p - foot).dot(ahead) for p in points]
        back, front = min(along) - BOOT_ROOM, max(along) + BOOT_ROOM
        # the shoe's width slice by slice from the heel to the toe, smoothed: the boot's foot as wide, with room
        bins = 16
        slices = []
        for k in range(bins):
            inside = [(p - foot).dot(across) for p, a in zip(points, along) if back + (front - back) * (k - 0.6) / bins <= a <= back + (front - back) * (k + 1.6) / bins]
            slices.append(((min(inside) + max(inside)) / 2, (max(inside) - min(inside)) / 2 + BOOT_ROOM) if inside else None)
        known = [w for w in slices if w]
        slices = [w or known[0] for w in slices]
        for _ in range(2):
            slices = [tuple((slices[max(0, k - 1)][i] + 2 * slices[k][i] + slices[min(bins - 1, k + 1)][i]) / 4 for i in range(2)) for k in range(bins)]

        def width(a):
            t = min(bins - 1.0, max(0.0, (a - back) / (front - back) * bins - 0.5))
            k = min(bins - 2, int(t))
            f = t - k
            return tuple(slices[k][i] * (1 - f) + slices[k + 1][i] * f for i in range(2))

        # the shaft round the leg in it at its top: from the shin's axis there to the leg's far side
        # (a ray inwards from beyond LEG_REACH would meet the other leg first), each direction
        # against its opposite: half the two is the leg's radius, half their difference how far its
        # middle lies off the bone (the calf's muscle behind it)
        axis = (calf - foot).normalized()

        def bone(z):
            return foot + axis * ((z - foot.z) / max(1e-3, axis.z))

        reach, outs = [], []
        for s in range(16):
            out = ahead * math.cos(2 * math.pi * s / 16) + across * math.sin(2 * math.pi * s / 16)
            found = hit(tree, bone(BOOT_SHAFT) + out * LEG_REACH, -out)
            reach.append(max(0.0, (found[0] - bone(BOOT_SHAFT)).dot(out)) if found else 0.05)
            outs.append(out)
        leg = max(SHAFT_LEG[0], min(SHAFT_LEG[1], max((reach[s] + reach[s + 8]) / 2 for s in range(8)))) + SHAFT_ROOM
        off = ahead * ((reach[0] - reach[8]) / 2) + across * ((reach[4] - reach[12]) / 2)

        def shin(z, bone=bone, off=off, foot=foot):
            return bone(z) + off * min(1.0, max(0.0, (z - foot.z) / (BOOT_SHAFT - foot.z)))

        tuck(shin, leg - SHAFT_ROOM)
        shape = boot.Boot(foot, ahead, across, back, front, width, shin, leg, BOOT_SHAFT)

        def skinned(p):
            toe_share, calf_share = shape.shares(shape.along(p), p.z)
            w = {f'Bip01 {side} Foot': (1 - toe_share) * (1 - calf_share), f'Bip01 {side} Toe0': toe_share * (1 - calf_share), f'Bip01 {side} Calf': calf_share}
            return {k: v for k, v in w.items() if v > 1e-3}

        for name, (v, f, uv) in boot.build(shape).items():
            if f:
                mat = {'upper': leather, 'cap': cap, 'sole': rubber, 'iron': iron}[name]
                made.append(dress.mesh_object(f'boot-{name}-{side}', v, f, uv, mat, [skinned(p) for p in v]))
    return made


# the clones' helmet: the helmet of Quaternius's astronaut (Ultimate Modular Men Pack, CC0, kept as
# public/assets/people/suit-astronaut.glb, its mesh SpaceSuit_Head without the neck in it), fitted
# round the head HELMET_ROOM off it, its rim on the suit's neck ring; its edges kept sharp where
# its plates meet at more than HELMET_CREASE degrees (m)
HELMET_ROOM, HELMET_CREASE = 0.012, 40
SUIT_ASTRONAUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'people', 'suit-astronaut.glb')


def helmet(color, verts):
    """The clone's helmet over the head, the suit's own (docs/campaign/STORY.md, "A clone is printed
    into its suit"): the astronaut's helmet (see SUIT_ASTRONAUT), its shell in the suit's worn
    composite of `color`, its trim in the suit's orange, its visor down over the face, frosted
    grey and scratched all over so no face shows through it (the game gives the parade's clones a mirrored
    gold one, see src/view/stage.ts); fitted round the head as it stands, its rim on the
    suit's neck ring, skinned to the head. Returns the objects to join into the body."""
    weights = {g.index: g.name for g in body.vertex_groups}
    head = [p for p, v in zip(verts, body.data.vertices) if any(weights[g.group] == 'Bip01 Head' and g.weight > 0.5 for g in v.groups)]
    lo = Vector([min(p[i] for p in head) for i in range(3)])
    hi = Vector([max(p[i] for p in head) for i in range(3)])
    ring = bone_at('Neck').z + SEAL_RISE
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=SUIT_ASTRONAUT)
    new = [o for o in bpy.data.objects if o not in before]
    source = next(o for o in new if o.name.startswith('SpaceSuit_Head'))
    mesh = source.data.copy()
    mesh.transform(source.matrix_world)
    for obj in new:
        bpy.data.objects.remove(obj)
    kinds = [m.name for m in mesh.materials]
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    # the neck inside it: the visor's dark faces under the shell's lowest point
    shell_low = min(v.co.z for f in bm.faces if 'Grey' not in kinds[f.material_index] for v in f.verts)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if 'Grey' in kinds[f.material_index] and max(v.co.z for v in f.verts) < shell_low + 0.01], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    # fitted: as wide and deep as the head and HELMET_ROOM round it, from the ring up over the crown
    their_lo = Vector([min(v.co[i] for v in bm.verts) for i in range(3)])
    their_hi = Vector([max(v.co[i] for v in bm.verts) for i in range(3)])
    size = max((hi.x - lo.x + 2 * HELMET_ROOM) / (their_hi.x - their_lo.x), (hi.y - lo.y + 2 * HELMET_ROOM) / (their_hi.y - their_lo.y), (hi.z - ring + HELMET_ROOM) / (their_hi.z - their_lo.z))
    centre = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, ring))
    theirs = Vector(((their_lo.x + their_hi.x) / 2, (their_lo.y + their_hi.y) / 2, their_lo.z))
    for v in bm.verts:
        v.co = centre + (v.co - theirs) * size
    # each face's (u, v) projected along the axis it faces most, at the composite's scale
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        axis = max(range(3), key=lambda i: abs(f.normal[i]))
        a, b = [i for i in range(3) if i != axis]
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co[a] * 4, loop.vert.co[b] * 4)
    # smooth over its curves, sharp where its plates meet
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and math.degrees(e.link_faces[0].normal.angle(e.link_faces[1].normal)) > HELMET_CREASE)
    for f in bm.faces:
        f.smooth = True
    shell = dress.material(f'{WHO}_helmet', *dress.composite(128, 512, 91, color), strength=2, roughness=0.5, save=save)
    trim = dress.material(f'{WHO}_trim_helmet', *dress.composite(64, 256, 94, (0.72, 0.36, 0.12)), strength=2, roughness=0.5, save=save)
    frost = np.clip(0.4 + 0.12 * dress.fbm(256, 256, 8, 92)[..., None] + 0.4 * dress.scratches(256, 256, 220, 93)[..., None], 0, 1) * np.array((0.78, 0.84, 0.88))[None, None]
    visor = dress.material(f'{WHO}_visor', frost, dress.scratches(256, 256, 220, 93), strength=2, roughness=0.3, metallic=0.25, save=save)
    out = bpy.data.meshes.new('helmet')
    bm.to_mesh(out)
    bm.free()
    # read before the materials are cleared: Blender sets every face to the first one then
    kind_of = [kinds[poly.material_index] for poly in out.polygons]
    out.materials.clear()
    for mat in (shell, trim, visor):
        out.materials.append(mat)
    for poly, kind in zip(out.polygons, kind_of):
        # the pack's palette: its accent is the shell's white, its light the orange trim, its grey the visor
        poly.material_index = 2 if 'Grey' in kind else 0 if 'Accent' in kind else 1
    obj = bpy.data.objects.new('helmet', out)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.modifiers.new('crease', 'EDGE_SPLIT').use_edge_angle = False
    with bpy.context.temp_override(object=obj, active_object=obj):
        bpy.ops.object.modifier_apply(modifier='crease')
    group = obj.vertex_groups.new(name='Bip01 Head')
    group.add(list(range(len(out.vertices))), 1.0, 'REPLACE')
    return [obj]


def gloves(color):
    """White gloves: the hands' faces (every corner skinned more than half to a hand's or its fingers' bones) in cloth of `color`."""
    rgb, height = dress.fabric(128, 128, 71, color)
    mat = dress.material(f'{WHO}_gloves', rgb, height, strength=2, roughness=0.8, save=save)
    body.data.materials.append(mat)
    slot = len(body.data.materials) - 1
    names = {g.index: g.name for g in body.vertex_groups}
    on_hand = set()
    for v in body.data.vertices:
        if sum(g.weight for g in v.groups if re.search(r'(Hand|Finger)', names[g.group])) > 0.5:
            on_hand.add(v.index)
    for f in body.data.polygons:
        if all(i in on_hand for i in f.vertices):
            f.material_index = slot


def opencoat(tree, near, colors):
    """The President's coat worn open and his tie far too long: over the buttoned jacket the avatar carries, from the bottom of its lapels to its hem, the shirt over the belly, the belt with its gold buckle and the trousers under it, between the coat's two turned edges; and the tie from under its knot down over the belly, from which it hangs plumb, 9 cm wide, its point below the coat's hem."""
    pelvis, spine1, spine2, neck = (bone_at(n) for n in ('Pelvis', 'Spine1', 'Spine2', 'Neck'))
    trunk = ['Bip01 Spine1', 'Bip01 Pelvis', 'Bip01 Spine', 'Bip01 Spine2']
    knot, lapels, belt, hem = neck.z - 0.085, spine1.z + 0.1, pelvis.z + 0.045, pelvis.z - 0.082
    tip = hem - 0.085
    behind = Vector((pelvis.x, pelvis.y + 0.5, pelvis.z))
    cloth = lambda name, color, rough, twill=0.0: dress.material(f'{WHO}_{name}', *dress.fine_cloth(256, 256, color, twill), strength=1, roughness=rough, save=save)

    def front(x, z):
        found = hit(tree, Vector((x, pelvis.y - 0.6, z)), Vector((0, 1, 0)))
        return found[0].y if found else None

    def sheet(name, top, bottom, half, lift, mat, rows, cols=9, hang=None, repeat=1):
        """A sheet down the front from `top` to `bottom`, `half(t)` wide to either side, `lift` before the body, smoothed; with `hang` it falls back no faster than that slope."""
        grid = []
        for r in range(rows):
            t = r / (rows - 1)
            z = top + (bottom - top) * t
            ys = [front(pelvis.x + half(t) * (c / (cols - 1) * 2 - 1), z) for c in range(cols)]
            grid.append([y if y is not None else None for y in ys])
        for r in range(rows):
            for c in range(cols):
                if grid[r][c] is None:
                    grid[r][c] = grid[r - 1][c] if r else pelvis.y - 0.12
        for _ in range(4):
            grid = [[(grid[max(0, r - 1)][c] + 2 * grid[r][c] + grid[min(rows - 1, r + 1)][c]) / 4 for c in range(cols)] for r in range(rows)]
        if hang is not None:
            step = abs(top - bottom) / (rows - 1)
            for r in range(rows):
                # a tie lies flat across, on what stands out farthest under it
                lead = min(grid[r])
                if r:
                    lead = min(lead, before + hang * step)
                before = lead
                grid[r] = [lead + 0.0025 * abs(c / (cols - 1) * 2 - 1) ** 2 for c in range(cols)]
        points = []
        for r in range(rows):
            t = r / (rows - 1)
            for c in range(cols):
                points.append(Vector((pelvis.x + half(t) * (c / (cols - 1) * 2 - 1), grid[r][c] - lift, top + (bottom - top) * t)))
        faces, uvs = dress.grid_faces(rows, cols)
        uvs = [(u * repeat, v * repeat * 3) for u, v in uvs]
        return points, dress.mesh_object(name, points, faces, uvs, mat, dress.weights_near(near, body, points, trunk), away=behind)

    made = []
    open_at = lambda z: 0.035 + 0.05 * min(1.0, max(0.0, (lapels - z) / (lapels - belt))) ** 0.8
    shirt, coat = cloth('shirt', (0.8, 0.78, 0.74), 0.75), cloth('coat', colors['coat'], 0.62)
    made.append(sheet('shirt', lapels, belt, lambda t: open_at(lapels + (belt - lapels) * t), 0.004, shirt, 24)[1])
    made.append(sheet('trousers', belt + 0.005, hem, lambda t: open_at(belt), 0.0035, coat, 14)[1])
    made.append(sheet('belt', belt + 0.02, belt - 0.018, lambda t: open_at(belt), 0.009, cloth('belt', (0.05, 0.035, 0.03), 0.35), 3)[1])
    # the coat's two edges, turned and standing off the shirt, from the lapels to the hem
    for side in (1, -1):
        line = []
        for r in range(26):
            z = lapels + 0.015 + (hem - 0.004 - lapels - 0.015) * r / 25
            x = pelvis.x + side * (open_at(z) + 0.008)
            line.append(Vector((x, front(x, z) if front(x, z) is not None else line[-1].y, z)))
        for _ in range(4):
            line = [line[0]] + [(line[i - 1] + 2 * line[i] + line[i + 1]) / 4 for i in range(1, len(line) - 1)] + [line[-1]]
        # from the shirt out round the turned edge and flat back into the coat, growing out of the lapel
        fold = [(-0.004, 0.002), (-0.006, 0.01), (0.0, 0.015), (0.012, 0.014), (0.032, 0.008), (0.058, -0.002)]
        v = []
        for i, p in enumerate(line):
            grown = min(1.0, 0.15 + i / 5)
            for dx, dy in fold:
                x = p.x + side * dx * grown
                y = front(x, p.z)
                v.append(Vector((x, min(p.y + 0.02, y if y is not None else p.y) - dy * grown, p.z)))
        f, uv = dress.grid_faces(len(line), len(fold))
        made.append(dress.mesh_object(f'coat-edge{side}', v, f, uv, coat, dress.weights_near(near, body, v, trunk), away=behind))
    # the tie: as wide as its knot at the top, 9 cm at its widest, then its point
    point = 0.055 / (knot - tip)
    wide = lambda t: 0.018 + 0.027 * min(1.0, t / (1 - point)) if t < 1 - point else 0.045 * max(0.02, (1 - t) / point)
    silk = cloth('tie', colors['tie'], 0.45, 0.12)
    points, tie = sheet('tie', knot, tip, wide, 0.014, silk, 60, 7, hang=0.12, repeat=2)
    made.append(tie)
    # its back, a few millimeters behind, so it is cloth and not a picture from the side
    back = [p + Vector((0, 0.004, 0)) for p in points]
    faces, uvs = dress.grid_faces(60, 7)
    made.append(dress.mesh_object('tie-back', back, faces, uvs, silk, dress.weights_near(near, body, back, trunk), away=Vector((pelvis.x, pelvis.y - 2, pelvis.z))))
    # the belt's buckle, half behind the tie
    y = front(pelvis.x, belt)
    gold = dress.material(f'{WHO}_buckle', *dress.composite(64, 64, 95, (0.85, 0.62, 0.22)), strength=1, roughness=0.3, metallic=0.6, save=save)
    v, f, uv = dress.solid_ribbon([Vector((pelvis.x - 0.055, y - 0.012, belt)), Vector((pelvis.x, y - 0.013, belt)), Vector((pelvis.x + 0.055, y - 0.012, belt))], [Vector((0, -1, 0))] * 3, 0.045, 0.003)
    made.append(dress.mesh_object('buckle', v, f, uv, gold, dress.weights_near(near, body, v, ['Bip01 Pelvis'])))
    return made


def apron(tree, near):
    """Kesh's apron: a sheet of worn leather 2 cm off the body's front (clear of the vest's buckles and pockets under it) from the chest to above the knees, 24 cm wide at the bib and 40 cm below the waist, lying on the body down to the waist where it is tied and hanging straight down below it (across the legs) in a few soft folds, its sides falling back towards the body, 3.5 mm thick and thinner at its sides, with its neck strap and its waist ties of the same leather; skinned to the trunk's bones."""
    pelvis, spine2, neck = bone_at('Pelvis'), bone_at('Spine2'), bone_at('Neck')
    knee = bone_at('L Calf')
    top, waist, bottom = spine2.z + 0.1, pelvis.z + 0.1, knee.z + 0.14
    rows, cols = 30, 25
    grid, ok, skin = [], [], []
    column_front = [None] * cols
    for r in range(rows):
        z = top - (top - bottom) * r / (rows - 1)
        half = 0.12 + (0.2 - 0.12) * min(1.0, max(0.0, (top - z) / (top - waist)))
        row = []
        for c in range(cols):
            x = pelvis.x + half * (c / (cols - 1) * 2 - 1)
            found = hit(tree, Vector((x, pelvis.y - 0.5, z)), Vector((0, 1, 0)))
            y = found[0].y if found else None
            skin.append(y)
            # tied at the waist it lies on the body above it; below, it hangs, falling back
            # towards the legs by no more than 3 mm a row
            if column_front[c] is not None and (z < waist or y is None):
                y = column_front[c] if y is None else min(y, column_front[c] + 0.003)
            row.append(y)
        # the sheet straight across: each point no farther back than the row's front past a hand's breadth
        known = [y for y in row if y is not None]
        if known:
            lead = min(known)
            row = [min(y if y is not None else lead + 0.03, lead + (0.03 if z > waist else 0.015)) for y in row]
        for c in range(cols):
            column_front[c] = row[c]
            x = pelvis.x + half * (c / (cols - 1) * 2 - 1)
            grid.append(Vector((x, row[c] - 0.02, z)))
            ok.append(row[c] is not None)
    # smoothed along each row and down each column, so the leather falls in a soft curve
    for _ in range(3):
        for i in range(len(grid)):
            r, c = divmod(i, cols)
            if 0 < c < cols - 1:
                grid[i].y = min(grid[i].y, (grid[i - 1].y + grid[i + 1].y) / 2 + 0.002)
    # the leather's drape: its sides falling back towards the body (never into it), and below the
    # waist a few soft folds hanging down it
    for i, p in enumerate(grid):
        r, c = divmod(i, cols)
        edge = abs(c / (cols - 1) * 2 - 1)
        below = min(1.0, max(0.0, (waist - p.z) / 0.15))
        p.y += 0.03 * edge ** 3 + 0.005 * math.sin(2 * math.pi * (p.x - pelvis.x) / 0.11 + 1.3) * below
    # smoothed down each column, so no step stands where it leaves the body at the waist; never
    # into the body
    for _ in range(4):
        ys = [p.y for p in grid]
        for i, p in enumerate(grid):
            r, c = divmod(i, cols)
            if 0 < r < rows - 1:
                p.y = (ys[i - cols] + 2 * ys[i] + ys[i + cols]) / 4
    for i, p in enumerate(grid):
        if skin[i] is not None:
            p.y = min(p.y, skin[i] - 0.015)
    faces, uvs = dress.grid_faces(rows, cols, ok)
    uvs = [(u, 1 - v) for u, v in uvs]
    # a slab of leather 3.5 mm thick in the middle, thinning to 1.5 mm at its sides
    behind = [Vector((0, 0.0035 * (1 - 0.6 * abs(i % cols / (cols - 1) * 2 - 1) ** 2), 0)) for i in range(len(grid))]
    verts, faces, uvs = dress.thicken(grid, faces, uvs, behind)
    color, height = dress.leather(512, 384, 71)
    leather = dress.material(f'{WHO}_apron', color, height, strength=3, roughness=0.55, save=save)
    trunk = ['Bip01 Pelvis', 'Bip01 Spine', 'Bip01 Spine1', 'Bip01 Spine2']
    # below the waist the leather goes a little with the thigh behind it, so a step never pushes
    # a knee through it
    weights = dress.weights_near(near, body, verts, trunk)
    for w, p in zip(weights, verts):
        below = min(1.0, max(0.0, (waist - p.z) / 0.2))
        side = min(1.0, abs(p.x - pelvis.x) / 0.08)
        if below * side > 0:
            share = 0.45 * below * side
            for k in w:
                w[k] *= 1 - share
            thigh = f"Bip01 {'L' if p.x > pelvis.x else 'R'} Thigh"
            w[thigh] = w.get(thigh, 0) + share
    sheet = dress.mesh_object('apron', verts, faces, uvs, leather, weights)
    made = [sheet]
    strap_color, strap_height = dress.leather(64, 512, 72, stitch=False)
    strap = dress.material(f'{WHO}_apronstrap', strap_color, strap_height, strength=3, roughness=0.55, save=save)
    # the neck strap: from the bib's top corners up and round the back of the neck
    path = [grid[0] + Vector((0.01, 0, 0))]
    for i in range(13):
        a = math.pi + math.pi * i / 12
        ray = Vector((math.cos(a), -math.sin(a), 0))
        z = neck.z - 0.02 + 0.02 * math.sin(math.pi * i / 12)
        found = hit(tree, Vector((neck.x, neck.y, z)) + ray * 0.3, -ray)
        if found:
            path.append(found[0] + ray * 0.006)
    path.append(grid[cols - 1] + Vector((-0.01, 0, 0)))
    normals = [((p - Vector((neck.x, neck.y, p.z))).normalized() if (p - Vector((neck.x, neck.y, p.z))).length > 1e-4 else Vector((0, -1, 0))) for p in path]
    v, f, uv = dress.solid_ribbon(path, normals, 0.02, 0.003)
    made.append(dress.mesh_object('apron-neck', v, f, uv, strap, dress.weights_near(near, body, v, ['Bip01 Neck', 'Bip01 Spine2'])))
    # the waist ties: from under the sheet's sides (a little behind them, where the leather has
    # fallen back to the body) round the back at the waist
    tie = []
    for i in range(17):
        a = math.pi + 0.3 + (math.pi - 0.6) * i / 16
        ray = Vector((math.cos(a), -math.sin(a), 0))
        found = hit(tree, Vector((pelvis.x, pelvis.y, waist)) + ray * 0.4, -ray)
        # on the waist, never on an arm hanging beside it
        if found and (found[0] - Vector((pelvis.x, pelvis.y, waist))).length < 0.22:
            tie.append(found[0] + ray * 0.006)
    normals = [(p - Vector((pelvis.x, pelvis.y, p.z))).normalized() for p in tie]
    v, f, uv = dress.solid_ribbon(tie, normals, 0.022, 0.003)
    made.append(dress.mesh_object('apron-tie', v, f, uv, strap, dress.weights_near(near, body, v, trunk)))
    return made


# how near a texel's tone (its color over its channels' sum) lies to the cheek's where it is skin, and
# how light it is at least (a dark brown cloth has skin's tone, never
# its light); a person of CAST whose cloth or skin needs others says so (`skin`)
SKIN_TONE, SKIN_LIGHT = 0.07, 0.3


def cloth():
    """A tinted guest's clothes (CAST's `tint`): the body's faces that its map paints as cloth (not
    skin, not a white shirt, not a gold pin) moved to a material of their own, `<who>_cloth`, its
    map the cloth's light alone, greyed and evened out (its folds, seams and weave kept), which the
    game colors guest by guest (src/view/crowd.ts), so two guests in one figure never wear the same."""
    slot = next(i for i, m in enumerate(body.data.materials) if m.name == f'{WHO}_body')
    mat = body.data.materials[slot]
    node = next(n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and not n.image.name.endswith('_normal') and n.image.colorspace_settings.name == 'sRGB')
    px = pixels(node.image)[..., :3]
    h_, s_, light = hsv(px)
    # the skin told by the head's own: near the cheek's color on the head's map (the maps share their skin's tone)
    u, v, _ = head_regions(HEAD_BEFORE.shape[:2])
    cheek = np.median(HEAD_BEFORE[(u > 0.38) & (u < 0.45) & (v > 0.55) & (v < 0.6)], axis=0)
    # by its tone, whatever the light painted into it: a forearm's shaded side or a shin's highlight
    # is as much skin as the cheek
    near, lit = person.get('skin', (SKIN_TONE, SKIN_LIGHT))
    tone = px / np.maximum(px.sum(axis=-1, keepdims=True), 1e-3)
    skin = (np.linalg.norm(px - cheek, axis=-1) < 0.13) | ((np.linalg.norm(tone - cheek / cheek.sum(), axis=-1) < near) & (light > lit))
    keep = skin | ((light > 0.72) & (s_ < 0.14))
    uv = body.data.uv_layers.active.data
    rows, cols = px.shape[:2]
    tinted = mat.copy()
    tinted.name = f'{WHO}_cloth'
    body.data.materials.append(tinted)
    index = len(body.data.materials) - 1
    moved = 0
    for poly in body.data.polygons:
        if poly.material_index != slot:
            continue
        # most of the face decides: its middle and halfway from there to each corner
        us = [uv[li].uv for li in poly.loop_indices]
        middle_uv = (sum(p.x for p in us) / len(us), sum(p.y for p in us) / len(us))
        spots = [middle_uv] + [((p.x + middle_uv[0]) / 2, (p.y + middle_uv[1]) / 2) for p in us]
        kept = sum(bool(keep[min(rows - 1, max(0, int(v * rows))), min(cols - 1, max(0, int(u * cols)))]) for u, v in spots)
        if kept * 2 <= len(spots):
            poly.material_index = index
            moved += 1
    # the cloth's light alone: each pixel's light against the cloth's middle light, its contrast eased
    lum = px @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    middle = float(np.median(lum[~keep])) if (~keep).any() else 0.3
    grey = np.clip(0.62 * np.power(np.maximum(lum, 1e-4) / max(middle, 1e-3), 0.55), 0, 1)
    img = node.image.copy()
    img.name = f'{WHO}_cloth'
    out = pixels(img)
    out[..., :3] = grey[..., None]
    img.pixels.foreach_set(out.reshape(-1))
    img.update()
    save(img, f'{WHO}_cloth', 'JPEG')
    next(n for n in tinted.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image == node.image).image = img
    print('CLOTH', WHO, moved, 'faces')


BUST_ONLY = dressed(person['dress']) if person.get('dress') else []
if person.get('tint'):
    cloth()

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
if not person.get('pose') and WHO not in extras.CAST:
    bustfile.write(os.path.join(OUT, f'{WHO}.bin'), parts, BUST_TRIANGLES)

# what only the bust shows leaves the figure
if BUST_ONLY:
    leave_out({i for i, m in enumerate(body.data.materials) if m.name in BUST_ONLY})

def review_scene(lens):
    """The review's pictures set up: Eevee at 600 by 900 px on grey, a sun from the front left and a camera of `lens` mm; the scene, the sun and the camera."""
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
    cam.data.lens = lens
    scene.collection.objects.link(cam)
    scene.camera = cam
    return scene, sun, cam


if person.get('pose'):
    # a silent person (see extras.py): posed, the pose baked into the mesh, thinned out, what it
    # holds at its hand, its origin on the floor under its feet or on the seat under it
    pose = person['pose']
    action, slot, _ = motion(pose['motion'])
    rig.animation_data.action = action
    rig.animation_data.action_slot = slot
    bpy.context.scene.frame_set(pose['frame'])
    bpy.context.view_layer.update()
    basis = {b.name: b.matrix_basis.copy() for b in rig.pose.bones}
    rig.animation_data.action = None
    for b in rig.pose.bones:
        b.matrix_basis = basis[b.name]
    bpy.context.view_layer.update()
    extras.turn_bones(rig, pose.get('turns', []))
    extras.shift_bones(rig, pose.get('shifts', []))
    if pose.get('slump'):
        extras.slump(rig, body, pose['slump'])
    posed_at = lambda name: rig.matrix_world @ rig.pose.bones[f'Bip01 {name}'].head
    played = extras.play(rig, pose['plays'], posed_at, save) if pose.get('plays') else []
    held = extras.props(rig, pose.get('holds', [])) + played
    pelvis = rig.matrix_world @ rig.pose.bones['Bip01 Pelvis'].head
    depsgraph = bpy.context.evaluated_depsgraph_get()
    posed = bpy.data.meshes.new_from_object(body.evaluated_get(depsgraph))
    posed.transform(body.matrix_world)
    # how the game moves it while it stands about (src/view/crowd.ts): `_chest`, how far each point
    # is the chest's, which breathes; `_arm`, how far it is the right forearm's and hand's, with what
    # they hold, which lift a glass to the lips or draw the bow; the elbow they turn about, the axis
    # and the angle of the lift, the bow's axis (along the upper arm)
    names = {g.index: g.name for g in body.vertex_groups}

    def share(v, test):
        return min(1.0, sum(g.weight for g in v.groups if test(names[g.group])))

    arm = [share(v, lambda n: n.startswith(('Bip01 R Fore', 'Bip01 R Hand', 'Bip01 R Finger'))) for v in body.data.vertices]
    chest = [share(v, lambda n: n in ('Bip01 Spine1', 'Bip01 Spine2', 'Bip01 Spine3', 'Bip01 L Clavicle', 'Bip01 R Clavicle')) for v in body.data.vertices]
    for name, values in (('_arm', arm), ('_chest', chest)):
        posed.attributes.new(name, 'FLOAT', 'POINT').data.foreach_set('value', values)
    for obj in held:
        moves = 1.0 if obj.name.startswith(('flute', 'tumbler', 'bow')) else 0.0
        for name, value in (('_arm', moves), ('_chest', 0.0)):
            obj.data.attributes.new(name, 'FLOAT', 'POINT').data.foreach_set('value', [value] * len(obj.data.vertices))
    elbow, hand, shoulder = posed_at('R Forearm'), posed_at('R Hand'), posed_at('R UpperArm')
    # the joints a lying figure's couch reaches to (its leads, its line, its link's band), where the figure lies
    joints = {name: posed_at(name) for name in ('Head', 'Spine2', 'L Forearm', 'L Hand', 'R Forearm', 'R Hand', 'L Calf', 'R Calf', 'L Foot', 'R Foot')}
    mouth = posed_at('Head') + Vector((0, -0.1, -0.06))
    lift_axis = (hand - elbow).cross(mouth - elbow).normalized()
    lift_angle = 0.8 * (hand - elbow).angle(mouth - elbow)
    bow_axis = (shoulder - elbow).normalized()
    figure = bpy.data.objects.new(f'extra-{WHO}', posed)
    bpy.context.scene.collection.objects.link(figure)
    for obj in (body, rig):
        bpy.data.objects.remove(obj)
    figure.vertex_groups.clear()
    bpy.context.view_layer.objects.active = figure
    thin = figure.modifiers.new('thin', 'DECIMATE')
    thin.ratio = min(1.0, extras.FACES / max(1, len(posed.polygons)))
    bpy.ops.object.modifier_apply(modifier='thin')
    parts = [figure, *held]
    if pose.get('lie'):
        # lying on its back: turned about the axis across it, through the pelvis
        about = Matrix.Translation(pelvis) @ Matrix.Rotation(math.radians(pose['lie']), 4, 'X') @ Matrix.Translation(-pelvis)
        for obj in parts:
            obj.data.transform(about)
        joints = {name: about @ at for name, at in joints.items()}
    points = [v.co for obj in parts for v in obj.data.vertices]
    floor = min(p.z for p in points)
    # sitting: the seat a hand's breadth under the pelvis's bone
    base = Vector((pelvis.x, pelvis.y, pelvis.z - 0.1 if pose['anchor'] == 'seat' else floor))
    for obj in parts:
        obj.data.transform(Matrix.Translation(-base))
    # glTF's axes (y up, z towards the front): (x, z, -y)
    gl = lambda v: [v.x, v.z, -v.y]
    figure['idle'] = pose.get('idle', 'breathe')
    figure['elbow'] = gl(elbow - base)
    figure['lift'] = gl(lift_axis) + [lift_angle]
    figure['bow'] = gl(bow_axis)
    print('ANCHOR', WHO, 'seat', round(pelvis.z - 0.1 - floor, 3), 'idle', figure['idle'], 'lift', round(math.degrees(lift_angle)))
    # where the figure reaches from its origin (m, Blender's axes: a lying figure's head towards +y), for the couch it lies on
    reach = [v.co for obj in parts for v in obj.data.vertices]
    crown = max(p.y for p in reach)
    if pose.get('lie'):
        print('LYING', WHO, *(round(f(p[k] for p in reach), 3) for k in range(3) for f in (min, max)))
        for name, at in joints.items():
            print('JOINT', WHO, name, *(round(c, 3) for c in at - base))
    scene, sun, cam = review_scene(50)
    # a figure lying down seen from over it and its face close up; one standing or sitting from its front and its side
    views = (('top', Vector((1.6, 0.0, 2.4)), Vector((0, 0.1, 0.1))), ('face', Vector((0.15, crown + 0.1, 0.45)), Vector((0, crown - 0.14, 0.14)))) if pose.get('lie') else (('front', Vector((0.5, -4.0, 1.2)), Vector((0, 0, 0.6))), ('side', Vector((4.0, -0.5, 1.2)), Vector((0, 0, 0.6))))
    for view, at, look in views:
        cam.location = at
        cam.rotation_euler = (look - at).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(REVIEW, f'extra-{WHO}-{view}.png')
        bpy.ops.render.render(write_still=True)
    for obj in (sun, cam):
        bpy.data.objects.remove(obj)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'extra-{WHO}.glb'), export_format='GLB', use_selection=False, export_yup=True, export_apply=False,
                              export_skins=False, export_animations=False, export_morph=False, export_image_format='AUTO', export_materials='EXPORT',
                              export_attributes=True, export_extras=True)
    print('FIGURE', f'extra-{WHO}', sum(len(obj.data.polygons) for obj in parts), 'faces', os.path.getsize(os.path.join(OUT, f'extra-{WHO}.glb')), 'bytes')
    sys.exit(0)

# pictures for review: standing and talking, from the front, the side and of the face
scene, sun, cam = review_scene(85)
scene.render.use_motion_blur = False
scene.render.motion_blur_shutter = 0
for role, action, slot, frames in MOTIONS:
    rig.animation_data.action = action
    rig.animation_data.action_slot = slot
    scene.frame_set(frames // 3)
    # a stooped person's face where it is
    face = rig.matrix_world @ rig.pose.bones['Bip01 Head'].head + Vector((0, -0.05, 0.04)) if person.get('stoop') else Vector((0, 0, top - 0.14))
    for view, at, look in (('front', Vector((0.6, -6.5, 1.0)), Vector((0, 0, 0.88))), ('side', Vector((6.5, -0.6, 1.0)), Vector((0, 0, 0.88))), ('face', face + Vector((0.25, -1.2, 0.06)), face)):
        cam.location = at
        cam.rotation_euler = (look - at).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(REVIEW, f'{WHO}-{role}-{view}.png')
        bpy.ops.render.render(write_still=True)
rig.animation_data.action = None
scene.frame_set(1)
if person.get('stoop'):
    # read by the game, which bends the shared motions by it
    rig['stoop'] = json.dumps({f'Bip01_{name.replace(" ", "_")}': angle for name, angle in person['stoop'].items()})
for role, action, slot, frames in MOTIONS:
    bpy.data.actions.remove(action)
for obj in (sun, cam):
    bpy.data.objects.remove(obj)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'extra-{WHO}.glb' if WHO in extras.CAST else f'{WHO}.glb'), export_format='GLB', use_selection=False, export_yup=True, export_apply=False,
                          export_skins=True, export_def_bones=True, export_animations=False, export_morph=False, export_image_format='AUTO', export_materials='EXPORT', export_extras=bool(person.get('stoop')))
print('FIGURE', WHO, len(body.data.polygons), 'faces')
