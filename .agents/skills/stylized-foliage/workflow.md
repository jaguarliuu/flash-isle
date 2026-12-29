The guiding idea: **vegetation should read as a few big soft shapes, not thousands of noisy little ones.** Almost every trick below (up-biased grass normals, sphere-projected leaf normals, banded toon ramps, terrain-coloured grass roots) exists to make many small primitives shade like one coherent surface.

The reference implementation was organised as `src/shaders.js` (all WGSL: `GRASS`, `FLOWERS`, `TRUNK`, `LEAVES`, `FALLING`, `TERRAIN`, `HEIGHTMAP_CS`, shared `COMMON`), `src/trees.js` (procedural tree templates) and `src/main.js` (setup, culling, instancing, shadow splat, draw order). Those files are **not bundled with this Skill**; the formulas and snippets below are the spec. Mirror that file split when you write a new implementation.
- **Check every stage** with a screenshot from a low camera (grass at eye level) and a high one (field and groves). Look for the failures named below: black specks at the grass fade, floating roots, popping LOD, trees that shade as one ball, washed-out colour.

---

## 1. Architecture

```
init:   compute → heightmap texture (rgba16float: height, normal.x, normal.z, grassDensity)
        read back to CPU (height queries, placement, culling bounds)
        build N tree templates → merge into one vertex/index buffer
        scatter trees (grove noise + min spacing), splat canopy shadows into an r8 texture
frame:  CPU: camera-snapped grass patches → frustum + distance cull → near list / far list
        CPU: trees → sphere-frustum cull → group by (template, near|far) → instance buffer
        draw: player → grass(hi) → grass(lo) → trunks → leaf cards → flowers → falling leaves → terrain → sky
```

Draw front-to-back-ish (foliage before terrain, sky last at depth 1 with `less-equal`) so early-Z kills terrain/sky fragments hidden under grass.

One uniform struct feeds every pass (proj, view, invViewProj, camera+time, sun dir+intensity, player pos+radius, grass params, flower params). Use **explicit bind group layouts** shared across pipelines so a shader may declare a binding it doesn't use (with `layout: 'auto'` that breaks).

Everything that varies per blade/flower/leaf is derived from a **hash of its world position** — nothing per-instance is stored except patch origins and a shared offset table. Moving the camera never rebuilds buffers, and results are deterministic.

---

## 2. Grass (port of SimonDev's Quick_Grass, MIT)

### Geometry & placement
- World is tiled into **10 m patches** snapped to the camera grid. Each patch draws the same `B` blades (3072 desktop / 2048 mobile) using a shared table of random 2D offsets in `[-5, 5]²`.
- One blade = a strip of `SEGS` segments, `(SEGS+1)*2` vertices, **no vertex buffer**: `vertex_index` gives `xSide = vid % 2` and `heightPercent = (vid - xSide) / (2*SEGS)`. Index buffer per LOD: `[v, v+1, v+2,  v+2, v+1, v+3]` per segment.
- Instance index → `patch = ii / B`, `blade = ii % B`; root = patch centre + offset; root.y sampled from the heightmap.
- Per-blade randoms from `hash42(root.xz)`: yaw angle, shade (0.75–1), height (0.75–1.5 ×), lean (0.1–0.4 rad). Blade width profile `easeOut(1-h, 2)` (tapered tip) near, linear far.
- A density mask (heightmap `.a`: paths, bare patches, steep slopes) kills blades by `step(1 - density, hash)` → height 0.

### Shape and bend (vertex shader)
```wgsl
let curve = -randomLean * mix(easeIn(hp, 2.0), 1.0, highLODOut);   // static curl
var p = rotateX(curve) * vec3f(x, y, 0.0);                         // bend in blade plane
let gm = rotateAxis(pushAxis, pushLean) * rotateAxis(windAxis, windLean * hp) * rotateY(randomAngle);
p = gm * p + root;
```
Because `windLean` is multiplied by `hp` per vertex, the rotation grows up the blade → a smooth bend, not a rigid tilt.

