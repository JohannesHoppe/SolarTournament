"""The silent people of the scenes in person (see `Extra` in src/view/stage.ts): drinkers in the
Gullet, the Ballroom's waiters and guests. Each is a Rocketbox avatar dressed as rocketbox.py
dresses a person (CAST: its dyes, its boots), posed as it sits, slumps, lies or stands with what
it holds, the pose baked into the mesh (no bones: nothing of it moves), thinned out, and written as
public/assets/people/extra-<who>.glb by rocketbox.py (`pose` in CAST). Its origin lies on the floor
under its feet (`anchor` 'feet'), or on the seat under it ('seat'), facing +z as the game reads it.

A pose (`pose`): a Rocketbox motion at one of its frames, then bones turned in the world from
there (`turns`: (bone, axis, degrees), each about the bone's head), the whole figure turned after
(`lie`: degrees about the axis across it, a figure lying on its back); `holds`: what is in its hand
(a lidded tumbler, a champagne flute, a silver tray of flutes), set at the hand as posed."""
import math
import bmesh, bpy
from mathutils import Matrix, Vector

# each silent person: the avatar, its dyes and boots (as rocketbox.py's CAST has them), its pose
# and what it holds; how many faces it keeps (a figure seen across a room, never up close) and
# the side of its maps (px)
FACES, TEXTURE = 7000, 512
WORN = [('grime', 0.7, 61)]
# a waiter's white jacket over the suit's dark trousers, by where the business suits' maps hold
# the jacket's front, back and sleeves (u0, v0, u1, v1), and its tie black
JACKET = [('hue', (0, 360), -1.0, (0.86, 0.85, 0.8), 0, box) for box in ((0.29, 0.17, 0.71, 0.58), (0.29, 0.58, 0.71, 1.0), (0.0, 0.17, 0.3, 0.58), (0.7, 0.17, 1.0, 0.58))] + [('hue', (0, 360), -1.0, (0.03, 0.03, 0.035), 0, (0.36, 0.0, 0.58, 0.15))]
CAST = {
    # the Gullet: Rockborn miners after a shift, in their worn work clothes
    'miner': dict(avatar='Construction_Male_02', drop=('_helmet',), dyes={'_body': [('hue', (40, 75), 0.35, (0.24, 0.22, 0.2), 30), ('grime', 0.8, 62)]},
                  dress=dict(boots=((0.2, 0.15, 0.1), False)), pose=dict(motion='m_sit_table_idle_neutral_01', frame=20, anchor='seat', holds=[('tumbler', 'R')])),
    'hauler': dict(avatar='Construction_Male_03', drop=('_helmet',), dyes={'_body': [('hue', (190, 250), 0.25, (0.25, 0.28, 0.3)), ('grime', 0.75, 63)]},
                   dress=dict(boots=((0.14, 0.11, 0.09), False)), pose=dict(motion='m_sit_table_idle_neutral_01', frame=60, anchor='seat')),
    'drunk': dict(avatar='Construction_Male_06', drop=('_helmet',), dyes={'_body': [('hue', (40, 75), 0.3, (0.3, 0.24, 0.18), 30), ('grime', 0.9, 64)]},
                  dress=dict(boots=((0.18, 0.12, 0.08), False)),
                  pose=dict(motion='m_sit_table_idle_neutral_01', frame=1, anchor='seat', turns=[('Spine', (1, 0, 0), 40), ('Neck', (1, 0, 0), 30), ('Head', (0, 1, 0), 25),
                                                                                                    ('L UpperArm', (1, 0, 0), 45), ('R UpperArm', (1, 0, 0), 50)])),
    'sleeper': dict(avatar='Male_Adult_05', dyes={'_body': [('grime', 0.9, 65)]}, dress=dict(boots=((0.16, 0.12, 0.1), False)),
                    pose=dict(motion='m_idle_drunk_01', frame=30, anchor='feet', lie=-90, turns=[('L Thigh', (1, 0, 0), -30), ('L Calf', (1, 0, 0), 45), ('R UpperArm', (0, 1, 0), 40), ('Head', (0, 1, 0), 30)])),
    'regular': dict(avatar='Female_Adult_04', dyes={'_body': [('grime', 0.6, 66)]}, dress=dict(boots=((0.12, 0.09, 0.08), False)),
                    pose=dict(motion='f_drink_idle', frame=40, anchor='feet', holds=[('tumbler', 'R')])),
    # the Ballroom: waiters in white jackets and white gloves, standing still with their trays of
    # flutes; the guests in the elite's dress, pressed, a flute in hand
    'waiter': dict(avatar='Business_Male_03', rough={'_body': 0.6}, dyes={'_body': [*JACKET]},
                   dress=dict(gloves=(0.92, 0.92, 0.9), boots=((0.03, 0.03, 0.035), True)),
                   pose=dict(motion='m_idle_neutral_02', frame=1, anchor='feet', turns=[('R UpperArm', (0, 1, 0), -10), ('R Forearm', (1, 0, 0), -80)], holds=[('tray', 'R')])),
    'waitress': dict(avatar='Business_Female_03', rough={'_body': 0.6}, dyes={'_body': [('hue', (0, 360), -1.0, (0.86, 0.85, 0.8), 0, (0.0, 0.3, 1.0, 0.74), 'all'), ('hue', (0, 360), -1.0, (0.86, 0.85, 0.8), 0, (0.26, 0.18, 0.74, 0.31), 'all'), ('hue', (0, 360), -1.0, (0.04, 0.04, 0.045), 0, (0.3, 0.75, 0.7, 1.0), 'all')]},
                     dress=dict(gloves=(0.92, 0.92, 0.9), boots=((0.03, 0.03, 0.035), True)),
                     pose=dict(motion='f_idle_neutral_02', frame=1, anchor='feet', turns=[('R UpperArm', (0, 1, 0), -10), ('R Forearm', (1, 0, 0), -80)], holds=[('tray', 'R')])),
    'gala': dict(avatar='Business_Female_02', rough={'_body': 0.42}, dress=dict(pin='ministry', boots=((0.42, 0.05, 0.06), True)), pose=dict(motion='f_drink_idle', frame=40, anchor='feet', holds=[('flute', 'R')])),
    'debutante': dict(avatar='Business_Female_01', rough={'_body': 0.42}, dyes={'_body': [('plain', (0.03, 0.2, 0.13), 4)]}, dress=dict(boots=((0.05, 0.12, 0.08), True)), pose=dict(motion='f_drink_idle', frame=40, anchor='feet', holds=[('flute', 'R')])),
    'magnate': dict(avatar='Business_Male_04', rough={'_body': 0.5}, dress=dict(pin='ministry', boots=((0.06, 0.05, 0.05), True)), pose=dict(motion='m_drink_idle', frame=40, anchor='feet', holds=[('flute', 'R')])),
    'minister': dict(avatar='Business_Male_02', rough={'_body': 0.5}, dress=dict(pin='ministry', boots=((0.2, 0.08, 0.05), True)), pose=dict(motion='m_drink_idle', frame=40, anchor='feet', holds=[('flute', 'R')])),
}


