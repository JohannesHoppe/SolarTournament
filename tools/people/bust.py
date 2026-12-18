"""A person's bust for the game's hologram (see src/view/products.ts, bustParts): cut out of a figure
of people.py, thinned out to a budget of triangles and written as public/assets/people/<who>.bin
(see bustfile.py). Run in Blender: Blender -b <who>.blend --python bust.py -- <out.bin> <triangles>."""
import bpy, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bustfile

args = sys.argv[sys.argv.index('--') + 1:]
OUT, BUDGET = args[0], int(args[1])
# what each part of the figure is, by the name's end: its glow and its share of white (see products.ts,
# part); the eyes and brows no brighter than the skin, so a face reads as a face and not as rings of light
TONES = [('gear', 1.2, 0.15), ('eyebrow', 1.0, 0.0), ('low-poly', 0.6, 0.0), ('eyelashes', None, None), ('suit', 0.85, 0.0), ('apron', 0.85, 0.0), ('short', 1.1, 0.1), ('bob', 1.1, 0.1), ('Human', 1.0, 0.0)]
depsgraph = bpy.context.evaluated_depsgraph_get()
body = bpy.data.objects['Human']
top = max((body.matrix_world @ v.co).z for v in body.evaluated_get(depsgraph).data.vertices)
# the bust: down to the chest; the arms, held out from the shoulders, cut away; the skin only where
# nothing covers it (head and neck), so the see-through hologram shows no body under the clothes
BOTTOM, NECK, HALF_WIDTH = top - 0.62, top - 0.3, 0.23
parts = []
for obj in bpy.data.objects:
    if obj.type != 'MESH':
        continue
    tone = next(((glow, white) for key, glow, white in TONES if key in obj.name), None)
    if tone is None or tone[0] is None:
        continue
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
    mesh.transform(obj.matrix_world)
    if bustfile.cut(mesh, NECK if obj is body else BOTTOM, HALF_WIDTH):
        parts.append((obj.name, tone, mesh))
bustfile.write(OUT, parts, BUDGET)
