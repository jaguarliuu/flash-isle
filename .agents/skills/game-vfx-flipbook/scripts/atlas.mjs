#!/usr/bin/env node
// Measures and cleans a generated flipbook atlas (an N x N grid of frames on black) so a game can
// play it. Node only, no dependencies.
//
//   node atlas.mjs <in.png> [out.png] [--grid 4] [--cell 256] [--mode add|tint|density|strips]
//                  [--knee 0.02,0.09] [--knee-on lum|max] [--alpha-cut lo,hi] [--mask circle|box|none]
//                  [--radius 0.42,0.49] [--box x0,x1,y0,y1,feather] [--center 0.5,0.5]
//                  [--shift dx,dy] [--recenter threshold,fill] [--gain 1] [--fade-tail 0]
//                  [--density lo,sat,ref] [--gamma 1] [--rows 8] [--wrap] [--split]
//
// Without an output it only measures. With one it writes the cleaned atlas and prints the report,
// as JSON, for the source and for what it wrote. Every step works on the picture composited over
// black (rgb * alpha): generated images come back either opaque on black or background-removed
// with straight alpha and arbitrary colour under near-zero alpha, and compositing handles both.
//
//   add      opaque RGB for additive layers: luminance knee and cell mask, colours kept
//   tint     opaque grey (luminance) for a layer tinted in the engine; load it as linear data
//   density  RGBA for non-emissive media (smoke, dust, water): alpha is density from luminance,
//            RGB is the baked shading; load it as linear data and blend with ordinary alpha
//   strips   `rows` horizontal bands that run edge to edge (bolts, beams): each band's ends are
//            moved onto its centre line and its top and bottom feathered, so bands tile in a row
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import zlib from "node:zlib";

// ---------------------------------------------------------------------------------------------
// PNG

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function readChunks(bytes) {
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(SIGNATURE)) {
    throw new Error("not a PNG file; save or convert the image as PNG first");
  }
  const chunks = { idat: [], header: null, palette: null, transparency: null };
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString("latin1", at + 4, at + 8);
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      chunks.header = data;
    } else if (type === "PLTE") {
      chunks.palette = data;
    } else if (type === "tRNS") {
      chunks.transparency = data;
    } else if (type === "IDAT") {
      chunks.idat.push(data);
    } else if (type === "IEND") {
      break;
    }
    at += 12 + length;
  }
  if (!chunks.header || !chunks.idat.length) {
    throw new Error("the PNG is damaged or cut short");
  }
  return chunks;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) {
    return a;
  }
  return pb <= pc ? b : c;
}

/** Reverses the per-row filters in place; `stride` is bytes per row, `step` bytes per pixel. */
function unfilter(raw, height, stride, step) {
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const left = x >= step ? out[y * stride + x - step] : 0;
      const up = y > 0 ? out[(y - 1) * stride + x] : 0;
      const corner = y > 0 && x >= step ? out[(y - 1) * stride + x - step] : 0;
      const predictors = [0, left, up, (left + up) >> 1, paeth(left, up, corner)];
      out[y * stride + x] = (row[x] + predictors[filter]) & 255;
    }
  }
  return out;
}