def turn_bones(rig, turns):
    """Turns each named bone (Rocketbox's 'Bip01 <name>') by its degrees about a world axis through its head, one after the other, the bones under it following."""
    for name, axis, degrees in turns:
        bone = rig.pose.bones[f'Bip01 {name}']
        whole = rig.matrix_world @ bone.matrix
        head = whole.translation.copy()
        about = Matrix.Translation(head) @ Matrix.Rotation(math.radians(degrees), 4, Vector(axis)) @ Matrix.Translation(-head)
        bone.matrix = rig.matrix_world.inverted() @ about @ whole
        bpy.context.view_layer.update()


def hold(rig, side):
    """Where the hand of `side` holds a thing (world space, m): between the palm's root and the fingers, a little inside it."""
    hand = rig.pose.bones[f'Bip01 {side} Hand']
    root, tip = rig.matrix_world @ hand.head, rig.matrix_world @ hand.tail
    return root + (tip - root) * 1.6


def lathe(bm, profile, at, sides=16):
    """A body turned on a lathe into `bm`: `profile` (radius, height) from its foot up, standing at `at`."""
    rings = []
    for r, h in profile:
        rings.append([bm.verts.new(at + Vector((r * math.cos(2 * math.pi * k / sides), r * math.sin(2 * math.pi * k / sides), h))) for k in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    bm.faces.new(list(reversed(rings[0])))


def material(name, color, roughness, metallic=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    if alpha < 1:
        shader.inputs['Alpha'].default_value = alpha
        if hasattr(mat, 'surface_render_method'):
            mat.surface_render_method = 'BLENDED'
    return mat


# a flute (22 cm: foot, stem, bowl), a lidded tumbler (8 cm), a tray (36 cm across, silver) (m)
FLUTE = [(0.035, 0.0), (0.035, 0.003), (0.004, 0.006), (0.004, 0.1), (0.02, 0.13), (0.024, 0.2), (0.023, 0.22)]
WINE = [(0.0, 0.135), (0.02, 0.135), (0.023, 0.19), (0.0, 0.19)]
TUMBLER = [(0.03, 0.0), (0.036, 0.08), (0.037, 0.083)]
TRAY = [(0.0, 0.0), (0.18, 0.0), (0.19, 0.012), (0.185, 0.014), (0.0, 0.004)]


def props(rig, holds):
    """What the figure holds, built at its hands as posed: objects in world space, each in its own material."""
    glass = material('extra_glass', (0.85, 0.9, 0.92), 0.05, 0.1, alpha=0.45)
    wine = material('extra_wine', (0.95, 0.78, 0.3), 0.1)
    silver = material('extra_silver', (0.9, 0.9, 0.92), 0.2, 1.0)
    steel = material('extra_steel', (0.45, 0.46, 0.47), 0.4, 0.8)
    made = []

    def build(name, parts):
        mesh = bpy.data.meshes.new(name)
        bm = bmesh.new()
        slots = []
        for profile, at, mat in parts:
            before = len(bm.faces)
            lathe(bm, profile, at)
            if mat not in slots:
                slots.append(mat)
            for f in list(bm.faces)[before:]:
                f.material_index = slots.index(mat)
        bm.to_mesh(mesh)
        bm.free()
        for mat in slots:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        made.append(obj)

    for kind, side in holds:
        at = hold(rig, side)
        if kind == 'flute':
            build('flute', [(FLUTE, at - Vector((0, 0, 0.09)), glass), (WINE, at - Vector((0, 0, 0.09)), wine)])
        elif kind == 'tumbler':
            build('tumbler', [(TUMBLER, at - Vector((0, 0, 0.03)), glass), ([(0.038, 0.083), (0.038, 0.09), (0.0, 0.09)], at - Vector((0, 0, 0.03)), steel)])
        elif kind == 'tray':
            base = at + Vector((0, 0, 0.02))
            parts = [(TRAY, base, silver)]
            for k in range(7):
                ang = 2 * math.pi * k / 7
                spot = base + Vector((0.11 * math.cos(ang), 0.11 * math.sin(ang), 0.012))
                parts.append((FLUTE, spot, glass))
                # a few taken already: their glasses empty
                if k not in (2, 5):
                    parts.append((WINE, spot, wine))
            parts.append((FLUTE, base + Vector((0, 0, 0.012)), glass))
            build('tray', parts)
    return made
