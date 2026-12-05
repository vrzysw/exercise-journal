"""Neutral-body surgery, fast preview.

The two urogenital skin patches are a closed thin shell (outer `Skin-1` plus
inner `Skin-in`) and they are the only geometry that protrudes at the groin.
Pressing or smoothing them only moves the outline around, so we remove every
face that touches the patches, then rebuild the opening with a subdivided,
relaxed lid pinned to its rim. The result is a smooth neutral pelvis with no
external genitalia and no hole.

  blender -b Startup.blend --python scripts/atlas-neutral-preview.py -- --subdiv 2 --smooth 12
"""

import argparse
import sys

import bmesh
import bpy
from mathutils import Vector

GENITAL_OBJECTS = ("Urogenital region.l", "Urogenital region.r")
GROUP = "ATLAS_GENITAL"


def args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--subdiv", type=int, default=2)
    parser.add_argument("--smooth", type=int, default=12)
    parser.add_argument("--keep-genital", action="store_true")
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


def mark_genital(objects):
    count = 0
    for obj in objects:
        if obj.name not in GENITAL_OBJECTS:
            continue
        group = obj.vertex_groups.get(GROUP) or obj.vertex_groups.new(name=GROUP)
        group.add([vertex.index for vertex in obj.data.vertices], 1.0, "REPLACE")
        count += 1
    print(f"  marked genital patches: {count}")
    return count


def join_skin():
    parts = skin_objects()
    mark_genital(parts)
    copies = []
    for obj in parts:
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
    # Z-Anatomy 的 collection 自带旋转/缩放，必须先烘进网格，否则局部/世界坐标错位。
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = "BodySurface"

    bm = bmesh.new()
    bm.from_mesh(joined.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0006)
    bm.to_mesh(joined.data)
    bm.free()
    joined.data.update()
    return joined


def cut_and_lid(joined, subdiv, smooth_iterations):
    """把外生殖器压回骨盆：夹平前凸、收窄、再局部平滑，不删面也不加盖。"""
    mesh = joined.data
    group_index = joined.vertex_groups[GROUP].index
    genital = set()
    for vertex in mesh.vertices:
        for membership in vertex.groups:
            if membership.group == group_index and membership.weight > 0.5:
                genital.add(vertex.index)
    print(f"  genital vertices after weld: {len(genital)}")
    if not genital:
        return

    centre = Vector((0.0, 0.0, 0.0))
    for index in genital:
        centre += mesh.vertices[index].co
    centre /= len(genital)

    # 1) 前凸顶点夹到 -0.078（腹股沟平面附近），2) 向中心收窄，把阴茎形状抹掉。
    for index in genital:
        vertex = mesh.vertices[index]
        vertex.co.y = max(vertex.co.y, -0.078)
        vertex.co.x = centre.x + (vertex.co.x - centre.x) * 0.45
        vertex.co.z = centre.z + (vertex.co.z - centre.z) * 0.72

    # 3) 只在生殖器顶点内做平滑，边界顶点不动，避免和邻接皮肤裂开。
    neighbours = {index: set() for index in genital}
    for polygon in mesh.polygons:
        for index in polygon.vertices:
            if index in genital:
                neighbours[index].update(
                    other for other in polygon.vertices if other in genital and other != index
                )
    for _ in range(smooth_iterations):
        moved = {}
        for index, ring in neighbours.items():
            if len(ring) < 2:
                continue
            average = Vector((0.0, 0.0, 0.0))
            for other in ring:
                average += mesh.vertices[other].co
            average /= len(ring)
            moved[index] = mesh.vertices[index].co.lerp(average, 0.5)
        for index, coordinate in moved.items():
            mesh.vertices[index].co = coordinate

    mesh.update()
    # 重新算法线，否则凹陷处会沿用旧的正面法线，看着还是凸的。
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    band = [v.co.y for v in mesh.vertices if 0.70 < v.co.z < 0.86 and abs(v.co.x) < 0.06]
    print(f"  groin front-most y: {min(band) if band else float('nan'):.4f} ({len(band)} verts)")


def export(joined):
    material = bpy.data.materials.new("SKIN-PREVIEW")
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.70, 0.43, 0.33, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.58
    joined.data.materials.clear()
    joined.data.materials.append(material)
    for polygon in joined.data.polygons:
        polygon.material_index = 0
        polygon.use_smooth = True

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
    if not config.keep_genital:
        cut_and_lid(joined, config.subdiv, config.smooth)
    export(joined)


main()
