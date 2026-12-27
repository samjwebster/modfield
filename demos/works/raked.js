// RAKED: a dry garden. Rake lines around a stone are a distance field put through a repeating
// modulator, so here the fields are used as they are: each groove is field.mod(pos).
//
// Every stone rakes the gravel out to its own reach; the nearest stone wins, which leaves the seams
// between them. The open ground has a field of its own, split by a flip field on some seeds.

const GARDENS = [
  { sand: [226, 217, 198], rock: [84, 88, 90], moss: [92, 112, 58], leaf: ["#c4391f", "#dd6b2a", "#a52a22"] },
  { sand: [214, 216, 214], rock: [62, 66, 74], moss: [70, 104, 84], leaf: ["#f0a9b8", "#f7cfd6", "#e07f98"] },
  { sand: [58, 62, 70], rock: [150, 146, 138], moss: [98, 128, 70], leaf: ["#f2b53a", "#e8892c", "#f6d36b"] },
  { sand: [223, 196, 170], rock: [96, 70, 62], moss: [120, 122, 62], leaf: ["#7c2434", "#b13a3a", "#d9743c"] },
  { sand: [176, 192, 204], rock: [44, 52, 66], moss: [72, 110, 104], leaf: ["#fbf3e4", "#f3d9b0", "#ffffff"] },
];

