## Break the effect down

Write the effect as phases before any code, each with its parts and timings:

| Phase   | What it shows                                                                                                            | Typical length                   |
| ------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| Wind-up | Energy gathers where it leaves: a growing bud at the hand, motes pulled in, the light rising, the caster's pose          | 0.25–0.4 s                       |
| Travel  | The projectile, beam or wave, with a trail, a light riding with it and something falling off it                          | by distance and speed (9–17 m/s) |
| Impact  | A flash (one or two frames), the burst, sparks, a light pulse, a shake, and the target's reaction                        | 0.1 s flash, 0.6–1 s burst       |
| Linger  | What stays: smoke rising and greying, ground fire, a scorch or frost patch, an ember bed cooling, a status on the target | 2–9 s, fading                    |

Then put every part in one of three kinds:

- **Flipbook**: a generated atlas played on camera-facing, upright or flat quads.
- **Code**: particles (sparks, embers, motes), ribbons, travelling lights, decals with masks,
  motion, timing and the target's reaction.
- **Mesh**: anything solid or seen from several sides (shards, spikes, crystals, rocks, a shell
  around a body), with a shader for its look.

Most effects are one or two flipbooks and much code. A fireball that read well in our trials:
three stacked fire-loop quads as the core, a fire-flipbook tail of short-lived quads spawned along
each frame's travelled segment, a smoke trail, embers, one riding light; on impact three
explosion quads, 40 sparks with gravity and bounce, 7–8 smoke puffs, base-anchored ground fire,
a scorch decal and a light pulse.

A request for effects across a whole game ("add fitting effects everywhere") starts with a list
of the 5–8 effects the player sees most and most often: the basic attack, each skill and dodge,
each boss attack, the commonest hit. They get dedicated atlases first; the rest is covered with
code and shared atlases after.

## What a flipbook can be, and what must be code

| A flipbook fits                                                                                                                         | Code, with a flipbook as texture at most                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Fire, explosions, smoke and dust puffs, splashes, spark and hit bursts, energy orbs, swirls, slash crescents, bubbles, flames on a body | Anything between two arbitrary points (bolts, beams, chains): a ribbon along a path made in code, textured with a strips atlas |
| Static pictures: rune circles, sigils, crack masks, bolt and beam strips                                                                | Anything following a motion path (trails, dashes, wave fronts): ribbons or quads spawned along the path                        |
|                                                                                                                                         | Anything on a mesh's surface (a freeze shell, dissolve, a shield ripple, a wet body): a shader on that mesh                    |
|                                                                                                                                         | Ground marks that spread over time: one static decal revealed by a mask; redrawn frames cannot grow one pattern                |
|                                                                                                                                         | Large continuous things (rain, a fog layer, lava, a water surface): shaders or the template's effects                          |
|                                                                                                                                         | Anything that acts on the scene (knockback, pulling, wetting, freezing a target): code on the target                           |

## Generate an atlas

Use a square atlas per layer. Keep raw inputs in project work/vfx and cleaned images under the project asset root.
Start every prompt from this and add the lines for its kind:

```text
A game VFX flipbook sprite sheet of ONE <subject>, <played once | a seamless loop>. Square image.
Pure solid black background (#000000) everywhere; keep the background opaque black, do not make
it transparent. A strict 4x4 grid of 16 equal square cells, no borders, no gaps, no grid lines, no
text, no numbers. Every frame stays inside its own cell with a black margin of at least 12% of the
cell width on all four sides; nothing touches or crosses a cell edge. Frames run in reading order
(left to right, then top to bottom), and the subject stays centred and the same scale in every
cell. <frame by frame: what frames 1, 2–5, 6–10, 11–16 show>.
```

- **One-shot**: say how it starts, peaks and ends, at most 75% of the cell at its largest, and
  "frame 16 is almost completely black".
- **Loop**: "the last frame leads seamlessly back into the first".
- **Standing on the ground** (flames, wisps, a splash column): "its base stays at the horizontal
  centre, at 85% of the cell height, in every frame".
- **Seen from above** (ground fire spreading, a whirl, ripples): "seen from directly above".
- **Not glowing** (smoke, dust, mist, water): "softly and evenly lit from the front with no dark
  shadowed areas, so its brightness follows its density".
- **Tinted in code**: "monochrome, pure white and pale grey only; brightness is density".
- **Lined up with code** (a slash arc, a crescent, a ring): pin the geometry in words, such as "the
  arc's centre is the cell centre, it sweeps from 9 over 12 to 3 o'clock, its leading end at 3".
- **A decal mask**: "draw only the cracks as a clean mask: crisp white on black, no texture, no
  colour, no glow".
