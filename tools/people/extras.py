"""The silent people of the scenes in person (see `Extra` in src/view/stage.ts): drinkers in the
Gullet, the Ballroom's waiters and guests. Each is a Rocketbox avatar dressed as rocketbox.py
dresses a person (CAST: its dyes, its boots), posed as it sits, slumps, lies or stands with what
it holds, the pose baked into the mesh (no bones: nothing of it moves), thinned out, and written as
public/assets/people/extra-<who>.glb by rocketbox.py (`pose` in CAST). Its origin lies on the floor
under its feet (`anchor` 'feet'), or on the seat under it ('seat'), facing +z as the game reads it.

A pose (`pose`): a Rocketbox motion at one of its frames, then bones turned in the world from
there (`turns`: (bone, axis, degrees), each about the bone's head), the whole figure turned after
(`lie`: degrees about the axis across it, a figure lying on its back), and bones moved without
turning (`shifts`: (bone, offset in m), the lids closed over the eyes of one asleep); `watch`: the left wrist held before the eyes; `holds`: what is in its hand
(a lidded tumbler, a champagne flute, a silver tray of flutes), set at the hand as posed."""
import math
import bmesh, bpy
from mathutils import Matrix, Quaternion, Vector
import numpy as np
import dress

# each silent person: the avatar, its dyes and boots (as rocketbox.py's CAST has them), its pose
# and what it holds; how many faces it keeps (a figure seen across a room, never up close) and
# the side of its maps (px)
FACES, TEXTURE = 7000, 512
WORN = [('grime', 0.7, 61)]
# a waiter's white jacket over the suit's dark trousers, by where the business suits' maps hold
# the jacket's front, back and sleeves (u0, v0, u1, v1), and its tie black
JACKET = [('hue', (0, 360), -1.0, (0.86, 0.85, 0.8), 0, box) for box in ((0.29, 0.17, 0.71, 0.58), (0.29, 0.58, 0.71, 1.0), (0.0, 0.17, 0.3, 0.58), (0.7, 0.17, 1.0, 0.58))] + [('hue', (0, 360), -1.0, (0.03, 0.03, 0.035), 0, (0.36, 0.0, 0.58, 0.15))]
# eyes shut in sleep: a Rocketbox lid's bone sits in the lid itself, so the lid is drawn down over
# the eye by `top` (m, along the face's down as the figure stands; as far as the avatar's eye is
# tall), the lower one lifted 2 mm to meet it
# the arms laid along the body: the upper arms in to the flanks and back from where they hang standing, the hands flat on the pad
LAID = [('L UpperArm', (0, 1, 0), 6), ('R UpperArm', (0, 1, 0), -6), ('L UpperArm', (1, 0, 0), 10), ('R UpperArm', (1, 0, 0), 10), ('L Forearm', (1, 0, 0), 8), ('R Forearm', (1, 0, 0), 8)]


# the elite's overgarment (see garb.py): spotless, a high collar, a gold cord; a guest's in the color each wears in the game (`tint`: its cloth a light grey), a waiter's white
def gala(closing=0.6, hem=0.07, collar=0.05, seed=201):
    return dict(kind='fine', color=(0.62, 0.62, 0.62), trim=(0.78, 0.56, 0.2), hem=hem, collar=collar, closing=closing, band=0.01, seed=seed)


WHITE = dict(kind='fine', color=(0.84, 0.83, 0.79), trim=(0.78, 0.56, 0.2), hem=0.06, collar=0.045, closing=0.6, band=0.01)


def shut(top):
    return [(f'{side}EyeBlink{lid}', (0, 0, offset)) for side in 'LR' for lid, offset in (('Top', -top), ('Bottom', 0.002))]

# a laugh on the face: the mouth's corners drawn out and up, the cheeks lifted with them (m)
SMILE = [('LMouthCorner', (0.004, 0, 0.005)), ('RMouthCorner', (-0.004, 0, 0.005)), ('LCheek', (0, 0, 0.003)), ('RCheek', (0, 0, 0.003)), ('MBottomLip', (0, 0, -0.002))]

