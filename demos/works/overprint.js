// OVERPRINT: three halftone screens in multiplied inks, each sized by its own modfield.

const OVERPRINT_INKS = [
  ["#f7f1e3", "#f2b632", "#e4513d", "#23407e"],
  ["#f5f2e8", "#f49fb0", "#3aa99a", "#2a2f6b"],
  ["#f6efe2", "#ffd05a", "#2f9fc4", "#b3264a"],
  ["#f3f1e6", "#a9cf6a", "#f0714a", "#1f4a56"],
  ["#f8f0e6", "#f7a072", "#8a7fd0", "#1d3557"],
];

function* piece() {
  const [paper, ...inks] = random(OVERPRINT_INKS), S = Math.min(width, height);
  background(paper);
  noStroke();
  yield;

  const pitch = S * random(0.0095, 0.015), angles = shuffle([15, 45, 75]).map(a => a + random(-3, 3));
  const options = affect => ({
    fieldOptions: { weightRange: [0.35, 1], outsideChance: 0.1 },
    modulatorOptions: { modulatorTypes: ["constant", "flippingConstant", "decay", "step"], modRange: [0.25, 1], gapRange: [0, S * 0.1], modAffect: affect },
    aggregatorOptions: { aggregatorTypes: ["aggregateWeightedAvg", "aggregateSpread", "aggregateWeightedMedian"] },
  });

  for (let k = 0; k < inks.length; k++) {
    // the light inks get broad shapes, the dark key ink gets finer ones and sometimes a flip group
    const o = options(k === 2 ? 0.7 : 1);
    const group = k === 2 && random() < 0.5
      ? modfield.generateRandomFlipFieldGroup({
        w: width, h: height, groupAFieldCountRange: [2, 5], groupBFieldCountRange: [2, 5],
        groupAFieldOptions: { ...o.fieldOptions }, groupBFieldOptions: { ...o.fieldOptions },
        groupAModulatorOptions: { ...o.modulatorOptions }, groupBModulatorOptions: { ...o.modulatorOptions },
        groupAAggregatorOptions: o.aggregatorOptions, groupBAggregatorOptions: o.aggregatorOptions,
        flipFieldModulatorOptions: { modRange: [0.3, 1], gapRange: [0, 0] },
      })
      : modfield.generateRandomFieldGroup({ w: width, h: height, fieldCountRange: [2, 5], ...o });
    const value = MF.sampler(group), cutoff = k === 2 ? 0.35 : 0.12;

    const a = radians(angles[k]), ca = cos(a), sa = sin(a), reach = Math.hypot(width, height) / 2 + pitch;
    const slip = [random(-1, 1) * pitch * 0.4, random(-1, 1) * pitch * 0.4];
    blendMode(MULTIPLY);
    fill(inks[k]);
    let row = 0;
    for (let v = -reach; v < reach; v += pitch) {
      for (let u = -reach; u < reach; u += pitch) {
        const x = width / 2 + u * ca - v * sa, y = height / 2 + u * sa + v * ca;
        if (x < -pitch || y < -pitch || x > width + pitch || y > height + pitch) continue;
        const t = (value(x, y) - cutoff) / (1 - cutoff);
        if (t > 0.01) circle(x + slip[0], y + slip[1], pitch * 1.45 * Math.sqrt(t));
      }
      if (++row % 2 === 0) yield;
    }
  }
  blendMode(BLEND);
}