function* piece() {
  const M = modfield, pal = random(GARDENS), S = Math.min(width, height), d = pixelDensity();
  background(...pal.sand);
  yield;

  const tine = S * random(0.013, 0.019);                       // distance between grooves
  const rake = () => new M.FlippingConstantModulator(tine / 2);

  // ---- stones: placed apart, each with the field that suits its shape
  const stones = [], want = floor(random(3, 8));
  for (let tries = 0; stones.length < want && tries < 400; tries++) {
    const r = S * random(0.035, 0.085) * (stones.length ? 1 : 1.35), a = r * random(0.8, 1.5), b = r * random(0.7, 1);
    const x = random(0.1, 0.9) * width, y = random(0.1, 0.9) * height;
    if (stones.some(q => Math.hypot(q.x - x, q.y - y) < (q.a + a) * 1.55)) continue;
    const kind = random(["circle", "rect", "segment", "circle"]);
    const field = kind === "rect" ? new M.RectField([x, y], a * 1.5, b * 1.3, rake())
      : kind === "segment" ? new M.SegmentField([x - a * 0.6, y - b * 0.25], [x + a * 0.6, y + b * 0.25], rake())
        : new M.CircleField([x, y], rake());
    stones.push({ x, y, a, b, field, reach: Math.max(a, b) + tine * floor(random(4, 13)), seed: random(1000), kind });
  }

  // ---- open ground
  const ground = kind => {
    const c = [random(width), random(height)];
    return {
      sine: () => new M.SineField(c, random(4, 9) / S, random(TAU), S * random(0.02, 0.07), rake()),
      line: () => new M.LineField(c, random([0, 0, random(-1, 1)]), rake()),
      vortex: () => new M.VortexField(c, 2 * tine / S * floor(random(1, 4)) / 2, rake(), S),
      cross: () => new M.CrossField(c, random(TAU), rake()),
      cellular: () => new M.CellularField(Array.from({ length: floor(random(4, 9)) }, () => [random(width), random(height)]), rake(), S),
    }[kind]();
  };
  const kinds = shuffle(["sine", "sine", "line", "vortex", "cross", "cellular"]);
  const groundA = ground(kinds[0]), groundB = ground(kinds.find(k => k !== kinds[0]));
  const flip = random() < 0.45 ? new M.SineField([width / 2, height / 2], random(2, 5) / S, random(TAU), S * random(0.05, 0.15), new M.BinaryModulator(S * random(0.25, 0.5))) : null;

  // which field raked this spot: the closest stone in reach, or the ground
  const raked = pos => {
    let best = null, near = 1;
    for (const q of stones) {
      if (abs(pos[0] - q.x) > q.reach * 2.2 || abs(pos[1] - q.y) > q.reach * 2.2) continue;
      const t = q.field.dist(pos) / q.reach;
      if (t < near) { near = t; best = q; }
    }
    return best ? best.field : flip && flip.mod(pos) > 0.5 ? groundB : groundA;
  };

  // lumpy outline: < 1 inside the stone. noise() keeps it from being a perfect oval
  const inside = (q, x, y) => {
    const u = (x - q.x) / q.a, v = (y - q.y) / q.b;
    if (u * u + v * v > 2.5) return 9;
    const a = Math.atan2(v, u);
    return Math.hypot(u, v) / (0.78 + 0.34 * noise(q.seed + Math.cos(a) * 0.9 + 1, Math.sin(a) * 0.9 + 1));
  };

  // ---- height, colour, light: low sun from the upper left
  const PW = floor(width * d), PH = floor(height * d), depth = tine * 0.2;
  const gravel = pos => { const v = raked(pos).mod(pos, false); return depth * v * v * (3 - 2 * v); };
  const heights = y => {
    const row = new Float32Array(PW + 1);
    for (let c = 0; c <= PW; c++) row[c] = gravel([(c + 0.5) / d, y]);
    return row;
  };
  const L = [-0.52, -0.5, 0.69];
  let here = heights(0.5 / d);
  for (let r = 0; r < PH; r++) {
    const y = (r + 0.5) / d, next = heights((r + 1.5) / d);
    const img = drawingContext.createImageData(PW, 1), D = img.data;
    for (let c = 0; c < PW; c++) {
      const x = (c + 0.5) / d;
      let base = pal.sand, gx = (here[c + 1] - here[c]) * d, gy = (next[c] - here[c]) * d, speck = random(-0.09, 0.09), shade = 1;
      for (const q of stones) {
        if (abs(x - q.x) > q.a * 2.4 || abs(y - q.y) > q.a * 2.4) continue;
        const e = inside(q, x, y);
        if (e < 1) {
          // a faceted dome: slope from the outline, broken up by noise
          const chip = o => Math.round((noise(q.seed + o + x / S * 30, y / S * 30) - 0.5) * 9) / 9 * 1.5 + (noise(q.seed + o + x / S * 220, y / S * 220) - 0.5) * 1.3;
          const steep = 1.5 * e ** 2.2;
          gx = (x - q.x) / q.a * steep * -1 + chip(0); gy = (y - q.y) / q.b * steep * -1 + chip(50);
          const moss = e > 0.62 + noise(q.seed + 9 + x / S * 26, y / S * 26) * 0.5;
          base = moss ? pal.moss : pal.rock;
          speck *= moss ? 2 : 1.1;
          shade = 1;
          break;
        }
        const s = inside(q, x - q.b * 0.42, y - q.b * 0.42);      // shadow, cast down and right
        if (s < 1.06) shade = Math.min(shade, 0.52 + 0.48 * constrain((s - 0.9) / 0.16, 0, 1));
      }
      const len = Math.hypot(gx, gy, 1), light = Math.max(0, (-gx * L[0] - gy * L[1] + L[2]) / len);
      const k = (0.3 + 1.02 * light) * shade * (1 + speck), o = c * 4;
      D[o] = base[0] * k; D[o + 1] = base[1] * k; D[o + 2] = base[2] * k; D[o + 3] = 255;
    }
    drawingContext.putImageData(img, 0, r);
    here = next;
    if (r % 4 === 0) yield;
  }

  // ---- fallen leaves, blown into the bands of one more modfield
  const drift = MF.sampler(M.generateRandomFieldGroup({
    w: width, h: height, fieldCountRange: [1, 3], modulatorOptions: { modulatorTypes: ["decay", "flippingConstant"], modRange: [0.2, 0.6], gapRange: [0, 0] },
    aggregatorOptions: { aggregatorTypes: ["aggregateWeightedAvg"] },
  }));
  noStroke();
  const leaves = floor(random(300, 1100));
  for (let i = 0; i < leaves; i++) {
    const x = random(width), y = random(height);
    if (random() > drift(x, y) ** 5) continue;
    const s = S * random(0.0045, 0.0085);
    push();
    translate(x, y); rotate(random(TAU));
    fill(0, 70); ellipse(s * 0.2, s * 0.25, s * 2, s);
    fill(random(pal.leaf)); ellipse(0, 0, s * 2, s);
    fill(255, 40); ellipse(0, -s * 0.15, s * 1.5, s * 0.25);
    pop();
    if (i % 20 === 0) yield;
  }
}
