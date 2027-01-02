"""
Story 36.7: renders the 16 mannequins for Progress > Body (public/body/body-l{ffmi}-f{fmi}.webp) and the
ring positions measured on each (src/lib/body/renderRings.ts). Checklist: docs/BODY_RENDERS.md.

    blender -b --python-exit-code 1 -P scripts/body-renders.py -- [--only l19-f04 ...] [--samples 96] [--out DIR] [--view side]

D-067: `--view side` renders the same 16 bodies in profile (body-side-l{ffmi}-f{fmi}.webp), facing right, for
the side view; it leaves renderRings.ts alone. Also runs under the `bpy` module from PyPI (same version) with
MPFB's source folder installed as a user extension.

Build-time only: nothing here ships in the app. Needs Blender 4.2+ with the MPFB extension. The images are
renders of MPFB's CC0 assets; MPFB's licence (section D) claims nothing over renderings.

How a bucket becomes a body: FFMI sets MPFB's muscle control. Its weight control is then solved so the
mesh's own volume equals the mass the bucket stands for, (FFMI + FMI) x height^2, at the density that body
fat implies (Siri 1961). Pose, camera, lights and scale are identical for all 16.
"""
import argparse
import importlib
import json
import math
import os
import sys

import bpy  # first: it provides bmesh and mathutils
import bmesh
from mathutils import Matrix, Vector

# Must match FFMI_BUCKETS / FMI_BUCKETS in src/lib/body/silhouette.ts.
FFMI = (17, 19, 21, 23, 25)
FMI = (1, 2, 4, 6, 9, 12)
MUSCLE = {17: 0.25, 19: 0.5, 21: 0.78, 23: 1.0, 25: 1.0}
# Where the mass sits, so neighbours read apart: drawing choices, applied before the mass is solved.
WAIST = {1: ("decr", 0.3), 2: ("decr", 0.15), 4: None, 6: ("incr", 0.4), 9: ("incr", 1.0), 12: ("incr", 1.0)}
VSHAPE = {17: ("decr", 0.2), 19: None, 21: ("incr", 0.35), 23: ("incr", 0.7)}

# The frame in BodyFigure.tsx: 215 units square, body axis at x 50, feet at y 204, crown at y 8.
FRAME, AXIS_X, FEET_Y, CROWN_Y = 215.0, 50.0, 204.0, 8.0
SIZE_PX = 645  # 3x

YAW, PITCH = math.radians(30), math.radians(8)
VIEW_YAW = {"front": YAW, "side": math.radians(90)}
ARMS_DOWN = math.radians(31)
FOREARM_DOWN = math.radians(40)
ARM_BONES = ("upperarm", "lowerarm", "wrist", "metacarpal", "finger", "hand")
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_mpfb():
    def root():
        return next((m for m in sys.modules if m.endswith(".mpfb") and m.startswith("bl_ext.")), None)

    for module in ("bl_ext.blender_org.mpfb", "bl_ext.user_default.mpfb"):
        if root():
            break
        try:
            bpy.ops.preferences.addon_enable(module=module)
        except Exception:  # not installed under this repository name
            pass
    if not root():
        sys.exit("MPFB is not installed. In Blender: Preferences > Get Extensions > MPFB.")
    get = lambda path, name: getattr(importlib.import_module(f"{root()}.{path}"), name)
    return (
        get("services.humanservice", "HumanService"),
        get("services.targetservice", "TargetService"),
        get("entities.objectproperties", "HumanObjectProperties"),
        get("services.locationservice", "LocationService").get_mpfb_data("targets"),
    )


HumanService, TargetService, HumanProps, TARGETS = load_mpfb()


def evaluated(obj):
    bpy.context.view_layer.update()
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return ev, ev.to_mesh()


def volume_and_height(obj):
    ev, me = evaluated(obj)
    bm = bmesh.new()
    bm.from_mesh(me)
    zs = [v.co.z for v in bm.verts]
    out = abs(bm.calc_volume()), max(zs) - min(zs)
    bm.free()
    ev.to_mesh_clear()
    return out


def index_total(obj, bf):
    """The body's kg / m2, read off the mesh. Height cancels, so the mesh's own height is fine."""
    vol, h = volume_and_height(obj)
    return vol * 1000 * (495 / (bf * 100 + 450)) / h**2


