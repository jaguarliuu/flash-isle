# Beams and bolts

Lightning between two points, chain lightning, drain beams, strikes from the sky. The path is
code; the atlas only gives the stroke its texture.

## Atlases

- **Bolt strips** (`--mode strips --rows 8`): 8 equal bands, one bolt each, from the middle of the
  left edge to the middle of the right edge, at least 20% black above and below, same thickness and
  brightness. Measured: every bolt core sat 6–8% of its band below the centre, with both ends at
  the same height; the strips mode moves both ends onto the centre line so any band follows any
  other.
- **Beam bands** (`--mode strips --rows 4 --wrap`): 4 bands of the beam running across the full
  width with no fading at the ends. The bands came back not exactly at the quarters and not
  seamless; `--wrap` cross-fades each band with itself shifted by half its width.
- Contact flash (one-shot), crackle (loop: every frame a new tangle, which suits electricity),
  ground crawl (loop, top-down) for where a bolt touches the floor.

## A bolt between two points

- Path: `jagged(length, { step: 0.3, roughness: 0.12 })` from `vfx.js`, midpoint displacement with
  2–7 levels from the length. It is stored as offsets from the straight line, so `boltPoints(a, b,
offsets)` keeps it attached while either end moves (an orb in flight, a twitching target, the
  caster's hand). Ground arcs pass `flat: true` and stay a few centimetres above the floor.
- Branches: 0–7 shorter `jagged` paths from points along the main one, each its own ribbon.
- Look: a `Ribbon` with the strips atlas, width 0.2–0.35 m, tile about 7 widths; each tile picks a
  band by hash, so a long bolt never repeats one band. Tint it in code (a blue-violet sheet toward
  cyan-white: colour about [1.2, 1.6, 3]).
- Glow: a second, wider ribbon (or the ribbon's `glow`), its width capped in metres. An uncapped
  5–8 m glow on a sky bolt's branches read as flat translucent planks near the camera.
- Flicker: every 40–70 ms (±25%) make a new path and seed and a new brightness; about one in eight
  is nearly dark, a strobe. A chain's tip races to the target in 40 ms before it holds.
- Additive, depth-tested, not depth-writing: targets and pillars hide the bolt behind them.

## Spells

- **Chain lightning**: from the hand to the target nearest the click, then to the nearest
  unvisited target within 8.5 m, up to 5 jumps, one every 0.16 s; each bolt lives 0.55 s and gets
  narrower with each jump; a thinner second strand makes it look braided. Each hit: a contact
  flash, sparks, a light blink and 1.2 s of electrocution (status-surfaces.md).
- **Strike from the sky**: a telegraph circle for 0.8 s (rim, rotating ticks, fill growing to the
  rim) with the scene darkened by about half; then a 2.4 m-wide bolt from 40 m up and two thinner
  side bolts, brightness stroke, gap, restroke, gap, tail. A target within 1.4 m of the mark draws
  the bolt to its head: passing behind it, the target cut the bolt with hard lines.
- **Orb**: a lightning orb that throws an arc to the ground 1.2–2.5 m away every 50–100 ms, each with
  a contact flash and a small ground-crawl patch.
- **Drain beam**: three camera-facing strips of about 72 segments along an arched path that writhes
  with two sine layers that are zero at both ends: a wide one with the beam atlas, a narrower
  coloured one and a thin white core, each scrolling toward the caster at its own speed. Blobs
  travel along the core at about 7.5 per second, accelerating into the hand; both ends glow with a
  light. It reaches out in 0.25 s, holds, and retracts into the hand.

## Pitfalls

- The strike's first version washed the whole frame white for 0.3 s (an overlay at 0.85 for
  0.45 s, a sky boost and a 900-intensity light). Peak for about two frames; keep the bolt
  readable through it.
- A static field drawn as a clean code circle reads as interface, not electricity: break its rim
  into flickering segments and flare ground-crawl patches at random spots, 8–16 per second, so
  the floor never looks stamped.
- Clean code shock rings look like interface on near-camera strikes; keep them dim and short.
