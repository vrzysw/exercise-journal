"""
Atlas exporter v3 — Z-Anatomy -> neutral, rigged web GLB.

v2 gave the site a realistic body shell + 60 muscle nodes. v3 adds the three
things the interactive atlas needs next:

  1. NEUTRAL BODY   the urogenital skin patches are flattened back into the
                    pelvis (no genital geometry), so the shell reads as a
                    neutral anatomical figure.
  2. ARMATURE       a 22-bone humanoid rig (pelvis → spine → neck → head,
                    clavicle/arm/leg chains) so a selected exercise can later
                    drive a standard movement.
  3. SKINNING       body shell + nails + hair + eyes use Blender's automatic
                    weights; every muscle gets distance-blended weights to its
                    two nearest bones (bone-heat is unreliable on thin, flat
                    muscle sheets).

Usage:
  blender -b Startup.blend --python scripts/atlas-export-v3.py -- \
      --mapping scripts/atlas-map.json --out .cache/blender/out/muscles-rigged.glb \
      --max-tris 4000 --neutral --rig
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
    parser.add_argument("--neutral", action="store_true")
    parser.add_argument("--rig", action="store_true")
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


# ---------------------------------------------------------------------------
# neutral body
# ---------------------------------------------------------------------------

NEUTRAL_OBJECTS = ("Urogenital region.l", "Urogenital region.r")
NEUTRAL_GROUP = "ATLAS_GENITAL"


def neutralise_body(objects):
    """Tag the urogenital skin patches so they can be removed after the join.

    Deleting them before the join rips each patch out of its own shell; the cut
    has to happen on the welded body surface, where the patches share vertices
    with the surrounding skin (see neutral_cut_lid).
    """
    count = 0
    for obj in objects:
        if obj.name not in NEUTRAL_OBJECTS:
            continue
        group = obj.vertex_groups.get(NEUTRAL_GROUP) or obj.vertex_groups.new(
            name=NEUTRAL_GROUP
        )
        group.add([vertex.index for vertex in obj.data.vertices], 1.0, "REPLACE")
        count += 1
    if not count:
        print("  ! neutral: no urogenital patches found", file=sys.stderr)
    else:
        print(f"  neutral: tagged {count} urogenital patches")
    return count


def neutral_cut_lid(joined, subdiv=2, smooth_iterations=12):
    """Retired: geometric genital removal on this 242-patch shell always tore.

    Kept as a no-op so old calls stay harmless; the neutral body is now made by
    covering the pelvis with a garment-shaped shell (make_briefs), which is
    watertight, contour-safe and never punches holes in the skin.
    """
    return


def make_briefs(name="BodyBriefs"):
    """A closed, smoothly-shaded briefs shell around the pelvis.

    Built as stacked elliptical rings so the silhouette follows hips → waist
    instead of looking like a sphere stuck on the body. It fully contains the
    urogenital patches, so no genital geometry is visible in any camera angle.
    """
    profile = [
        (0.655, 0.150, 0.112),
        (0.700, 0.160, 0.120),
        (0.760, 0.168, 0.127),
        (0.820, 0.168, 0.126),
        (0.870, 0.157, 0.119),
        (0.905, 0.143, 0.110),
    ]
    segments = 64
    bm = bmesh.new()
    rings = []
    for z, rx, ry in profile:
        ring = []
        for index in range(segments):
            angle = 2.0 * math.pi * index / segments
            ring.append(
                bm.verts.new((math.cos(angle) * rx, math.sin(angle) * ry - 0.008, z))
            )
        rings.append(ring)
    bm.verts.ensure_lookup_table()
    for lower, upper in zip(rings, rings[1:]):
        for index in range(segments):
            nxt = (index + 1) % segments
            bm.faces.new((lower[index], lower[nxt], upper[nxt], upper[index]))
    bottom = bm.verts.new((0.0, -0.008, profile[0][0] - 0.012))
    top = bm.verts.new((0.0, -0.008, profile[-1][0] + 0.008))
    for index in range(segments):
        nxt = (index + 1) % segments
        bm.faces.new((rings[0][nxt], rings[0][index], bottom))
        bm.faces.new((rings[-1][index], rings[-1][nxt], top))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


# ---------------------------------------------------------------------------
# armature
# ---------------------------------------------------------------------------

# Blender coordinates: x = left(+)/right(-), y = back(+)/front(-), z = up.
# Joint centres were read off Z-Anatomy's own skeleton meshes (femur head,
# humerus head, radius/ulna wrist end, tibia ankle, clavicle ends, C7, sacrum).
BONE_SPEC = [
    # name, head, tail, parent, connect
    ("pelvis", (0.0, 0.02, 0.895), (0.0, 0.02, 0.99), None, False),
    ("spine_01", (0.0, 0.02, 0.99), (0.0, 0.025, 1.10), "pelvis", True),
    ("spine_02", (0.0, 0.025, 1.10), (0.0, 0.03, 1.22), "spine_01", True),
    ("spine_03", (0.0, 0.03, 1.22), (0.0, 0.03, 1.385), "spine_02", True),
    ("neck", (0.0, 0.035, 1.385), (0.0, 0.03, 1.52), "spine_03", True),
    ("head", (0.0, 0.03, 1.52), (0.0, 0.015, 1.665), "neck", True),
]

LIMB_TEMPLATE = [
    # name, head, tail, parent, connect
    ("clavicle", (0.012, -0.02, 1.402), (0.145, 0.015, 1.416), "spine_03", False),
    ("upperarm", (0.152, 0.025, 1.398), (0.242, 0.027, 1.092), "clavicle", False),
    ("forearm", (0.242, 0.027, 1.092), (0.246, 0.02, 0.862), "upperarm", True),
    ("hand", (0.246, 0.02, 0.862), (0.25, 0.02, 0.75), "forearm", True),
    ("thigh", (0.07, 0.005, 0.878), (0.084, 0.008, 0.433), "pelvis", False),
    ("shin", (0.084, 0.008, 0.433), (0.078, 0.02, 0.078), "thigh", True),
    ("foot", (0.078, 0.02, 0.078), (0.078, -0.075, 0.022), "shin", True),
    ("toe", (0.078, -0.075, 0.022), (0.078, -0.115, 0.016), "foot", True),
]


def bone_specs():
    specs = list(BONE_SPEC)
    for side, sign in (("l", 1.0), ("r", -1.0)):
        for name, head, tail, parent, connect in LIMB_TEMPLATE:
            specs.append(
                (
                    f"{name}.{side}",
                    (head[0] * sign, head[1], head[2]),
                    (tail[0] * sign, tail[1], tail[2]),
                    parent if parent in ("spine_03", "pelvis") else f"{parent}.{side}",
                    connect,
                )
            )
    return specs


def build_armature():
    armature = bpy.data.armatures.new("AtlasRig")
    rig = bpy.data.objects.new("AtlasRig", armature)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    created = {}
    for name, head, tail, parent, connect in bone_specs():
        bone = armature.edit_bones.new(name)
        bone.head = Vector(head)
        bone.tail = Vector(tail)
        bone.use_deform = True
        created[name] = bone
    for name, _head, _tail, parent, connect in bone_specs():
        if parent:
            created[name].parent = created[parent]
            created[name].use_connect = bool(connect)
    bpy.ops.object.mode_set(mode="OBJECT")
    for bone in armature.bones:
        bone.use_deform = True
    print(f"  armature: {len(armature.bones)} bones")
    return rig


def bone_segments(rig):
    segments = []
    for bone in rig.data.bones:
        segments.append((bone.name, rig.matrix_world @ bone.head_local, rig.matrix_world @ bone.tail_local))
    return segments


def point_segment_distance(point, head, tail):
    ab = tail - head
    length_sq = ab.length_squared
    if length_sq < 1e-12:
        return (point - head).length
    t = max(0.0, min(1.0, (point - head).dot(ab) / length_sq))
    return (point - (head + ab * t)).length


def rigid_soft_weights(obj, rig, segments, keep=2):
    """Distance-blended weights to the nearest bones — stable on flat muscles."""
    mesh = obj.data
    mw = obj.matrix_world
    groups = {}
    for name, _head, _tail in segments:
        groups[name] = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
    for vertex in mesh.vertices:
        world = mw @ vertex.co
        ranked = sorted(
            ((point_segment_distance(world, head, tail), name) for name, head, tail in segments),
            key=lambda item: item[0],
        )[:keep]
        weights = [(name, 1.0 / (dist ** 4 + 1e-6)) for dist, name in ranked]
        total = sum(weight for _name, weight in weights)
        for name, weight in weights:
            groups[name].add([vertex.index], weight / total, "REPLACE")


def parent_skin(meshes, rig, segments=None):
    """Blender's bone-heat weights, then repair and smooth the shell's weights.

    Bone heat fails on a few bones of this 242-patch shell ("Bone Heat
    Weighting: failed to find solution for one or more bones"): those vertices
    keep no weight, stay at rest while their neighbours move, and the posed
    body tears.  Repair them with distance-blended weights (three nearest
    bones), then smooth the whole field so the repaired patch does not form a
    hard seam against heat-weighted neighbours.
    """
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    if segments:
        for obj in meshes:
            patched = fill_unweighted(obj, segments)
            normalize_weights(obj)
            smooth_weights(obj, iterations=6)
            normalize_weights(obj)
            print(f"  skin: {obj.name} repaired {patched} unweighted vertices")


def _distances(world, segments):
    return sorted(
        ((point_segment_distance(world, head, tail), name) for name, head, tail in segments),
        key=lambda item: item[0],
    )


def fill_unweighted(obj, segments, keep=3):
    """Give every zero-weight vertex distance-blended weights from nearby bones."""
    mesh = obj.data
    mw = obj.matrix_world
    groups = {
        name: obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
        for name, _head, _tail in segments
    }
    patched = 0
    for vertex in mesh.vertices:
        if sum(membership.weight for membership in vertex.groups) > 1e-5:
            continue
        nearest = _distances(mw @ vertex.co, segments)[:keep]
        weights = [(name, 1.0 / (dist ** 4 + 1e-6)) for dist, name in nearest]
        total = sum(weight for _name, weight in weights)
        for name, weight in weights:
            groups[name].add([vertex.index], weight / total, "REPLACE")
        patched += 1
    return patched


def normalize_weights(obj):
    for vertex in obj.data.vertices:
        total = sum(membership.weight for membership in vertex.groups)
        if total <= 1e-5 or abs(total - 1.0) < 1e-4:
            continue
        for membership in vertex.groups:
            group = obj.vertex_groups[membership.group]
            group.add([vertex.index], membership.weight / total, "REPLACE")


def smooth_weights(obj, iterations=6, factor=0.5):
    """Laplacian smoothing of the weight field across mesh edges."""
    mesh = obj.data
    count = len(mesh.vertices)
    if not count:
        return
    names = [group.name for group in obj.vertex_groups]
    index_of = {name: i for i, name in enumerate(names)}
    weights = [[0.0] * len(names) for _ in range(count)]
    for vertex in mesh.vertices:
        row = weights[vertex.index]
        for membership in vertex.groups:
            row[index_of[obj.vertex_groups[membership.group].name]] = membership.weight

    neighbours = [[] for _ in range(count)]
    for edge in mesh.edges:
        a, b = edge.vertices
        neighbours[a].append(b)
        neighbours[b].append(a)

    for _ in range(iterations):
        updated = [row[:] for row in weights]
        for index, row in enumerate(weights):
            near = neighbours[index]
            if not near:
                continue
            for slot in range(len(row)):
                average = sum(weights[other][slot] for other in near) / len(near)
                updated[index][slot] = row[slot] * (1.0 - factor) + average * factor
        weights = updated

    for name, slot in index_of.items():
        group = obj.vertex_groups[name]
        for vertex in mesh.vertices:
            weight = weights[vertex.index][slot]
            if weight > 1e-4:
                group.add([vertex.index], weight, "REPLACE")
            else:
                group.remove([vertex.index])


def parent_rigid(meshes, rig):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_NAME")


# ---------------------------------------------------------------------------
# export
# ---------------------------------------------------------------------------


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
        "brief": make_material("BRIEF", (0.075, 0.092, 0.115), 0.86),
    }

    exported = []
    muscles = []
    nodes = []

    if args.neutral:
        skin_parts, _nails, _hair, _sclera, _iris = collect_body()
        neutralise_body(skin_parts)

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
        muscles.append(joined)
        nodes.append({"slug": slug, "triangles": tris, "center": center, "size": size})

    body = {}
    body_meshes = []

    # --- body shell --------------------------------------------------------
    if not args.no_body:
        skin, nails, hair, sclera, iris = collect_body()
        print(
            f"  body parts: skin={len(skin)} nails={len(nails)} hair={len(hair)} "
            f"sclera={len(sclera)} iris={len(iris)}"
        )

        def build(parts, name, mat, weld_dist=0.0, max_tris=0, kind="body", neutral=False):
            joined = join_objects(parts, name)
            if joined is None:
                return None
            if weld_dist:
                weld(joined, weld_dist)
            if neutral:
                neutral_cut_lid(joined)
            tris = decimate(joined, max_tris) if max_tris else tri_count(joined)
            set_single_material(joined, mat)
            joined["atlasKind"] = kind
            center, size = gltf_center(joined)
            exported.append(joined)
            body_meshes.append(joined)
            body[name] = {"triangles": tris, "center": center, "size": size}
            return joined

        build(
            skin,
            "BodySurface",
            mats["skin"],
            weld_dist=0.0006,
            max_tris=args.body_tris,
        )
        if args.neutral:
            briefs = make_briefs()
            build([briefs], "BodyBriefs", mats["brief"], weld_dist=0.0)
        build(nails, "BodyNails", mats["nail"], weld_dist=0.0002)
        build(hair, "BodyHair", mats["hair"], weld_dist=0.0)
        build(sclera, "EyeSclera", mats["sclera"], weld_dist=0.0001)
        build(iris, "EyeIris", mats["iris"], weld_dist=0.0001)

    print(f"  joined in {time.time() - started:.1f}s, {len(exported)} nodes")

    # Remove every mesh that was not merged into an exported node.
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj not in exported:
            bpy.data.objects.remove(obj, do_unlink=True)

    rig = None
    rig_info = None
    if args.rig:
        rig = build_armature()
        segments = bone_segments(rig)
        print("  skinning body shell (auto weights)…")
        parent_skin(body_meshes, rig, segments)
        if muscles:
            print("  skinning muscles (distance blend)…")
            parent_rigid(muscles, rig)
            for index, muscle in enumerate(muscles):
                rigid_soft_weights(muscle, rig, segments)
                if index % 12 == 0:
                    print(f"    …{index}/{len(muscles)}")
        rig_info = {
            "bones": [bone.name for bone in rig.data.bones],
            "note": "22-bone humanoid rig; pose by bone name in three.js",
            "neutral": bool(args.neutral),
        }

    bpy.ops.object.select_all(action="DESELECT")
    for obj in exported:
        obj.select_set(True)
    if rig is not None:
        rig.select_set(True)
        bpy.context.view_layer.objects.active = rig
    elif exported:
        bpy.context.view_layer.objects.active = exported[0]

    os.makedirs(os.path.dirname(os.path.abspath(args.out)) or ".", exist_ok=True)
    export_kwargs = dict(
        filepath=args.out,
        export_format="GLB",
        use_selection=True,
        export_apply=not args.rig,
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
        export_texcoords=False,
        export_tangents=False,
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_extras=True,
        export_skins=bool(args.rig),
        export_morph=False,
        export_def_bones=False,
        # Z-Anatomy 自带 COLOR_0/COLOR_1，带出来会让 three 打开 vertexColors，
        # 皮肤被顶点色乘成一片扁平土色（v3 第一版就是这个 bug）。
        export_vertex_color="NONE",
        export_all_vertex_colors=False,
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
                "version": 3 if args.rig else 2,
                "source": "Z-Anatomy (CC BY-SA 4.0)",
                "generator": "scripts/atlas-export-v3.py",
                "units": "meters",
                "yUp": True,
                "height": 1.709,
                "maxTriangles": args.max_tris,
                "totalTriangles": total,
                "neutral": bool(args.neutral),
                "rig": rig_info,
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
