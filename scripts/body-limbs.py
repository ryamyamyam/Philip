"""
D-068 (0.42.5): measures the arms and legs on each body render (public/body/*.webp) and writes
src/lib/body/renderLimbs.ts, so the definition layer can draw arm and leg lines inside each render's own
limbs. Build-time only, like scripts/body-renders.py; run it after the renders change.

    python3 scripts/body-limbs.py            (needs Pillow and numpy)

It also measures the profile renders (body-side-*.webp): the back and front edge of the whole silhouette
at each height, which is where the side view's lines go.

Each limb is two edges (left x, right x, in frame units) at fixed heights. Where a limb touches the torso or
the other leg in the picture, the hidden edge is set one limb-width from the visible one, the width taken
from the nearest height where the limb stands clear (or, if it never does, from the other arm or leg).
"""
import glob
import os

import numpy as np
from PIL import Image

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
U = 3  # px per frame unit
ARM_Y = list(range(48, 105, 4))  # shoulder to wrist
LEG_Y = list(range(116, 193, 4))  # below the hand to the ankle
SIDE_Y = list(range(52, 189, 4))  # chest to ankle, in profile


def runs(alpha, y):
    row = alpha[int(round(y * U))] > 128
    out, x = [], 0
    while x < len(row):
        if row[x]:
            s = x
            while x < len(row) and row[x]:
                x += 1
            out.append((s / U, x / U))
        else:
            x += 1
    return out


def widths(edges):
    return [(i, e[1] - e[0]) for i, e in enumerate(edges) if e[0] is not None and e[1] is not None]


def fill(edges, partner=None):
    """Rows where only one edge was seen get the other from the nearest clear row's width. A limb that is
    never clear (the near arm of a heavy build rests on the torso) borrows the other limb's widths."""
    clear = widths(edges) or (widths(partner) if partner else [])
    if not clear:
        raise SystemExit("a limb never stands clear of the torso")
    out = []
    for i, (lo, hi) in enumerate(edges):
        w = min(clear, key=lambda c: abs(c[0] - i))[1]
        if lo is None:
            lo = hi - w
        if hi is None:
            hi = lo + w
        out.append((round(lo, 1), round(hi, 1)))
    return out


def measure(path):
    a = np.asarray(Image.open(path).convert("RGBA"))[..., 3]
    near, far = [], []
    for y in ARM_Y:
        r = [s for s in runs(a, y) if s[0] < 100]
        first, last = r[0], r[-1]
        # A clear arm is a narrow run of its own beside the torso.
        near.append((first[0], first[1]) if len(r) > 1 and first[1] - first[0] < 14 else (first[0], None))
        far.append((last[0], last[1]) if len(r) > 1 and last[1] - last[0] < 14 else (None, last[1]))
    legs_l, legs_r = [], []
    for y in LEG_Y:
        r = [s for s in runs(a, y) if s[0] < 80 and s[1] - s[0] > 3]
        if len(r) >= 2:
            legs_l.append((r[0][0], r[0][1]))
            legs_r.append((r[1][0], r[1][1]))
        else:
            legs_l.append((r[0][0], None))
            legs_r.append((None, r[0][1]))
    return {"nearArm": fill(near, far), "farArm": fill(far, near), "nearLeg": fill(legs_l, legs_r), "farLeg": fill(legs_r, legs_l)}


def profile(path):
    """Back and front edge of the silhouette at each SIDE_Y height (the body faces right)."""
    a = np.asarray(Image.open(path).convert("RGBA"))[..., 3]
    out = []
    for y in SIDE_Y:
        r = runs(a, y)
        out.append((round(r[0][0], 1), round(r[-1][1], 1)))
    return out


def main():
    side = []
    for path in sorted(glob.glob(os.path.join(REPO, "public", "body", "body-side-l*-f*.webp"))):
        key = os.path.basename(path)[10:17]
        side.append(f"  '{key}': [{', '.join(f'[{lo}, {hi}]' for lo, hi in profile(path))}],")
    rows = []
    for path in sorted(glob.glob(os.path.join(REPO, "public", "body", "body-l*-f*.webp"))):
        key = os.path.basename(path)[5:12]
        m = measure(path)
        parts = ", ".join(f"{k}: [{', '.join(f'[{lo}, {hi}]' for lo, hi in v)}]" for k, v in m.items())
        rows.append(f"  '{key}': {{ {parts} }},")
    with open(os.path.join(REPO, "src", "lib", "body", "renderLimbs.ts"), "w", encoding="utf8") as f:
        f.write(
            "/** Written by scripts/body-limbs.py; do not edit. Each limb's left and right edge on each render, in frame units, at LIMB_Y. */\n"
            "export type Edges = readonly (readonly [number, number])[];\n"
            "export interface LimbSet {\n  nearArm: Edges;\n  farArm: Edges;\n  nearLeg: Edges;\n  farLeg: Edges;\n}\n\n"
            f"export const LIMB_Y = {{ arm: [{', '.join(map(str, ARM_Y))}], leg: [{', '.join(map(str, LEG_Y))}] }} as const;\n\n"
            "export const RENDER_LIMBS: Readonly<Record<string, LimbSet>> = {\n" + "\n".join(rows) + "\n};\n\n"
            f"/** The profile renders: back and front edge of the silhouette at SIDE_Y, the body facing right. */\nexport const SIDE_Y = [{', '.join(map(str, SIDE_Y))}] as const;\n\n"
            "export const RENDER_SIDE: Readonly<Record<string, Edges>> = {\n" + "\n".join(side) + "\n};\n"
        )
    print("wrote src/lib/body/renderLimbs.ts,", len(rows), "renders,", len(side), "profiles")


main()