CAST = {
    # the Gullet: Rockborn miners after a shift, in their worn work clothes
    'miner': dict(avatar='Construction_Male_02', drop=('_helmet',), dyes={'_body': [('hue', (40, 75), 0.35, (0.24, 0.22, 0.2), 30), ('grime', 0.8, 62)]},
                  dress=dict(garb=dict(kind='quilt', color=(0.27, 0.2, 0.13), trim=(0.12, 0.11, 0.1), hem=0.03, collar=0.035, closing=0.3, wear=0.9, seed=211, patches=((0.85, 0.5, 0.05, 0.08, (0.2, 0.24, 0.26)),)), boots=((0.2, 0.15, 0.1), False)), pose=dict(motion='m_sit_table_idle_neutral_01', frame=20, anchor='seat', holds=[('tumbler', 'R')], idle='lift')),
    'hauler': dict(avatar='Construction_Male_03', drop=('_helmet',), dyes={'_body': [('hue', (190, 250), 0.25, (0.25, 0.28, 0.3)), ('grime', 0.75, 63)]},
                   dress=dict(garb=dict(kind='canvas', color=(0.15, 0.2, 0.24), trim=(0.45, 0.22, 0.05), hem=0.03, collar=0.035, closing=0.3, wear=0.9, seed=221, patches=()), boots=((0.14, 0.11, 0.09), False)), pose=dict(motion='m_sit_table_idle_neutral_01', frame=60, anchor='seat', idle='breathe')),
    'drunk': dict(avatar='Construction_Male_06', drop=('_helmet',), dyes={'_body': [('hue', (40, 75), 0.3, (0.3, 0.24, 0.18), 30), ('grime', 0.9, 64)]},
                  dress=dict(boots=((0.18, 0.12, 0.08), False)),
                  pose=dict(motion='m_sit_table_idle_neutral_01', frame=1, anchor='seat', slump=dict(top=0.3, ahead=0.73, radius=0.5), idle='heavy')),
    'sleeper': dict(avatar='Male_Adult_05', dyes={'_body': [('grime', 0.9, 65)]}, dress=dict(boots=((0.16, 0.12, 0.1), False)),
                    pose=dict(motion='m_idle_drunk_01', frame=30, anchor='feet', lie=-90, turns=[('L Thigh', (1, 0, 0), -30), ('L Calf', (1, 0, 0), 45), ('R UpperArm', (0, 1, 0), 40), ('Head', (0, 1, 0), 30)], idle='still')),
    # leaning at the wall, a sole against it, his glass in his hand (see lean_back)
    'loafer': dict(avatar='Construction_Male_01', drop=('_helmet', '_opacity'), dyes={'_body': [('hue', (185, 255), 0.12, (0.24, 0.25, 0.22)), ('times', (0.76, 0.71, 0.64)), ('grime', 0.9, 67)]},
                   dress=dict(garb=dict(kind='canvas', color=(0.24, 0.23, 0.2), trim=(0.14, 0.09, 0.06), hem=0.03, collar=0.035, closing=0.3, wear=0.9, seed=231, patches=((0.12, 0.4, 0.05, 0.07, (0.3, 0.16, 0.1)),)), boots=((0.17, 0.12, 0.08), False)), pose=dict(motion='m_drink_idle', frame=40, anchor='feet', leans=dict(back=6), holds=[('tumbler', 'R')], idle='lift')),
    # the same man once the Host has said too much to him: off the wall, his old revolver at the end of his arm
    'gunman': dict(avatar='Construction_Male_01', drop=('_helmet', '_opacity'), dyes={'_body': [('hue', (185, 255), 0.12, (0.24, 0.25, 0.22)), ('times', (0.76, 0.71, 0.64)), ('grime', 0.9, 67)]},
                   dress=dict(garb=dict(kind='canvas', color=(0.24, 0.23, 0.2), trim=(0.14, 0.09, 0.06), hem=0.03, collar=0.035, closing=0.3, wear=0.9, seed=231, patches=((0.12, 0.4, 0.05, 0.07, (0.3, 0.16, 0.1)),)), boots=((0.17, 0.12, 0.08), False)), pose=dict(motion='m_idle_neutral_01', frame=1, anchor='feet', levels=True, holds=[('revolver', 'R')], idle='breathe')),
    # the Host deck of the Ministry's ship: the Hosts asleep in their link couches, laid out by the
    # deck's crew as a body lies for years, on its back, straight, the arms along its sides, the face
    # at rest and the eyes shut (the lids drawn together, see shut); bare-chested in his shorts and in her vest, so the couch's leads reach the skin.
    # Nobody moves: the link keeps them under, and the deck builds the blanket, the tubes and the leads
    # over them (src/world/couches.ts)
    'host': dict(avatar='Sports_Male_01', rough={'_body': 0.55},
                 pose=dict(motion='m_idle_neutral_01', frame=1, anchor='feet', lie=-90, turns=LAID, shifts=shut(0.0105), idle='still')),
    'hostess': dict(avatar='Sports_Female_02', rough={'_body': 0.6},
                    pose=dict(motion='f_idle_neutral_01', frame=1, anchor='feet', lie=-90, turns=LAID, shifts=shut(0.0125), idle='still')),
    'regular': dict(avatar='Female_Adult_04', dyes={'_body': [('grime', 0.6, 66)]}, dress=dict(boots=((0.12, 0.09, 0.08), False)),
                    pose=dict(motion='f_drink_idle', frame=40, anchor='feet', holds=[('tumbler', 'R')], idle='lift')),
    # the Ballroom: waiters in white jackets and white gloves, standing still with their trays of
    # flutes; the guests in the elite's dress, pressed, a flute in hand
    'waiter': dict(avatar='Business_Male_03', rough={'_body': 0.6}, dyes={'_body': [*JACKET]},
                   dress=dict(garb=WHITE, gloves=(0.92, 0.92, 0.9), boots=((0.03, 0.03, 0.035), True)),
                   pose=dict(motion='m_idle_neutral_02', frame=1, anchor='feet', turns=[('R UpperArm', (0, 1, 0), -10), ('R Forearm', (1, 0, 0), -80)], holds=[('tray', 'R')], idle='breathe')),
    'waitress': dict(avatar='Business_Female_03', rough={'_body': 0.6}, dyes={'_body': [('hue', (0, 360), -1.0, (0.86, 0.85, 0.8), 0, (0.0, 0.3, 1.0, 0.74), 'all'), ('hue', (0, 360), -1.0, (0.86, 0.85, 0.8), 0, (0.26, 0.18, 0.74, 0.31), 'all'), ('hue', (0, 360), -1.0, (0.04, 0.04, 0.045), 0, (0.3, 0.75, 0.7, 1.0), 'all')]},
                     dress=dict(garb=WHITE, gloves=(0.92, 0.92, 0.9), boots=((0.03, 0.03, 0.035), True)),
                     pose=dict(motion='f_idle_neutral_02', frame=1, anchor='feet', turns=[('R UpperArm', (0, 1, 0), -10), ('R Forearm', (1, 0, 0), -80)], holds=[('tray', 'R')], idle='breathe')),
    # the guests: their clothes tinted guest by guest in the game (`tint`, see cloth() in
    # rocketbox.py), a flute in hand lifted to the lips now and then (`idle` 'lift'), or in lively
    # talk, the hands up: telling a story, laughing, waving a point home ('breathe')
    'gala': dict(avatar='Business_Female_02', rough={'_body': 0.42}, tint=True, dress=dict(garb=gala(-0.7, 0.05, 0.06), pin='ministry', boots=((0.42, 0.05, 0.06), True)), pose=dict(motion='f_drink_idle', frame=40, anchor='feet', holds=[('flute', 'R')], idle='lift')),
    'debutante': dict(avatar='Business_Female_01', rough={'_body': 0.42}, tint=True, skin=(0.09, 0.14), dress=dict(boots=((0.05, 0.12, 0.08), True)), pose=dict(motion='f_gestic_talk_excited_01', frame=763, anchor='feet', shifts=SMILE, idle='breathe')),
    'magnate': dict(avatar='Business_Male_04', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(0.0, 0.16), pin='ministry', boots=((0.06, 0.05, 0.05), True)), pose=dict(motion='m_drink_idle', frame=40, anchor='feet', holds=[('flute', 'R')], idle='lift')),
    'minister': dict(avatar='Business_Male_02', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(), pin='ministry', boots=((0.2, 0.08, 0.05), True)), pose=dict(motion='m_gestic_talk_excited_01', frame=598, anchor='feet', shifts=SMILE, idle='breathe')),
    'heiress': dict(avatar='Female_Party_02', rough={'_body': 0.42}, tint=True, skin=(0.1, 0.3), dress=dict(boots=((0.3, 0.05, 0.1), True)), pose=dict(motion='f_drink_idle', frame=70, anchor='feet', holds=[('flute', 'R')], idle='lift')),
    'officer': dict(avatar='Pilot_Male_02', head='Male_Adult_08', shorn=True, drop=('_opacity',), rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(0.4, 0.1), pin='ministry', boots=((0.03, 0.03, 0.035), True)), pose=dict(motion='m_gestic_laugh_extreme', frame=508, anchor='feet', shifts=SMILE, idle='breathe')),
    'elder': dict(avatar='Male_Adult_03', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(0.8, 0.2, 0.06), pin='ministry', boots=((0.12, 0.06, 0.04), True)), pose=dict(motion='m_drink_idle', frame=70, anchor='feet', holds=[('flute', 'R')], idle='lift')),
    # the couples at their tables in the restaurant (see src/world/restaurant.ts), seated as people sit who have all evening: leaning in, or back with a glass
    'patron': dict(avatar='Business_Male_04', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(0.0, 0.03), boots=((0.06, 0.05, 0.05), True)), pose=dict(motion='m_sit_table_idle_relaxed_01', frame=30, anchor='seat', turns=[('Head', (1, 0, 0), -18)], idle='breathe')),
    'patroness': dict(avatar='Business_Female_02', rough={'_body': 0.42}, tint=True, dress=dict(garb=gala(-0.7, 0.02, 0.06), boots=((0.42, 0.05, 0.06), True)), pose=dict(motion='f_sit_table_idle_relaxed_01', frame=30, anchor='seat', turns=[('Head', (1, 0, 0), -18)], idle='breathe')),
    'suitor': dict(avatar='Business_Male_02', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(0.6, 0.03), boots=((0.2, 0.08, 0.05), True)), pose=dict(motion='m_sit_table_gestic_shrug_01', frame=38, anchor='seat', turns=[('Head', (1, 0, 0), -10)], idle='breathe')),
    'coquette': dict(avatar='Female_Party_02', rough={'_body': 0.42}, tint=True, skin=(0.1, 0.3), dress=dict(boots=((0.3, 0.05, 0.1), True)), pose=dict(motion='f_sit_table_idle_neutral_01', frame=40, anchor='seat', turns=[('Head', (1, 0, 0), -18)], idle='breathe')),
    # the dancers: rigged, no pose, dancing in the game (see src/view/stage.ts, Extra.motion)
    'beau': dict(avatar='Pilot_Male_01', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(0.4), boots=((0.03, 0.03, 0.035), True)), rigged=True),
    'swain': dict(avatar='Business_Male_03', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(), pin='ministry', boots=((0.08, 0.05, 0.04), True)), rigged=True),
    'belle': dict(avatar='Business_Female_01', rough={'_body': 0.42}, tint=True, skin=(0.09, 0.14), dress=dict(boots=((0.05, 0.05, 0.06), True)), rigged=True),
    'muse': dict(avatar='Business_Female_03', rough={'_body': 0.42}, tint=True, skin=(0.07, 0.6), dress=dict(garb=gala(-0.5, 0.03), boots=((0.25, 0.04, 0.08), True)), rigged=True),
    # the string quartet by the dais, seated, its bows moving (`idle` 'bow'): their hands set where
    # their instruments need them (`plays`, see play())
    'violin': dict(avatar='Business_Male_06', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(0.0, 0.03), boots=((0.03, 0.03, 0.035), True)), pose=dict(motion='m_sit_chair_idle_neutral_01', frame=1, anchor='feet', plays='violin', idle='bow')),
    'second': dict(avatar='Pilot_Female_01', drop=('_hat',), rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(-0.5, 0.03), boots=((0.03, 0.03, 0.035), True)), pose=dict(motion='f_sit_chair_idle_neutral_01', frame=1, anchor='feet', plays='violin', idle='bow')),
    'viola': dict(avatar='Male_Adult_08', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(0.5, 0.03), boots=((0.03, 0.03, 0.035), True)), pose=dict(motion='m_sit_chair_idle_neutral_01', frame=1, anchor='feet', plays='viola', idle='bow')),
    'cello': dict(avatar='Male_Adult_12', rough={'_body': 0.5}, tint=True, dress=dict(garb=gala(0.0, 0.03), boots=((0.03, 0.03, 0.035), True)), pose=dict(motion='m_sit_chair_idle_neutral_01', frame=1, anchor='feet', plays='cello', idle='bow')),
}
# the motions the dancers dance in and a guest at a table sits, listens and talks in, carried into moves.glb with the people's (see rocketbox.py, MOVES)
DANCES = ['m_dancing_cool', 'm_dancing_neutral', 'f_dancing_affective', 'f_dancing_neutral']
SEATED = ['m_sit_chair_idle_relaxed_01', 'm_sit_table_idle_neutral_02', 'm_sit_table_idle_relaxed_01', 'm_sit_table_gestic_shrug_01', 'm_sit_table_gestic_thoughtful']


