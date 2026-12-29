// Building blocks for game effects on three.js WebGPURenderer (TSL), the renderer of the
// meshy-web-games template. Copy this file into the game (src/vfx.js) and build each effect from:
//
//   const fire = new Flipbook({ texture: loadAtlas(assetUrl("vfx/fire.png")), grid: 4 });
//   scene.add(fire.object);
//   fire.spawn({ position, size: 1.2, fps: 24, life: 0.4, color: [3, 1.6, 0.6] });
//   // every frame: fire.update(delta, camera)
//
// Flipbook   camera-facing, upright or flat quads playing an N x N atlas, one draw call each. Every
//            layer uses premultiplied blending with a per-particle `occlude` from 0 (pure light,
//            additive) to 1 (covers what is behind it); kind "density" plays an RGBA atlas whose
//            alpha is density (smoke, dust, water) and is lit by `light` on the CPU.
// Sparks     soft dots stretched along their screen-space velocity (embers, sparks, motes).
// Ribbon     a camera-facing strip through points, textured with a strips atlas (bolts, beams,
//            trails); `jagged` builds a bolt's path relative to its two ends.
// LightPool  a fixed set of point lights created up front, so starting an effect never adds a
//            light (which would recompile every lit material).
// effectMaterial  the same blending for an effect mesh of your own (a slash on its swing plane).
//
// Colours are linear and may exceed 1 (HDR) so the post chain's bloom picks up hot cores.
import * as THREE from "three/webgpu";
import {
  Fn,
  abs,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  cross,
  dFdx,
  dFdy,
  float,
  floor,
  fract,
  hash,
  length,
  luminance,
  max,
  min,
  mix,
  mod,
  mrt,
  normalize,
  output,
  positionGeometry,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";

const loader = new THREE.TextureLoader();

/**
 * An atlas written by the Skill's atlas command, returned at once and filled when it loads.
 * `color: true` for its add and strips modes (sRGB colours); false for tint and density (data).
 */
export function loadAtlas(url, { color = true } = {}) {
  const map = loader.load(url);
  map.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;
  return map;
}

const DEFAULTS = {
  velocity: [0, 0, 0],
  life: 1,
  delay: 0,
  size: 1,
  size1: undefined,
  rotation: 0,
  spin: 0,
  frame: 0,
  fps: 24,
  color: [1, 1, 1],
  color1: undefined,
  alpha: 1,
  fadeIn: 0,
  fadeOut: 0.7,
  drag: 0,
  gravity: 0,
  bounce: 0,
  occlude: 0,
  stretch: 0,
  follow: null,
};

const toArray = (v) => (Array.isArray(v) ? v : [v.x, v.y, v.z]);

/** Particle state on the CPU, shared by Flipbook and Sparks. */
class Pool {
  constructor(capacity) {
    this.capacity = capacity;
    this.items = [];
    this.free = [];
    for (let i = capacity - 1; i >= 0; i--) {
      this.free.push(i);
    }
  }

  spawn(options) {
    const index = this.free.pop();
    if (index === undefined) {
      return null;
    }
    const s = { ...DEFAULTS, ...options };
    const p = {
      index,
      position: new THREE.Vector3(...toArray(s.position ?? [0, 0, 0])),
      velocity: new THREE.Vector3(...toArray(s.velocity)),
      age: -s.delay,
      life: s.life,
      size0: s.size,
      size1: s.size1 ?? s.size,
      rotation: s.rotation,
      spin: s.spin,
      frame: s.frame,
      fps: s.fps,
      color0: s.color,
      color1: s.color1 ?? s.color,
      alpha: s.alpha,
      fadeIn: s.fadeIn,
      fadeOut: s.fadeOut,
      drag: s.drag,
      gravity: s.gravity,
      bounce: s.bounce,
      occlude: s.occlude,
      stretch: s.stretch,
      follow: s.follow,
      dead: false,
    };
    this.items.push(p);
    return p;
  }

  /** Advances every particle; returns those to draw this frame with their faded alpha. */
  step(dt, ground) {
    const drawn = [];
    for (const p of this.items) {
      p.age += dt;
      if (p.dead || p.age >= p.life) {
        p.dead = true;
        continue;
      }
      if (p.age < 0) {
        continue;
      }
      if (p.follow) {
        p.follow(p.position, p);
      } else {
        p.velocity.multiplyScalar(Math.exp(-p.drag * dt));
        p.velocity.y -= p.gravity * dt;
        p.position.addScaledVector(p.velocity, dt);
        if (p.bounce > 0 && ground !== null && p.position.y < ground + 0.02) {
          p.position.y = ground + 0.02;
          p.velocity.y = Math.abs(p.velocity.y) * p.bounce;
          p.velocity.x *= 0.6;
          p.velocity.z *= 0.6;
        }
      }
      p.rotation += p.spin * dt;
      const t = Math.min(1, p.age / p.life);
      let a = p.alpha;
      if (p.fadeIn > 0) {
        a *= Math.min(1, t / p.fadeIn);
      }
      if (t > p.fadeOut) {
        const u = (t - p.fadeOut) / (1 - p.fadeOut);
        a *= 1 - u * u * (3 - 2 * u);
      }
      drawn.push({ p, t, a });
    }
    for (const p of this.items) {
      if (p.dead) {
        this.free.push(p.index);
      }
    }
    this.items = this.items.filter((p) => !p.dead);
    return drawn;
  }
}

const lerp = (a, b, t) => a + (b - a) * t;

/** A quad from x0..x1 by y0..y1 of a cell (0..1, y from the top), anchored at `anchor`. */
function cellQuad(crop, anchor) {
  const [x0, y0, x1, y1] = crop;
  const geometry = new THREE.InstancedBufferGeometry();
  const positions = [];
  const uvs = [];
  for (const [u, v] of [
    [x0, y1],
    [x1, y1],
    [x1, y0],
    [x0, y0],
  ]) {
    positions.push(u - 0.5, 0.5 - v + anchor, 0);
    uvs.push(u, 1 - v);
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  // The post chain's scene pass also writes normals: a quad without them is not drawn.
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

function instanced(geometry, name, capacity, size) {
  const attr = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
  attr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute(name, attr);
  return attr;
}

/**
 * Effect quads write colour only. The post chain's scene pass also writes normals and motion,
 * which ambient occlusion and anti-aliasing read: a quad that wrote its own normal would leave a
 * dark box on the ground behind it. So in that pass the quads write zero with zero alpha to those
 * targets, and those targets take each material's blending (opaque materials still overwrite them,
 * since they have none), which leaves them as they were. Other passes keep the plain output.
 */
const COLOUR_ONLY = mrt({ output, normal: vec4(0), velocity: vec4(0) });
const MATERIAL_BLENDING = new THREE.BlendMode(THREE.MaterialBlending);

class EffectMaterial extends THREE.MeshBasicNodeMaterial {
  setup(builder) {
    const targets = builder.renderer.getMRT();
    this.mrtNode = targets ? COLOUR_ONLY : null;
    for (const name of ["normal", "velocity"]) {
      targets?.setBlendMode(name, MATERIAL_BLENDING);
    }
    return super.setup(builder);
  }
}

/**
 * The material every system here uses, for an effect mesh of your own (a slash quad on its swing
 * plane, a shield sphere, a ring): `output` is premultiplied colour and coverage (vec4: rgb added,
 * alpha 0 for pure light, up to 1 to cover what is behind), `vertex` an optional clip-space
 * position; without it the mesh's own transform applies.
 */
export function effectMaterial({ output: colour, vertex = null }) {
  return material(colour, vertex);
}

function material(fragment, vertex) {
  const m = new EffectMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    premultipliedAlpha: true,
  });
  if (vertex) {
    m.vertexNode = vertex;
  }
  // outputNode, not fragmentNode: with a fragmentNode the scene pass's other targets get no
  // output and the quad is not drawn at all.
  m.outputNode = fragment;
  m.fog = false;
  return m;
}

function upload(attrs, count) {
  for (const attr of attrs) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, Math.max(1, count) * attr.itemSize);
    attr.needsUpdate = true;
  }
}