def shape(obj, ffmi, fmi):
    want, bf = ffmi + fmi, fmi / (ffmi + fmi)

    def at(muscle, weight):
        HumanProps.set_value("muscle", muscle, entity_reference=obj)
        HumanProps.set_value("weight", weight, entity_reference=obj)
        TargetService.reapply_macro_details(obj)
        return index_total(obj, bf)

    # MPFB cannot reach every mass at every muscle setting: take the nearest setting that can.
    base = MUSCLE[ffmi]
    for step in range(20):
        muscle = next((m for m in (base - step * 0.05, base + step * 0.05) if 0 <= m <= 1 and at(m, 0) <= want <= at(m, 1)), None)
        if muscle is not None:
            break
    else:
        sys.exit(f"l{ffmi}-f{fmi}: no MPFB body has this mass")
    lo, hi = 0.0, 1.0
    for _ in range(14):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if at(muscle, mid) < want else (lo, mid)
    got = at(muscle, hi)
    if abs(got - want) > 0.1:
        sys.exit(f"l{ffmi}-f{fmi}: wanted {want} kg/m2, got {got:.2f}")
    return muscle, hi, got


def clay():
    m = bpy.data.materials.new("clay")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.6, 0.6, 0.61, 1)
    b.inputs["Roughness"].default_value = 0.85
    b.inputs["Specular IOR Level"].default_value = 0.2
    return m


