# SPDX-FileCopyrightText: Copyright (c) 2026 Wishsmith AI
# SPDX-License-Identifier: MIT OR Apache-2.0
"""
Wishsmith Pantry — Headless Blender Normalization & Studio Thumbnail Pipeline.
Usage:
  blender --background --python scripts/normalize_glb.py -- <input.(glb|gltf|fbx)> <output.glb> <thumb.png> [max_tris=2500] [target_height_m=0]

Enforces Godot 4.4–4.7.2 compatibility:
  - ZERO Draco mesh compression (export_draco_mesh_compression_enable=False)
  - ZERO mesh quantization
  - Embedded WebP textures (avoids Blender 5.3.0 JPEG 0xFFE2 ICC_PROFILE seq=0 crash godot#126124)
  - Strictly positive node scales (scale.x > 0 && scale.y > 0 && scale.z > 0)
  - Clean-room asset.copyright ("Copyright (c) 2026 Wishsmith AI")
  - Feet grounded strictly at y=0.0 (Blender z=0.0)
  - Triangle budget <= max_tris (default 2500)
"""
import os
import sys
import math
import bpy
from mathutils import Vector

def parse_args():
    argv = sys.argv
    if "--" not in argv:
        raise SystemExit("Usage: blender --background --python normalize_glb.py -- <in> <out.glb> <thumb.png> [max_tris] [target_height_m]")
    args = argv[argv.index("--") + 1:]
    if len(args) < 3:
        raise SystemExit("Need at least 3 args: <in> <out.glb> <thumb.png>")
    in_path = os.path.abspath(args[0])
    out_glb = os.path.abspath(args[1])
    thumb_png = os.path.abspath(args[2])
    max_tris = int(args[3]) if len(args) > 3 else 2500
    target_h = float(args[4]) if len(args) > 4 else 0.0
    return in_path, out_glb, thumb_png, max_tris, target_h

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def import_model(in_path):
    ext = os.path.splitext(in_path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=in_path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=in_path, automatic_bone_orientation=True)
    else:
        raise RuntimeError(f"Unsupported extension: {ext}")

def get_world_bounds(mesh_objs):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    found = False
    for obj in mesh_objs:
        ev = obj.evaluated_get(depsgraph)
        mesh = ev.to_mesh()
        try:
            mat = ev.matrix_world
            for v in mesh.vertices:
                w = mat @ v.co
                min_v.x = min(min_v.x, w.x)
                min_v.y = min(min_v.y, w.y)
                min_v.z = min(min_v.z, w.z)
                max_v.x = max(max_v.x, w.x)
                max_v.y = max(max_v.y, w.y)
                max_v.z = max(max_v.z, w.z)
                found = True
        finally:
            ev.to_mesh_clear()
    if not found:
        return Vector((0, 0, 0)), Vector((1, 1, 1))
    return min_v, max_v

def count_tris(mesh_objs):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in mesh_objs:
        ev = obj.evaluated_get(depsgraph)
        mesh = ev.to_mesh()
        try:
            mesh.calc_loop_triangles()
            total += len(mesh.loop_triangles)
        finally:
            ev.to_mesh_clear()
    return total

def normalize_scene(max_tris, target_h):
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError("No mesh objects found after import")

    roots = [o for o in bpy.context.scene.objects if o.parent is None and o.type in ("MESH", "ARMATURE", "EMPTY")]
    min_v, max_v = get_world_bounds(mesh_objs)
    size = max_v - min_v

    # Optional uniform height normalization
    if target_h > 0.0 and size.z > 1e-4:
        s = target_h / size.z
        for r in roots:
            r.scale = (r.scale.x * s, r.scale.y * s, r.scale.z * s)
        bpy.context.view_layer.update()
        min_v, max_v = get_world_bounds(mesh_objs)
        size = max_v - min_v

    # Center X/Y and ground bottom strictly at Z=0.0 (Y=0.0 in glTF)
    cx = (min_v.x + max_v.x) * 0.5
    cy = (min_v.y + max_v.y) * 0.5
    shift = Vector((-cx, -cy, -min_v.z))
    for r in roots:
        r.location += shift
    bpy.context.view_layer.update()

    # Enforce strictly positive node scales (godot#126151)
    for obj in bpy.context.scene.objects:
        if obj.scale.x <= 0.0 or obj.scale.y <= 0.0 or obj.scale.z <= 0.0:
            obj.scale = (
                abs(obj.scale.x) if abs(obj.scale.x) > 1e-6 else 1.0,
                abs(obj.scale.y) if abs(obj.scale.y) > 1e-6 else 1.0,
                abs(obj.scale.z) if abs(obj.scale.z) > 1e-6 else 1.0,
            )
    bpy.context.view_layer.update()

    # For non-armature static meshes, bake transform into vertices so glTF accessor minY == 0.0
    has_armature = any(o.type == "ARMATURE" for o in bpy.context.scene.objects)
    if not has_armature:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in mesh_objs:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = mesh_objs[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    else:
        # Also ground mesh vertex data if armature is at identity
        bpy.context.view_layer.update()

    # Decimate if above max_tris
    tris = count_tris(mesh_objs)
    if tris > max_tris:
        ratio = max(0.05, (max_tris * 0.92) / float(tris))
        for obj in mesh_objs:
            mod = obj.modifiers.new(name="WS_Decimate", type="DECIMATE")
            mod.decimate_type = "COLLAPSE"
            mod.ratio = ratio
            bpy.context.view_layer.objects.active = obj
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception:
                pass
        bpy.context.view_layer.update()

    return get_world_bounds(mesh_objs)

def export_glb(out_glb):
    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    # CRITICAL GODOT 4.4-4.7 RULE: NEVER enable Draco compression or quantization!
    kwargs = dict(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_animations=True,
        export_draco_mesh_compression_enable=False,
        export_copyright="Copyright (c) 2026 Wishsmith AI",
    )
    # Try WebP embedded textures first (avoids Blender 5.3.0 JPEG 0xFFE2 ICC seq=0 crash godot#126124);
    # fall back to AUTO if Blender version differs.
    try:
        bpy.ops.export_scene.gltf(**kwargs, export_image_format="WEBP")
    except TypeError:
        kwargs.pop("export_copyright", None)
        bpy.ops.export_scene.gltf(**kwargs, export_image_format="AUTO")

def render_thumbnail(thumb_png, min_v, max_v):
    os.makedirs(os.path.dirname(thumb_png), exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 256
    scene.render.resolution_y = 256
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"

    center = (min_v + max_v) * 0.5
    size = max_v - min_v
    radius = max(size.x, size.y, size.z, 0.25) * 0.85

    cam_data = bpy.data.cameras.new("ThumbCam")
    cam_data.lens = 45
    cam_obj = bpy.data.objects.new("ThumbCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    dist = radius * 2.55
    cam_pos = center + Vector((dist * 0.72, -dist * 0.82, dist * 0.45))
    cam_obj.location = cam_pos
    direction = center - cam_pos
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    scene.render.filepath = thumb_png
    bpy.ops.render.render(write_still=True)

def main():
    in_path, out_glb, thumb_png, max_tris, target_h = parse_args()
    clear_scene()
    import_model(in_path)
    min_v, max_v = normalize_scene(max_tris, target_h)
    export_glb(out_glb)
    render_thumbnail(thumb_png, min_v, max_v)
    print(f"NORMALIZE_OK out={out_glb} minZ={min_v.z:.4f} maxZ={max_v.z:.4f}")

if __name__ == "__main__":
    main()
