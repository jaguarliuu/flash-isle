# Ambient and scene effects

Torches, campfires, braziers, portals, shrines, swamps, ground fog, dust motes, fireflies, falling
leaves, chests and loot, level-ups, ranged weapons and weather. They run all the time, so their
cost and repetition matter more than their peak.

## Atlases

| Atlas        | Kind                    | Cleaning and use                                                                                           |
| ------------ | ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| Tall flame   | loop, side, base at 90% | `--mask box --box 0.26,0.74,0.04,0.92,0.035`; 2–4 quads per torch at different sizes, fps and start frames |
| Portal swirl | loop, face-on           | redrawn, not rotated, so it boils: two counter-rotating layers at different rates over a dark backing disc |
| Sparkle      | one-shot, monochrome    | rims, glints, loot, heal spirals                                                                           |
| Rune ring    | loop, top-down          | shrine floors and rings under the hero                                                                     |
| Light pillar | loop, base at 93%       | loot beams, level-up, heal column; it "breathes" in brightness over the loop                               |
| Mist         | loop                    | it came back dim (scaled `--gain 2.2`) with flat-bottomed wisps that showed straight edges on 6–9 m quads  |
| Bubble pop   | one-shot, base-anchored | swamps, with droplets and a ripple ring at the pop frame                                                   |

## Recipes

- **Torch or campfire**: flame quads, ground-fire quads for a campfire, a soft halo, embers with a
  little buoyancy and wobble, alpha smoke from the flame tip (warm-lit there, grey as it rises),
  pops of sparks every 1.2–3 s, glowing coals, a warm light with a flicker of several sines. The
  template's `createFirePool` covers a plain flame; use this when the fire is part of an effect.
- **Portal**: two swirl layers on a stone ring, about 85 motes spiralling inward and accelerating,
  rim sparkles, a light and a floor glow. Near the player it spins faster and brighter and pulls
  wisps off them.
- **Chest and loot**: a lid rattle, then an ease-out-back opening, a flash, beams, a sparkle
  fountain, about 80 gold sparks with gravity and bounce; items arc out on a fan, bounce, and sit
  with a rarity-coloured pillar, a ground glow and periodic glints.
- **Level-up**: three offset beams and a white core, a flash, two ground rings, a gold rune ring
  expanding, rising sparkles and a shower of sparks around the head.
- **Ground fog**: low alpha-blended mist quads with a dim haze colour, warmed at spawn near fires
  and portals; a vertical fade window, a random roll and a near-linear brightness-to-alpha curve
  hide flat edges; keep fog about 4 m from walls, which clip it.
- **Motes and fireflies**: half the motes spawned near light sources and coloured by them; a dozen
  blinking fireflies.
- **Ranged weapons**: a muzzle flash (one or two frames, a light blink), a tracer as a short
  stretched spark or ribbon, an impact spark rotated to the surface normal, a decal.
- **Weather**: the template's `createRain`, lit by the scene; snow and ash as slow, drifting lit
  sparks around the camera.

## Cost and repetition

- Fill rate: a quad mostly empty still costs its whole area. Cover only the part of the cell that
  holds the picture with `crop` (fog 0.84 x 0.44 of the cell, pillars 0.52 x 0.94, flames
  0.52 x 0.96); under stress that took a scene from 26–54 fps to 60.
- Sparks smaller than a pixel vanish at a distance: `Sparks` grows them to `minPixels` and dims them
  by the same factor.
- Pick a random start frame and fps (14–22) per instance, or a whole set of flames pulses together.
- Sixteen frames of one picture repeat when watched for long: vary size, rotation and timing, and
  lay patches at random places rather than in a pattern.
- Create every light up front (14 for a whole graveyard scene), so starting an effect never
  recompiles shaders; the first use of an effect may still hitch until its shader compiles.
