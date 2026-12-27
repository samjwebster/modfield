// TIFO: a stadium crowd holding up coloured cards that together show a modfield.
//
// Everyone reads the group once, at their own seat, and holds up the card for that band. A second
// modfield is the wave: it lifts people out of their seats. A few get it wrong.

const TIFO_PALETTES = [
  { cards: ["#f6efdc", "#e33d2e", "#173a7a"], stand: "#2a2d38" },
  { cards: ["#ffd23f", "#f6f1e4", "#146b4b", "#0e2f2b"], stand: "#3a3a3c" },
  { cards: ["#f7f2e8", "#f29bb2", "#c22b55", "#33183b"], stand: "#26222e" },
  { cards: ["#6fc3df", "#f8f4e6", "#f08a24", "#1d2c4f"], stand: "#30343c" },
  { cards: ["#f4ead2", "#f2b632", "#1b1b1f"], stand: "#47403c" },
];
const SKIN = ["#f1c9a5", "#e0a878", "#c68850", "#9a6238", "#6f4326", "#4a2c1b"];
const HAIR = ["#17120f", "#2b1c14", "#4a2f1d", "#7a4f2a", "#b98a4a", "#8c8883", "#a13f22"];
const SHIRTS = ["#3b4252", "#6d7480", "#a7a294", "#54433c", "#7c3b36", "#2f5049", "#c9c3b4", "#28344f"];

function* piece() {
  const pal = random(TIFO_PALETTES), cards = random() < 0.5 ? pal.cards : [...pal.cards].reverse();
  const S = Math.min(width, height), n = cards.length;
  background(pal.stand);
  noStroke();

  const picture = MF.sampler(MF.lively(() => modfield.generateRandomFieldGroup({
    w: width, h: height, fieldCountRange: [1, 4],
    fieldOptions: { outsideChance: 0.1, weightRange: [0.5, 1], fieldTypes: ["circle", "oval", "rect", "sine", "vortex", "mirror", "cellular", "segment"] },
    modulatorOptions: { modulatorTypes: ["constant", "flippingConstant", "squareWave"], modRange: [0.18, 0.6], gapRange: [0, 0] },
    aggregatorOptions: { aggregatorTypes: ["aggregateWeightedAvg", "aggregateSpread"] },
  }), width, height, 0.28));

  // the wave: one field, clipped so only bands of people are up at a time
  const crest = S * random(0.18, 0.3);
  const wave = new modfield.LineField([random(width), random(height)], random([-1, 1]) * random(1.2, 5),
    new modfield.FlippingConstantModulator(crest));
  const lift = (x, y) => Math.max(0, wave.mod([x, y], false) * 1.6 - 0.6);

  const unit = S / random(34, 44), bow = random(0.05, 0.14) * height;
  const aisles = [], blocks = floor(random(2, 5));
  for (let i = 1; i < blocks; i++) aisles.push(i / blocks + random(-0.05, 0.05));
  const seatY = (y, x) => y + bow * (((x / width) * 2 - 1) ** 2 - 0.5) * -1;

  let y = -unit * 3 - bow;
  while (y < height + unit * 3 + bow) {
    const t = constrain(y / height, 0, 1), s = unit * lerp(0.78, 1.3, t), pitch = s * 1.06;
    // the concrete step this row stands on
    fill(red(pal.stand) * (0.8 + 0.4 * t), green(pal.stand) * (0.8 + 0.4 * t), blue(pal.stand) * (0.8 + 0.4 * t));
    beginShape();
    for (let x = 0; x <= width + 20; x += 20) vertex(x, seatY(y, x) + s * 0.55);
    vertex(width + 20, height + 50); vertex(0, height + 50);
    endShape(CLOSE);

    const count = ceil(width / pitch) + 2, shift = random(pitch);
    for (let i = -1; i < count; i++) {
      const x = i * pitch + shift, u = (x - width / 2) / lerp(0.8, 1.15, t) / width + 0.5;
      if (aisles.some(a => abs(u - a) * width < s * 0.75)) continue;
      person(x + random(-0.04, 0.04) * s, seatY(y, x), s);
    }
    y += s * 0.86;
    yield;
  }

  function person(x, y, s) {
    const v = picture(constrain(x, 0, width), constrain(y, 0, height));
    let c = Math.min(n - 1, floor(v * n));
    const luck = random(), stood = lift(x, y), up = stood * s * 1.05;
    const skin = random(SKIN);
    push();
    translate(x, y - up);
    // body, with the legs showing when standing
    fill("#1b1d24"); rect(-s * 0.24, s * 0.3, s * 0.48, s * 0.4 + up);
    fill(random(SHIRTS)); rect(-s * 0.36, -s * 0.12, s * 0.72, s * 0.8, s * 0.2);
    fill(skin); circle(0, -s * 0.4, s * 0.5);
    fill(random(HAIR));
    arc(0, -s * 0.43, s * 0.54, s * 0.52, PI * random(0.92, 1), TAU + PI * random(0, 0.08), CHORD);

    if (luck < 0.006) {                       // filming it instead
      fill(skin); rect(-s * 0.3, -s * 0.72, s * 0.12, s * 0.6, s * 0.06); rect(s * 0.18, -s * 0.72, s * 0.12, s * 0.6, s * 0.06);
      fill("#0d0f14"); rect(-s * 0.3, -s * 0.92, s * 0.6, s * 0.34, s * 0.05);
      fill("#bfe3ff"); rect(-s * 0.25, -s * 0.87, s * 0.5, s * 0.24, s * 0.02);
    } else if (luck > 0.012) {                // (the rest forgot their card)
      if (luck > 0.988) c = (c + 1) % n;      // wrong side up
      rotate(random(-0.07, 0.07));
      const top = -s * 0.42, h = s * 0.8, w = s * 0.98;
      fill(0, 60); rect(-w / 2 + s * 0.05, top + s * 0.07, w, h, s * 0.04);
      fill(cards[c]); rect(-w / 2, top, w, h, s * 0.04);
      fill(255, random(0, 34)); rect(-w / 2, top, w, h, s * 0.04);          // each card catches the light differently
      fill(10, 14, 40, 78 * (1 - stood)); rect(-w / 2, top, w, h, s * 0.04);      // and more of it when held high
      fill(0, 26); rect(-w / 2, top + h * 0.86, w, h * 0.14, s * 0.04);
      fill(skin); circle(-w / 2 + s * 0.03, top + h * 0.5, s * 0.17); circle(w / 2 - s * 0.03, top + h * 0.5, s * 0.17);
    }
    pop();
  }
}