**Single-sided trick.** The original draws both faces. Instead draw one face with `cullMode: 'none'` and pick the side in the VS: `zSide = sign(dot(faceNormal, viewDirXZ))`; flip normals by `zSide`. Half the vertices.

**View-space thickening.** Blades seen edge-on vanish; widen them in view space:
```wgsl
let vdn = abs(dot(face, viewDirXZ));
let thicken = easeOut(1.0 - vdn, 4.0) * smoothstep(0.0, 0.2, vdn);
mv.x += thicken * (xSide - 0.5) * width * 0.5 * zSide;   // after view transform
```

### Shading (the stylized part)
- **Normals ~75 % up**: `n = normalize(mix(UP, bladeNormal, 0.25))`. The field lights like one soft surface — this is the single most important look decision. Two normals rotated ±0.3π around the blade are interpolated by `xSide` to fake a rounded blade.
- Colour: base `(0.02,0.075,0.01)…(0.025,0.1,0.01)` → tip `(0.65,0.8,0.25)…(0.8,0.9,0.4)` (linear), `mix(base, tip, hp⁴) * shade`. Root AO `mix(0.25, 1, hp²)`; darker crease along the blade's centre line.
- Light: wrapped diffuse `(N·L + 0.5)/1.5`, weak Blinn-Phong, **backscatter** `((V·−L)+0.5)/1.5 * 0.5` (blades glow when backlit), hemisphere ambient.
- For a stronger open-world anime look: take the root colour from the terrain colour map and add bright "gust bands" (tip brightening where wind noise is high).

### Dynamics
- Wind: direction `noise(root.xz*0.05 + 0.05t)` (radians), strength `easeIn(remap(noise(root.xz*0.25 + t), -1,1, 0.25,1), 2) * 1.25`, plus per-blade lean jitter `noise(t*0.35 + root.xz*137.4) * 0.1`.
- Push: tilt the whole blade about its root away from the player, `1.1 rad * (1 - smoothstep(0.8r, 2.6r, dist))`, halved where wind is already strong (the original 0.2 rad gated fully by wind is invisible in practice).

### LOD
- Two pipelines from one shader via `override SEGS`: **6 segments within 15 m, 1 segment beyond**, max distance 100 m (80 on mobile). Patch LOD is chosen by AABB distance on the CPU.
- Per-blade, before the switch: `highLODOut = smoothstep(lod*0.5, lod, dist)` morphs width profile, curl and colour to the low-LOD form so the swap doesn't pop.
- Fade-out: `lodFadeIn = smoothstep(lod, maxDist, dist)` scales height to 0. **Pitfall:** shrinking blades expose only their dark AO'd roots → a field of black specks. Fade AO to 1 and lerp colour to the terrain's far-field grass colour as `lodFadeIn → 1`, and paint the terrain with that same colour beyond the grass distance.
- Culling: CPU frustum test per patch (AABB from 3×3 height samples, + max blade height). Fine up to ~1M blades; beyond that move to compute culling + `drawIndexedIndirect`.

---

## 3. Flowers (riding on the grass patches)

- Reuse the grass patch lists; `F` flowers per patch (140 desktop / 90 mobile), position `patch + (hash(patch, k) - 0.5) * 10`. Only draw patches within the flower distance (60 m): sort the far list so those patches come first, then draw only the first `nNear` of them.
- **Drifts, not confetti**: existence `hash < smoothstep(0.42, 0.78, noise(xz*0.045)) * density`; kind (6 colours) from a *slower* noise `noise(xz*0.018)` plus a little hash jitter, so each drift is mostly one colour. No flowers where heightmap density < 0.6.
- Geometry: 10 vertices, no buffers. `vid < 6` → 2-segment stem (view-space width offset like grass); `vid 6..9` → head quad whose normal is `mix(stemUp, toCamera, 0.4)` (readable from oblique views), randomly rotated in-plane.
- Petals drawn in the fragment shader, no texture: `d = 0.55 + 0.42*pow(|cos(θ·n/2)|, 0.7) - r` (n = 5 or 6), centre disc `r < 0.25` in yellow/orange, radial darkening toward the centre.
- Use **exactly the grass wind and push formulas** so flowers sway in sync with the blades around them. Flower height scales with the grass height setting; keep flowers taller than the grass, or they disappear.
- Fade size to 0 over the last 40 % of flower distance.