- **Strips** (bolts, beams; not a grid): "8 equal horizontal bands, one bolt in each, starting
  exactly at the middle of the band's left edge and ending at the middle of its right edge, at
  least 20% black above and below; same thickness and brightness" (a beam: "runs across the full
  width with no fading at the ends").

In our trials about one atlas in seven needed a second generation, nearly always for frames that
broke the margin. Each family's reference lists prompts that worked.

## Clean and measure it

Generated atlases come back in two forms: opaque on black, or background-removed with straight
alpha, arbitrary colour under nearly transparent pixels, dark halo shells and no pixel fully
opaque. Their size is seldom a multiple of the grid and frames drift. Every atlas goes through
the command before use, which composites over black, re-grids to power-of-two cells, removes
halos and feathers each cell's edge:

```bash
node "$S/scripts/atlas.mjs" "work/vfx/explosion-raw.png" public/vfx/explosion.png --radius 0.44,0.5
```

Without an output it only measures. It prints JSON: the source's `alpha` form, per-frame
`brightness`, `edge`, `centroid` and `box`, `frameStep` and `loopSeam` (a loop closes when the
seam is no larger than the usual step), and `warnings`. Act on them:

- **reaches its cell edge**: the frame runs into its neighbour. Generate again with the margin
  sentence stated more strongly; for one or two frames a `--mask box` can cut it.
- **comes within N% of its cell edge**: the circle mask feathers it; keep it.
- **off centre**: `--shift dx,dy` (cell units) when every frame is off the same way; a drift late
  in a one-shot (rising heat) can stay; a static sheet takes `--recenter 0.25,0.9`.
- **(nearly) black frames**: the usable sequence is shorter; play only the others.

