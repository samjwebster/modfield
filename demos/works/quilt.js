// QUILT: a modfield printed as patchwork.
//
// The main group's value is cut into colour bands. A tile takes the colour of its band and splits
// into four wherever a band edge crosses it, so small tiles trace the pattern and big ones fill it.
// The motif is printed in the nearest neighbouring band's colour and turned to face uphill.
// A second group picks which motif goes where.

// ordered light to dark, so neighbouring values get neighbouring colours
const QUILT_PALETTES = [
  ["#f3ead7", "#e7ab45", "#d8573a", "#6e9f94", "#1f3550"],
  ["#f5efe4", "#f0a86b", "#c4566b", "#5b7fa6", "#2b2433"],
  ["#eef0e6", "#e9c46a", "#e2714f", "#3f8f74", "#143c3a"],
  ["#f4ece0", "#f3b6a6", "#e8503a", "#23308a"],
  ["#ece8dc", "#b9b29d", "#d9482b", "#1e1e1e"],
  ["#f1e6cf", "#e88a4a", "#c9504f", "#5fa8a0", "#1c2230"],
];

function* piece() {
  const S = Math.min(width, height), pal = random(QUILT_PALETTES).slice();
  if (random() < 0.5) pal.reverse();
  background(pal[0]);
  noStroke();
  yield;

  const make = (fieldCountRange, modulatorTypes, modRange) => MF.sampler(modfield.generateRandomFieldGroup({
    w: width, h: height, fieldCountRange,
    fieldOptions: { weightRange: [0.4, 1], outsideChance: 0.1, fieldTypes: ["circle", "oval", "rect", "sine", "vortex", "cellular", "mirror", "line"] },
    modulatorOptions: { modulatorTypes, modRange, gapRange: [0, 0] },
    aggregatorOptions: { aggregatorTypes: ["aggregateWeightedAvg", "aggregateSpread"] },
  }));
  const pattern = make([2, 4], ["constant", "flippingConstant"], [0.35, 0.9]);
  const motif = make([2, 4], ["step", "flippingConstant"], [0.4, 1]);

  const at = (v, n) => Math.min(n - 1, floor(v * n));
  const big = Math.max(32, round(S / floor(random(6, 9)) / 32) * 32), depth = 3;
  const cols = ceil(width / big), rows = ceil(height / big);
  const ox = floor((width - cols * big) / 2), oy = floor((height - rows * big) / 2);   // whole pixels, so no seams

  function* tiles(x, y, s, level) {
    const v = [];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) v.push(pattern(x + (i + 0.5) * s / 4, y + (j + 0.5) * s / 4));
    const bands = v.map(t => at(t, pal.length));
    if (level < depth && bands.some(b => b !== bands[0])) {
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) yield* tiles(x + a * s / 2, y + b * s / 2, s / 2, level + 1);
      return;
    }
    // uphill direction from the same samples, as one of four quarter turns
    let gx = 0, gy = 0;
    v.forEach((t, k) => { gx += t * (k % 4 - 1.5); gy += t * (floor(k / 4) - 1.5); });
    yield { x, y, s, value: v.reduce((a, b) => a + b) / 16, turn: floor(((Math.atan2(gy, gx) + TAU) % TAU) / HALF_PI) % 4 };
  }

  const MOTIFS = [
    () => {},
    s => arc(0, 0, s * 2, s * 2, 0, HALF_PI, PIE),
    s => triangle(0, 0, s, 0, 0, s),
    (s, a, bg) => { for (const [k, c] of [[2, a], [1.5, bg], [1, a], [0.5, bg]]) { fill(c); arc(0, 0, s * k, s * k, 0, HALF_PI, PIE); } },
    s => { for (let i = 0; i < 4; i++) rect(i * s / 4, 0, s / 8, s); },
    s => circle(s / 2, s / 2, s * 0.72),
    s => { arc(0, 0, s, s, 0, HALF_PI, PIE); arc(s, s, s, s, PI, PI + HALF_PI, PIE); },
  ];
  const used = shuffle([1, 2, 3, 4, 5, 6]).slice(0, 4);
  used.splice(floor(random(5)), 0, 0);

  let n = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    for (const { x, y, s, value, turn } of tiles(ox + i * big, oy + j * big, big, 0)) {
      const c = at(value, pal.length), above = value * pal.length - c > 0.5;
      const near = c === 0 ? 1 : c === pal.length - 1 ? c - 1 : c + (above ? 1 : -1);
      push();
      translate(x + s / 2, y + s / 2);
      rotate((turn + 2) * HALF_PI);          // motifs grow from their corner at [0, 0]
      translate(-s / 2, -s / 2);
      fill(pal[c]);
      rect(0, 0, s, s);
      fill(pal[near]);
      MOTIFS[used[at(motif(x + s / 2, y + s / 2), used.length)]](s, pal[near], pal[c]);
      pop();
      if (++n % 12 === 0) yield;
    }
  }
}