def turn_bones(rig, turns):
    """Turns each named bone (Rocketbox's 'Bip01 <name>') by its degrees about a world axis through its head, one after the other, the bones under it following."""
    for name, axis, degrees in turns:
        bone = rig.pose.bones[f'Bip01 {name}']
        whole = rig.matrix_world @ bone.matrix
        head = whole.translation.copy()
        about = Matrix.Translation(head) @ Matrix.Rotation(math.radians(degrees), 4, Vector(axis)) @ Matrix.Translation(-head)
        bone.matrix = rig.matrix_world.inverted() @ about @ whole
        bpy.context.view_layer.update()


def shift_bones(rig, shifts):
    """Moves each named bone (Rocketbox's 'Bip01 <name>') by its offset (world, m) without turning it, the bones under it following."""
    for name, offset in shifts:
        bone = rig.pose.bones[f'Bip01 {name}']
        bone.matrix = rig.matrix_world.inverted() @ Matrix.Translation(Vector(offset)) @ rig.matrix_world @ bone.matrix
        bpy.context.view_layer.update()


def head_of(rig, name):
    """A bone's head as posed (world, m)."""
    return rig.matrix_world @ rig.pose.bones[f'Bip01 {name}'].head


def aim(rig, name, end, target):
    """Turns a bone about its head so that the bone after it (`end`, its head) lies towards `target` (world, m), the bones under it following."""
    bone = rig.pose.bones[f'Bip01 {name}']
    head = head_of(rig, name)
    turn = (head_of(rig, end) - head).rotation_difference(target - head)
    whole = rig.matrix_world @ bone.matrix
    about = Matrix.Translation(head) @ turn.to_matrix().to_4x4() @ Matrix.Translation(-head)
    bone.matrix = rig.matrix_world.inverted() @ about @ whole
    bpy.context.view_layer.update()