| Option                           | Use                                                                                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--mode add` (default)           | Glowing layers, colours kept, opaque RGB                                                                                                            |
| `--mode tint`                    | Monochrome atlases tinted in code; grey, load as data                                                                                               |
| `--mode density`                 | Smoke, dust, mist, water: alpha is density, grey is baked shading; `--density lo,sat,ref` (0.025,0.32,0.8; water 0.03,0.3,0.95 with `--gamma 0.85`) |
| `--mode strips --rows 8`         | Bolt and beam bands, ends moved onto the centre line so any band follows any other; `--wrap` makes a beam's band seamless end to end                |
| `--knee lo,hi`                   | Black level cut: 0.02,0.09 default; 0.012,0.05 for faint smoke tails; 0.1,0.3 for decal masks                                                       |
| `--knee-on max`                  | Saturated reds and violets, whose luminance is low                                                                                                  |
| `--alpha-cut lo,hi`              | Grey translucent halos around a background-removed subject: 0.45–0.55 to 0.85–0.92                                                                  |
| `--mask circle --radius a,b`     | Round subjects: 0.42–0.44 to 0.49–0.5                                                                                                               |
| `--mask box --box x0,x1,y0,y1,f` | Base-anchored or wide subjects; a long bottom feather removes a drawn ground line                                                                   |
| `--grid`, `--cell`               | Frames per side (2 for a sheet of four decals) and output cell size (256 for most; 512 for decals and close-ups)                                    |
| `--split`                        | One file per cell, for a sheet of separate static pictures                                                                                          |
| `--gain`, `--fade-tail n`        | Brighten a dim atlas; fade a one-shot's last n frames to black                                                                                      |

Then look at the written atlas with the image reader: the subject whole in every frame, no
square edges, no dark ring.

## Play it

Copy one module from this Skill's folder into the game as `src/vfx.js`, by the renderer the game's
runtime creates (`core/three/runtime.js`): `scripts/vfx.js` for `WebGPURenderer`, or
`scripts/vfx-webgl.js` for `THREE.WebGLRenderer`. Never change a game's renderer to add effects.
Both hold the same classes with the same options: `Flipbook`, `Sparks`, `Ribbon` with `jagged`
and `boltPoints`, `LightPool`, `loadAtlas`, and `effectMaterial` for an effect mesh of your own
(TSL nodes in the first, a GLSL fragment shader in the second). Each system is one draw call; add
its `object` to the scene once and call `update(delta, camera)` every frame. Pass atlas paths
through `assetUrl`. On `WebGPURenderer` do not write GLSL, `ShaderMaterial` or `onBeforeCompile`:
they do not run there.

```js
// Use the project asset resolver. For root-hosted public assets only:
const assetUrl = path => "/" + path;
import { Flipbook, LightPool, loadAtlas } from "./vfx.js";
const fire = new Flipbook({ texture: loadAtlas(assetUrl("vfx/fire.png")) });
const lights = new LightPool(scene, { count: 8 });
const follow = (p) => p.copy(ball.position);
fire.spawn({ follow, life: 99, size: 1.6, fps: 18, color: [2.4, 1.4, 0.7] });
fire.spawn({ follow, life: 99, size: 1.1, fps: 26, frame: 5, spin: 2, color: [3, 2, 1.1] });
lights.flash({
  follow,
  color: [1, 0.55, 0.25],
  intensity: 60,
  distance: 9,
  life: 99,
  flicker: 0.3,
});
```

How each layer blends, set per particle with `occlude` and per system with `kind`:

| Layer                                            | Setting                                                        |
| ------------------------------------------------ | -------------------------------------------------------------- |
| Fire, magic, energy, sparks, bolts (they glow)   | `occlude: 0`: pure light, additive                             |
| Veils (cold mist, light snow)                    | `occlude` 0.3–0.65 with a dim tint                             |
| Things that cover (frost patches, crystal cards) | `occlude` 0.75–0.8                                             |
| Smoke, dust, splash, spray                       | `kind: "density"` atlas, `light: lights.lightAt`, sorted       |
| Monochrome atlases                               | `kind: "tint"`, colour from code (HDR, above 1 for a hot core) |

- Load `add` and `strips` atlases with colour (`loadAtlas(url)`), `tint` and `density` atlases as
  data (`loadAtlas(url, { color: false })`).
- Generated loops are redrawn frame by frame, not rotated, so a single quad boils. Stack two or
  three with different sizes, fps (18, 24, 30), spins and start frames.
- A one-shot plays its frames across the particle's life (`oneShot: true`); give each a random
  rotation unless the atlas has a direction.
- Base-anchored atlases take `anchor: 0.5`; an upright card under a camera looking down 50–60°
  needs `stretch: [1, 1.5]` or it reads squat.
- Lights come from the pool made at the start: adding a light while playing recompiles every lit
  material and stutters.

## Light and exposure

- A light rides with every projectile (`follow`, flicker 0.2–0.3), so it lights the ground it
  crosses. An impact pulse rises in 0.03 s and falls over about a second; a burning patch keeps a
  flickering light for about 3 s.
- Additive layers add up. Where cores overlap, keep the sum of their colours at about 2–3, and let
  the flash go white for at most two frames: in a night scene seen from 12 m an impact light of
  120 read well and 400 washed out the frame. A whole-screen flash peaks at about 0.55 opacity
  and is gone in 0.2 s.
- Non-glowing effects need light on them to read: raise the ambient or let the pool light them. A
  dark decal must be darker than the lit ground under it, measured in linear colour, not by eye.
- On bright, light ground additive glows wash out. Give the parts that must read alpha-over or
  darker cores (`occlude` 0.5–1), darken the ground locally under the effect (a soft shadow decal),
  strengthen rims and value contrast, and add bloom where the game has none or only a cheap one.
  The trials were all dark scenes: this is the known fix, not yet verified in a trial.

## Check from the game camera

Give the game a hook that freezes the effect clock at a time (fixed 1/60 steps and a seeded
random, such as `?t=0.85`), then take a `screenshot` from the playing camera at each phase:
mid wind-up, mid-flight, the impact frame and 0.3 s after, the linger at about 2 s, and the
busiest moment (several casts at once). For each, name the largest gap against what that phase
should show (a hard edge, a box around a quad, a white-out, a dark effect lost on the ground,
something the wrong size for the target) and fix it before adding more. Inspect performance with available project counters or browser profiling.

Screenshots are stills. They cannot show whether a loop boils, how the timing feels, how strong
the shake or hit-stop is, or whether a sequence flickers. Say which of these you could not see,
and ask the person to watch them. Put the values that shape the feel (sizes, colours, light
intensity, durations) in `public/tuning.json`, so they can tune them while playing.

## Families

Before building an effect whose family is listed here, read that reference, also inside a request
for many effects: a whole-game run drew its sword slash as a shader arc, where the melee reference
prescribes a generated slash atlas on the swing plane. Read only the one the effect belongs to:

- [Projectiles and explosions](references/projectiles-explosions.md): fireballs, frost bolts,
  arrows of energy, meteors, impacts.
- [Beams and bolts](references/beams-bolts.md): lightning between points, chains, drain beams,
  strikes from the sky.
- [Melee trails](references/melee-trails.md): slashes, spins, slams, sword waves, hit-stop.
- [Ground decals and reveals](references/ground-decals.md): rune circles, cracks, scorches, frost
  patches, telegraphs.
- [Smoke, dust and water](references/smoke-dust-water.md): lit non-glowing media, tornadoes, waves,
  splashes.
- [Status and surfaces](references/status-surfaces.md): burning, frozen, shocked, poisoned, shields,
  buffs, dissolves, damage numbers.
- [Ambient and scene](references/ambient-scene.md): torches, portals, fog, motes, loot beams,
  weather.

When the game's camera is not a fixed high view (third-person, low, orbiting, or coming close),
read [other cameras](references/cameras.md): which effects hold, which break, and the fixes.
