// p5 host for one demo piece: view.html?work=quilt&seed=123
// Loads works/<work>.js, which defines a generator `piece()`, and runs it a little per frame.
// The canvas fills the window; a resize re-runs the same seed. The demos page drives it with
// postMessage({ cmd: "save" }) and gets { seed, running, error } back.
const WORKS = ["quilt", "tifo", "brocade", "raked", "overprint", "isometric_landscape", "sketchy_surface"];
const PARAMS = new URLSearchParams(location.search);
const workName = WORKS.includes(PARAMS.get("work")) ? PARAMS.get("work") : WORKS[0];
const seed = Number(PARAMS.get("seed")) || MF.newSeed();
let run = null, done = false, failed = false;

document.write(`<script src="works/${workName}.js"><\/script>`);   // before p5 starts on window load

function setup() {
  pixelDensity(Math.min(2, displayDensity()));
  createCanvas(windowWidth, windowHeight);
  Math.random = MF.mulberry32(seed);   // modfield uses Math.random
  randomSeed(seed);                    // p5's random() and noise() have their own seeds
  noiseSeed(seed);
  run = piece();
}

function draw() {
  if (!run || done) return;
  const t = performance.now();
  try {
    while (performance.now() - t < 30) if (run.next().done) { done = true; break; }
  } catch (e) {
    console.error(e);
    done = failed = true;
  }
  if (done) { noLoop(); report(); }
}

function report() {
  if (window.parent !== window) window.parent.postMessage({ demo: workName, seed, running: !done, error: failed }, "*");
}
setInterval(report, 400);

window.addEventListener("message", e => {
  if (e.source === window.parent && e.data && e.data.cmd === "save") saveCanvas(`modfield_${workName}_${seed}`, "png");
});

let resizeTimer = null;
function windowResized() {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => location.replace(`?work=${workName}&seed=${seed}`), 400);
}