def skin_of(rig, body, prefixes):
    """The posed body's points (world, m) skinned more than half to the bones whose names start with one of `prefixes` ('Bip01 …')."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = body.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    names = {g.index: g.name for g in body.vertex_groups}
    out = []
    for v, posed in zip(body.data.vertices, mesh.vertices):
        if sum(g.weight for g in v.groups if names[g.group].startswith(prefixes)) > 0.5:
            out.append(body.matrix_world @ posed.co)
    evaluated.to_mesh_clear()
    return out


# how high a forearm lying on a table holds its bones' line over the tabletop (m: half a forearm's thickness)
FOREARM = 0.035


def lay_arm(rig, side, rest, reach, top, centre, radius, keep_left_of=None, lift=0.0):
    """Lays the arm of `side` on the tabletop at `top`: the elbow on it at the upper arm's length
    from the shoulder, the forearm on it towards `rest` (world, its point that should lie
    `reach` of the forearm's length from the elbow), the elbow on the table (within `radius` of
    `centre`) and, where given, to the left of `keep_left_of`'s x."""
    shoulder = head_of(rig, f'{side} UpperArm')
    upper = (head_of(rig, f'{side} Forearm') - shoulder).length
    fore = (head_of(rig, f'{side} Hand') - head_of(rig, f'{side} Forearm')).length
    z = top + FOREARM + lift
    drop = shoulder.z - z
    flat = math.sqrt(max(1e-6, upper * upper - drop * drop)) if drop < upper else 0.0
    best, cost = None, 1e9
    for k in range(180):
        phi = 2 * math.pi * k / 180
        elbow = Vector((shoulder.x + flat * math.cos(phi), shoulder.y + flat * math.sin(phi), z))
        off = Vector((rest.x - elbow.x, rest.y - elbow.y)).length
        c = (off - reach * fore) ** 2
        if Vector((elbow.x - centre.x, elbow.y - centre.y)).length > radius - 0.03:
            c += 1
        if keep_left_of is not None and elbow.x < keep_left_of + 0.05:
            c += 1
        if c < cost:
            best, cost = elbow, c
    along = Vector((rest.x - best.x, rest.y - best.y, 0)).normalized()
    hand = best + along * fore
    aim(rig, f'{side} UpperArm', f'{side} Forearm', best)
    aim(rig, f'{side} Forearm', f'{side} Hand', hand)
    return best, hand


def slump(rig, body, spec):
    """The drunk slumped over his table, posed bone by bone from sitting at it (the figure faces
    -y, its left is +x; the table's top `top` m over the seat, its middle `ahead` m before the
    pelvis, `radius` m round): the legs apart and the feet splayed, the shoulders dropped, the
    trunk folded forward from the hips with the back rounded until the head, turned on its side,
    rests its cheek on the left forearm, which lies folded on the tabletop under it; the right arm
    lies limp across the table, reaching for the glass he knocked over. The fold is found so the
    head touches the arm, the arms laid so they lie on the wood, never through it. Prints the contacts."""
    pelvis = head_of(rig, 'Pelvis')
    top = pelvis.z - 0.1 + spec['top']
    centre = Vector((pelvis.x, pelvis.y - spec['ahead'], top))
    turn_bones(rig, [('L Thigh', (0, 0, 1), 14), ('R Thigh', (0, 0, 1), -14), ('L Foot', (0, 0, 1), 24), ('R Foot', (0, 0, 1), -26),
                     ('L Clavicle', (0, 1, 0), 8), ('R Clavicle', (0, 1, 0), -8)])
    start = {b.name: b.matrix_basis.copy() for b in rig.pose.bones}

    def fold(angle, rest_z):
        for b in rig.pose.bones:
            b.matrix_basis = start[b.name]
        bpy.context.view_layer.update()
        turn_bones(rig, [('Spine', (1, 0, 0), angle * 0.45), ('Spine1', (1, 0, 0), angle * 0.3), ('Spine2', (1, 0, 0), angle * 0.25), ('Neck', (1, 0, 0), 22)])
        # the head turned on its side about the neck's line, the face towards the right arm
        neck = head_of(rig, 'Neck')
        line = (head_of(rig, 'Head') - neck).normalized()
        turn_bones(rig, [('Head', tuple(line), -80)])
        cheek = min(skin_of(rig, body, ('Bip01 Head',)), key=lambda p: p.z)
        return cheek.z - rest_z, cheek

    rest_z = top + 2 * FOREARM
    for _ in range(3):
        lo, hi = 10.0, 85.0
        for _ in range(14):
            mid = (lo + hi) / 2
            gap, cheek = fold(mid, rest_z)
            lo, hi = (mid, hi) if gap > 0 else (lo, mid)
        gap, cheek = fold(lo, rest_z)
        reach_to = centre + Vector((-0.12, -0.08, 0))
        for side, rest, reach, left_of in (('L', cheek, 0.62, cheek.x), ('R', reach_to, 1.0, None)):
            # laid, then lifted by however far its skin went into the wood, until it lies on it
            lift = 0.0
            for _ in range(4):
                lay_arm(rig, side, rest, reach, top, centre, spec['radius'], keep_left_of=left_of, lift=lift)
                low = min(p.z for p in skin_of(rig, body, (f'Bip01 {side} Fore', f'Bip01 {side} Hand', f'Bip01 {side} Finger')))
                if abs(low - top) < 0.003:
                    break
                lift += top - low + 0.001
        # the arm under the cheek as it lies: the head rests on its top, never in it
        arm = [p for p in skin_of(rig, body, ('Bip01 L Fore', 'Bip01 L Hand', 'Bip01 L Finger')) if Vector((p.x - cheek.x, p.y - cheek.y)).length < 0.07]
        under = max((p.z for p in arm), default=rest_z)
        if abs(under - rest_z) < 0.004:
            break
        rest_z = under + 0.002
    low = min(p.z for p in skin_of(rig, body, ('Bip01 L Fore', 'Bip01 L Hand', 'Bip01 L Finger', 'Bip01 R Fore', 'Bip01 R Hand', 'Bip01 R Finger')))
    cheek = min(skin_of(rig, body, ('Bip01 Head',)), key=lambda p: p.z)
    right = head_of(rig, 'R Hand')
    print('SLUMP fold', round(lo, 1), 'table top', round(top, 3), 'arms lowest', round(low, 3), 'cheek', round(cheek.z, 3), 'arm under cheek', round(rest_z, 3),
          'right hand from the table middle (m, x and forward)', round(right.x - centre.x, 3), round(centre.y - right.y, 3))
    return top


