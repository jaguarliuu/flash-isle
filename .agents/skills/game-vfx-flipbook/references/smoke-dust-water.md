# Smoke, dust and water

Media that do not glow: smoke, dust bursts, mist, tornado funnels, splashes, spray, water waves.
They cover what is behind them and take the scene's light, so they are alpha-blended and lit, not
additive.

## Atlases

Add to the prompt: "softly and evenly lit from the front with no dark shadowed areas, so its
brightness follows its density". Brightness then stands in for density, which the command's
density mode turns into alpha. Ask for "monochrome, brightness is density" when the colour comes
from code (dark smoke, tinted mist); those came back steadier than coloured ones.

| Atlas          | Kind                          | Cleaning (`--mode density`)                                                      |
| -------------- | ----------------------------- | -------------------------------------------------------------------------------- |
| Smoke puff     | one-shot                      | `--density 0.015,0.3,0.75 --radius 0.45,0.5`                                     |
| Dust burst     | one-shot, base-anchored, side | `--density 0.025,0.32,0.8 --mask box --box 0.07,0.93,0.06,0.84,0.07`             |
| Water splash   | one-shot, base-anchored       | `--density 0.03,0.3,0.95 --gamma 0.85 --mask box --box 0.07,0.93,0.06,0.78,0.13` |
| Spray          | one-shot                      | `--density 0.03,0.3,0.95 --gamma 0.85 --mask circle --radius 0.28,0.49`          |
| Tornado funnel | loop, side                    | `--density 0.03,0.36,0.75 --mask box --box 0.07,0.93,0.03,0.94,0.03`             |
| Whirl          | loop, top-down                | `--density 0.035,0.32,0.75 --radius 0.42,0.495`                                  |

Measured defects to look for:

- The generator's own alpha matte is a hard cut-out, useless for fading smoke; the command ignores
  it and takes density from brightness after compositing.
- A darker grey "shell" around early smoke frames and red or green fringe pixels along dust edges:
  gone once colour comes from code and alpha from brightness.
- A drawn ground line under dust and a flat foam line at a splash's base: a long bottom feather in
  the box mask, and a wider ground fade in code.
- A spray burst flying off to one side instead of centred: use it aligned with the travel direction
  rather than at a random rotation.

## Playing them

- `new Flipbook({ texture, kind: "density", oneShot: true, light: (p, out) => lights.lightAt(p, out) })`;
  particles default to `occlude: 1` and the system sorts them back to front.
- Colour = tint x scene light x baked shading: the same dust is warm orange next to an impact light
  and cold grey under the moon. Give `LightPool` an `ambient` near the scene's ambient colour.
- Smoke from an impact: 7–8 puffs, size 1.4 to 3.2 m, life 2.6–3 s, rising 0.8–1.4 m/s with drag
  0.8, fade in over the first 10% of life, out over the last 60%. Start the puffs on frames 3–5
  when the first frames are tiny.
- Dark smoke (curses, shadow): near-black colour, with a coloured underlight on the thin, low-density
  parts only, at most 70% and fading with density; full colour on every thin edge drew a bright
  cut-out outline around each puff. Light dark effects with a coloured point light so their
  silhouettes stand against the lit ground.
- A ground-hugging dust wave: puffs spawned on a growing ring, low and wide; scale it with the
  impact's size so nine overlapping impacts do not blow out.

## Tornado and water

- Tornado: three upright funnel cards (`orient: "axis"`, `anchor: 0.5`, stretched 1.5x vertically,
  leaning with the swaying axis), a stack of about 7 flat whirl discs spinning faster at the bottom,
  base dust and haze, orbiting wisps and leaves pulled in from the ground, rocks orbiting low. It
  travels at about 3 m/s with a wobble and is flung apart at the end. A target inside 1.3 m is
  caught on a tight orbit (sticky capture; otherwise it is flung out after one turn).
- Water wave: a crescent mesh (translucent standard material, roughness about 0.06, vertex-colour
  foam) surging at about 8.5 m/s, spray along its crest aligned with its travel, foam at its foot,
  a wet ribbon decal behind it; at the target it collapses into a geyser of three splash cards, a
  spray column, about 240 droplets, a foam ring and mist.
- Droplets and grit are small alpha-blended sparks, lit, not additive.

## Pitfalls

- Non-glowing media vanish on a dark floor: the scene needed brighter ambient and moon (hemisphere
  0.5 → 0.95, moon 0.6 → 1.45) and a light from the front, not behind, before dust and spikes read.
- Sorting is per system: smoke behind dust in another system draws in a fixed order.
- The ground fade is against the floor only: a smoke card cutting through a prop shows a hard line.
- A big funnel near the camera becomes a large faint grey smear; tall effects are cut by the screen
  edge with a steep camera. Check casts near the edges of the view.
