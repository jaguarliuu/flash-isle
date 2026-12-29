# Ground decals and reveals

Rune circles, summoning circles, cracks, scorches, frost patches, wet ground, telegraphs. A decal
is a flat quad a centimetre above the ground (or `orient: "flat"` in a `Flipbook`), its look from a
static picture and its change over time from a mask in code.

## Generated frames cannot grow one pattern

Each frame of a "spreading cracks" atlas is drawn anew: the main directions stay, the lines
change, and the "held" last frames still differ from each other. Played as a sequence, the pattern
shimmers. Use one static picture and reveal it:

- **Radial reveal** (cracks, scorch, frost spreading): show texels within a radius that grows over
  0.3 s from the centre, with a soft edge of about 10% of the radius. If you do play growth frames,
  cross-fade them over the same 0.3 s under the radial reveal, then hold one frame.
- **Angular reveal** (rune circles traced by a pen): show texels whose angle about the centre is
  behind a sweeping angle, outer rings first (a radius lag), with a bright drawing head at the
  sweep; dissolve it at the end with noise and glowing edges.
- **Melt or erosion** (frost, crystals, ice): as the particle's alpha drops, raise a threshold on
  the picture's brightness so thin, faint parts go first and it shrinks back instead of fading
  evenly.

```js
// a radial reveal on an effect quad of your own: `grow` 0 → 1 over 0.3 s
const r = uv().sub(0.5).length().mul(2); // 0 at the centre, 1 at the cell edge
const shown = smoothstep(grow.add(0.1), grow, r);
```

## Atlases

- **Sigils and circles**: a 2 x 2 sheet of four static pictures (`--grid 2 --cell 512
--knee-on max --knee 0.1,0.3 --recenter 0.25,0.9 --split`). They came back off-centre in their
  cells (centres at 46–47% height, different radii) and with blotchy translucent fills; the max
  knee removed the fills and kept the line glow, `--split` keeps mipmaps from bleeding between
  pictures.
- **Crack and gash masks**: "draw only the cracks as a clean mask: crisp white on black, no
  texture, no colour, no glow". The gash followed it; the cracks still got a grey glow, removed by
  `--knee 0.12,0.32`. Small chips and hairlines repeat on every stamp and read as barbed wire:
  drop blobs under about 60 px and use a higher threshold for the dark core.
- **Ground frost**: "irregular, asymmetric, lobed patch, NOT a snowflake, no radial symmetry, no
  rays". The first version, six-fold frost snowflakes, read as stickers or a doily carpet when
  dozens were laid down. Cap each patch's last frame differently (frames 10–15) so neighbours
  differ.

## Dark decals on a dark ground

A cracks mask drawn as thin dark lines looked like the floor's own grout. A crater or wet patch
the same brightness as the floor was invisible, or read lighter. What worked:

- Decide the ground's lit value first (one lit stone floor measured about 0.004 linear) and make a
  dark decal clearly darker than that, not just "dark".
- Build a dark decal as a near-black core over a faint, pale, dusty rim (from the mask: core = lines
  dilated 1 px, rim = a wide blur).
- Glowing cracks: an additive copy of the mask, warm, for the first 0.75 s (a slam) to 3 s (a
  thunder strike), cooling; then the dark decal alone for 4–9 s.
- Wet ground: darker, plus a soft highlight from the main light on low-frequency noise normals, so
  it reads glossy without sparkling; it dries from its oldest end over about 6.5 s.
- A dark pool under a rune circle (an alpha-blended noisy dark disc) gives the lines and any dark
  smoke contrast.

## Telegraphs

A circle with a rim and a fill that grows to the rim by the impact time (0.8 s for a strike from
the sky, 1.3 s for a meteor), motes rising inside it. Clean code circles read as interface: keep
the rim broken or textured, and the colour of the spell, not white.

## Pitfalls

- A big decal near a wall or pillar goes under it: decals do not project onto props.
- A decal over many tiles of a normal-mapped floor catches the light as hard rectangles under a
  low point light: raise the light or the floor's roughness (0.84–0.94 worked).