def lean_back(rig, body, spec):
    """Somebody leaning with their back at a wall (the figure faces -y, the wall behind it): the
    whole body tilted `back` degrees onto its shoulders from the heel that stands, the head upright
    again, the left knee bent so far that its sole stands against the wall, the left hand on the
    belt, the right one round a glass held low before the belly (see hold). Prints where the wall is, its distance behind the origin (m), for the scene that sets them there."""
    foot = head_of(rig, 'R Foot')
    about = Matrix.Translation(foot) @ Matrix.Rotation(math.radians(-spec['back']), 4, 'X') @ Matrix.Translation(-foot)
    pelvis = rig.pose.bones['Bip01 Pelvis']
    pelvis.matrix = rig.matrix_world.inverted() @ about @ rig.matrix_world @ pelvis.matrix
    bpy.context.view_layer.update()
    turn_bones(rig, [('R Foot', (1, 0, 0), spec['back']), ('Neck', (1, 0, 0), spec['back'] * 0.5), ('Head', (1, 0, 0), spec['back'] * 0.8 + 6)])
    wall = max(p.y for p in skin_of(rig, body, ('Bip01 Spine', 'Bip01 Pelvis')))
    hip, knee, ankle = (head_of(rig, f'L {n}') for n in ('Thigh', 'Calf', 'Foot'))
    thigh, shin = (knee - hip).length, (ankle - knee).length
    # the ankle a boot's sole off the wall, a hand's breadth under the other knee: the knee where both reach it, forward and a little out
    sole = Vector((hip.x + 0.02, wall - 0.118, foot.z + 0.27))
    way = sole - hip
    far = min(way.length, (thigh + shin) * 0.995)
    way.normalize()
    along = (thigh ** 2 - shin ** 2 + far ** 2) / (2 * far)
    out = Vector((0.25, -1, 0))
    out = (out - way * out.dot(way)).normalized()
    aim(rig, 'L Thigh', 'L Calf', hip + way * along + out * math.sqrt(max(0.0, thigh ** 2 - along ** 2)))
    aim(rig, 'L Calf', 'L Foot', sole)
    # the sole flat on the wall, the toes down and a little out (the toe joint lies closer to the sole than the ankle)
    aim(rig, 'L Foot', 'L Toe0', head_of(rig, 'L Foot') + Vector((0.12, 0.6, -0.85)))
    belt = head_of(rig, 'Pelvis') + Vector((0.17, -0.13, 0.06))
    reach(rig, 'L', belt, Vector((-0.35, -0.2, -0.9)), Vector((-0.8, 0.55, 0)), Vector((1, 0.5, 0)), (25, 30, 20))
    glass = head_of(rig, 'Pelvis') + Vector((-0.13, -0.33, 0.2))
    reach(rig, 'R', glass, Vector((0.4, -0.9, 0.1)), Vector((0.9, 0.4, 0)), Vector((-1, 0.6, -0.3)), (42, 48, 30))
    rig['glass'] = tuple(glass)
    pelvis_at = head_of(rig, 'Pelvis')
    print('LEANS wall', round(wall - pelvis_at.y, 3), 'm behind the pelvis, sole', round(max(p.y for p in skin_of(rig, body, ('Bip01 L Foot', 'Bip01 L Toe'))) - wall, 3), 'm into it')


def level(rig):
    """The right arm stretched out ahead at the height of the shoulder, a gun's grip in the fist (the figure faces -y), the head a little down behind it (see hold)."""
    grip = head_of(rig, 'R UpperArm') + Vector((0.1, -0.54, -0.03))
    reach(rig, 'R', grip, Vector((0.08, -1, 0)), Vector((1, 0.08, 0)), Vector((-0.6, 0.2, -1)), (62, 70, 35))
    turn_bones(rig, [('Head', (1, 0, 0), 5)])
    rig['glass'] = tuple(grip)


