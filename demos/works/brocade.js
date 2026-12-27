// BROCADE: a length of cloth, woven thread by thread.
//
// At every crossing either the warp (vertical) or the weft (horizontal) thread is on top. The
// modfield's band at that crossing picks the weave (plain, twill, satin...) and the weft's colour,
// so each band is a different fabric, and its edges fall exactly on threads.

const BROCADES = [
  { table: "#e9e4d8", warp: ["#1d2742", "#1d2742", "#2f4a7d"], weft: ["#f1e4c6", "#d9573c", "#e8ab42", "#6fa39a"] },
  { table: "#dfe5df", warp: ["#143a35", "#143a35", "#0d2625"], weft: ["#f3ead2", "#e2a13c", "#c8472f", "#86b59b"] },
  { table: "#ece2dc", warp: ["#3a1630", "#541f3f", "#3a1630"], weft: ["#f6dcc8", "#e5788a", "#f0b04d", "#b03a55"] },
  { table: "#e6e2d7", warp: ["#22201f", "#22201f", "#4b4038"], weft: ["#f0e9d8", "#c9b48c", "#cc4a2a", "#8c9a83"] },
  { table: "#23272c", warp: ["#f0e6d0", "#f0e6d0", "#d8c39a"], weft: ["#27498f", "#c9432f", "#e6a93b", "#1f6b5e"] },
];

// true where the warp thread is on top, at warp i and weft j
const WEAVES = [
  (i, j) => (i * 3 + j) % 8 === 0,           // weft satin: mostly weft, smooth and bright
  (i, j) => (i + j) % 4 < 1,                 // 1/3 twill, leaning one way
  (i, j) => (i - j + 40000) % 4 < 2,         // 2/2 twill, leaning the other
  (i, j) => (i * 5 + j) % 8 > 1,             // warp satin: the ground shows
  (i, j) => (((i >> 1) + (j >> 1)) & 1) === 0,   // basket
  (i, j) => { const k = i % 12; return ((k < 6 ? k : 12 - k) + j) % 4 < 2; },   // herringbone
  (i, j) => ((i + j) & 1) === 0,             // plain
];

