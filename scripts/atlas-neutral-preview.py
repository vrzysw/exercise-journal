"""Fast body-shell preview: flatten external genitalia, export skin shell only.

Iteration tool for the neutral body. Vertex order matters: we join + weld the
242 skin patches FIRST, then reshape, so smoothing can cross patch seams.
Writes .cache/blender/out/neutral-preview.glb (no draco, no rig).

  blender -b Startup.blend --python scripts/atlas-neutral-preview.py -- --push 0.03 --smooth 12
"""

import argparse
import sys

import bpy
from mathutils import Vector


def args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--push", type=float, default=0.030)
    parser.add_argument("--target-y", type=float, default=-0.088)
    parser.add_argument("--smooth", type=int, default=12)
    parser.add_argument("--rings", type=int, default=2)
    return parser.parse_args(argv)


def skin_objects():
    result = []
    for obj in bpy.data.objects:
        if obj.type != "MESH":
            continue
        names = [slot.material.name for slot in obj.material_slots if slot.material]
        collections = [collection.name for collection in obj.users_collection]
        if any(name.startswith("9: Regions of human body") for name in collections) and any(
            name.startswith("Skin") for name in names
        ):
            result.append(obj)
    return result


def join_skin():
    copies = []
    for obj in skin_objects():
        duplicate = obj.copy()
        duplicate.data = obj.data.copy()
        duplicate.name = f"{obj.name}__preview"
        bpy.context.scene.collection.objects.link(duplicate)
        copies.append(duplicate)
    copies.sort(key=lambda item: len(item.data.polygons), reverse=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in copies:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = copies[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = "BodySurface"

    import bmesh

    bm = bmesh.new()
    bm.from_mesh(joined.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0006)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(joined.data)
    bm.free()
    joined.data.update()
    return joined


def reshape(joined, config):
    mesh = joined.data
    mw = joined.matrix_world.copy()
    inv = mw.inverted()

    # 1) the bulge: front of the pelvis, centred on the midline
    bulge = []
    for vertex in mesh.vertices:
        world = mw @ vertex.co
        if world.y < -0.075 and abs(world.x) < 0.055 and 0.695 < world.z < 0.865:
            bulge.append(vertex.index)
    if not bulge:
        print("  ! no bulge vertices found")
        return 0

    # 2) push the bulge back toward the pubic plane, with a soft falloff so the
    #    tip flattens most and the root stays put.
    for index in bulge:
        vertex = mesh.vertices[index]
        world = mw @ vertex.co
        depth = min(1.0, (-world.y - 0.075) / 0.04)
        world.y = min(world.y + config.push * (0.35 + 0.65 * depth), config.target_y)
        vertex.co = inv @ world

    # 3) widen the smoothing mask to a couple of rings so the flat patch blends
    #    into the pubic mound instead of ending in a crease.
    neighbours = [[] for _ in mesh.vertices]
    for edge in mesh.edges:
        a, b = edge.vertices
        neighbours[a].append(b)
        neighbours[b].append(a)
    mask = set(bulge)
    frontier = set(bulge)
    for _ in range(config.rings):
        nxt = set()
        for index in frontier:
            for other in neighbours[index]:
                if other not in mask:
                    nxt.add(other)
        mask |= nxt
        frontier = nxt

    for _ in range(config.smooth):
        moved = {}
        for index in mask:
            ring = neighbours[index]
            if len(ring) < 2:
                continue
            avg = Vector((0.0, 0.0, 0.0))
            for other in ring:
                avg += mesh.vertices[other].co
            avg /= len(ring)
            moved[index] = mesh.vertices[index].co.lerp(avg, 0.75)
        for index, co in moved.items():
            mesh.vertices[index].co = co
    mesh.update()
    print(f"  reshaped {len(bulge)} bulge verts, smoothed {len(mask)} verts x{config.smooth}")
    return len(bulge)


def export(joined):
    material = bpy.data.materials.new("SKIN-PREVIEW")
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.70, 0.43, 0.33, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.58
    joined.data.materials.clear()
    joined.data.materials.append(material)
    for poly in joined.data.polygons:
        poly.material_index = 0
        poly.use_smooth = True

    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj is not joined:
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.object.select_all(action="DESELECT")
    joined.select_set(True)
    bpy.context.view_layer.objects.active = joined
    bpy.ops.export_scene.gltf(
        filepath=".cache/blender/out/neutral-preview.glb",
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_animations=False,
        export_skins=False,
        export_vertex_color="NONE",
        export_all_vertex_colors=False,
    )
    print("✓ neutral-preview.glb")


def main():
    config = args()
    joined = join_skin()
    reshape(joined, config)
    export(joined)


main()