/** Decodes an 8- or 16-bit, non-interlaced PNG into RGBA bytes. */
export function decodePng(bytes) {
  const { header, palette, transparency, idat } = readChunks(bytes);
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const depth = header[8];
  const colour = header[9];
  if (header[12] !== 0) {
    throw new Error("interlaced PNGs are not supported; save the image without interlacing");
  }
  if (!(colour in CHANNELS) || (depth !== 8 && !(depth === 16 && colour !== 3))) {
    throw new Error(`unsupported PNG format (colour type ${colour}, ${depth}-bit)`);
  }
  const channels = CHANNELS[colour];
  const bytesPer = depth / 8;
  const step = channels * bytesPer;
  const pixels = unfilter(zlib.inflateSync(Buffer.concat(idat)), height, width * step, step);
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const sample = (k) => pixels[i * step + k * bytesPer];
    const o = i * 4;
    if (colour === 3) {
      const index = sample(0);
      rgba.set(palette.subarray(index * 3, index * 3 + 3), o);
      rgba[o + 3] = transparency && index < transparency.length ? transparency[index] : 255;
    } else if (colour === 0 || colour === 4) {
      rgba.fill(sample(0), o, o + 3);
      rgba[o + 3] = colour === 4 ? sample(1) : 255;
    } else {
      rgba[o] = sample(0);
      rgba[o + 1] = sample(1);
      rgba[o + 2] = sample(2);
      rgba[o + 3] = colour === 6 ? sample(3) : 255;
    }
  }
  return { width, height, rgba, hadAlpha: colour === 4 || colour === 6 || Boolean(transparency) };
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) {
    c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** Encodes 8-bit RGB (channels 3) or RGBA (channels 4) bytes, each row with the Up filter. */
export function encodePng(data, width, height, channels) {
  const stride = width * channels;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 2;
    for (let x = 0; x < stride; x++) {
      const above = y > 0 ? data[(y - 1) * stride + x] : 0;
      raw[y * (stride + 1) + 1 + x] = (data[y * stride + x] - above) & 255;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = channels === 4 ? 6 : 2;
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------------------------
// The picture over black

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a || 1e-6));
  return t * t * (3 - 2 * t);
};
const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * The source as linear-in-file floats composited over black, with the alpha form it came in:
 * "opaque" (no alpha channel or every pixel 255), "straight-alpha" (background removed: transparent
 * pixels whose stored colour is meaningless) or "mixed".
 */
export function flatten(image, alphaCut) {
  const { width, height, rgba } = image;
  const rgb = new Float32Array(width * height * 3);
  let opaque = 0;
  let clear = 0;
  for (let i = 0; i < width * height; i++) {
    let a = rgba[i * 4 + 3] / 255;
    opaque += a === 1 ? 1 : 0;
    clear += a < 0.03 ? 1 : 0;
    if (alphaCut) {
      a *= smooth(alphaCut[0], alphaCut[1], a);
    }
    for (let k = 0; k < 3; k++) {
      rgb[i * 3 + k] = (rgba[i * 4 + k] / 255) * a;
    }
  }
  const total = width * height;
  let form = "mixed";
  if (opaque === total) {
    form = "opaque";
  } else if (opaque === 0 && clear > total * 0.2) {
    form = "straight-alpha";
  }
  return { width, height, rgb, form };
}

function bilinear(picture, x, y, k) {
  const { width, height, rgb } = picture;
  const fx0 = Math.min(width - 1, Math.max(0, x - 0.5));
  const fy0 = Math.min(height - 1, Math.max(0, y - 0.5));
  const x0 = Math.floor(fx0);
  const y0 = Math.floor(fy0);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const fx = fx0 - x0;
  const fy = fy0 - y0;
  const v = (xx, yy) => rgb[(yy * width + xx) * 3 + k];
  const top = v(x0, y0) * (1 - fx) + v(x1, y0) * fx;
  const bottom = v(x0, y1) * (1 - fx) + v(x1, y1) * fx;
  return top * (1 - fy) + bottom * fy;
}

// ---------------------------------------------------------------------------------------------
// Measuring

/** Luminance of the source over a rectangle in pixels, as mean, centroid and bounding box. */
function measureRect(picture, rect, threshold) {
  const { width, rgb } = picture;
  let sum = 0;
  let sx = 0;
  let sy = 0;
  let count = 0;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let y = Math.floor(rect.y); y < Math.floor(rect.y + rect.h); y++) {
    for (let x = Math.floor(rect.x); x < Math.floor(rect.x + rect.w); x++) {
      const i = (y * width + x) * 3;
      const l = luminance(rgb[i], rgb[i + 1], rgb[i + 2]);
      sum += l;
      sx += l * (x - rect.x);
      sy += l * (y - rect.y);
      count++;
      if (l > threshold) {
        box[0] = Math.min(box[0], x - rect.x);
        box[1] = Math.min(box[1], y - rect.y);
        box[2] = Math.max(box[2], x - rect.x + 1);
        box[3] = Math.max(box[3], y - rect.y + 1);
      }
    }
  }
  return { mean: sum / Math.max(1, count), sum, sx, sy, box };
}