def hold(rig, side):
    """Where the hand of `side` holds a thing (world space, m): between the palm's root and the fingers, a little inside it, or where the hand was laid round it (see lean_back)."""
    if side == 'R' and rig.get('glass'):
        return Vector(rig['glass'])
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

    def revolver(at):
        """A big old revolver, 30 cm, its muzzle towards -y: a barrel under a rib, a drum, a frame, a guard, a hammer and a wooden grip in the fist at `at`."""
        mesh = bpy.data.meshes.new('revolver')
        bm = bmesh.new()
        slots = [material('extra_gunmetal', (0.12, 0.125, 0.13), 0.38, 0.9), material('extra_grip', (0.16, 0.08, 0.04), 0.6)]

        def part(make, place, slot, **size):
            before = len(bm.faces)
            make(bm, matrix=Matrix.Translation(at) @ place, **size)
            for f in list(bm.faces)[before:]:
                f.material_index = slot

        def block(x, y, z, slot, w, d, h, tilt=0):
            part(bmesh.ops.create_cube, Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(tilt), 4, 'X') @ Matrix.Diagonal((w, d, h, 1)), slot, size=1)

        def rod(y, z, slot, r, d, sides=20):
            part(bmesh.ops.create_cone, Matrix.Translation((0, y, z)) @ Matrix.Rotation(math.radians(90), 4, 'X'), slot, cap_ends=True, segments=sides, radius1=r, radius2=r, depth=d)

        rod(-0.17, 0.082, 0, 0.0115, 0.17)
        rod(-0.257, 0.082, 0, 0.0135, 0.012)
        rod(-0.13, 0.062, 0, 0.006, 0.08)
        block(0, -0.165, 0.096, 0, 0.007, 0.17, 0.007)
        block(0, -0.247, 0.104, 0, 0.004, 0.014, 0.012)
        rod(-0.05, 0.072, 0, 0.0225, 0.05, 6)
        block(0, -0.05, 0.099, 0, 0.012, 0.09, 0.008)
        block(0, -0.048, 0.046, 0, 0.012, 0.086, 0.01)
        block(0, 0.004, 0.066, 0, 0.024, 0.034, 0.066)
        block(0, 0.026, 0.1, 0, 0.007, 0.012, 0.026, 30)
        block(0, -0.034, 0.02, 0, 0.008, 0.05, 0.004)
        block(0, -0.059, 0.032, 0, 0.008, 0.004, 0.026)
        block(0, -0.028, 0.032, 0, 0.005, 0.005, 0.02, 15)
        block(0, 0.012, -0.012, 1, 0.029, 0.04, 0.11, 12)
        block(0, 0.026, -0.066, 1, 0.033, 0.05, 0.02, 12)
        bm.to_mesh(mesh)
        bm.free()
        for mat in slots:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new('revolver', mesh)
        bpy.context.scene.collection.objects.link(obj)
        made.append(obj)

    for kind, side in holds:
        at = hold(rig, side)
        if kind == 'revolver':
            revolver(at)
            continue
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


def turn_whole(rig, name, turn):
    """Turns a bone by the quaternion `turn` (world) about its head, the bones under it following."""
    bone = rig.pose.bones[f'Bip01 {name}']
    head = head_of(rig, name)
    about = Matrix.Translation(head) @ turn.to_matrix().to_4x4() @ Matrix.Translation(-head)
    bone.matrix = rig.matrix_world.inverted() @ about @ rig.matrix_world @ bone.matrix
    bpy.context.view_layer.update()


def reach(rig, side, target, fingers, palm, elbow, curl):
    """Lays the hand of `side` round what it holds at `target` (world, m): the hand from its wrist
    along `fingers`, its palm facing `palm`, `target` in the crook of its fingers; the arm bent to
    that wrist between shoulder, elbow and wrist as joints (a Rocketbox bone's own tail lies nowhere
    near the next joint, so Blender's IK would miss), its elbow out towards `elbow`; each finger's
    three joints bent by `curl` (degrees) into the palm."""
    fingers = fingers.normalized()
    palm = (palm - fingers * palm.dot(fingers)).normalized()
    shoulder, was, wrist = (head_of(rig, f'{side} {n}') for n in ('UpperArm', 'Forearm', 'Hand'))
    upper, fore = (was - shoulder).length, (wrist - was).length
    knuckles = (head_of(rig, f'{side} Finger2') - wrist).length
    goal = target - fingers * (knuckles + 0.012) - palm * 0.028
    way = goal - shoulder
    far = min(way.length, (upper + fore) * 0.995)
    way.normalize()
    if (goal - shoulder).length > far + 1e-4:
        print('REACH short by', side, round((goal - shoulder).length - far, 3))
    along = (upper ** 2 - fore ** 2 + far ** 2) / (2 * far)
    out = (elbow - way * elbow.dot(way)).normalized()
    joint = shoulder + way * along + out * math.sqrt(max(0.0, upper ** 2 - along ** 2))
    aim(rig, f'{side} UpperArm', f'{side} Forearm', joint)
    aim(rig, f'{side} Forearm', f'{side} Hand', shoulder + way * far)
    wrist = head_of(rig, f'{side} Hand')
    aim(rig, f'{side} Hand', f'{side} Finger2', wrist + fingers)
    # the hand rolled about its length until its palm faces as asked: across it from the little finger's knuckle to the index's
    across = head_of(rig, f'{side} Finger1') - head_of(rig, f'{side} Finger4')
    faces = across.cross(fingers) if side == 'R' else fingers.cross(across)
    faces = (faces - fingers * faces.dot(fingers)).normalized()
    turn_whole(rig, f'{side} Hand', Quaternion(fingers, math.atan2(faces.cross(palm).dot(fingers), faces.dot(palm))))
    bend = tuple(fingers.cross(palm))
    turn_bones(rig, [(f'{side} Finger{k}{joint}', bend, degrees) for k in range(1, 5) for joint, degrees in zip(('', '1', '2'), curl)])


