"""
Atlas exporter v2 — Z-Anatomy -> web GLB with a realistic body shell + 60 muscle nodes.

Unlike v1 (muscles only), this keeps:
  · BodySurface  — 242 skin patches merged into one watertight-ish shell
  · BodyNails    — nail plates
  · BodyHair     — scalp hair, eyebrows, eyelashes
  · EyeSclera / EyeIris
  · one node per muscle slug (same names the site already uses)

All materials are flattened to simple Principled BSDFs so glTF gets clean PBR
values; the viewer restyles them at runtime (skin translucency, accent glow).

Usage:
  blender -b Startup.blend --python scripts/atlas-export-v2.py -- \
      --mapping scripts/atlas-map.json --out public/models/muscles.glb --max-tris 4000
"""

import argparse
import bmesh
import fnmatch
import json
import math
import os
import sys
import time

import bpy
from mathutils import Vector


def argv_after_double_dash():
    return sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mapping", required=True)
    parser.add_argument("--out", default="public/models/muscles.glb")
    parser.add_argument("--max-tris", type=int, default=4000)
    parser.add_argument("--body-tris", type=int, default=90000)
    parser.add_argument("--no-body", action="store_true")
    parser.add_argument("--no-draco", action="store_true")
    return parser.parse_args(argv_after_double_dash())


def tri_count(obj):
    return sum(len(poly.vertices) - 2 for poly in obj.data.polygons)


def mesh_objects():
    return [obj for obj in bpy.data.objects if obj.type == "MESH"]


def load_mapping(path):
    with open(path, "r", encoding="utf-8") as handle:
        return json.load(handle)


def resolve_patterns(patterns, objects):
    resolved = []
    for pattern in patterns:
        if any(char in pattern for char in "*?["):
            resolved.extend(obj for obj in objects if fnmatch.fnmatchcase(obj.name.lower(), pattern.lower()))
        else:
            exact = [obj for obj in objects if obj.name.lower() == pattern.lower()]
            if exact:
                resolved.extend(exact)
            else:
                print(f"  ! missing object: {pattern}", file=sys.stderr)
    seen, unique = set(), []
    for obj in resolved:
        if obj.name not in seen:
            seen.add(obj.name)
            unique.append(obj)
    return unique


def clone_objects(objects):
    copies = []
    for obj in objects:
        duplicate = obj.copy()
        duplicate.data = obj.data.copy()
        duplicate.name = f"{obj.name}__copy"
        bpy.context.scene.collection.objects.link(duplicate)
        copies.append(duplicate)
    return copies


