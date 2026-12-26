const assert = require("node:assert/strict");
const {
  browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency,
} = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");
const frameMs = 16;
const frameCount = 30;

// Sample open water away from the boat, falling leaves and the moon's reflection.
const scenarios = [
  { width: 1440, input: "mouse", x: 0.42, y: 0.79, theme: "dark" },
  // The moving fishing line now crosses the old sample at 18% on a phone.
  { width: 390, input: "touch", x: 0.43, y: 0.86, theme: "light" },
];

async function countPaintedFrames(page, scenario, count) {
  const sample = await page.locator(".lake-scene").evaluateHandle((canvas, { x, y }) => {
    const context = canvas.getContext("2d");
    const left = Math.round(canvas.width * x) - 60;
    const top = Math.round(canvas.height * y) - 16;
    const read = () => context.getImageData(left, top, 120, 32).data;
    let previous = read();
    return () => {
      const pixels = read();
      let changed = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (Math.abs(previous[i + 1] - pixels[i + 1]) >= 3) changed++;
      }
      previous = pixels;
      return changed >= 4;
    };
  }, scenario);
  let painted = 0;
  for (let index = 0; index < count; index++) {
    await page.clock.runFor(frameMs);
    if (await sample.evaluate(hasChanged => hasChanged())) painted++;
  }
  await sample.dispose();
  return painted;
}

async function measureRipples(browser, origin, scenario) {
  const { width, input, x, y, theme } = scenario;
  const page = await browser.newPage({
    viewport: { width, height: 900 }, hasTouch: input === "touch",
    colorScheme: theme, reducedMotion: "no-preference",
  });
  try {
    await page.route("**/*", route =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const start = new Date("2026-07-02T10:00:00Z");
    await page.clock.install({ time: start });
    await page.clock.pauseAt(new Date(start.getTime() + 1000));
    await page.goto(origin + "/?season=summer");
    await page.clock.runFor(1024);
    const lake = page.locator('.lake-scene[data-running="true"]');
    const box = await lake.boundingBox();
    const point = [box.x + box.width * x, box.y + box.height * y];
    const tap = () => input === "touch" ? page.touchscreen.tap(...point) : page.mouse.click(...point);

    const idle = await countPaintedFrames(page, scenario, frameCount);
    await tap();
    const single = await countPaintedFrames(page, scenario, frameCount);
    await tap();
    const repeated = await countPaintedFrames(page, scenario, frameCount);
    await page.clock.runFor(3200);
    const settled = await countPaintedFrames(page, scenario, frameCount);
    return { input, idle, single, repeated, settled };
  } finally {
    await page.close();
  }
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const origin = "http://127.0.0.1:" + server.address().port;
    const measurements = [];
    for (const scenario of scenarios) {
      measurements.push(await measureRipples(browser, origin, scenario));
    }
    console.table(measurements);
    for (const { input, idle, single, repeated, settled } of measurements) {
      assert.equal(idle, 0, input + ": no other animation moves the sampled water");
      assert.ok(single >= frameCount * 0.9, input + ": a ripple should advance on most display frames");
      assert.ok(repeated >= frameCount * 0.9, input + ": a second tap keeps the waves moving smoothly");
      assert.equal(settled, 0, input + ": the lake returns to rest");
    }
  } finally {
    if (browser) await browser.close();
    await closeServer(server);
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
