# Status and surfaces

Burning, frozen, shocked, poisoned, stunned and bleeding targets; shields, buffs, healing,
invulnerability, death and respawn; damage numbers. These are mostly code on the target. Flipbooks
supply only small pieces: sparks, flames on the body, crawling arcs, bubbles, a shield's texture.

## Atlases worth generating

| Atlas        | Kind                              | Used for                                                                                               |
| ------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Impact spark | one-shot, monochrome, directional | every hit, tinted per element; also blink bursts, deflections, shatters                                |
| Tall flame   | loop, base-anchored               | burning: short quads at points on the body licking upward                                              |
| Electric     | loop                              | shocked: short-lived quads crawling over the body                                                      |
| Bubbles      | one-shot                          | poisoned: bubbles drifting up the body, popping                                                        |
| Energy rise  | loop, base-anchored, monochrome   | a ring at the feet with energy rising: power-up (gold), heal (green), respawn (cyan), loot             |
| Shield       | loop                              | a translucent hex field drawn as one camera-facing billboard (a sphere looks the same from every side) |

Statuses follow their target when it is knocked back: spawn their particles with `follow`, or
carry an offset from the target.

## Code on the target

- **Hit**: hit-stop 65 ms (130 ms on a crit), knockback with a spring back, a wobble, a white-to-
  element emissive flash, element-tinted sparks, a floating damage number.
- **Damage numbers**: DOM elements over the canvas driven by the game's clock: pop, rise, drift,
  fade; each element its own colour; a crit larger, gold, with a shake. Health bars with a delayed
  "chip" segment.
- **Frozen**: a jagged ice shell mesh parented to the target, alpha-blended with a fresnel rim and
  flat facet normals, a fixed key light of its own (so it never depends on pooled lights); the
  target tinted icy and held completely still (it sways gently when not frozen, so "still" is
  visible); crystal cards and frost at its feet. Over its last 0.3 s it shudders, then about 30
  shards fly off with the shatter atlas, glints and mist, and the target springs back.
- **Shocked**: a new random twitch every frame on top of any sway, small position jitter, a strobing
  emissive, crackle quads and tiny code arcs crawling over random body points, pushed toward the
  camera so they sit on the surface.
- **Stunned**: small procedural stars circling the head (they are small at a distance: size them
  for the game camera).
- **Bleeding, poisoned**: spurts and drips with splats placed where they will land; a haze at the
  feet.
- **Dissolve** (death, respawn): noise plus height injected into the target's own materials, and
  into its shadow, so the shadow dissolves with the body; a burning edge on death, a cyan edge on a
  bottom-up respawn.
- **Shield**: the billboard plus a ripple shader that displaces its texture coordinates radially
  in a ring growing from the projected hit point; a deflection spark at the hit.
- **Haste**: fresnel after-images of the hero and speed lines. At full speed they overlap into a
  ribbon: space them or fade them faster.
- **Invulnerability**: a shimmer over the body; it read as a gold-lit hero rather than a shimmer.
  Keep it at the rim.
- **Dash, blink, leap**: a streak trail (a vertical ribbon along the path; from some angles it reads
  as a flat card), a scale-out and scale-in with crackle, an arc with squash and landing cracks.

## Pitfalls

- A whole-body tint (a flat green poison wash, a white hit flash) reads as a filter, not a status:
  keep it partial or short and let particles carry the status.
- Grey burning smoke is lost on a dark floor; light it from the flames.
- Overlapping heal and level-up blew the hero out to white and stacked their floating texts: cap
  the sum of additive layers on one body and offset the texts.