def join_objects(objects, name):
    pieces = clone_objects(objects)
    pieces = [obj for obj in pieces if len(obj.data.polygons) > 0]
    if not pieces:
        return None
    pieces.sort(key=lambda obj: len(obj.data.polygons), reverse=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in pieces:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    joined.data.name = f"{name}-mesh"
    return joined


def make_material(name, color, rough, metallic=0.0, sheen=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    bsdf = tree.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metallic
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    tree.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def set_single_material(obj, mat):
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.material_index = 0
        poly.use_smooth = True


def weld(obj, dist):
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def decimate(obj, max_tris):
    current = tri_count(obj)
    if current <= max_tris:
        return current
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    modifier = obj.modifiers.new(name="atlas-decimate", type="DECIMATE")
    modifier.ratio = max(0.02, min(1.0, max_tris / current))
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return tri_count(obj)


def collect_body():
    """Return (skin, nails, hair, sclera, iris) object lists from the source scene."""
    skin, nails, hair, sclera, iris = [], [], [], [], []
    for obj in mesh_objects():
        names = [slot.material.name for slot in obj.material_slots if slot.material]
        collections = [collection.name for collection in obj.users_collection]
        in_regions = any(name.startswith("9: Regions of human body") for name in collections)
        if in_regions and any(name.startswith("Skin") for name in names):
            skin.append(obj)
        elif in_regions and any(name == "Nail" for name in names):
            nails.append(obj)
        elif obj.name.startswith("Hairs of") or obj.name.startswith("Eyelashes"):
            hair.append(obj)
        elif obj.name.startswith("Sclera"):
            sclera.append(obj)
        elif obj.name.startswith(("Iris", "Lens", "Cornea", "Anterior segment of eyeball")):
            iris.append(obj)
    return skin, nails, hair, sclera, iris


def gltf_center(obj):
    """World-space bbox center/size converted from Blender Z-up to glTF Y-up."""
    corners = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    mn = Vector((min(c[i] for c in corners) for i in range(3)))
    mx = Vector((max(c[i] for c in corners) for i in range(3)))
    center = (mn + mx) / 2
    size = mx - mn
    return (
        [round(center.x, 4), round(center.z, 4), round(-center.y, 4)],
        [round(size.x, 4), round(size.z, 4), round(size.y, 4)],
    )


def export(args):
    started = time.time()
    mapping = load_mapping(args.mapping)
    objects = mesh_objects()
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)

    mats = {
        "muscle": make_material("MUSCLE", (0.42, 0.085, 0.070), 0.52, sheen=0.25),
        "skin": make_material("SKIN", (0.700, 0.430, 0.330), 0.58, sheen=0.35),
        "nail": make_material("NAIL", (0.760, 0.560, 0.470), 0.38, sheen=0.6),
        "hair": make_material("HAIR", (0.030, 0.021, 0.016), 0.62),
        "sclera": make_material("SCLERA", (0.780, 0.750, 0.720), 0.28),
        "iris": make_material("IRIS", (0.090, 0.045, 0.025), 0.22),
    }

    exported = []
    nodes = []

    # --- muscles -----------------------------------------------------------
    used = set()
    for slug, patterns in mapping.items():
        matched = resolve_patterns(patterns, objects)
        if not matched:
            print(f"  ! {slug}: no match, skipped", file=sys.stderr)
            continue
        overlap = [obj.name for obj in matched if obj.name in used]
        if overlap:
            matched = [obj for obj in matched if obj.name not in used] + clone_objects(
                [obj for obj in matched if obj.name in used]
            )
        used.update(obj.name for obj in matched)
        joined = join_objects(matched, slug)
        if joined is None:
            print(f"  ! {slug}: zero faces, skipped", file=sys.stderr)
            continue
        tris = decimate(joined, args.max_tris)
        set_single_material(joined, mats["muscle"])
        joined["atlasKind"] = "muscle"
        joined["slug"] = slug
        center, size = gltf_center(joined)
        exported.append(joined)
        nodes.append({"slug": slug, "triangles": tris, "center": center, "size": size})

    body = {}

    # --- body shell --------------------------------------------------------
    if not args.no_body:
        skin, nails, hair, sclera, iris = collect_body()
        print(
            f"  body parts: skin={len(skin)} nails={len(nails)} hair={len(hair)} "
            f"sclera={len(sclera)} iris={len(iris)}"
        )

        def build(parts, name, mat, weld_dist=0.0, max_tris=0, kind="body"):
            joined = join_objects(parts, name)
            if joined is None:
                return None
            if weld_dist:
                weld(joined, weld_dist)
            tris = decimate(joined, max_tris) if max_tris else tri_count(joined)
            set_single_material(joined, mat)
            joined["atlasKind"] = kind
            center, size = gltf_center(joined)
            exported.append(joined)
            body[name] = {"triangles": tris, "center": center, "size": size}
            return joined

        build(skin, "BodySurface", mats["skin"], weld_dist=0.0006, max_tris=args.body_tris)
        build(nails, "BodyNails", mats["nail"], weld_dist=0.0002)
        build(hair, "BodyHair", mats["hair"], weld_dist=0.0)
        build(sclera, "EyeSclera", mats["sclera"], weld_dist=0.0001)
        build(iris, "EyeIris", mats["iris"], weld_dist=0.0001)

    print(f"  joined in {time.time() - started:.1f}s, {len(exported)} nodes")

    # Remove every mesh that was not merged into an exported node; `join()` can
    # leave source objects behind, and they would silently inflate the GLB.
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj not in exported:
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in exported:
        obj.select_set(True)
    if exported:
        bpy.context.view_layer.objects.active = exported[0]

    os.makedirs(os.path.dirname(os.path.abspath(args.out)) or ".", exist_ok=True)
    export_kwargs = dict(
        filepath=args.out,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_extras=True,
        export_skins=False,
        export_morph=False,
    )
    if not args.no_draco:
        export_kwargs.update(
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
        )
    bpy.ops.export_scene.gltf(**export_kwargs)

    total = sum(node["triangles"] for node in nodes) + sum(item["triangles"] for item in body.values())
    sidecar = os.path.splitext(args.out)[0] + "-nodes.json"
    with open(sidecar, "w", encoding="utf-8") as handle:
        json.dump(
            {
                "kind": "exercise.atlas.nodes",
                "version": 2,
                "source": "Z-Anatomy (CC BY-SA 4.0)",
                "generator": "scripts/atlas-export-v2.py",
                "units": "meters",
                "yUp": True,
                "height": 1.709,
                "maxTriangles": args.max_tris,
                "totalTriangles": total,
                "body": body,
                "nodes": sorted(nodes, key=lambda node: node["slug"]),
            },
            handle,
            ensure_ascii=False,
            indent=2,
        )
        handle.write("\n")

    size_mb = os.path.getsize(args.out) / (1024 * 1024)
    print(
        f"\n✓ {args.out}: {len(nodes)} muscles + {len(body)} body nodes, "
        f"{total} tris, {size_mb:.2f} MB, {time.time() - started:.1f}s"
    )
    print(f"✓ sidecar {sidecar}")


def main():
    export(parse_args())


main()
