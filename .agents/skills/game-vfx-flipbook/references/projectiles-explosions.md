# Projectiles and explosions

Fireballs, frost bolts, energy arrows, meteors and what they do on impact.

## Atlases

| Atlas       | Kind                              | Prompt notes                                                                                                                                                                                |
| ----------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core loop   | loop, round                       | "a swirling ball of <fire / frost / energy>"; monochrome when several elements share it                                                                                                     |
| Explosion   | one-shot                          | frame 1 a small white-yellow flash; 2–5 expanding; 6–10 largest (at most 75% of the cell), cooling; 11–16 breaking into wisps, frame 16 almost black; "no grey smoke, no ground, no debris" |
| Smoke puff  | one-shot, density                 | see smoke-dust-water.md                                                                                                                                                                     |
| Ground fire | loop, base-anchored               | "low flames on the ground, base at 82% of the cell height"; wide and short, stretched 1.5x in code                                                                                          |
| Hit spark   | one-shot, monochrome, directional | "sparks spraying from the cell centre toward the right"; rotate the quad to the hit direction                                                                                               |

Measured: an explosion asked for at most 75% came back at 80–87% of the cell; its centre drifted
up about 5% late in the sequence, which reads as rising heat. Its last frames are thin red
filaments that look like red flakes when bright: fade alpha earlier (`fadeOut` 0.6) and cool the
colour.

## Flight

- Core: two or three stacked core quads at different sizes (2.1, 1.5 and 0.95 m for a big fireball;
  1.1–1.6 m for an ordinary one), 18, 24 and 30 fps, different spins and start frames, plus a soft
  glow. The centre goes white-hot; most of the atlas's detail shows at the edge, so keep the inner
  layer's colour lower than the outer's.
- Tail: about 240 short quads per second (life 0.1–0.22 s, shrinking), spawned along the segment
  travelled this frame, not at the ball's position, so the tail has no gaps at any frame rate.
- Embers: about 45 per second, velocity-stretched sparks drifting back; a thin smoke trail of 45
  per second.
- Light: one pooled light riding with it, flicker 0.3; several projectiles each carry one, which
  is what makes five at once read on the ground.
- Speed 12–17 m/s. Move it in sub-steps of 0.25 m so it cannot pass through a thin target.
- Solid projectiles (an ice crystal, a rock, an arrow head) are meshes: a faceted crystal spinning
  at 17 m/s with two burst frames flickering around it read better than any flipbook.
- A meteor falls on a diagonal (about 38° from the side with a 57° camera); falling straight down
  it stays off screen until the last frames. Show a telegraph decal at the target that fills
  until the impact time.

## Wind-up

0.28–0.4 s: a bud of the core atlas growing at the hand with a glow, motes converging on it, the
light ramping up, the caster turning toward the target; at release a muzzle puff and a small
recoil.

## Impact

In this order, within about 0.1 s:

1. A flash: a light pulse (attack 0.03 s) and a bright core for one or two frames.
2. Two or three explosion quads, offset by a few tenths of a metre and rotated randomly, for
   volume; the second and third 0.05 s later.
3. 40–45 sparks with gravity 9.8 m/s², bounce 0.3, life 0.6–1.2 s, stretched 0.04 s.
4. 7–8 smoke puffs rising and spreading (life 2.6–3 s, size 1.4 to 3.2 m, drag 0.8), lit warm by
   the impact light at first and grey after.
5. Ground fire (5–7 base-anchored quads, 3–4 s), a scorch decal (9 s) and an ember bed that cools
   over about 7 s.
6. A shock ring on the ground, dim and warm: a bright white ring reads as interface.
7. A small camera shake; targets within about 3 m flash and are pushed away, a direct hit gets
   the full reaction.

A frost bolt's impact: two frost bursts, the ice-shatter atlas, about 22 mesh shards with physics,
30 glints, 7 low mist puffs, a frost patch that melts over about 9 s leaving a damp stain, four
crystal cards and six small mesh spikes.

## Pitfalls

- Three overlapping explosion quads at colour 1.6 plus a 400-intensity light washed the frame
  white; colours of about 1 and a light of about 120 kept the fire's shape (night scene, camera
  at 12 m).
- The scorch is dark on a dark floor and reads only while something lights it: an ember bed or
  a later fireball. Make it darker than the lit floor, or give it glowing cracks.
- Explosion quads cut into the floor: the module pushes each quad toward the camera by a quarter
  of its size and fades it over the last 0.4 m above the ground.