/**
 * Quads playing an atlas of `grid` x `grid` frames in reading order, neighbouring frames
 * cross-faded.
 *
 * - kind: "color" (the atlas's own colours, times the particle colour), "tint" (a grey atlas
 *   coloured by the particle; its hottest texels go toward white) or "density" (an RGBA atlas:
 *   alpha is density, grey is baked shading, lit by `light`).
 * - orient: "camera" (billboard), "axis" (upright, turning about Y to face the camera: flames,
 *   funnels, pillars) or "flat" (on the ground, rotation about Y: decals that animate, ripples).
 * - oneShot: frames run once across each particle's life instead of looping at its fps.
 * - anchor: 0 centres the quad on its position, 0.5 stands it on it (base-anchored atlases).
 * - stretch: [x, y] scale of the quad (an upright card under a high camera needs y about 1.5).
 * - crop: [x0, y0, x1, y1] of the cell the quad covers, to skip empty texels (fill rate).
 * - ground: the floor height, where standing quads fade out over `soft` metres; null for none.
 * - push: moves a quad toward the camera by this share of its size, so it does not cut the floor.
 * - light: (position, out Color) => out, called per particle each frame for kind "density".
 */
export class Flipbook {
  constructor({
    texture: map,
    grid = 4,
    capacity = 512,
    kind = "color",
    orient = "camera",
    oneShot = false,
    anchor = 0,
    stretch = [1, 1],
    crop = [0, 0, 1, 1],
    ground = 0,
    soft = 0.4,
    push = 0.25,
    sort = kind === "density",
    light = null,
  }) {
    this.pool = new Pool(capacity);
    this.kind = kind;
    this.grid = grid;
    this.frames = grid * grid;
    this.oneShot = oneShot;
    this.ground = ground;
    this.sort = sort;
    this.light = light;
    const geometry = cellQuad(crop, anchor);
    this.attrs = [
      instanced(geometry, "iPos", capacity, 3),
      instanced(geometry, "iData", capacity, 4),
      instanced(geometry, "iColor", capacity, 4),
    ];
    geometry.instanceCount = 0;
    this.geometry = geometry;
    this.camRight = uniform(new THREE.Vector3(1, 0, 0));
    this.camUp = uniform(new THREE.Vector3(0, 1, 0));
    this.camPos = uniform(new THREE.Vector3());
    const built = this.nodes({ map, grid, kind, orient, oneShot, stretch, ground, soft, push });
    this.material = material(built.fragment, built.vertex);
    this.object = new THREE.Mesh(geometry, this.material);
    this.object.frustumCulled = false;
  }