/**
 * How bright a cell's border is: along each of its four sides, luminance averaged over a strip 2%
 * of the cell deep (one pixel for a cleaned atlas, whose border must be black), and the brightest
 * point of the four. A frame that crosses into its neighbour
 * shows here; a frame that only comes close shows in its box.
 */
function edgeOf(picture, cell, outermost) {
  const { width, rgb } = picture;
  const depth = outermost ? 1 : Math.max(2, Math.round(cell.w * 0.02));
  const at = (x, y) => {
    const i = (Math.floor(y) * width + Math.floor(x)) * 3;
    return luminance(rgb[i], rgb[i + 1], rgb[i + 2]);
  };
  let peak = 0;
  for (let t = 0; t < cell.w - 1; t++) {
    let top = 0;
    let bottom = 0;
    let left = 0;
    let right = 0;
    for (let d = 0; d < depth; d++) {
      top += at(cell.x + t, cell.y + d);
      bottom += at(cell.x + t, cell.y + cell.h - 1 - d);
      left += at(cell.x + d, cell.y + t);
      right += at(cell.x + cell.w - 1 - d, cell.y + t);
    }
    peak = Math.max(peak, top / depth, bottom / depth, left / depth, right / depth);
  }
  return peak;
}

/** Mean absolute difference between two cells, sampled on a 64 x 64 grid. */
function cellDifference(picture, a, b) {
  let sum = 0;
  const n = 64;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n;
      const v = (y + 0.5) / n;
      for (let k = 0; k < 3; k++) {
        const pa = bilinear(picture, a.x + u * a.w, a.y + v * a.h, k);
        const pb = bilinear(picture, b.x + u * b.w, b.y + v * b.h, k);
        sum += Math.abs(pa - pb);
      }
    }
  }
  return sum / (n * n * 3);
}

const round = (x, digits = 3) => Number(x.toFixed(digits));

