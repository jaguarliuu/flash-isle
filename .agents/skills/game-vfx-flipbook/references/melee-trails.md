# Melee trails

Slashes, spins, slams, sword waves and the feedback that makes a hit land.

## Atlases

| Atlas     | Kind                 | Prompt notes                                                                                                                                                                                                                                        |
| --------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Slash     | one-shot             | "the arc's centre is the cell centre, radius about a third of the cell, it sweeps over the upper half from 9 over 12 to 3 o'clock, clockwise, thickest and brightest at its leading end at 3 o'clock"; frames 1–4 draw the arc, 5–8 full, 9–16 fade |
| Hit spark | one-shot, monochrome | a star burst; tint per element                                                                                                                                                                                                                      |
| Dust      | one-shot, density    | for drags, slams and tips                                                                                                                                                                                                                           |
| Cracks    | static mask          | "draw only the cracks as a clean mask: crisp white on black, no texture, no colour, no glow" (ground-decals.md)                                                                                                                                     |
| Energy    | loop                 | a crescent for a sword wave: "convex side facing right, horns pointing back-left"                                                                                                                                                                   |
| Wind ring | loop, top-down       | "a ring of wind streaks turning counter-clockwise, inner radius 30%, outer 45% of the cell"                                                                                                                                                         |

Pinned geometry is followed roughly, never exactly: measure it. The slash came back with its
centre at (0.518, 0.538) of the cell, radius 0.33 (band 0.28–0.37) and a span of −62° to +76°
instead of ±90°. `--shift 0.018,0.038` re-centred it; the measured radius and head angles then
drove the code. Read a frame's arc from the cleaned atlas with the image reader, or fit it in a
short script.

## A slash that follows the blade

One swing model drives both the blade and its trail. A swing is a plane through a pivot at the
chest, with in-plane axes V (the blade at mid-swing, the image's 12 o'clock) and U (the motion
at mid-swing, 3 o'clock). The blade points along `U sin φ + V cos φ` as φ eases from φ0 to φ1;
the sword mesh is posed from that direction and the arm re-aimed at the grip each frame.

The trail is one quad on the same plane, centred on the pivot, sized so the arc's measured outer
radius equals the blade tip's reach, double-sided. A swing the other way passes the opposite U:
the quad is then seen from behind and the picture mirrors, so the crescent bends the right way.
A polar mask hides whatever is drawn ahead of the blade, and the frame follows the blade angle, so
the arc grows with the swing (TSL, for `vfx.js`; with `vfx-webgl.js` the same in a GLSL
fragment shader passed to `effectMaterial({ uniforms, fragmentShader })`):

```js
import * as THREE from "three/webgpu";
import { atan, float, mod, smoothstep, texture, uniform, uv, vec2, vec4 } from "three/tsl";
import { effectMaterial } from "./vfx.js";

const head = uniform(-1.5); // the blade's angle in the picture: −π/2 at 9, 0 at 12, +π/2 at 3 o'clock
const frame = uniform(0); // 0–15, from the blade angle while it swings, then on to fade
const colour = uniform(new THREE.Color(2.5, 2.2, 1.8));
const cell = (index) =>
  vec2(
    mod(index, 4).add(uv().x).div(4),
    float(1).sub(index.div(4).floor().add(1).sub(uv().y).div(4)),
  );
const picture = texture(slashMap, cell(frame.floor()));
const angle = atan(uv().x.sub(0.5), uv().y.sub(0.5)); // clockwise from 12 o'clock
const behind = smoothstep(head.add(0.08), head.sub(0.02), angle);
const slash = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  effectMaterial({ output: vec4(picture.rgb.mul(colour).mul(behind), 0) }),
);
// each frame: slash.position = pivot; slash.quaternion from (U, V, U×V); slash.scale = reach / 0.37
```

Each frame set `head` from φ, offset so that the drawn head (+76° in the measured sheet) lands on
the blade's end angle, and `frame` from the measured head angle of frames 1–4 (2°, 19°, 45°, 70°
in that sheet) while it grows.

- A combo: forehand (right to left, slightly descending), backhand (mirrored, slightly rising), a
  heavy wide forehand at 25° tilt and 1.2x scale. A swing plane steeper than about 30° is seen
  almost edge-on from a high camera and reads as a thin line: flatten it.
- A whirlwind: three crescents in the horizontal plane, re-oriented every frame so the drawn head
  stays on the blade while the hero spins (normal down mirrors the clockwise picture into a
  counter-clockwise spin), a wind ring turning with it, dust dragged at the feet.
- A sword wave: the energy crescent as a projectile with after-images at alpha about 0.085, a
  light carried 0.8 m above it, a glowing cut mark left on the ground.

## Making the hit land

- Hit-stop: the simulation runs at 4% speed (or stops) for 60–90 ms of real time, 130 ms on a
  critical hit; camera shake keeps running in real time.
- Knockback: a quick push and tilt, a slower spring back; a brief flash of the target's emissive.
- Hit spark rotated to the hit direction, sparks with gravity and bounce, debris chunks that
  settle and sink after 3.5–5 s.
- A slam: hop, overhead trail, impact flash, both near targets thrown, cracks glowing and spreading
  over 0.3 s, a dust ring, debris; dark cracks with a pale rim stay about 4 s.

## Pitfalls

- An overhead trail on a near-vertical plane reads when the hero faces sideways and foreshortens
  to a line when he faces the camera.
- Hits on the far side of a target are hidden by its body; place the spark on the side facing the
  camera, or push it toward the camera.
- A whole-body white tint on every hit reads as a flash only in stills; keep it short.