---

## 4. Trees

### Templates + instancing
- Generate **3 variants × 5 styles = 15 templates** (oak, pine, birch, autumn maple, cherry blossom), merge them into one trunk buffer and one leaf-card buffer, and draw each template with `drawIndexed(count, n, firstIndex, baseVertex, firstInstance)`.
- Per-instance data (32 B, instance-step vertex buffer): `pos.xyz, rotY, scale, seed, style, cardScale`. Rebuild the instance buffer each frame from the visible list grouped by (template, near/far); a few hundred trees is trivial on the CPU.
- Placement: random candidates accepted with probability from a low-frequency "grove" noise (plus ~4 % lone trees); style from a regional noise plus randomness (so styles cluster but mix at the edges); min spacing 4 m (pines) or 6.5 m; reject on paths and low-density ground.

### Trunk geometry (ez-tree-style recursion, but light)
- `branch(p, dir, len, radius, depth)`: 3–6 segments, each step `dir = normalize(dir + wobble*rand + upBias)`, radius tapering to 40 %; spawn 2–8 children along the upper part at `spread` angles around random azimuths; tubes of 8/6/4 sides by depth. Leaf clusters sit at branch tips.
- Per style: oak (depth 2, spread 0.8), birch (tall thin trunk, depth 1, many short upward branches, small clusters), maple (denser rounder crown), cherry (short trunk, wide spread ≈1.0 rad, flattened clusters `squash 0.62`), pine (straight trunk + 7–9 rings of flattened clusters shrinking with height into a cone).
- Store `hf = y / treeHeight` per vertex; wind uses it.
- Keep template triangle counts low: the ez-tree author notes its full models are 10k–40k triangles each, which is too heavy for hundreds of instances.

### "Fluffy" foliage cards (Dougall / Karlsson technique)
- Each cluster sphere gets `clamp(r²·13, 10, 90)` cards placed in its volume (`radius * (0.35 + 0.65·cbrt(rand))`, y squashed per style). Each card has 4 vertices sharing its centre, a corner (±1, ±1), a size (0.5–0.8 m), a normal, two randoms, an AO value and `hf`.
- VS: transform the centre to world, then to view space, then offset by the rotated corner **in view space** — the card always faces the camera, so the crown looks full from every angle:
```wgsl
let a = r.x * 6.2832;
let k = corner.xy;
let off = vec2f(k.x*cos(a) - k.y*sin(a), k.x*sin(a) + k.y*cos(a)) * size * scale * cardScale;
var mv = u.view * vec4f(worldCentre, 1.0);
mv = vec4f(mv.xy + off, mv.z, mv.w);
```
- Leaf silhouette without textures: lobed polar edge `0.72 + 0.16cos7θ + 0.07cos13θ − r` (pine: `0.62 + 0.3·|cos 5.5θ|³`). Many overlapping lobed cards → a leafy crown edge.