# the strings' instruments (m): the body's length, its half widths along it from the tail (shares
# of the length, the lower bout, the waist, the upper bout), the ribs' half height and the
# arching's, the neck's length and the scroll's radius; a violin 356 mm, a viola 400 mm, a cello 755 mm
STRINGS = {
    'violin': dict(length=0.356, widths=[(0.0, 0.0), (0.04, 0.07), (0.24, 0.103), (0.44, 0.08), (0.55, 0.056), (0.66, 0.07), (0.8, 0.083), (0.95, 0.06), (1.0, 0.0)], ribs=0.015, arch=0.008, neck=0.26, scroll=0.018),
    'viola': dict(length=0.4, widths=[(0.0, 0.0), (0.04, 0.08), (0.24, 0.118), (0.44, 0.09), (0.55, 0.063), (0.66, 0.08), (0.8, 0.094), (0.95, 0.068), (1.0, 0.0)], ribs=0.018, arch=0.009, neck=0.28, scroll=0.02),
    'cello': dict(length=0.755, widths=[(0.0, 0.0), (0.04, 0.15), (0.24, 0.22), (0.44, 0.17), (0.55, 0.12), (0.66, 0.15), (0.8, 0.172), (0.95, 0.125), (1.0, 0.0)], ribs=0.06, arch=0.02, neck=0.46, scroll=0.035),
}


# how far a cello's endpin holds its body off the floor (m, along the instrument)
CELLO_PIN = 0.4


def varnished(h, w, seed):
    """Varnished maple and spruce: an amber varnish over the wood, the flames across its grain and fine lines along it, worn lighter where a hand rubs it; color and height."""
    v, u = (np.mgrid[0:h, 0:w] + 0.5) / np.array([h, w])[:, None, None]
    wobble = dress.fbm(h, w, 6, seed)
    lines = 0.5 + 0.5 * np.sin(v * 320 + wobble * 12)
    flame = 0.5 + 0.5 * np.sin(u * 70 + wobble * 6)
    base = np.array((0.42, 0.15, 0.04))[None, None] * (0.8 + 0.25 * flame[..., None]) * (0.9 + 0.12 * lines[..., None])
    rub = dress.smooth(0.65, 0.85, dress.fbm(h, w, 5, seed + 1))
    rgb = base * (1 + 0.35 * rub[..., None])
    return np.clip(rgb, 0, 1), lines * 0.2 + flame * 0.15


def instrument(kind, tail, along, top, wood, ebony, hair, iron):
    """A strings' instrument as `kind` (STRINGS) is built: its body lofted from its outline from
    `tail` along `along`, its top facing `top`, arched; its neck, scroll and pegbox in `wood`, the
    fingerboard, the tailpiece and (a violin's and a viola's) the chin rest in `ebony`, the strings
    in `iron`, a cello's endpin; objects in world space."""
    spec = STRINGS[kind]
    length = spec['length']
    side = along.cross(top).normalized()
    made = []

    def half(t):
        pts = spec['widths']
        for (t0, w0), (t1, w1) in zip(pts, pts[1:]):
            if t0 <= t <= t1:
                f = (t - t0) / (t1 - t0)
                f = f * f * (3 - 2 * f)
                return w0 + (w1 - w0) * f
        return 0.0

    def obj(name, verts, faces, uvs, mat):
        made.append(dress.mesh_object(name, verts, faces, uvs, mat, [{} for _ in verts]))

    # the body: slices along it, each round its edge (ribs straight, top and back arched)
    slices, around = 28, 20
    verts, faces, uvs = [], [], []
    for i in range(slices + 1):
        t = 0.005 + 0.99 * i / slices
        hw = max(0.004, half(t))
        for k in range(around):
            ang = 2 * math.pi * k / around
            c, s = math.cos(ang), math.sin(ang)
            height = spec['ribs'] + spec['arch'] * (1 - abs(c) ** 2)
            verts.append(tail + along * (t * length) + side * (hw * c) + top * (height * (1 if s >= 0 else -1) * min(1.0, abs(s) * 3)))
    for i in range(slices):
        for k in range(around):
            k1 = (k + 1) % around
            faces.append((i * around + k, i * around + k1, (i + 1) * around + k1, (i + 1) * around + k))
            uvs += [(i / slices, k / around), (i / slices, (k + 1) / around), ((i + 1) / slices, (k + 1) / around), ((i + 1) / slices, k / around)]
    for end, base in ((0, 0), (slices, slices * around)):
        centre = len(verts)
        verts.append(tail + along * ((0.005 if end == 0 else 0.995) * length))
        for k in range(around):
            k1 = (k + 1) % around
            faces.append((base + k1, base + k, centre) if end == 0 else (base + k, base + k1, centre))
            uvs += [(0.5, 0.5)] * 3
    obj(f'{kind}-body', verts, faces, uvs, wood)
    lift = spec['ribs'] + spec['arch']
    neck_start = tail + along * (length - 0.01)
    # the neck and the pegbox, then the scroll at its end
    n = spec['neck']
    v, f, u = dress.tube(neck_start + top * (lift * 0.6), along, n, spec['scroll'] * 0.55, sides=8, rings=4, taper=0.2)
    obj(f'{kind}-neck', v, f, u, wood)
    v, f, u = dress.tube(neck_start + along * n + top * (lift * 0.6) - side * spec['scroll'] * 0.5, side, spec['scroll'], spec['scroll'], sides=14, rings=2)
    obj(f'{kind}-scroll', v, f, u, wood)
    # the fingerboard over the top from the neck back over the body
    board = length * 0.42
    v, f, u = dress.tube(tail + along * (length - board * 0.75) + top * (lift + 0.006), along, board + n * 0.85, spec['scroll'] * 0.6, sides=6, rings=2, taper=0.3)
    obj(f'{kind}-board', v, f, u, ebony)
    # the tailpiece at the tail, the strings from it over the bridge to the nut
    v, f, u = dress.tube(tail + along * (length * 0.03) + top * (lift + 0.004), along, length * 0.2, spec['scroll'] * 0.5, sides=6, rings=1, taper=-0.3)
    obj(f'{kind}-tail', v, f, u, ebony)
    for s_ in (-1.5, -0.5, 0.5, 1.5):
        start = tail + along * (length * 0.23) + top * (lift + 0.008) + side * (s_ * spec['scroll'] * 0.18)
        end = tail + along * (length + n * 0.9) + top * (lift * 0.6 + spec['scroll'] * 0.55) + side * (s_ * spec['scroll'] * 0.1)
        v, f, u = dress.tube(start, (end - start).normalized(), (end - start).length, 0.0007, sides=4, rings=1, cap=False)
        obj(f'{kind}-string', v, f, u, iron)
    # the bridge standing on the top between the waist's notches
    v, f, u = dress.tube(tail + along * (length * 0.42) + top * lift - side * spec['scroll'] * 0.5, side, spec['scroll'], 0.004 * length / 0.356, sides=4, rings=1)
    obj(f'{kind}-bridge', v, f, u, hair)
    if kind == 'cello':
        v, f, u = dress.tube(tail, -along, CELLO_PIN, 0.006, sides=8, rings=1, taper=0.5)
        obj('cello-pin', v, f, u, iron)
    else:
        v, f, u = dress.disc(tail + along * 0.03 + top * (lift + 0.004) + side * 0.03, top, 0.03, 0.01)
        obj(f'{kind}-chin', v, f, u, ebony)
    return made


