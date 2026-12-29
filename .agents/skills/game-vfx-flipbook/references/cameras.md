# Other cameras

Every trial effect was built and judged under one fixed camera looking down about 55°. Nothing
here was tested with a free, low, orbiting or third-person camera: it is the usual fix for each
kind of effect, not a verified result. Check from the game's own camera, at its lowest and
closest positions.

## What holds and what breaks

| Effect                                                                                                          | Under another camera                                          | What to do                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Round, view-independent volumes: fireball core, explosion, smoke puff, spark or electric burst, motes           | Camera-facing quads work from any angle; 3D games do the same | `orient: "camera"`, as is                                                                                                                               |
| Ground decals: scorch, rune circle, frost patch, cracks                                                         | Clear from above; a thin line at a grazing angle              | Fade or shrink them as the view flattens; never let a decal be an effect's only read for a low camera                                                   |
| Flipbooks drawn from one viewpoint: torch flame, ground-fire tongues, flame jets, tornado, geyser, ice crystals | Break first                                                   | `orient: "axis"` (turns about Y only) or 2–3 crossed quads; avoid them where the camera looks straight down on them                                     |
| Direction-bound effects: slash trails, dash streaks, shock rings, beams                                         | A flipbook card reads as a flat card from the side            | Meshes and ribbons in world space; a slash lies on its swing plane and thins to a line when that plane is edge-on: tilt it, or add a camera-facing glow |

## Once the camera moves or comes close

- **Soft particles**: fade each quad by the scene depth where it meets any mesh, not only the
  ground. `Flipbook` fades against the floor height alone, so smoke cuts hard into props and
  bodies; with a close camera, add a depth fade or keep big cards away from meshes.
- **Atlas resolution**: 256 px cells hold at the top-down distance and blur up close. For an
  effect the camera can approach use 512 px cells (`--cell 512`) or fewer frames per atlas.
- **Sorting**: alpha-blended smoke must be sorted within its system when the camera can circle it
  (`Flipbook` sorts `kind: "density"` systems each frame); systems still draw in a fixed order
  among themselves.

## Seen in the trial (all under the fixed top-down camera)

- A heavy slash's trail thinned to a line when the hero faced toward or away from the camera.
- Ice crystals were camera-facing cards that worked only from that camera.
- Several ground-fire billboards in a row read as flat strips.
- A dash streak looked like a flat card from some angles.
- Smoke and dust faded only against the ground and cut hard against dummies and pillars.
- Tall effects (a geyser, a funnel's top) were cut by the screen edge.
