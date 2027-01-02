# Body renders (Story 36.7)

The 16 mannequins in Progress › Body: `public/body/body-l{17,19,21,23}-f{02,04,06,09}.webp`. Build-time only; the app ships the images, never the script. The set in the repo was made with this script, so run it only to change something.

## Run it
- [ ] Blender 4.2 or newer. Made and tested with Blender 5.3.1 and MPFB 2.0.18.
- [ ] MPFB installed: Blender › Preferences › Get Extensions › "MPFB". No asset pack is needed.
- [ ] Try one first: `blender -b --python-exit-code 1 -P scripts/body-renders.py -- --only l19-f04 --out /tmp/body`
      (Mac: `/Applications/Blender.app/Contents/MacOS/Blender`)
- [ ] All 16: `blender -b --python-exit-code 1 -P scripts/body-renders.py` (about 5 minutes on two CPU cores at 64 samples; the default is 96)
- [ ] A full run also rewrites `src/lib/body/renderRings.ts`. Commit it together with the images. `--only` leaves it alone.
- [ ] Side view: the same commands with `--view side` render `body-side-*.webp` (profile, same grid; leaves `renderRings.ts` alone).
- [ ] Then `python3 scripts/body-limbs.py` (Pillow and numpy) to rewrite `src/lib/body/renderLimbs.ts`, the arm and leg edges the definition layer draws on. Commit it with the images.

## Check
- [ ] Exit code 0. The script stops if a body's mass is off by more than 0.1 kg/m² or a figure leaves the frame.
- [ ] `npm test` (the set is complete, ring heights agree, waists widen with fat).
- [ ] `npm run build && npm run size`: precache unchanged. The renders are never in the service worker's list.
- [ ] Each file under 20 KB. In the app, rings on: they sit on the chest, waist and hips of both figures.

## What must stay fixed
| | |
|---|---|
| Frame | 645 × 645 px = 215 × 215 units, transparent background |
| Figure | body axis x 50, feet y 204, crown y 8. The right side stays free for the callouts |
| Camera | orthographic, 30° turn, 8° down. Set once from `l19-f04`, reused for all |
| Ring heights | chest 72 % of height; waist and hips at the narrowest and widest of `l19-f04`; the same for all 16 |
| Grid | `FFMI` / `FMI` in the script = `FFMI_BUCKETS` / `FMI_BUCKETS` in `silhouette.ts` |

## To change the look
- Clay and light: `clay()` and `lights()`. Pose: `ARMS_DOWN`.
- Build: `MUSCLE`, `WAIST`, `VSHAPE`. These are drawing choices. The mass is solved after them, so it stays right.

## Licence
MPFB's code is GPLv3 and its assets are CC0. Its `LICENSE.md`, section D, makes no claim over renderings. The script is not shipped with the app and contains no MPFB code.