def bow(frog, tip, top, wood, hair):
    """A bow from its frog (at the hand) to its tip: the stick a hair over its hair, both thin."""
    along = (tip - frog)
    made = []
    v, f, u = dress.tube(frog + top * 0.012, along.normalized(), along.length, 0.004, sides=6, rings=2, taper=0.4)
    made.append(dress.mesh_object('bow-stick', v, f, u, wood, [{} for _ in v]))
    v, f, u = dress.tube(frog, along.normalized(), along.length, 0.0025, sides=4, rings=1)
    made.append(dress.mesh_object('bow-hair', v, f, u, hair, [{} for _ in v]))
    v, f, u = dress.tube(frog - along.normalized() * 0.01, along.normalized(), 0.05, 0.009, sides=6, rings=1)
    made.append(dress.mesh_object('bow-frog', v, f, u, wood, [{} for _ in v]))
    return made


def play(rig, kind, bone_at, save):
    """A seated player of `kind` ('violin', 'viola', 'cello') with the instrument where a player
    holds it: a violin's or a viola's on the left collarbone under the chin, pointing forward and
    to the left, the left hand on its neck; a cello's between the knees, spread, standing on its
    pin, leaning back to the left shoulder, the left hand on its neck; the right hand on the bow
    across the strings by the bridge. The hands set by reach(); the instrument and the bow as
    objects in world space (the figure faces -y, its left is +x)."""
    forward, left, up = Vector((0, -1, 0)), Vector((1, 0, 0)), Vector((0, 0, 1))
    wood = dress.material(f'{kind}_wood', *varnished(256, 256, 301), strength=1.5, roughness=0.28, save=save)
    ebony = dress.material(f'{kind}_ebony', *dress.composite(64, 128, 302, (0.03, 0.025, 0.02)), strength=1, roughness=0.35, save=save)
    hair = dress.material(f'{kind}_hair', *dress.fabric(32, 128, 303, (0.85, 0.82, 0.74)), strength=1, roughness=0.7, save=save)
    iron = dress.material(f'{kind}_steel', *dress.composite(32, 64, 304, (0.7, 0.7, 0.68)), strength=1, roughness=0.3, metallic=0.9, save=save)
    if kind == 'cello':
        turn_bones(rig, [('L Thigh', (0, 0, 1), 24), ('R Thigh', (0, 0, 1), -24), ('Spine1', (1, 0, 0), 14), ('Head', (0, 1, 0), -8)])
        pelvis = bone_at('Pelvis')
        pin = Vector((pelvis.x, pelvis.y, 0)) + forward * 0.54
        shoulder = bone_at('L UpperArm')
        along = ((shoulder + forward * 0.09 - left * 0.05 + up * 0.1) - pin).normalized()
        top = (forward - along * forward.dot(along)).normalized()
        tail = pin + along * CELLO_PIN
        spec = STRINGS[kind]
        # the left hand before the neck, its fingers across the strings and pressing them
        reach(rig, 'L', tail + along * (spec['length'] + spec['neck'] * 0.45) + top * 0.02, -left - up * 0.15, -top, left - up * 0.4, (35, 45, 30))
        # the bow between the bridge and the fingerboard
        bridge = tail + along * (spec['length'] * 0.63) + top * 0.09
    else:
        turn_bones(rig, [('Head', (0, 1, 0), -14), ('Head', (0, 0, 1), 12)])
        neck = bone_at('Neck')
        along = (forward * 0.85 + left * 0.5 - up * 0.08).normalized()
        top = (up + -left * 0.35)
        top = (top - along * top.dot(along)).normalized()
        tail = neck + left * 0.06 + forward * 0.04 - up * 0.05
        spec = STRINGS[kind]
        # the left hand under the neck and up its far side, its fingers bent over the strings
        reach(rig, 'L', tail + along * (spec['length'] + spec['neck'] * 0.55) + top * 0.01, top + along * 0.25, along.cross(top) * (-1 if along.cross(top).dot(left) > 0 else 1), -up, (30, 60, 40))
        bridge = tail + along * (spec['length'] * 0.42) + top * 0.035
    side = along.cross(top).normalized()
    if side.dot(left) > 0:
        side = -side
    frog = bridge + side * (0.24 if kind != 'cello' else 0.17) + top * 0.01
    # the bow hand over the stick at the frog, palm down, its fingers falling over it
    reach(rig, 'R', frog + top * 0.012, -side * 0.75 + along * (0.45 if kind != 'cello' else -0.35) - top * 0.2, -top, -left - up * 0.6, (25, 35, 25))
    made = instrument(kind, tail, along, top, wood, ebony, hair, iron)
    made += bow(frog, bridge - side * (0.5 if kind != 'cello' else 0.45), top, wood, hair)
    return made
