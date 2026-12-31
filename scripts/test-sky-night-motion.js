const assert = require("node:assert/strict");
const { browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency } = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");

// CSS pixel rectangles on an uncropped sky. Check the roof and the windows
// during the automatic meteor, with no visitor input.
const views = [
  {
    viewport: { width: 1280, height: 720 },
    sky: [730, 94, 98, 96], roof: [860, 210, 130, 43], windows: [840, 264, 99, 16],
  },
  {
    viewport: { width: 450, height: 800 },
    sky: [290, 145, 61, 60], roof: [302, 464, 75, 17], windows: [294, 493, 48, 10],
  },
];

function sampleLights(canvas, view) {
  const context = canvas.getContext("2d");
  function sample(bounds) {
    const pixels = context.getImageData(...bounds).data;
    let peakBlue = 0;
    let warmth = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      // The light layer is transparent. Only count the visible contribution.
      const alpha = pixels[i + 3] / 255;
      peakBlue = Math.max(peakBlue, pixels[i + 2] * alpha);
      warmth += Math.max(0, pixels[i] - pixels[i + 2]) * alpha;
    }
    return { peakBlue, warmth: warmth / (pixels.length / 4) };
  }
  return { sky: sample(view.sky).peakBlue, roof: sample(view.roof).peakBlue, window: sample(view.windows).warmth };
}

async function checkMotion(browser, origin, view, failures) {
  const page = await browser.newPage({ viewport: view.viewport, deviceScaleFactor: 1, reducedMotion: "no-preference" });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
  );
  const start = new Date("2026-12-31T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.goto(origin);
  const lights = page.locator("body[data-palace] > .sky-light");
  await lights.waitFor({ state: "attached" });
  await page.clock.runFor(48);
  // The default theme starts at nightfall. Advance in frame-sized steps to
  // avoid substituting a single long-hidden tab interval for the animation.
  for (let i = 0; i < 74; i++) await page.clock.fastForward(100);
  const frames = [];
  for (let i = 0; i < 36; i++) {
    await page.clock.fastForward(100);
    frames.push(await lights.evaluate(sampleLights, view));
  }
  await page.close();

  const label = view.viewport.width + "px";
  const sky = Math.max(...frames.map((frame) => frame.sky));
  const roof = Math.max(...frames.map((frame) => frame.roof));
  const windows = frames.map((frame) => frame.window);
  const flicker = Math.max(...windows) - Math.min(...windows);
  console.log(label, "peak blue in sky / on roof", sky, roof, "window warmth range", flicker.toFixed(1));
  if (sky < 120) failures.push(label + " the stars should still twinkle above the palace");
  if (roof > 100) failures.push(label + " a bright flash crossed the dark roof");
  if (flicker < 2) failures.push(label + " the window light should change subtly over time");
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  let browser;
  const failures = [];
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const origin = "http://127.0.0.1:" + server.address().port;
    for (const view of views) await checkMotion(browser, origin, view, failures);
    assert.deepEqual(failures, []);
  } finally {
    await browser?.close();
    await closeServer(server);
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