function* piece() {
  const pal = random(BROCADES), S = Math.min(width, height), d = pixelDensity();
  background(pal.table);
  noStroke();

  const thread = Math.max(4, S / random(125, 160)), margin = S * 0.06, fringe = S * 0.04;
  const I = floor((width - margin * 2) / thread), J = floor((height - margin * 2 - fringe * 2) / thread);
  const W = I * thread, H = J * thread, x0 = (width - W) / 2, y0 = (height - H) / 2;

  // some seeds repeat the design with mirrored folds, as a loom would
  const fold = random() < 0.4 ? random([2, 3]) : 1, fw = W / fold, fh = fold === 1 ? H : fw;
  const tri = (x, p) => { const k = floor(x / p), r = x - k * p; return k % 2 ? p - r : r; };
  const design = MF.sampler(MF.lively(() => {
    const field = { outsideChance: 0.1, weightRange: [0.5, 1], fieldTypes: ["circle", "oval", "rect", "sine", "vortex", "mirror", "cellular", "segment"] };
    const mod = { modulatorTypes: ["constant", "flippingConstant", "step"], modRange: [0.2, 0.75], gapRange: [0, 0] };
    const agg = { aggregatorTypes: ["aggregateWeightedAvg", "aggregateSpread"] };
    return random() < 0.3
      ? modfield.generateRandomFlipFieldGroup({
        w: fw, h: fh, groupAFieldCountRange: [1, 4], groupBFieldCountRange: [1, 4],
        groupAFieldOptions: { ...field }, groupBFieldOptions: { ...field }, groupAModulatorOptions: { ...mod }, groupBModulatorOptions: { ...mod },
        groupAAggregatorOptions: agg, groupBAggregatorOptions: agg,
        flipFieldOptions: { ...field }, flipFieldModulatorOptions: { modulatorTypes: ["constant", "squareWave"], modRange: [0.3, 0.8], gapRange: [0, 0] },
      })
      : modfield.generateRandomFieldGroup({ w: fw, h: fh, fieldCountRange: [2, 4], fieldOptions: field, modulatorOptions: mod, aggregatorOptions: agg });
  }, fw, fh, 0.26));

  const bands = random([4, 5, 6]), weaves = shuffle(WEAVES).slice(0, bands), wefts = shuffle(pal.weft);
  // keep one band as open ground, or the design has nothing to sit on
  if (!weaves.includes(WEAVES[3])) weaves[floor(random(bands))] = WEAVES[3];
  const stripe = floor(random(5, 18));
  const rgb = c => [red(c), green(c), blue(c)];
  const warpInk = pal.warp.map(c => rgb(color(c))), weftInk = wefts.map(c => rgb(color(c)));
  const tone = Array.from({ length: I + J }, () => random(0.93, 1.05));      // no two threads dyed quite alike

  const band = new Uint8Array(I * J), top = new Uint8Array(I * J);
  for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) {
    const v = design(tri((i + 0.5) * thread, fw), fold === 1 ? (j + 0.5) * thread : tri((j + 0.5) * thread, fh));
    const b = Math.min(bands - 1, floor(v * bands));
    band[j * I + i] = b;
    top[j * I + i] = weaves[b](i, j) ? 1 : 0;
  }
  const isTop = (i, j) => (i < 0 || j < 0 || i >= I || j >= J ? -1 : top[j * I + i]);

  // shadow on the table, then the loose warp ends
  drawingContext.save();
  drawingContext.shadowColor = "rgba(0,0,0,0.35)"; drawingContext.shadowBlur = S * 0.02 * d; drawingContext.shadowOffsetY = S * 0.006 * d;
  fill(pal.warp[0]); rect(x0, y0, W, H);
  drawingContext.restore();
  noFill();
  for (let i = 0; i < I; i++) {
    stroke(pal.warp[floor(i / stripe) % pal.warp.length]);
    strokeWeight(thread * 0.55);
    const x = x0 + (i + 0.5) * thread, knot = x0 + (floor(i / 5) * 5 + 2.5) * thread;
    for (const [y, dir] of [[y0, -1], [y0 + H, 1]]) {
      const len = fringe * random(0.8, 1.1);
      bezier(x, y, x, y + dir * len * 0.3, knot, y + dir * len * 0.2, knot, y + dir * len * 0.42);
      bezier(knot, y + dir * len * 0.42, knot, y + dir * len * 0.6, x, y + dir * len * 0.7, x + random(-1, 1) * thread, y + dir * len);
    }
  }
  noStroke();
  yield;

  // the cloth, one row of pixels at a time: whichever thread is on top, shaded as a round thread
  const pw = floor(W * d), px = thread * d, strip = Math.max(1, floor(px));
  for (let sy = 0; sy < floor(H * d); sy += strip) {
    const rows = Math.min(strip, floor(H * d) - sy), img = drawingContext.createImageData(pw, rows), D = img.data;
    for (let r = 0; r < rows; r++) {
      const fy = (sy + r + 0.5) / px, j = Math.min(J - 1, floor(fy)), v = fy - j;
      for (let c = 0; c < pw; c++) {
        const fx = (c + 0.5) / px, i = Math.min(I - 1, floor(fx)), u = fx - i;
        const warp = top[j * I + i], ink = warp ? warpInk[floor(i / stripe) % warpInk.length] : weftInk[band[j * I + i] % weftInk.length];
        const across = (warp ? u : v) * 2 - 1, along = warp ? v : u;
        // a thread dips where it is about to pass under its neighbour
        const before = warp ? isTop(i, j - 1) !== 1 : isTop(i - 1, j) !== 0, after = warp ? isTop(i, j + 1) !== 1 : isTop(i + 1, j) !== 0;
        let dip = 1;
        if (before) dip = Math.min(dip, 0.5 + along * 1.5);
        if (after) dip = Math.min(dip, 0.5 + (1 - along) * 1.5);
        const round = 1.1 - 0.5 * across * across - (across > 0 ? 0.12 * across : 0);
        const twist = 0.04 * Math.sin((along + (warp ? j : i) + across * 0.35) * TAU * 1.5);
        const k = (round + twist) * dip * tone[warp ? i : I + j], o = (r * pw + c) * 4;
        D[o] = ink[0] * k; D[o + 1] = ink[1] * k; D[o + 2] = ink[2] * k; D[o + 3] = 255;
      }
    }
    drawingContext.putImageData(img, Math.round(x0 * d), Math.round(y0 * d) + sy);
    yield;
  }
}