### Shading (crown-centre normal transfer + toon ramp)
- Normal = `normalize(0.55·dir(card − clusterCentre) + 0.45·dir(card − crownCentre))`. Pines use a cylindrical crown centre at the card's height, otherwise the whole conifer shades like one ball.
- AO = `0.6·(distance from crown centre / crown radius) + 0.4·(distance from cluster centre / cluster radius)`. Inner cards go dark, so clusters read as separate puffs.
- `t = (N·L·0.5 + 0.5) · mix(0.45, 1, AO) + jitter`, then **4 colour bands** (light / mid / dark / deep) through narrow smoothsteps at 0.23, 0.45 and 0.69. Each style gets its own 4-colour ramp. Backlit rim: `+ light · pow(V·−L, 4) · 0.45 · AO`. Per-tree brightness jitter ±10 %.
- Trunks: Lambert + hemisphere ambient, procedural bark noise; birch is white with dark dashes. Under-canopy AO `mix(1, 0.45, smoothstep(0.25, 0.75, hf))`.

### Canopy shadows without shadow maps
Splat each cluster on the CPU into a world-space r8 texture (1 texel/m): project its centre along the sun (`xz − sun.xz/sun.y · height`) and draw a soft ellipse (major axis `r / sin(elevation)`, capped at 1.8r, along the sun's horizontal direction), multiplied by noise for dappling, max-blended. Grass samples it once per blade in the VS; terrain, flowers and leaves sample per pixel. It is cheap, soft, and reads very painterly. **Keep CPU and GPU rotations identical**: WGSL `rotateY` is `x' = c·x − s·z, z' = s·x + c·z`.

### Dynamics
- Whole-tree sway, shared by trunk and cards so they never separate: `offset = windDir · 0.035·H·wind·s(t) · hf²` with `s(t) = 0.5 + 0.35 sin(1.1t + seed + phase(xz)) + 0.15 sin(2.7t + 17·seed)`, plus a small downward term.
- Per-card flutter: about 3.5 cm of sinusoidal jitter at different frequencies per axis.

### LOD
- **Card subset LOD**: shuffle card order inside each template at generation time. Far trees (> 55 m) draw only the first 35 % of the indices, with cards enlarged by `0.9/√0.35`. Same buffer, no second mesh, and the silhouette barely changes.
- Cull trees with a sphere test (crown centre, radius + 1.5 m, also covering the trunk), with a max distance around 420 m that fog hides.

---

## 5. Falling leaves (analytic particles, zero state)

No simulation buffer: each particle's position is a pure function of time.
```wgsl
let T = mix(7.0, 13.0, h.x);              // per-leaf period
let tt = time + h.y * T;
let ph = fract(tt / T);   let ft = ph * T;
let h2 = hash42(vec2f(floor(tt / T) + k*3.3, seed*7.7 + k));   // new start point every cycle
var p = crownCentre + (h2.xyz - 0.5) * crownRadius * vec3f(1.5, 0.6, 1.5);
p.y -= ft * fallSpeed;                                        // 0.85 m/s, cherry petals 0.55
p.xz += sin/cos(ft*w + phase) * 0.45 + windDir * ft * 0.45 * wind;
let ground = heightmap(p.xz) + 0.03;  let landed = p.y <= ground;  p.y = max(p.y, ground);
// tumble with rotateX(ft*a)*rotateY(ft*b) while falling; lie flat (random yaw) once landed
// alpha: fade in over first 5 % of the cycle, out over last 12 %
```
- The CPU uploads only the closest ~96 non-pine trees within 45 m (crown centre, radius, style, seed); draw `nTrees × 24` instanced quads.
- Leaf shape: pointed ellipse `0.95·(1−y²)^0.8 − |x|`; cherry petals get a notch at the tip. Colour comes from the tree's palette (mid → light).

---

## 6. Shared rendering details

- **Alpha-to-coverage instead of alpha blending** for cards, petals and leaves: `multisample: { count: 4, alphaToCoverageEnabled: true }`, alpha = `saturate(d / fwidth(d) + 0.5)` from the analytic shape distance `d`. This gives antialiased cutouts with no sorting.
- **WGSL uniformity**: `fwidth`/`dpdx` inside an `if` that depends on a varying is a compile error. Compute the shape before branching, then `select()`.
- **WGSL `smoothstep(a, b, x)` with `a > b`** is not portable. Write `1 − smoothstep(b, a, x)`. GLSL code that relies on the reversed form (Quick_Grass does this twice) has to be rewritten.
- GLSL `mat3(...)` and WGSL `mat3x3f(...)` are both column-major, so rotation helpers port verbatim.
- Hashing: PCG on `bitcast<vec2u>(worldPos)`; value noise on integer lattice cells.
- WGSL `const` arrays may be indexed at runtime, so per-style palettes can live in the shader.
- Heightmap: write `rgba16float` from compute (a core storage format), read back with `bytesPerRow = width*8` (already 256-aligned at 1024 wide), and decode the half floats on the CPU. If the terrain mesh is coarser than the heightmap, blade roots can float by a few centimetres; fine for smooth terrain, otherwise make both sample the same grid.
- Colour pipeline: linear lighting → exponential fog toward the horizon colour → ACES fit → gamma 2.2. Washed-out look? The usual culprits are blue sky ambient on up-facing normals and fog density. The values that worked: ambient sky `(0.2,0.26,0.34)×2`, ground `(0.07,0.08,0.04)×2`, sun 3.2, fog 0.0026/m.

---

## 7. Defaults that hold up

| | desktop | mobile |
|---|---|---|
| grass blades / 10 m patch | 3072 | 2048 |
| grass hi-LOD / max distance | 15 / 100 m | 15 / 80 m |
| grass height | 1.5 m × 0.55 × (0.75–1.5) | same |
| flowers / patch, max distance | 140, 60 m | 90, 45 m |
| trees | 380 | 260 |
| tree far-LOD distance, card fraction | 55 m, 35 % | same |
| falling leaves | 24 × 96 nearest trees | same |
| MSAA / DPR cap | 4×, 2.0 | 4×, 1.5 |
| FOV | 55° | 70° when portrait |

---

## 8. Testing

- Add URL flags for repeatable shots: `?still&frames=2&pos=x,z&cam=yaw,pitch,dist` freezes time and places the camera, so before/after screenshots compare like for like.
- Check navigator.gpu and adapter availability in the target browser before selecting WebGPU.
- Serve with `Cache-Control: no-store` and version module imports (`main.js?v=…`, `./shaders.js?v=…`) so edits are not hidden by a cached old shader.

## 9. Scaling up / integrating into a bigger world

1. Swap the generated heightmap for the world's own heightmap; derive the density channel from road, water and building masks.
2. Grass and flowers already follow the camera. Trees and the canopy-shadow texture need per-chunk streaming (or a camera-following shadow window).
3. Past roughly a thousand trees or a few million blades: move culling to compute, write compact visible lists plus indirect args, and use `drawIndexedIndirect`.
4. Share the sun, ambient, fog and tonemap uniforms with the rest of the renderer.

## Licences

The grass section ports MIT-licensed code (SimonDev's Quick_Grass) and the tree section follows ez-tree (MIT). Other linked sources are for visual study only. Check permissions before reusing external code. When you write an implementation from this Skill, add a `THIRD_PARTY_LICENSES.md` to the project that reproduces each MIT copyright notice and licence text, and keep the attribution comments above the ported shader functions. Never copy code from the GDC talk, blog posts or videos listed below; they are technique references only.

## References
- SimonDev, Quick_Grass — github.com/simondevyoutube/Quick_Grass (MIT); Ghost of Tsushima GDC 2021 "Procedural Grass" (Wohllaib)
- Michael Dougall, "Creating fluffy trees with Three.js" — douges.dev/blog/threejs-trees-1
- Lightning Boy Studio, "How to Create Ghibli Trees in 3D"; craftzdog/ghibli-style-shader (visual reference only)
- Dan Greenheck, ez-tree — github.com/dgreenheck/ez-tree (MIT)
- Three.js Grassworks (techredux) — LOD subsets + dithered transitions, billboard far grass