  nodes({ map, grid, kind, orient, oneShot, stretch, ground, soft, push }) {
    const iPos = attribute("iPos", "vec3");
    const iData = attribute("iData", "vec4"); // size, rotation, frame, occlude
    const iColor = attribute("iColor", "vec4");
    const n = float(grid * grid);
    const local = positionGeometry.xy.mul(vec2(...stretch));
    const c = cos(iData.y);
    const s = sin(iData.y);
    const r = vec2(local.x.mul(c).sub(local.y.mul(s)), local.x.mul(s).add(local.y.mul(c))).mul(
      iData.x,
    );
    const toCam = normalize(this.camPos.sub(iPos));
    let world;
    if (orient === "flat") {
      world = iPos.add(vec3(r.x, 0.01, r.y.negate()));
    } else if (orient === "axis") {
      const side = normalize(cross(vec3(0, 1, 0), toCam));
      const flat = local.mul(iData.x);
      world = iPos
        .add(side.mul(flat.x))
        .add(vec3(0, flat.y, 0))
        .add(toCam.mul(iData.x.mul(push)));
    } else {
      world = iPos
        .add(this.camRight.mul(r.x))
        .add(this.camUp.mul(r.y))
        .add(toCam.mul(iData.x.mul(push)));
    }
    const f = iData.z;
    const f0 = floor(f);
    const a = oneShot ? min(f0, n.sub(1)) : mod(f0, n);
    const b = oneShot ? min(f0.add(1), n.sub(1)) : mod(f0.add(1), n);
    const cell = (index) => {
      const col = mod(index, grid);
      const row = floor(index.div(grid));
      return vec2(col.add(uv().x).div(grid), float(1).sub(row.add(1).sub(uv().y).div(grid)));
    };
    const uvA = varying(cell(a));
    const uvB = varying(cell(b));
    const blend = varying(fract(f));
    const vColor = varying(iColor);
    const vOcclude = varying(iData.w);
    const worldY = varying(world.y);
    const vertex = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(world, 1));
    const fragment = Fn(() => {
      const t = mix(texture(map, uvA), texture(map, uvB), blend);
      const fade =
        ground === null || orient === "flat"
          ? vColor.a
          : vColor.a.mul(smoothstep(0, soft, worldY.sub(ground)));
      if (kind === "density") {
        const d = t.a.mul(fade).mul(vOcclude.max(0.0001));
        return vec4(vColor.rgb.mul(t.r).mul(d), d);
      }
      if (kind === "tint") {
        const l = t.r;
        const hot = smoothstep(0.65, 1, l);
        const rgb = mix(
          vColor.rgb.mul(l),
          vec3(max(vColor.r, max(vColor.g, vColor.b))).mul(l),
          hot.mul(0.6),
        );
        return vec4(rgb.mul(fade), l.mul(fade).mul(vOcclude));
      }
      const l = luminance(t.rgb);
      return vec4(
        t.rgb.mul(vColor.rgb).mul(fade),
        smoothstep(0.02, 0.5, l).mul(fade).mul(vOcclude),
      );
    })();
    return { vertex, fragment };
  }

  /**
   * Starts a particle. position, velocity: [x, y, z] or Vector3. life (s), delay (s), size and
   * size1 (m, start and end), rotation and spin (rad, rad/s), frame (start frame), fps (loops;
   * ignored when oneShot), color and color1 (linear RGB, HDR allowed), alpha, fadeIn and fadeOut
   * (share of life), drag (1/s), gravity (m/s²), bounce (0..1, off the ground), occlude (0..1;
   * 1 for kind "density"), follow ((position, particle) => void, to carry it with something).
   * Returns the particle (its fields may be changed while it lives) or null when the pool is full.
   */
  spawn(options) {
    if (options.occlude === undefined && this.kind === "density") {
      return this.pool.spawn({ ...options, occlude: 1 });
    }
    return this.pool.spawn(options);
  }

  update(dt, camera) {
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(this.camRight.value, this.camUp.value, _forward);
    this.camPos.value.setFromMatrixPosition(camera.matrixWorld);
    const drawn = this.pool.step(dt, this.ground);
    if (this.sort) {
      const eye = this.camPos.value;
      drawn.sort(
        (x, y) => y.p.position.distanceToSquared(eye) - x.p.position.distanceToSquared(eye),
      );
    }
    const [P, D, C] = this.attrs.map((attr) => attr.array);
    drawn.forEach(({ p, t, a }, i) => {
      P.set([p.position.x, p.position.y, p.position.z], i * 3);
      const frame = this.oneShot ? p.frame + t * (this.frames - p.frame) : p.frame + p.age * p.fps;
      D.set([lerp(p.size0, p.size1, t), p.rotation, frame, p.occlude], i * 4);
      _color.setRGB(
        lerp(p.color0[0], p.color1[0], t),
        lerp(p.color0[1], p.color1[1], t),
        lerp(p.color0[2], p.color1[2], t),
      );
      if (this.light) {
        _color.multiply(this.light(p.position, _light.setRGB(0, 0, 0)));
      }
      C.set([_color.r, _color.g, _color.b, a], i * 4);
    });
    this.geometry.instanceCount = drawn.length;
    upload(this.attrs, drawn.length);
  }

  get count() {
    return this.geometry.instanceCount;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Soft round dots stretched along their screen-space velocity: `stretch` seconds of travel are
 * added to their length. Additive. A spark smaller than `minPixels` on screen is grown to it and
 * dimmed by the same factor, so distant sparks do not vanish between pixels.
 */
export class Sparks {
  constructor({ capacity = 1024, ground = 0, minPixels = 2.5 } = {}) {
    this.pool = new Pool(capacity);
    this.ground = ground;
    const geometry = cellQuad([0, 0, 1, 1], 0);
    this.attrs = [
      instanced(geometry, "iPos", capacity, 3),
      instanced(geometry, "iVel", capacity, 4), // velocity, stretch seconds
      instanced(geometry, "iColor", capacity, 4),
      instanced(geometry, "iSize", capacity, 1),
    ];
    geometry.instanceCount = 0;
    this.geometry = geometry;
    this.pixel = uniform(0.002); // world size of one pixel at unit distance, set in update
    const iPos = attribute("iPos", "vec3");
    const iVel = attribute("iVel", "vec4");
    const iColor = attribute("iColor", "vec4");
    const iSize = attribute("iSize", "float");
    const view = cameraViewMatrix.mul(vec4(iPos, 1));
    const v = cameraViewMatrix.mul(vec4(iVel.xyz, 0)).xy;
    const speed = length(v);
    const dir = speed.greaterThan(1e-4).select(v.div(speed), vec2(0, 1));
    // (dir.y, -dir.x) keeps the quad's winding: (-dir.y, dir.x) mirrors it and gets it culled.
    const perp = vec2(dir.y, dir.x.negate());
    const floorSize = this.pixel.mul(minPixels).mul(view.z.negate());
    const width = max(iSize, floorSize);
    const grow = width.div(iSize.max(1e-5));
    const len = width.add(speed.mul(iVel.w));
    const offset = dir
      .mul(positionGeometry.y.mul(len))
      .add(perp.mul(positionGeometry.x.mul(width)));
    const vertex = cameraProjectionMatrix.mul(vec4(view.xy.add(offset), view.z, 1));
    const vColor = varying(iColor.div(vec4(1, 1, 1, grow)));
    const fragment = Fn(() => {
      const d = length(uv().sub(0.5)).mul(2);
      const g = float(1).sub(d).clamp(0, 1);
      const k = g.mul(g).mul(g.mul(0.6).add(0.4)).mul(vColor.a);
      return vec4(vColor.rgb.mul(k), 0);
    })();
    this.material = material(fragment, vertex);
    this.object = new THREE.Mesh(geometry, this.material);
    this.object.frustumCulled = false;
  }

  /** Same options as Flipbook.spawn (size is the dot's width; stretch in seconds of travel). */
  spawn(options) {
    return this.pool.spawn(options);
  }

  update(dt, camera) {
    if (camera.isPerspectiveCamera) {
      const h = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      this.pixel.value = h / Math.max(1, window.innerHeight);
    }
    const drawn = this.pool.step(dt, this.ground);
    const [P, V, C, S] = this.attrs.map((attr) => attr.array);
    drawn.forEach(({ p, t, a }, i) => {
      P.set([p.position.x, p.position.y, p.position.z], i * 3);
      V.set([p.velocity.x, p.velocity.y, p.velocity.z, p.stretch], i * 4);
      C.set(
        [
          lerp(p.color0[0], p.color1[0], t),
          lerp(p.color0[1], p.color1[1], t),
          lerp(p.color0[2], p.color1[2], t),
          a,
        ],
        i * 4,
      );
      S[i] = lerp(p.size0, p.size1, t);
    });
    this.geometry.instanceCount = drawn.length;
    upload(this.attrs, drawn.length);
  }

  get count() {
    return this.geometry.instanceCount;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * A camera-facing strip through points, textured along its length with a strips atlas of `rows`
 * bands (the atlas command's strips mode). Each tile of `tile` widths picks a band by a hash of
 * its index and `seed`, so a long bolt never repeats one band; `scroll` moves the texture along
 * it (tiles per second) for a beam. Additive. Set `points`, `width`, `color`, `seed` and call
 * update each frame.
 */
export class Ribbon {
  constructor({ texture: map, rows = 8, capacity = 128, tile = 7, scroll = 0, glow = 0 }) {
    this.capacity = capacity;
    this.points = [];
    this.width = 0.2;
    this.color = new THREE.Color(1, 1, 1);
    this.seed = uniform(0);
    this.brightness = uniform(1);
    this.tint = uniform(new THREE.Color(1, 1, 1));
    this.tile = tile;
    const geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(capacity * 2 * 3), 3);
    this.coord = new THREE.BufferAttribute(new Float32Array(capacity * 2 * 2), 2);
    this.position.setUsage(THREE.DynamicDrawUsage);
    this.coord.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("uv", this.coord);
    const index = [];
    for (let i = 0; i < capacity - 1; i++) {
      const k = i * 2;
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    geometry.setIndex(index);
    geometry.setDrawRange(0, 0);
    this.geometry = geometry;
    const time = uniform(0);
    this.time = time;
    const fragment = Fn(() => {
      const u = uv().x.add(time.mul(scroll));
      const v = uv().y;
      const band = floor(hash(floor(u).add(this.seed.mul(17.13))).mul(rows));
      const coordinate = vec2(fract(u), float(1).sub(band.add(float(1).sub(v)).div(rows)));
      const continuous = vec2(u, v.div(rows));
      const t = texture(map, coordinate).grad(dFdx(continuous), dFdy(continuous));
      const across = abs(v.sub(0.5)).mul(2);
      const halo = float(glow).mul(float(1).sub(across).clamp(0, 1).pow(2));
      const rgb = t.rgb.add(vec3(halo)).mul(this.tint).mul(this.brightness);
      return vec4(rgb, 0);
    })();
    this.material = material(
      fragment,
      cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(attribute("position", "vec3"), 1)),
    );
    this.object = new THREE.Mesh(geometry, this.material);
    this.object.frustumCulled = false;
  }

  update(dt, camera) {
    this.time.value += dt;
    this.tint.value.copy(this.color);
    const eye = _eye.setFromMatrixPosition(camera.matrixWorld);
    const count = Math.min(this.points.length, this.capacity);
    let along = 0;
    for (let i = 0; i < count; i++) {
      const p = this.points[i];
      const prev = this.points[Math.max(0, i - 1)];
      const next = this.points[Math.min(count - 1, i + 1)];
      _tangent.subVectors(next, prev).normalize();
      _side
        .subVectors(eye, p)
        .cross(_tangent)
        .normalize()
        .multiplyScalar(this.width / 2);
      if (i > 0) {
        along += p.distanceTo(prev) / (this.width * this.tile);
      }
      this.position.setXYZ(i * 2, p.x - _side.x, p.y - _side.y, p.z - _side.z);
      this.position.setXYZ(i * 2 + 1, p.x + _side.x, p.y + _side.y, p.z + _side.z);
      this.coord.setXY(i * 2, along, 0);
      this.coord.setXY(i * 2 + 1, along, 1);
    }
    this.position.needsUpdate = true;
    this.coord.needsUpdate = true;
    this.geometry.setDrawRange(0, Math.max(0, count - 1) * 6);
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * A bolt's path from a to b by midpoint displacement, as offsets from the straight line in the
 * line's own frame, so it stays attached when either end moves: pass the result and the current
 * ends to `boltPoints`. `step` is the segment length (m), `roughness` the largest sideways
 * displacement as a share of the length, `flat` keeps it near the ground (arcs along a floor).
 */
export function jagged(
  length,
  { step = 0.3, roughness = 0.12, flat = false, random = Math.random } = {},
) {
  const levels = Math.max(1, Math.min(7, Math.ceil(Math.log2(Math.max(1, length / step)))));
  let offsets = [
    [0, 0, 0],
    [1, 0, 0],
  ];
  let amplitude = roughness;
  for (let level = 0; level < levels; level++) {
    const next = [];
    for (let i = 0; i < offsets.length - 1; i++) {
      const [t0, x0, y0] = offsets[i];
      const [t1, x1, y1] = offsets[i + 1];
      next.push(offsets[i]);
      next.push([
        (t0 + t1) / 2,
        (x0 + x1) / 2 + (random() * 2 - 1) * amplitude,
        flat ? 0 : (y0 + y1) / 2 + (random() * 2 - 1) * amplitude,
      ]);
    }
    next.push(offsets.at(-1));
    offsets = next;
    amplitude *= 0.55;
  }
  return offsets;
}

/** World points of a `jagged` path between the current ends a and b (Vector3). */
export function boltPoints(a, b, offsets, out = []) {
  _axis.subVectors(b, a);
  const length = _axis.length();
  _axis.normalize();
  _sideAxis.crossVectors(_axis, Math.abs(_axis.y) > 0.95 ? _x : _y).normalize();
  _upAxis.crossVectors(_sideAxis, _axis).normalize();
  offsets.forEach(([t, x, y], i) => {
    out[i] ??= new THREE.Vector3();
    out[i]
      .copy(a)
      .addScaledVector(_axis, t * length)
      .addScaledVector(_sideAxis, x * length)
      .addScaledVector(_upAxis, y * length);
  });
  out.length = offsets.length;
  return out;
}

/**
 * Point lights made once and lent to effects. flash({ position | follow, color, intensity,
 * distance, life, attack, flicker }) lights one for `life` seconds (rising over `attack`, then
 * falling), carried by `follow(position)` when given; when every light is busy the dimmest is
 * taken. `lightAt(position, out)` adds what the pool's lights and `ambient` give at a point, for
 * kind "density" flipbooks.
 */
export class LightPool {
  constructor(scene, { count = 8, ambient = new THREE.Color(0.25, 0.27, 0.3) } = {}) {
    this.ambient = ambient;
    this.slots = Array.from({ length: count }, () => {
      const light = new THREE.PointLight(0xffffff, 0, 10, 2);
      light.castShadow = false;
      scene.add(light);
      return { light, job: null };
    });
  }

  flash({
    position,
    follow = null,
    color = [1, 0.6, 0.3],
    intensity = 40,
    distance = 10,
    life = 0.5,
    attack = 0.03,
    flicker = 0,
  }) {
    const slot =
      this.slots.find((s) => !s.job) ??
      this.slots.reduce((dim, s) => (s.light.intensity < dim.light.intensity ? s : dim));
    if (position) {
      slot.light.position.set(...toArray(position));
    }
    slot.light.color.setRGB(...color);
    slot.light.distance = distance;
    slot.job = { follow, intensity, life, attack, flicker, age: 0, seed: Math.random() * 100 };
    return {
      stop: () => {
        if (slot.job) {
          slot.job.life = Math.min(slot.job.life, slot.job.age + 0.15);
        }
      },
    };
  }

  update(dt) {
    for (const slot of this.slots) {
      const job = slot.job;
      if (!job) {
        continue;
      }
      job.age += dt;
      if (job.age >= job.life) {
        slot.job = null;
        slot.light.intensity = 0;
        continue;
      }
      job.follow?.(slot.light.position);
      const rise = job.attack > 0 ? Math.min(1, job.age / job.attack) : 1;
      const fall = 1 - Math.max(0, (job.age - job.attack) / Math.max(1e-3, job.life - job.attack));
      const t = job.age * 23 + job.seed;
      const wobble = 1 - job.flicker * (0.5 + 0.5 * Math.sin(t) * Math.sin(t * 1.7 + 1.3));
      slot.light.intensity = job.intensity * rise * fall * fall * wobble;
    }
  }

  lightAt(position, out) {
    out.copy(this.ambient);
    for (const { light } of this.slots) {
      if (light.intensity <= 0) {
        continue;
      }
      const d = light.position.distanceTo(position);
      if (d >= light.distance) {
        continue;
      }
      const cut = 1 - (d / light.distance) ** 4;
      const k = (light.intensity / Math.max(1, d * d)) * cut * cut * 0.08;
      out.r += light.color.r * k;
      out.g += light.color.g * k;
      out.b += light.color.b * k;
    }
    return out;
  }
}

const _forward = new THREE.Vector3();
const _color = new THREE.Color();
const _light = new THREE.Color();
const _eye = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _side = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _sideAxis = new THREE.Vector3();
const _upAxis = new THREE.Vector3();
const _x = new THREE.Vector3(1, 0, 0);
const _y = new THREE.Vector3(0, 1, 0);