/** Per-cell centroid, bounding box and border luminance, the loop seam and warnings. */
export function measure(picture, grid, outermost = false) {
  const cw = picture.width / grid;
  const ch = picture.height / grid;
  const cells = [];
  for (let index = 0; index < grid * grid; index++) {
    const rect = { x: (index % grid) * cw, y: Math.floor(index / grid) * ch, w: cw, h: ch };
    const m = measureRect(picture, rect, 0.04);
    const empty = m.box[0] === Infinity;
    cells.push({
      frame: index + 1,
      rect,
      brightness: round(m.mean),
      edge: round(edgeOf(picture, rect, outermost)),
      centroid: m.sum > 0 ? [round(m.sx / m.sum / cw), round(m.sy / m.sum / ch)] : null,
      box: empty
        ? null
        : [round(m.box[0] / cw), round(m.box[1] / ch), round(m.box[2] / cw), round(m.box[3] / ch)],
    });
  }
  const steps = [];
  for (let i = 1; i < cells.length; i++) {
    steps.push(cellDifference(picture, cells[i - 1].rect, cells[i].rect));
  }
  const seam = cellDifference(picture, cells.at(-1).rect, cells[0].rect);
  const sorted = [...steps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const warnings = [];
  for (const cell of cells) {
    if (cell.edge > 0.03) {
      warnings.push(`frame ${cell.frame} reaches its cell edge (edge luminance ${cell.edge})`);
    }
    const margin = cell.box
      ? Math.min(cell.box[0], cell.box[1], 1 - cell.box[2], 1 - cell.box[3])
      : 1;
    if (cell.edge <= 0.03 && margin < 0.06) {
      warnings.push(`frame ${cell.frame} comes within ${round(margin * 100, 1)}% of its cell edge`);
    }
    if (cell.centroid && Math.hypot(cell.centroid[0] - 0.5, cell.centroid[1] - 0.5) > 0.08) {
      warnings.push(`frame ${cell.frame} is off centre (centroid ${cell.centroid.join(", ")})`);
    }
  }
  if (cells.some((cell) => cell.brightness < 0.002)) {
    const dark = cells.filter((cell) => cell.brightness < 0.002).map((cell) => cell.frame);
    warnings.push(`frames ${dark.join(", ")} are (nearly) black`);
  }
  return {
    cells: cells.map(({ rect: _rect, ...rest }) => rest),
    frameStep: { median: round(median), max: round(sorted.at(-1) ?? 0) },
    loopSeam: round(seam),
    loops: seam <= median * 1.5,
    warnings,
  };
}

// ---------------------------------------------------------------------------------------------
// Cleaning

function cellMask(options, u, v) {
  const [cx, cy] = options.center;
  if (options.mask === "circle") {
    return 1 - smooth(options.radius[0], options.radius[1], Math.hypot(u - cx, v - cy));
  }
  if (options.mask === "box") {
    const [x0, x1, y0, y1, f] = options.box;
    const fx = smooth(x0 - f, x0, u) * (1 - smooth(x1, x1 + f, u));
    const fy = smooth(y0 - f, y0, v) * (1 - smooth(y1, y1 + f, v));
    return fx * fy;
  }
  return 1;
}

/** The source rectangle a cell is read from: the ideal grid, shifted, or around its content. */
function sourceRect(picture, options, index) {
  const { grid } = options;
  const cw = picture.width / grid;
  const ch = picture.height / grid;
  const rect = {
    x: (index % grid) * cw + options.shift[0] * cw,
    y: Math.floor(index / grid) * ch + options.shift[1] * ch,
    w: cw,
    h: ch,
  };
  if (!options.recenter) {
    return rect;
  }
  const [threshold, fill] = options.recenter;
  const { box } = measureRect(picture, rect, threshold);
  if (box[0] === Infinity) {
    return rect;
  }
  const side = Math.max(box[2] - box[0], box[3] - box[1]) / fill;
  return {
    x: rect.x + (box[0] + box[2]) / 2 - side / 2,
    y: rect.y + (box[1] + box[3]) / 2 - side / 2,
    w: side,
    h: side,
  };
}

function kneeValue(options, rgb) {
  return options.kneeOn === "max" ? Math.max(...rgb) : luminance(...rgb);
}

/** One output texel of a cell: [r, g, b, a] before writing, supersampled. */
function texel(picture, options, frame) {
  const { rect, u0, v0, texelSize, gain } = frame;
  const ss = options.supersample;
  const acc = [0, 0, 0, 0];
  for (let sy = 0; sy < ss; sy++) {
    for (let sx = 0; sx < ss; sx++) {
      const u = u0 + ((sx + 0.5) / ss) * texelSize;
      const v = v0 + ((sy + 0.5) / ss) * texelSize;
      const rgb = [0, 1, 2].map((k) =>
        bilinear(picture, rect.x + u * rect.w, rect.y + v * rect.h, k),
      );
      const m = cellMask(options, u, v) * gain;
      const lum = luminance(...rgb) * options.gain;
      if (options.mode === "density") {
        const [lo, sat, ref] = options.density;
        const a = clamp01((lum - lo) / (sat - lo)) ** options.gamma * m;
        acc[0] += Math.min(1, Math.max(lum, sat) / ref) * a;
        acc[3] += a;
      } else {
        const k = smooth(options.knee[0], options.knee[1], kneeValue(options, rgb)) * m;
        for (let c = 0; c < 3; c++) {
          acc[c] += (options.mode === "tint" ? lum : rgb[c] * options.gain) * k;
        }
      }
    }
  }
  const n = ss * ss;
  if (options.mode === "density") {
    const shade =
      acc[3] > 1e-6 ? acc[0] / acc[3] : Math.min(1, options.density[1] / options.density[2]);
    return [shade, shade, shade, acc[3] / n];
  }
  return [acc[0] / n, acc[1] / n, acc[2] / n, 1];
}

function frameGain(options, index) {
  const frames = options.grid * options.grid;
  const tail = options.fadeTail;
  if (!tail || index < frames - tail) {
    return 1;
  }
  return 1 - (index - (frames - tail) + 1) / tail;
}

function writeTexel(out, offset, value, channels) {
  for (let c = 0; c < channels; c++) {
    out[offset + c] = Math.round(clamp01(value[c]) * 255);
  }
}

/** The cleaned atlas (or, with split, one picture per cell) as { width, height, channels, data }. */
export function clean(picture, options) {
  const { grid, cell } = options;
  const channels = options.mode === "density" ? 4 : 3;
  const sheets = [];
  const atlas = options.split ? null : new Uint8Array(cell * grid * cell * grid * channels);
  for (let index = 0; index < grid * grid; index++) {
    const rect = sourceRect(picture, options, index);
    const target = options.split ? new Uint8Array(cell * cell * channels) : atlas;
    const stride = options.split ? cell : cell * grid;
    const ox = options.split ? 0 : (index % grid) * cell;
    const oy = options.split ? 0 : Math.floor(index / grid) * cell;
    const gain = frameGain(options, index);
    for (let py = 0; py < cell; py++) {
      for (let px = 0; px < cell; px++) {
        const frame = { rect, u0: px / cell, v0: py / cell, texelSize: 1 / cell, gain };
        const value = texel(picture, options, frame);
        writeTexel(target, ((oy + py) * stride + ox + px) * channels, value, channels);
      }
    }
    if (options.split) {
      sheets.push({ width: cell, height: cell, channels, data: target });
    }
  }
  return options.split
    ? sheets
    : [{ width: cell * grid, height: cell * grid, channels, data: atlas }];
}

/** Weighted vertical centre of a band's brightest line over a run of columns, in pixels. */
function bandCore(picture, band, x0, x1) {
  let sum = 0;
  let sy = 0;
  for (let x = x0; x < x1; x++) {
    for (let y = Math.floor(band.y); y < Math.floor(band.y + band.h); y++) {
      const i = (y * picture.width + x) * 3;
      const l = luminance(picture.rgb[i], picture.rgb[i + 1], picture.rgb[i + 2]) ** 2;
      sum += l;
      sy += l * y;
    }
  }
  return sum > 0 ? sy / sum : band.y + band.h / 2;
}

/** Bands that tile along a ribbon: ends on the centre line, top and bottom feathered. */
export function cleanStrips(picture, options) {
  const { rows } = options;
  const width = options.cell * options.grid;
  const bandHeight = width / rows;
  const data = new Uint8Array(width * width * 3);
  const sourceBand = picture.height / rows;
  const ends = Math.max(4, Math.round(picture.width * 0.01));
  for (let row = 0; row < rows; row++) {
    const band = { y: row * sourceBand, h: sourceBand };
    const left = bandCore(picture, band, 0, ends) - (band.y + band.h / 2);
    const right =
      bandCore(picture, band, picture.width - ends, picture.width) - (band.y + band.h / 2);
    for (let py = 0; py < bandHeight; py++) {
      const v = (py + 0.5) / bandHeight;
      const feather = smooth(0, 0.2, v) * (1 - smooth(0.8, 1, v));
      for (let px = 0; px < width; px++) {
        const u = (px + 0.5) / width;
        const sx = u * picture.width;
        const sy = band.y + v * band.h + left + (right - left) * u;
        const rgb = [0, 1, 2].map((k) => {
          const value = bilinear(picture, sx, sy, k);
          if (!options.wrap) {
            return value;
          }
          // Cross-fade with the band shifted by half its width near the wrap, so it tiles.
          const shifted = bilinear(picture, (sx + picture.width / 2) % picture.width, sy, k);
          const w = smooth(0.35, 0.5, Math.abs(u - 0.5));
          return value * (1 - w) + shifted * w;
        });
        const k = smooth(options.knee[0], options.knee[1], kneeValue(options, rgb)) * feather;
        writeTexel(
          data,
          ((row * bandHeight + py) * width + px) * 3,
          rgb.map((c) => c * k * options.gain),
          3,
        );
      }
    }
  }
  return [{ width, height: width, channels: 3, data }];
}

// ---------------------------------------------------------------------------------------------
// Command line

const pair = (text) => text.split(",").map(Number);

function readOptions(values) {
  const grid = Number(values.grid);
  const cell = Number(values.cell);
  if (!Number.isInteger(grid) || grid < 1 || grid > 16) {
    throw new Error("--grid must be a whole number from 1 to 16");
  }
  if (!Number.isInteger(cell) || (cell & (cell - 1)) !== 0 || cell < 16) {
    throw new Error("--cell must be a power of two (64, 128, 256, 512)");
  }
  const modes = ["add", "tint", "density", "strips"];
  if (!modes.includes(values.mode)) {
    throw new Error(`--mode must be one of ${modes.join(", ")}`);
  }
  return {
    grid,
    cell,
    mode: values.mode,
    knee: pair(values.knee),
    kneeOn: values["knee-on"],
    alphaCut: values["alpha-cut"] ? pair(values["alpha-cut"]) : null,
    mask: values.mask,
    radius: pair(values.radius),
    box: pair(values.box),
    center: pair(values.center),
    shift: pair(values.shift),
    recenter: values.recenter ? pair(values.recenter) : null,
    gain: Number(values.gain),
    fadeTail: Number(values["fade-tail"]),
    density: pair(values.density),
    gamma: Number(values.gamma),
    rows: Number(values.rows),
    wrap: Boolean(values.wrap),
    split: Boolean(values.split),
    supersample: 2,
  };
}

const ARGS = {
  grid: { type: "string", default: "4" },
  cell: { type: "string", default: "256" },
  mode: { type: "string", default: "add" },
  knee: { type: "string", default: "0.02,0.09" },
  "knee-on": { type: "string", default: "lum" },
  "alpha-cut": { type: "string" },
  mask: { type: "string", default: "circle" },
  radius: { type: "string", default: "0.42,0.49" },
  box: { type: "string", default: "0.08,0.92,0.08,0.92,0.05" },
  center: { type: "string", default: "0.5,0.5" },
  shift: { type: "string", default: "0,0" },
  recenter: { type: "string" },
  gain: { type: "string", default: "1" },
  "fade-tail": { type: "string", default: "0" },
  density: { type: "string", default: "0.025,0.32,0.8" },
  gamma: { type: "string", default: "1" },
  rows: { type: "string", default: "8" },
  wrap: { type: "boolean" },
  split: { type: "boolean" },
};

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: ARGS });
  const [input, output] = positionals;
  if (!input) {
    throw new Error("usage: node atlas.mjs <in.png> [out.png] [options]");
  }
  const options = readOptions(values);
  const image = decodePng(readFileSync(input));
  const picture = flatten(image, options.alphaCut);
  const strips = options.mode === "strips";
  const report = {
    input: resolve(input),
    size: [image.width, image.height],
    alpha: picture.form,
    resampled: image.width % options.grid !== 0 || image.height % options.grid !== 0,
    source: strips ? undefined : measure(picture, options.grid),
  };
  if (output) {
    const target = resolve(output);
    options.supersample = Math.min(
      6,
      Math.max(2, Math.ceil(image.width / options.grid / options.cell) + 1),
    );
    const sheets = strips ? cleanStrips(picture, options) : clean(picture, options);
    mkdirSync(dirname(target), { recursive: true });
    report.written = sheets.map((sheet, index) => {
      const path = options.split ? target.replace(/(\.png)?$/i, `_${index}.png`) : target;
      writeFileSync(path, encodePng(sheet.data, sheet.width, sheet.height, sheet.channels));
      return path;
    });
    report.output = {
      size: [sheets[0].width, sheets[0].height],
      channels: sheets[0].channels === 4 ? "rgba" : "rgb",
      colorSpace: options.mode === "tint" || options.mode === "density" ? "linear" : "srgb",
    };
    if (!strips && !options.split) {
      const written = flatten(decodePng(readFileSync(report.written[0])), null);
      const check = measure(written, options.grid, true);
      report.output.maxEdge = Math.max(...check.cells.map((cell) => cell.edge));
      report.output.warnings = check.warnings.filter((warning) => !warning.includes("off centre"));
    }
  }
  console.log(JSON.stringify(report, null, 1));
}

if (process.argv[1]?.endsWith("atlas.mjs")) {
  try {
    main();
  } catch (error) {
    console.error(`atlas: ${error.message}`);
    process.exit(1);
  }
}
