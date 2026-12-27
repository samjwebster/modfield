// Live figures for the home page.
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const M = modfield, names = Object.keys(MF.PALETTES);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const TW = 240, TH = 170;                        // units covered by each small tile
  const BOUNDS = { width: TW, height: TH };
  const inks = MF.ramp(["#12332f", "#3c8f7f", "#cfe3d6", "#fbfaf2"]);

  const tile = (canvas, value, lut = inks, w = TW, h = TH) => MF.paint(canvas, value, { w, h, cols: TW * 2, rows: TH * 2, lut });
  const addTile = (host, label) => {
    const d = document.createElement("div");
    d.className = "tile";
    d.innerHTML = `<canvas width="${TW * 2}" height="${TH * 2}"></canvas><p>${label}</p>`;
    host.append(d);
    return d.firstChild;
  };
  const canvases = id => [...$(id).querySelectorAll("canvas")];

  // redraw at most once per frame while a control moves
  const perFrame = fn => { let q = false; return () => { if (!q) { q = true; requestAnimationFrame(() => { q = false; fn(); }); } }; };
  // first draw when the figure comes near the screen
  const lazy = (id, fn) => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); fn(); } }, { rootMargin: "300px" });
    io.observe($(id));
  };

  // ---- hook ------------------------------------------------------------------------------
  {
    const W = 992, H = 440, canvas = $("hero").firstElementChild;
    const past = [];
    let now = null;

    // one rounded cell per sample, with a sliver of space between them
    function drawCells(value, lut) {
      const cols = 90, rows = 40, k = 2, cw = W / cols, ch = H / rows, pad = 0.05;
      canvas.width = W * k; canvas.height = H * k;
      const g = canvas.getContext("2d");
      g.scale(k, k);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const v = value((i + 0.5) * cw, (j + 0.5) * ch), c = Math.min(255, Math.floor(v * 256)) * 3;
        g.fillStyle = `rgb(${lut[c]}, ${lut[c + 1]}, ${lut[c + 2]})`;
        g.beginPath();
        g.roundRect((i + pad) * cw, (j + pad) * ch, cw * (1 - 2 * pad), ch * (1 - 2 * pad), ch * 0.25);
        g.fill();
      }
    }
    const make = seed => MF.withSeed(seed, () => M.generateRandomFieldGroup({ w: W, h: H }));

    function show(item) {
      now = item;
      const group = make(item.seed);
      drawCells(MF.sampler(group), MF.ramp(MF.PALETTES[item.palette]));
      $("hero-info").textContent = `${MF.plain(MF.aggName(group.aggregator))} of ${group.fields.map(f => f.type).join(", ")}`;
      $("hero-back").disabled = !past.length;
    }
    function next() {
      let seed;
      MF.lively(() => make(seed = MF.newSeed()), W, H, 0.16);     // skip nearly flat ones, so every click shows something
      if (now) past.push(now);
      show({ seed, palette: pick(names.filter(n => !now || n !== now.palette)) });
    }
    $("hero-next").onclick = next;
    canvas.onclick = next;
    $("hero-back").onclick = () => past.length && show(past.pop());
    next();
  }

  // ---- how it works ----------------------------------------------------------------------
  {
    const [a, b, c, d] = canvases("how");
    const circle = new M.CircleField([TW * 0.6, TH * 0.55], new M.ConstantModulator(40));
    const line = new M.LineField([0, 0], 0.6, new M.ConstantModulator(55));
    circle.bounds = BOUNDS;
    const group = new M.FieldGroup([circle, line]), value = MF.sampler(group);
    const moving = perFrame(() => {
      tile(a, (x, y) => circle.dist([x, y]) / 200);
      tile(b, (x, y) => circle.mod([x, y], false));
      tile(d, value);
    });
    lazy("how", () => { tile(c, (x, y) => line.mod([x, y], false)); moving(); });
    for (const cv of [a, b, c, d]) {
      cv.style.touchAction = "pan-y";
      cv.addEventListener("pointermove", e => {
        circle.pos = [e.offsetX / cv.clientWidth * TW, e.offsetY / cv.clientHeight * TH];
        moving();
      });
    }
  }

  // ---- fields ----------------------------------------------------------------------------
  const MODS = {
    ConstantModulator: v => new M.ConstantModulator(v),
    FlippingConstantModulator: v => new M.FlippingConstantModulator(v),
    FalloffModulator: v => new M.FalloffModulator(v, 0.03),
    BinaryModulator: v => new M.BinaryModulator(v),
    StepModulator: v => new M.StepModulator(v, 5),
    SquareWaveModulator: v => new M.SquareWaveModulator(v, 0.35),
    DecayModulator: v => new M.DecayModulator(v),
  };
  {
    const cx = TW / 2, cy = TH / 2;
    const cells = MF.withSeed(4, () => new M.CellularField([[50, 40], [170, 45], [110, 115], [205, 130], [35, 135]], null, 150));
    const FIELDS = {
      CircleField: new M.CircleField([cx, cy]),
      LineField: new M.LineField([cx, cy], 0.5),
      SegmentField: new M.SegmentField([75, 110], [165, 60]),
      RectField: new M.RectField([cx, cy], 70, 40),
      OvalField: new M.OvalField([cx, cy], 90, 45),
      SineField: new M.SineField([cx, cy], 0.045, 0.3, 28),
      VortexField: new M.VortexField([cx, cy], 0.6, null, 150),
      RadialField: new M.RadialField([cx, cy], 40, 30),
      CrossField: new M.CrossField([cx, cy], 0.4),
      CellularField: cells,
    };
    $("fields-mod").innerHTML = Object.keys(MODS).map(n => `<option>${n}</option>`).join("");
    const cv = Object.keys(FIELDS).map(n => addTile($("fields"), `<code>${n}</code>`));
    const draw = perFrame(() => {
      const mod = MODS[$("fields-mod").value](+$("fields-val").value);
      Object.values(FIELDS).forEach((f, i) => tile(cv[i], (x, y) => mod.mod(f.dist([x, y]))));
    });
    $("fields-mod").onchange = $("fields-val").oninput = draw;
    lazy("fields", draw);
  }

  // ---- modulators ------------------------------------------------------------------------
  {
    const cv = Object.keys(MODS).map(n => addTile($("mods"), `<code>${n}</code>`));
    const draw = perFrame(() => {
      const val = +$("mods-val").value, gap = +$("mods-gap").value;
      $("mods-out").textContent = `${val} px interval, ${gap} px gap`;
      Object.values(MODS).forEach((make, i) => {
        const m = make(val);
        m.gap = gap; m.inverted = $("mods-inv").checked;
        const c = cv[i], W = c.width, H = c.height, g = c.getContext("2d");
        const top = 24, plot = H * 0.62, strip = H * 0.76;
        g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
        g.strokeStyle = "#dfe5e1"; g.lineWidth = 2;
        for (const y of [top, plot]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
        g.strokeStyle = "#0b7564"; g.lineWidth = 3; g.lineJoin = "round";
        g.beginPath();
        for (let x = 0; x < W; x++) {
          const v = m.mod(x * 0.75), k = Math.max(0, Math.min(255, Math.floor(v * 256))) * 3;
          g.lineTo(x, plot + (top - plot) * v);
          g.fillStyle = `rgb(${inks[k]},${inks[k + 1]},${inks[k + 2]})`;
          g.fillRect(x, strip, 1, H - strip);
        }
        g.stroke();
      });
    });
    $("mods-val").oninput = $("mods-gap").oninput = $("mods-inv").onchange = draw;
    lazy("mods", draw);
  }

  // ---- aggregators -----------------------------------------------------------------------
  {
    const cv = MF.AGGREGATORS.map(n => addTile($("aggs"), `<code>${n}</code>`));
    const draw = () => {
      const fields = M.generateRandomFields(4, { bounds: BOUNDS, weightRange: [0.4, 1], outsideChance: 0.1 }, { modRange: [0.25, 0.9], gapRange: [0, 0] });
      const lut = MF.ramp(MF.PALETTES[pick(names)]);
      MF.AGGREGATORS.forEach((n, i) => tile(cv[i], MF.sampler(new M.FieldGroup(fields, M[n])), lut));
      $("aggs-info").textContent = "fields: " + fields.map(f => f.type).join(", ");
    };
    $("aggs-new").onclick = draw;
    lazy("aggs", draw);
  }

  // ---- flip groups -----------------------------------------------------------------------
  {
    const [a, b, f, r] = canvases("flip");
    let flip, lut;
    const result = perFrame(() => {
      flip.threshold = +$("flip-th").value;
      $("flip-out").textContent = flip.threshold.toFixed(2);
      tile(r, MF.sampler(flip), lut);
    });
    const draw = () => {
      const fine = { modAffect: 0.7, gapRange: [0, 0] };
      flip = M.generateRandomFlipFieldGroup({
        w: TW, h: TH, groupAModulatorOptions: { ...fine }, groupBModulatorOptions: { ...fine },
        groupAAggregatorOptions: { aggregatorTypes: ["aggregateWeightedAvg", "aggregateSpread"] },
        groupBAggregatorOptions: { aggregatorTypes: ["aggregateWeightedAvg", "aggregateSpread"] },
        flipFieldOptions: { outsideChance: 0, fieldTypes: ["circle", "sine", "vortex", "mirror", "cellular", "segment"] },
        flipFieldModulatorOptions: { modulatorTypes: ["constant", "flippingConstant"], modRange: [0.25, 0.7], gapRange: [0, 0] },
      });
      lut = MF.ramp(MF.PALETTES[pick(names)]);
      tile(a, MF.sampler(flip.groupA), lut);
      tile(b, MF.sampler(flip.groupB), lut);
      tile(f, (x, y) => flip.flipField.mod([x, y]));
      result();
    };
    $("flip-th").oninput = () => flip && result();
    $("flip-new").onclick = draw;
    lazy("flip", draw);
  }

  // ---- normalizing -----------------------------------------------------------------------
  {
    const [raw, norm] = canvases("norm");
    const grey = MF.ramp(MF.PALETTES.graphite);
    const draw = () => {
      const g = M.generateRandomFieldGroup({
        w: TW, h: TH, fieldCountRange: [7, 11], fieldOptions: { weightRange: [0.4, 1] },
        modulatorOptions: { gapRange: [0, 0], modRange: [0.2, 1] }, aggregatorOptions: { aggregatorTypes: ["aggregateWeightedAvg"] },
      });
      tile(raw, (x, y) => g.mod([x, y]), grey);
      tile(norm, MF.sampler(g), grey);
      $("norm-out").textContent = `range used: ${g.fifthPct.toFixed(2)} to ${g.ninetyFifthPct.toFixed(2)}`;
    };
    $("norm-new").onclick = draw;
    lazy("norm", draw);
  }

  document.querySelectorAll("pre > code").forEach(MF.highlight);
})();