def ramp(v, a, b):
    t = max(0.0, min(1.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def build(ffmi, fmi, yaw=YAW):
    for o in list(bpy.data.objects):
        if o.type in ("MESH", "ARMATURE", "EMPTY"):
            bpy.data.objects.remove(o, do_unlink=True)
    macro = {**TargetService.get_default_macro_info_dict(), "gender": 1.0}
    body = HumanService.create_human(macro_detail_dict=macro)
    for stem, choice in (("measure-waist-circ", WAIST[fmi]), ("torso-vshape", VSHAPE[ffmi])):
        if choice:
            TargetService.load_target(body, os.path.join(TARGETS, "torso", f"{stem}-{choice[0]}.target.gz"), weight=choice[1])
    solved = shape(body, ffmi, fmi)
    _, h = volume_and_height(body)

    # No face and no detail: a mannequin. The head, and the small groups MPFB names, are smoothed away.
    soft = body.vertex_groups.new(name="soften")
    small = {body.vertex_groups[n].index for n in ("nipple", "nippleTip", "genitals", "ears", "lips") if n in body.vertex_groups}
    floor = min(v.co.z for v in body.data.vertices)
    for v in body.data.vertices:
        w = ramp((v.co.z - floor) / h, 0.865, 0.89)
        if any(g.group in small for g in v.groups):
            w = 1.0
        if w > 0:
            soft.add([v.index], w, "REPLACE")

    rig = HumanService.add_builtin_rig(body, "default")
    for side, sign in (("L", 1), ("R", -1)):
        bone = rig.pose.bones[f"upperarm01.{side}"]
        turn = Matrix.Rotation(sign * ARMS_DOWN, 4, "Y")
        head = Matrix.Translation(bone.head)
        bone.matrix = head @ turn @ head.inverted() @ bone.matrix
        if yaw != YAW:
            # In profile the rest pose's forward forearms would hide the belly: let them hang.
            fore = rig.pose.bones[f"lowerarm01.{side}"]
            bpy.context.view_layer.update()
            lift = Matrix.Rotation(FOREARM_DOWN, 4, "X")
            head = Matrix.Translation(fore.head)
            fore.matrix = head @ lift @ head.inverted() @ fore.matrix

    sub = body.modifiers.new("subdivide", "SUBSURF")
    sub.levels = sub.render_levels = 1
    sm = body.modifiers.new("soften", "SMOOTH")
    sm.vertex_group, sm.factor, sm.iterations = "soften", 0.5, 160
    body.data.materials.clear()
    body.data.materials.append(clay())
    for p in body.data.polygons:
        p.use_smooth = True
        p.material_index = 0

    pivot = bpy.data.objects.new("pivot", None)
    bpy.context.scene.collection.objects.link(pivot)
    rig.parent = pivot
    pivot.rotation_euler.z = yaw
    egg(body, h)
    return body, h, solved


def egg(body, h):
    """A plain egg over the face, from the hull of the smoothed head: no eyes, no mouth, nobody."""
    ev, me = evaluated(body)
    co = [ev.matrix_world @ v.co for v in me.vertices]
    floor = min(c.z for c in co)
    # Not what the neck or shoulders carry: on a muscular build they reach the same height.
    below = {g.index for g in body.vertex_groups if g.name.startswith(("neck", "clavicle", "shoulder", "spine"))}
    bm = bmesh.new()
    for c, v in zip(co, me.vertices):
        if c.z - floor > 0.878 * h and sum(g.weight for g in v.groups if g.group in below) < 0.4:
            bm.verts.new(c)
    ev.to_mesh_clear()
    hull = bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.delete(bm, geom=[g for g in {*hull["geom_interior"], *hull["geom_unused"]} if isinstance(g, bmesh.types.BMVert)], context="VERTS")
    me = bpy.data.meshes.new("egg")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(body.data.materials[0])
    o = bpy.data.objects.new("egg", me)
    bpy.context.scene.collection.objects.link(o)
    remesh = o.modifiers.new("remesh", "REMESH")
    remesh.mode, remesh.voxel_size, remesh.use_smooth_shade = "VOXEL", 0.005 * h, True
    smooth = o.modifiers.new("smooth", "SMOOTH")
    smooth.factor, smooth.iterations = 0.5, 30
    grow = o.modifiers.new("grow", "DISPLACE")  # clear of the nose the smoothing left
    grow.strength, grow.mid_level = 0.004 * h, 0


def torso(body, h):
    """World-space edges of everything but the arms, and the floor height."""
    ev, me = evaluated(body)
    arms = {g.index for g in body.vertex_groups if g.name.startswith(ARM_BONES)}
    co = [ev.matrix_world @ v.co for v in me.vertices]
    is_arm = [sum(g.weight for g in v.groups if g.group in arms) > 0.5 for v in me.vertices]
    edges = [(co[a], co[b]) for a, b in (e.vertices for e in me.edges) if not is_arm[a] and not is_arm[b]]
    floor = min(c.z for c in co)
    ev.to_mesh_clear()
    return edges, floor, co


def cut(edges, z):
    return [a.lerp(b, (z - a.z) / (b.z - a.z)) for a, b in edges if (a.z - z) * (b.z - z) < 0]


def girth(points):
    """Tape-measure length: the perimeter of the convex hull."""
    pts = sorted({(round(p.x, 5), round(p.y, 5)) for p in points})
    def half(seq):
        out = []
        for p in seq:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(p)
        return out[:-1]
    hull = half(pts) + half(pts[::-1])
    return sum(math.dist(hull[i], hull[i - 1]) for i in range(len(hull)))


def camera_setup():
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    bpy.context.scene.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    cam.rotation_euler = (math.pi / 2 - PITCH, 0, 0)
    bpy.context.scene.camera = cam
    return cam


def axes(cam):
    r = cam.rotation_euler.to_matrix()
    return r @ Vector((1, 0, 0)), r @ Vector((0, 1, 0)), r @ Vector((0, 0, 1))


def frame(cam, co, waist):
    """Fix scale and position once, on the first body; every later body is checked against it."""
    right, up, back = axes(cam)
    ups = [c.dot(up) for c in co]
    scale = (max(ups) - min(ups)) / (FEET_Y - CROWN_Y)  # world units per frame unit
    cx = sum((min(v), max(v))[i] for v in [[p.dot(right) for p in waist]] for i in (0, 1)) / 2
    x0 = cx + (FRAME / 2 - AXIS_X) * scale
    y0 = min(ups) + (FEET_Y - FRAME / 2) * scale
    cam.data.ortho_scale = FRAME * scale
    cam.location = right * x0 + up * y0 + back * 10
    return scale, x0, y0


def project(cam, fr, p):
    right, up, _ = axes(cam)
    scale, x0, y0 = fr
    return (p.dot(right) - x0) / scale + FRAME / 2, FRAME / 2 - (p.dot(up) - y0) / scale


def lights(h):
    def area(name, loc, energy, size):
        li = bpy.data.lights.new(name, "AREA")
        li.energy, li.size = energy, size
        o = bpy.data.objects.new(name, li)
        o.location = Vector(loc) * h
        o.rotation_euler = (Vector((0, 0, 0.55 * h)) - o.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.collection.objects.link(o)
    area("key", (1.3, -1.3, 1.5), 78, 0.9)
    area("fill", (-1.8, -1.2, 0.8), 7, 2.5)
    area("rim", (-1.0, 1.4, 1.3), 110, 0.7)
    world = bpy.data.worlds.new("studio")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.17
    bpy.context.scene.world = world


def render_settings(samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.seed, s.cycles.use_denoising = samples, 1, True
    s.render.film_transparent = True
    s.render.resolution_x = s.render.resolution_y = SIZE_PX
    s.render.resolution_percentage = 100
    s.view_settings.view_transform = "Standard"
    s.view_settings.look = "None"
    s.render.image_settings.file_format = "WEBP"
    s.render.image_settings.color_mode = "RGBA"
    s.render.image_settings.quality = 82


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*", default=[])
    ap.add_argument("--samples", type=int, default=96)
    ap.add_argument("--out", default=os.path.join(REPO, "public", "body"))
    ap.add_argument("--view", choices=sorted(VIEW_YAW), default="front")
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    os.makedirs(a.out, exist_ok=True)

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    render_settings(a.samples)
    cam = camera_setup()

    # l19-f04 fixes the framing and the ring heights; it is always built first.
    order = sorted(((l, f) for l in FFMI for f in FMI), key=lambda b: (b != (19, 4), b))
    fr, at, rings, problems = None, None, {}, []
    for ffmi, fmi in order:
        name = f"l{ffmi:02d}-f{fmi:02d}"
        if fr and a.only and name not in a.only:
            continue
        body, h, (muscle, weight, got) = build(ffmi, fmi, VIEW_YAW[a.view])
        edges, floor, co = torso(body, h)
        if fr is None:
            lights(h)
            steps = lambda lo, hi: [lo + (hi - lo) * i / 40 for i in range(41)]
            size = lambda t: girth(cut(edges, floor + t * h))
            at = {"chest": 0.72, "waist": min(steps(0.58, 0.68), key=size), "hips": max(steps(0.45, 0.54), key=size)}
            fr = frame(cam, co, cut(edges, floor + at["waist"] * h))
        rings[name], tape = {}, {}
        for k, t in at.items():
            pts = [project(cam, fr, p) for p in cut(edges, floor + t * h)]
            xs, ys = [p[0] for p in pts], [p[1] for p in pts]
            tape[k] = round(girth(cut(edges, floor + t * h)) / h * 178)
            rings[name][k] = [round(v, 1) for v in ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2)]
        px = [project(cam, fr, c) for c in co]
        box = (min(p[0] for p in px), min(p[1] for p in px), max(p[0] for p in px), max(p[1] for p in px))
        if abs(box[3] - FEET_Y) > 1.5 or abs(box[1] - CROWN_Y) > 1.5 or box[0] < 1 or box[2] > 100:
            problems.append(f"{name} leaves the frame: {[round(v, 1) for v in box]}")
        if not a.only or name in a.only:
            prefix = "body-side-" if a.view == "side" else "body-"
            bpy.context.scene.render.filepath = os.path.join(a.out, f"{prefix}{name}.webp")
            bpy.ops.render.render(write_still=True)
            kb = os.path.getsize(bpy.context.scene.render.filepath) / 1024
        else:
            kb = 0
        print(f"BUCKET {name} muscle {muscle:.2f} weight {weight:.3f} index {got:.2f} box {[round(v, 1) for v in box]} {kb:.1f} KB, cm at 178: {tape} {json.dumps(rings[name])}", flush=True)

    if problems:
        sys.exit("\n".join(problems))
    if not a.only and a.view == "front":
        rows = "\n".join(f"  '{n}': {{ " + ", ".join(f"{k}: [{', '.join(map(str, v))}]" for k, v in rings[n].items()) + " }," for n in sorted(rings))
        with open(os.path.join(REPO, "src", "lib", "body", "renderRings.ts"), "w", encoding="utf8") as f:
            f.write(
                "/** Written by scripts/body-renders.py; do not edit. Ring centre x, y and half-width, half-height on each render, in frame units. */\n"
                "export type RingShape = readonly [cx: number, cy: number, rx: number, ry: number];\n"
                "export type RingSet = Readonly<Record<'chest' | 'waist' | 'hips', RingShape>>;\n\n"
                f"export const RENDER_RINGS: Readonly<Record<string, RingSet>> = {{\n{rows}\n}};\n"
            )
        print("wrote src/lib/body/renderRings.ts")


main()
