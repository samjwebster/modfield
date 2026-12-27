// Explorer: a control for every option of generateRandomFieldGroup and generateRandomFlipFieldGroup.
// Plain DOM and canvas. `state` holds only what differs from the library's defaults, and is mirrored
// to the URL hash. Keys: space or r = new seed, s = save PNG.
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const M = modfield, TAU = M.TAU, clone = o => JSON.parse(JSON.stringify(o));

  // ---- what can be set -------------------------------------------------------------------
  // { d: default, min, max, step, hint, range?: [lo, hi] control, int?: whole counts (library max is exclusive) }

  const FIELD_TYPES = Object.keys(M.DEFAULT_FIELD_WEIGHTS), MOD_TYPES = Object.keys(M.DEFAULT_MODULATOR_WEIGHTS);
  const R = (d, min, max, step, hint, more) => ({ d, min, max, step, hint, range: true, ...more });
  const N = (d, min, max, step, hint) => ({ d, min, max, step, hint });

  const FIELD_KNOBS = {
    weightRange: R([0, 1], 0, 1, 0.01, "each field's weight in the group"),
    outsideChance: N(0.25, 0, 1, 0.01, "chance of placing a field off the canvas"),
  };
  const SHAPE_KNOBS = {
    lineSlopeRange: R([-TAU, TAU], -10, 10, 0.1, "line: slope, rise over run", { for: ["line"] }),
    widthRange: R([0.1, 0.25], 0.01, 1, 0.01, "rect, oval: width × scale", { for: ["rect", "oval"] }),
    heightRange: R([0.1, 0.25], 0.01, 1, 0.01, "rect, oval: height × scale", { for: ["rect", "oval"] }),
    sineFrequencyRange: R([0.0075, 0.0125], 0.001, 0.06, 0.0005, "sine: radians per pixel", { for: ["sine"] }),
    sineAmplitudeRange: R([0.25, 0.5], 0, 1, 0.01, "sine: amplitude × scale", { for: ["sine"] }),
    vortexTurnRateRange: R([0.05, 3], 0, 6, 0.05, "vortex: turn rate", { for: ["vortex"] }),
    radialSpacingRange: R([0.0125, 0.075], 0.0025, 0.3, 0.0025, "radial: ring spacing × scale", { for: ["radial"] }),
    radialWobbleRange: R([0, 0.1], 0, 1, 0.01, "radial: ray size × scale", { for: ["radial"] }),
    cellularSeedCountRange: R([3, 10], 1, 40, 1, "cellular: number of circles", { for: ["cellular"], int: true }),
  };
  const MOD_KNOBS = {
    modAffect: N(1, 0.05, 3, 0.05, "multiplies every interval; lower = finer detail"),
    modRange: R([0.01, 1], 0.01, 2, 0.01, "interval × scale"),
    gapRange: R(null, 0, 1000, 1, "gap between intervals, in pixels (default: 0 to half the scale)"),
    invertChance: N(0.5, 0, 1, 0.01, "chance of inverting a modulator"),
    falloffRateRange: R([0.01, 0.05], 0.005, 0.5, 0.005, "falloff: how fast the bands widen", { for: ["falloff"] }),
    stepNumStepsRange: R([5, 20], 2, 40, 1, "step: number of steps", { for: ["step"], int: true }),
    squarePeakSize: R([0.35, 0.7], 0.05, 0.95, 0.01, "square wave: share of the period that is on", { for: ["squareWave"] }),
  };
  const COUNT = R([4, 8], 1, 24, 1, "number of fields", { int: true });
  const THRESHOLD = R([0.25, 0.75], 0, 1, 0.01, "group B shows where the flip field is above this");

  const blank = () => ({ field: {}, mod: {}, agg: {} });          // plus `count` for A and B
  const DEFAULTS = () => ({
    kind: "group", seed: 1, tab: "A", A: blank(), B: blank(), F: blank(),
    normalize: "pcts", warm: 1000, palette: "harbor", levels: 0, cell: 1,
  });

  // ---- state <-> URL ---------------------------------------------------------------------

  const isObj = v => v && typeof v === "object" && !Array.isArray(v);
  const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

  // keep only known options with sane values: the hash can come from anywhere
  function cleanPart(src) {
    const out = blank();
    if (!isObj(src)) return out;
    const knobs = (from, defs, to) => {
      for (const [k, d] of Object.entries(defs)) {
        const v = isObj(from) ? from[k] : undefined;
        if (d.range ? Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) : Number.isFinite(v)) {
          to[k] = d.range ? v.map(n => num(n, d.min, d.max + (d.int ? 1 : 0))) : num(v, d.min, d.max);
        }
      }
    };
    const types = (from, key, wkey, all, to) => {
      const t = isObj(from) && Array.isArray(from[key]) ? all.filter(n => from[key].includes(n)) : [];
      if (t.length) to[key] = t;
      const w = isObj(from) && isObj(from[wkey]) ? from[wkey] : null;
      if (w) to[wkey] = Object.fromEntries(all.filter(n => Number.isFinite(w[n])).map(n => [n, num(w[n], 0, 5)]));
    };
    knobs(src.field, { ...FIELD_KNOBS, ...SHAPE_KNOBS }, out.field);
    knobs(src.mod, MOD_KNOBS, out.mod);
    types(src.field, "fieldTypes", "fieldWeights", FIELD_TYPES, out.field);
    types(src.mod, "modulatorTypes", "modulatorWeights", MOD_TYPES, out.mod);
    types(src.agg, "aggregatorTypes", "aggregatorWeights", MF.AGGREGATORS, out.agg);
    if (isObj(src.field) && Array.isArray(src.field.outsideRange)) {
      const o = src.field.outsideRange;
      if (o.length === 2 && o.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) out.field.outsideRange = o.map(p => p.map(n => num(n, -4, 4)));
    }
    knobs({ count: src.count }, { count: COUNT }, out);
    return out;
  }
  function load() {
    const s = DEFAULTS();
    s.seed = MF.newSeed();
    let h;
    try { h = JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { return s; }
    if (!isObj(h)) return s;
    if (h.kind === "flip") s.kind = "flip";
    s.seed = Math.floor(num(h.seed, 1, 999999, s.seed));
    for (const k of ["A", "B", "F"]) s[k] = cleanPart(h[k]);
    if (Array.isArray(h.threshold) && h.threshold.length === 2) s.threshold = h.threshold.map(n => num(n, 0, 1, 0.5));
    if (["pcts", "minmax", "raw"].includes(h.normalize)) s.normalize = h.normalize;
    s.warm = Math.floor(num(h.warm, 10, 10000, 1000));
    if (Object.hasOwn(MF.PALETTES, h.palette)) s.palette = h.palette;
    s.levels = Math.floor(num(h.levels, 0, 12, 0));
    s.cell = Math.floor(num(h.cell, 1, 40, 1));
    return s;
  }
  let state = load(), saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { const { tab, ...s } = state; history.replaceState(null, "", "#" + encodeURIComponent(JSON.stringify(s))); }, 250);
  }

  // ---- generate + paint ------------------------------------------------------------------

  const view = $("view");
  let group = null, job = null, size = { w: 0, h: 0 }, genTimer = null;

  // The options object for the library call. `tidy` leaves out empty ones for the code listing;
  // otherwise it is a fresh copy, because the library writes `bounds` into what it is given.
  function callOptions(tidy) {
    const o = { w: size.w, h: size.h }, put = (k, v) => { if (v !== undefined && (!tidy || Object.keys(v).length)) o[k] = clone(v); };
    if (state.kind === "group") {
      put("fieldCountRange", state.A.count);
      put("fieldOptions", state.A.field); put("modulatorOptions", state.A.mod); put("aggregatorOptions", state.A.agg);
    } else {
      for (const k of ["A", "B"]) {
        put(`group${k}FieldCountRange`, state[k].count);
        put(`group${k}FieldOptions`, state[k].field); put(`group${k}ModulatorOptions`, state[k].mod); put(`group${k}AggregatorOptions`, state[k].agg);
      }
      put("flipFieldOptions", state.F.field); put("flipFieldModulatorOptions", state.F.mod);
      put("flipFieldThresholdRange", state.threshold);
    }
    return o;
  }

  const parts = () => (MF.isFlip(group) ? [["A", group.groupA], ["B", group.groupB]] : [["A", group]]);

  function generate() {
    const r = $("well").getBoundingClientRect();
    size = { w: Math.max(200, Math.round(r.width)), h: Math.max(200, Math.round(r.height)) };
    M.setWarmingSteps(state.warm);
    group = MF.withSeed(state.seed, () => (state.kind === "flip" ? M.generateRandomFlipFieldGroup : M.generateRandomFieldGroup)(callOptions(false)));
    for (const [, g] of parts()) g.allFields = g.fields;
    showFields();
    showCode();
    repaint();
  }

  function repaint() {
    if (job) job.cancel();
    for (const [, g] of parts()) {
      if (state.normalize !== "raw") g.normalize_mode = state.normalize;
      g.minSeen = Infinity; g.maxSeen = -Infinity;
    }
    const cols = Math.max(1, Math.round(size.w / state.cell)), rows = Math.max(1, Math.round(size.h / state.cell));
    const mine = job = MF.paintGroup(view, group, {
      ...size, cols, rows, lut: MF.ramp(MF.PALETTES[state.palette], state.levels),
      normalize: state.normalize === "raw" ? (g, v) => v : undefined,
    });
    status("painting…");
    mine.done.then(ms => { if (ms !== null && mine === job) status(`${cols}×${rows} samples in ${ms.toFixed(0)} ms`); });
  }

  let statusLine = "";
  function status(s) { statusLine = s; $("status").textContent = `seed ${state.seed} · ${s}\nmove over the image to read values`; }
  $("status").style.whiteSpace = "pre-line";
  view.addEventListener("pointermove", e => {
    if (!group) return;
    const p = [e.offsetX / view.clientWidth * size.w, e.offsetY / view.clientHeight * size.h];
    const flip = MF.isFlip(group), useB = flip && group.flipField.mod(p) > group.threshold, g = flip ? (useB ? group.groupB : group.groupA) : group;
    // reading a value must not widen minSeen/maxSeen
    const lo = g.minSeen, hi = g.maxSeen, v = g.mod(p);
    g.minSeen = lo; g.maxSeen = hi;
    $("status").textContent = `seed ${state.seed} · ${statusLine}\n[${p.map(Math.round).join(", ")}] mod ${v.toFixed(3)} · normalized ${g.normalize(v).toFixed(3)}${flip ? ` · group ${useB ? "B" : "A"}` : ""}`;
  });

  const later = () => { save(); clearTimeout(genTimer); genTimer = setTimeout(generate, 90); };

  // ---- panel -----------------------------------------------------------------------------

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "text") e.textContent = v;
      else if (v !== undefined && v !== false) e.setAttribute(k, v === true ? "" : v);
    }
    e.append(...kids.filter(Boolean));
    return e;
  }
  const section = (title, ...kids) => el("section", {}, el("h3", { text: title }), ...kids);
  const fmt = (v, step) => v.toFixed(step >= 1 ? 0 : step >= 0.05 ? 2 : Math.min(4, Math.ceil(-Math.log10(step) - 1e-9)));
  const label = k => k.replace(/Range$/, "").replace(/([A-Z])/g, " $1").toLowerCase();

  function choose(name, hint, options, value, onpick) {
    const s = el("select", { onchange: e => onpick(e.target.value), "aria-label": name });
    for (const [v, t] of options) s.append(el("option", { value: v, text: t, selected: String(v) === String(value) }));
    return el("div", { class: "knob" }, el("span", { text: name, title: hint }), s);
  }

  // one option: a slider, or two for a [min, max] range. `bag` only holds values the user changed.
  function knob(bag, key, def, after = later, name = label(key)) {
    const d = def.d || [0, Math.round(Math.min(size.w, size.h) / 2)];         // gapRange depends on the canvas
    const top = key === "gapRange" ? Math.max(size.w, size.h) : def.max;
    const out = el("output"), read = () => bag[key] ?? d;
    if (!def.range) {
      const i = el("input", { class: "wide", type: "range", min: def.min, max: def.max, step: def.step, value: read(), "aria-label": name });
      const show = () => { out.textContent = fmt(+i.value, def.step); };
      i.oninput = () => { bag[key] = +i.value; show(); after(); };
      show();
      return el("div", { class: "knob" }, el("span", { text: name, title: def.hint }), i, out);
    }
    // whole-number ranges are shown inclusive; the library's max is exclusive
    const off = def.int ? 1 : 0, now = read();
    const mk = (v, w) => el("input", { type: "range", min: def.min, max: top, step: def.step, value: v, "aria-label": `${name} ${w}` });
    const a = mk(now[0], "min"), b = mk(now[1] - off, "max");
    const show = () => { out.textContent = `${fmt(+a.value, def.step)}–${fmt(+b.value, def.step)}`; };
    const set = moved => {
      if (+a.value > +b.value) (moved === a ? b : a).value = moved.value;
      bag[key] = [+a.value, +b.value + off];
      show(); after();
    };
    a.oninput = () => set(a); b.oninput = () => set(b);
    show();
    return el("div", { class: "knob" }, el("span", { text: name, title: def.hint }), a, b, out);
  }

  // on/off chips for a list of types, and their odds
  function types(bag, key, wkey, all, weights, title) {
    const on = () => bag[key] || all;
    const chips = el("div", { class: "chips" });
    const set = (list, clicked) => {
      if (!list.length || list.length === all.length) delete bag[key]; else bag[key] = all.filter(n => list.includes(n));
      later(); build();
      document.querySelector(`[data-chip="${clicked}"]`)?.focus();     // build() replaced the button
    };
    for (const n of all) {
      const lit = on().includes(n);
      chips.append(el("button", {
        text: MF.plain(n), "aria-pressed": String(lit), title: "click to toggle, shift-click for only this one", "data-chip": n,
        onclick: e => set(e.shiftKey ? [n] : lit ? on().filter(x => x !== n) : [...on(), n], n),
      }));
    }
    const odds = el("details", { ontoggle: e => { open[title] = e.target.open; } }, el("summary", { text: "odds" }));
    if (open[title]) odds.open = true;
    for (const n of on()) {
      const local = { [n]: (bag[wkey] || weights)[n] ?? weights[n] };
      odds.append(knob(local, n, N(weights[n], 0, 3, 0.01, "how likely this type is, relative to the others"),
        () => { bag[wkey] = { ...weights, ...bag[wkey], [n]: local[n] }; later(); }, MF.plain(n)));
    }
    return el("div", {}, chips, odds);
  }
  const open = {};                                   // which <details> are open, across rebuilds

  function partControls(P, isFlipField) {
    const fieldTypes = P.field.fieldTypes || FIELD_TYPES, modTypes = P.mod.modulatorTypes || MOD_TYPES;
    const relevant = (defs, on) => Object.entries(defs).filter(([, d]) => !d.for || d.for.some(t => on.includes(t)));
    const outside = P.field.outsideRange || [[-3, -0.5], [1.5, 3]];
    const axis = i => {
      const bag = { r: [...outside[i]] };
      return knob(bag, "r", R(outside[i], -4, 4, 0.1, "how far off the canvas, × the longer side"), () => {
        const next = clone(P.field.outsideRange || [[-3, -0.5], [1.5, 3]]);
        next[i] = bag.r; P.field.outsideRange = next; later();
      }, `outside ${"xy"[i]}`);
    };
    const shape = el("details", { ontoggle: e => { open.shape = e.target.open; } }, el("summary", { text: "shape and placement" }),
      ...relevant(SHAPE_KNOBS, fieldTypes).map(([k, d]) => knob(P.field, k, d)), axis(0), axis(1));
    if (open.shape) shape.open = true;
    return [
      section(isFlipField ? "Field" : "Fields",
        !isFlipField && knob(P, "count", COUNT),
        types(P.field, "fieldTypes", "fieldWeights", FIELD_TYPES, M.DEFAULT_FIELD_WEIGHTS, "field odds"),
        ...Object.entries(FIELD_KNOBS).filter(([k]) => !(isFlipField && k === "weightRange")).map(([k, d]) => knob(P.field, k, d)), shape),
      section(isFlipField ? "Modulator" : "Modulators",
        types(P.mod, "modulatorTypes", "modulatorWeights", MOD_TYPES, M.DEFAULT_MODULATOR_WEIGHTS, "modulator odds"),
        ...relevant(MOD_KNOBS, modTypes).map(([k, d]) => knob(P.mod, k, d))),
      !isFlipField && section("Aggregator",
        types(P.agg, "aggregatorTypes", "aggregatorWeights", MF.AGGREGATORS, M.DEFAULT_AGGREGATOR_WEIGHTS, "aggregator odds")),
    ].filter(Boolean);
  }

  function build() {
    const panel = $("panel"), flip = state.kind === "flip";
    if (!flip) state.tab = "A";
    const change = (k, v, fn = repaint) => { state[k] = v; save(); fn(); };
    panel.replaceChildren(
      section("Modfield",
        el("div", { class: "row", style: "margin:0" },
          el("button", { text: "new seed", onclick: newSeed }),
          el("button", { text: "save PNG", onclick: savePNG }),
          el("button", { text: "surprise me", onclick: surprise, title: "random types and ranges" }),
          el("button", { text: "reset", onclick: () => { const { seed } = state; state = DEFAULTS(); state.seed = seed; save(); build(); generate(); } })),
        choose("kind", "one group, or two switched by a flip field", [["group", "field group"], ["flip", "flip group"]], state.kind, v => { state.kind = v; save(); build(); generate(); }),
        flip && knob(state, "threshold", THRESHOLD, later, "threshold")),
      section("View",
        choose("palette", "colours for 0 to 1", Object.keys(MF.PALETTES).map(n => [n, n]), state.palette, v => change("palette", v)),
        choose("colour steps", "flat steps instead of a smooth ramp", [[0, "smooth"], ...[2, 3, 4, 5, 6, 8, 12].map(n => [n, n])], state.levels, v => change("levels", +v)),
        choose("cell size", "pixels per sample", [1, 2, 4, 8, 12, 20, 40].map(n => [n, n + " px"]), state.cell, v => change("cell", +v)),
        choose("normalize", "how values are stretched to 0..1", [["pcts", "pcts: 5th to 95th percentile"], ["minmax", "minmax: lowest to highest"], ["raw", "off: raw values, clamped"]], state.normalize, v => { change("normalize", v); showCode(); }),
        state.normalize === "pcts" && choose("warming steps", "samples used to estimate the percentiles", [10, 100, 1000, 10000].map(n => [n, n]), state.warm, v => change("warm", +v, generate))),
      ...(flip ? [el("div", { class: "tabs" }, ...[["A", "group A"], ["B", "group B"], ["F", "flip field"]].map(([k, t]) =>
        el("button", { text: t, "aria-pressed": String(state.tab === k), onclick: () => { state.tab = k; build(); } })))] : []),
      ...partControls(state[state.tab], state.tab === "F"),
      section("Generated fields", el("p", { class: "note", text: "Switch fields off or reweight them. Generating again starts over." }), el("div", { id: "fields" })),
      section("Code", el("pre", { id: "code" }, el("code")), el("button", { text: "copy", onclick: copyCode })),
    );
    if (group) { showFields(); showCode(); }
  }

  // ---- generated fields ------------------------------------------------------------------

  const grey = MF.ramp(MF.PALETTES.graphite);
  function thumb(field) {
    const c = el("canvas");
    MF.paint(c, (x, y) => field.mod([x, y]), { ...size, cols: 66, rows: 45, lut: grey });
    return c;
  }
  function showFields() {
    const host = $("fields");
    host.replaceChildren();
    const words = f => el("span", {}, f.type.replace("_", " "), el("small", { text: MF.plain(f.modulator.type) + (f.modulator.inverted ? ", inverted" : "") }));
    let soon = null;
    for (const [name, g] of parts()) {
      host.append(el("p", { class: "dim", text: (MF.isFlip(group) ? `group ${name}: ` : "") + MF.plain(MF.aggName(g.aggregator)) }));
      const refresh = () => { clearTimeout(soon); soon = setTimeout(() => { g.warm(); repaint(); }, 60); };
      for (const f of g.allFields) {
        const w = el("input", { type: "range", min: 0, max: 1, step: 0.01, value: f.weight, title: "weight", "aria-label": `${f.type} weight`, oninput: e => { f.weight = +e.target.value; refresh(); } });
        const on = el("input", {
          type: "checkbox", checked: g.fields.includes(f), "aria-label": `use ${f.type}`,
          onchange: e => {
            const next = g.allFields.filter(x => (x === f ? e.target.checked : g.fields.includes(x)));
            if (!next.length) { e.target.checked = true; return; }     // a group needs at least one field
            g.fields = next; refresh();
          },
        });
        host.append(el("div", { class: "frow" }, on, thumb(f), words(f), w));
      }
    }
    if (MF.isFlip(group)) {
      host.append(el("p", { class: "dim", text: `flip field: threshold ${group.threshold.toFixed(2)}` }),
        el("div", { class: "frow" }, el("span"), thumb(group.flipField), words(group.flipField)));
    }
  }

  // ---- code ------------------------------------------------------------------------------

  function literal(v, pad = "") {
    const tidyNum = n => String(+n.toFixed(4));
    if (typeof v === "number") return tidyNum(v);
    if (typeof v === "string") return JSON.stringify(v);
    if (Array.isArray(v)) return `[${v.map(x => literal(x)).join(", ")}]`;
    const one = `{ ${Object.entries(v).map(([k, x]) => `${k}: ${literal(x)}`).join(", ")} }`;
    if (one.length < 40) return one;
    return `{\n${Object.entries(v).map(([k, x]) => `${pad}  ${k}: ${literal(x, pad + "  ")},`).join("\n")}\n${pad}}`;
  }
  function codeText() {
    const flip = state.kind === "flip", { w, h, ...rest } = callOptions(true);
    const lines = Object.entries(rest).map(([k, v]) => `  ${k}: ${literal(v, "  ")},`);
    const call = `modfield.generateRandom${flip ? "FlipField" : "Field"}Group`;
    let s = state.warm !== 1000 && state.normalize === "pcts" ? `modfield.setWarmingSteps(${state.warm});\n` : "";
    s += lines.length ? `const group = ${call}({\n  w: width, h: height,\n${lines.join("\n")}\n});\n` : `const group = ${call}({ w: width, h: height });\n`;
    if (state.normalize === "minmax") s += flip ? `group.groupA.normalize_mode = "minmax";\ngroup.groupB.normalize_mode = "minmax";\n` : `group.normalize_mode = "minmax";\n`;
    if (state.normalize === "raw") return s + `\nconst v = group.mod([x, y]);`;
    return s + (flip
      ? `\nconst useB = group.flipField.mod([x, y]) > group.threshold;\nconst v = group.normalize(group.mod([x, y]), useB);`
      : `\nconst v = group.normalize(group.mod([x, y]));`);
  }
  function showCode() { const c = $("code").firstChild; c.textContent = codeText(); MF.highlight(c); }
  async function copyCode(e) {
    const b = e.target;
    try { await navigator.clipboard.writeText(codeText()); b.textContent = "copied"; } catch { b.textContent = "copy failed: select the code instead"; }
    setTimeout(() => { b.textContent = "copy"; }, 1500);
  }

  // ---- actions ---------------------------------------------------------------------------

  function newSeed() { state.seed = MF.newSeed(); save(); generate(); }

  function surprise() {
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const some = (all, n) => { const s = [...all].sort(() => Math.random() - 0.5).slice(0, n); return all.filter(x => s.includes(x)); };
    const part = () => {
      const P = blank(), lo = 0.02 + Math.random() * 0.4, n = 1 + Math.floor(Math.random() * 5);
      P.count = [n + 1, n + 3];
      P.field.fieldTypes = some(FIELD_TYPES, 1 + Math.floor(Math.random() * 4));
      P.mod.modulatorTypes = some(MOD_TYPES, 1 + Math.floor(Math.random() * 3));
      P.mod.modRange = [+lo.toFixed(2), +(lo + 0.1 + Math.random() * 0.6).toFixed(2)];
      P.mod.gapRange = Math.random() < 0.6 ? [0, 0] : [0, Math.round(Math.random() * 200)];
      P.agg.aggregatorTypes = [pick(MF.AGGREGATORS.filter(a => a !== "aggregateWeightedRandom"))];
      return P;
    };
    state.A = part(); state.B = part(); state.F = part();
    state.F.agg = {}; delete state.F.count;
    state.palette = pick(Object.keys(MF.PALETTES));
    state.seed = MF.newSeed();
    save(); build(); generate();
  }

  function savePNG() {
    const a = document.createElement("a");
    a.download = `modfield_${state.seed}.png`;
    a.href = view.toDataURL("image/png");
    a.click();
  }

  window.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|BUTTON|SUMMARY|A)$/.test(e.target.tagName)) return;
    if (e.key === "r" || e.key === " ") { e.preventDefault(); newSeed(); }
    if (e.key === "s") savePNG();
  });
  let resizeTimer = null;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const r = $("well").getBoundingClientRect();
      if (Math.abs(r.width - size.w) > 1 || Math.abs(r.height - size.h) > 1) generate();
    }, 200);
  }).observe($("well"));

  const r0 = $("well").getBoundingClientRect();
  size = { w: Math.round(r0.width), h: Math.round(r0.height) };
  build();
  generate();
  save();
})();
