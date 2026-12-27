// Shared by every page of the modfield site: seeding, palettes, and painting a group onto a canvas.
// None of this is part of the library; it only calls modfield's public API.
const MF = (() => {
  "use strict";

  // ---- seeding ---------------------------------------------------------------------------
  // modfield draws all its randomness from Math.random, so swapping that out makes it repeatable.

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function withSeed(seed, fn) {
    const original = Math.random;
    Math.random = mulberry32(seed);
    try { return fn(); } finally { Math.random = original; }
  }

  const newSeed = () => 1 + Math.floor(Math.random() * 999999);

  // ---- colour ----------------------------------------------------------------------------

  const PALETTES = {
    harbor:  ["#17233b", "#2f5d8a", "#8fb8c9", "#f2e6cf", "#e07a3f"],
    fern:    ["#1d2b2a", "#1f6f5c", "#8cc0a0", "#f3ecd8", "#e8b04b"],
    ember:   ["#2b1b2e", "#8a2f4f", "#e0674c", "#f4b66a", "#fbeed3"],
    iris:    ["#20304f", "#5a74b8", "#c9b8dc", "#f6dfd4", "#e5694f"],
    clay:    ["#3a2418", "#a5512b", "#e39a4c", "#f3dfb0", "#5f9a94"],
    lagoon:  ["#0e2f3c", "#127475", "#f2e8cf", "#f49c5b", "#b5382a"],
    plum:    ["#f5efe2", "#e7b7a2", "#c4566b", "#4f2a5c", "#17152b"],
    meadow:  ["#f3f1e7", "#c7d66d", "#4d9a63", "#17514f", "#122033"],
    signal:  ["#fff4dc", "#ffc94d", "#f0663f", "#4256a5", "#1b2148"],
    graphite: ["#141718", "#4b5355", "#a5aaa6", "#f2f1ea"],
  };

  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const toLin = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const toGam = c => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

  function toOklab(rgb) {
    const [r, g, b] = rgb.map(toLin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  }
  function fromOklab([L, a, b]) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
      .map(c => Math.max(0, Math.min(255, toGam(Math.max(0, c)))));
  }

  // 256-entry lookup table [r, g, b, ...]. levels: 0 = smooth, n = n flat steps
  function ramp(colors, levels = 0) {
    const labs = colors.map(c => toOklab(hex(c)));
    const lut = new Uint8ClampedArray(256 * 3);
    for (let i = 0; i < 256; i++) {
      let t = i / 255;
      if (levels > 1) t = Math.min(levels - 1, Math.floor(t * levels)) / (levels - 1);
      const u = t * (labs.length - 1), k = Math.min(labs.length - 2, Math.floor(u)), f = u - k;
      lut.set(fromOklab(labs[k].map((v, j) => v + (labs[k + 1][j] - v) * f)), i * 3);
    }
    return lut;
  }

  // ---- sampling --------------------------------------------------------------------------

  const isFlip = g => g instanceof modfield.FieldFlipGroup;

  // (x, y) -> 0..1. For flip groups, normalize with the branch the value came from.
  function sampler(group) {
    if (!isFlip(group)) return (x, y) => group.normalize(group.mod([x, y]));
    return (x, y) => {
      const p = [x, y], b = group.flipField.mod(p) > group.threshold;
      const g = b ? group.groupB : group.groupA;
      return g.normalize(g.mod(p));
    };
  }

  // Standard deviation of the normalized values: 0 is flat, 0.5 is all black and white.
  function contrast(group, w, h) {
    const f = sampler(group), v = [];
    for (let j = 0; j < 14; j++) for (let i = 0; i < 24; i++) v.push(f((i + 0.5) * w / 24, (j + 0.5) * h / 14));
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    return Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
  }
  // Call make() until its group has at least this contrast; after 12 tries, take the last one.
  function lively(make, w, h, min) {
    let group;
    for (let i = 0; i < 12; i++) if (contrast(group = make(), w, h) >= min) break;
    return group;
  }

  // Paint values(x, y) -> 0..1 at cols x rows, covering w x h units. Synchronous.
  function paint(canvas, value, { w, h, cols, rows, lut }) {
    canvas.width = cols; canvas.height = rows;
    const ctx = canvas.getContext("2d"), img = ctx.createImageData(cols, rows), d = img.data;
    for (let j = 0, i = 0; j < rows; j++) for (let k = 0; k < cols; k++, i += 4) {
      put(d, i, value((k + 0.5) * w / cols, (j + 0.5) * h / rows), lut);
    }
    ctx.putImageData(img, 0, 0);
  }
  function put(d, i, v, lut) {
    const c = (v >= 0 ? Math.min(255, Math.floor(v * 256)) : 0) * 3;   // NaN falls to 0
    d[i] = lut[c]; d[i + 1] = lut[c + 1]; d[i + 2] = lut[c + 2]; d[i + 3] = 255;
  }

  // Paint a group without blocking: a coarse pass now, the full one over the next frames.
  // Two passes over the values (mod, then normalize) so "minmax" sees every value first.
  // Returns { cancel(), done: Promise<ms> }.
  function paintGroup(canvas, group, { w, h, cols, rows, lut, normalize }) {
    const norm = normalize || ((g, v) => g.normalize(v));
    const flip = isFlip(group);
    const pass = (C, R) => ({ C, R, raw: new Float64Array(C * R), useB: flip ? new Uint8Array(C * R) : null });
    const row = (P, j) => {
      const y = (j + 0.5) * h / P.R;
      for (let k = 0, i = j * P.C; k < P.C; k++, i++) {
        const pos = [(k + 0.5) * w / P.C, y];
        let g = group;
        if (flip) { P.useB[i] = group.flipField.mod(pos) > group.threshold ? 1 : 0; g = P.useB[i] ? group.groupB : group.groupA; }
        P.raw[i] = g.mod(pos);
      }
    };
    const show = P => {
      const off = document.createElement("canvas");
      off.width = P.C; off.height = P.R;
      const octx = off.getContext("2d"), img = octx.createImageData(P.C, P.R);
      for (let i = 0; i < P.raw.length; i++) {
        put(img.data, i * 4, norm(flip ? (P.useB[i] ? group.groupB : group.groupA) : group, P.raw[i]), lut);
      }
      octx.putImageData(img, 0, 0);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
    };

    if (canvas.width !== cols || canvas.height !== rows) { canvas.width = cols; canvas.height = rows; }
    const coarse = Math.max(1, Math.round(Math.sqrt(cols * rows / 12000)));
    if (coarse > 1) {
      const P = pass(Math.ceil(cols / coarse), Math.ceil(rows / coarse));
      for (let j = 0; j < P.R; j++) row(P, j);
      show(P);
    }
    let stop = false, spent = 0;
    const done = new Promise(resolve => {
      const P = pass(cols, rows);
      let j = 0;
      const work = () => {
        if (stop) return resolve(null);
        const t = performance.now();
        while (j < rows && performance.now() - t < 14) row(P, j++);
        spent += performance.now() - t;
        if (j < rows) return requestAnimationFrame(work);
        show(P);
        resolve(spent);
      };
      requestAnimationFrame(work);
    });
    return { cancel() { stop = true; }, done };
  }

  // ---- words -----------------------------------------------------------------------------

  const AGGREGATORS = Object.keys(modfield.DEFAULT_AGGREGATOR_WEIGHTS);
  const aggName = fn => AGGREGATORS.find(n => modfield[n] === fn) || "custom";
  const plain = s => s.replace(/^aggregate/, "").replace(/[_]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  const describe = f => `${f.type}/${plain(f.modulator.type)}`;

  // ---- code highlighting -----------------------------------------------------------------

  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function highlight(code) {
    const re = /(\/\/.*$)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|\b(const|let|new|return|for|of|in|if|else|function|true|false|null|import|from|require)\b|\b(\d+(?:\.\d+)?)\b/gm;
    const src = code.textContent;
    let out = "", last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index)) + `<span class="${m[1] ? "c" : m[2] ? "s" : m[3] ? "k" : "n"}">${esc(m[0])}</span>`;
      last = m.index + m[0].length;
    }
    code.innerHTML = out + esc(src.slice(last));
  }

  return { withSeed, mulberry32, newSeed, PALETTES, ramp, sampler, lively, isFlip, paint, paintGroup, AGGREGATORS, aggName, plain, describe, highlight };
})();
