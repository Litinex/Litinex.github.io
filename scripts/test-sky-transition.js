const assert = require("node:assert/strict");
const { browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency } = require("./test-helpers");

const { PNG } = requireWorkspaceDependency("pngjs");
const { chromium } = requireWorkspaceDependency("playwright");
const interval = 96;
const samplesPerSwitch = 18;

async function skyPixels(page) {
  // The strip on the right contains the illustration, clear of the poem and controls.
  const { width } = page.viewportSize();
  const clip = { x: Math.floor(width * 0.83), y: 100, width: Math.floor(width * 0.15), height: 185 };
  return PNG.sync.read(await page.screenshot({ clip })).data;
}

function distance(first, second) {
  let change = 0;
  for (let i = 0; i < first.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      change += Math.abs(first[i + channel] - second[i + channel]);
    }
  }
  return change / (first.length / 4 * 3);
}

async function sampleFrames(page, count) {
  const frames = [];
  for (let i = 0; i < count; i++) {
    await page.clock.runFor(interval);
    frames.push(await skyPixels(page));
  }
  return frames;
}

async function switchTheme(page) {
  await page.getByRole("switch", { name: "浅色外观" }).evaluate((button) => button.click());
}

async function delayedSunrise(page) {
  // Hold the real image request until the browser has painted the waiting state.
  const isDawn = (request) => new URL(request.url()).pathname.startsWith("/assets/sky-dawn");
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route("**/assets/sky-dawn*.webp", async (route) => {
    await held;
    await route.continue();
  });
  const requested = page.waitForEvent("request", isDawn);
  const received = page.waitForEvent("requestfinished", isDawn);
  return { requested, release, received };
}

async function switchWhileLoading(page, loading) {
  let waiting;
  try {
    await loading.requested;
    await switchTheme(page);
    waiting = await sampleFrames(page, 3);
  } finally {
    loading.release();
  }
  await loading.received;
  return waiting;
}

function checkBlend(label, frames, range, failures) {
  const steps = frames.slice(1).map((frame, i) => distance(frames[i], frame) / range);
  const peak = Math.max(...steps);
  const middle = frames.filter((frame) => {
    const progress = distance(frame, frames[0]) / range;
    return progress > 0.1 && progress < 0.9;
  }).length;
  console.log(label, "largest step", peak.toFixed(2), "intermediate samples", middle);
  if (peak > 0.4 || middle < 3) failures.push(label + " must show a gradual transition in the actual painting");
}

async function checkSwitch(page, label, failures, loading) {
  const night = await skyPixels(page);
  const waiting = await switchWhileLoading(page, loading);
  const sunrise = await sampleFrames(page, samplesPerSwitch);
  const day = sunrise.at(-1);
  const range = distance(day, night);
  assert.ok(range > 45, label + " must reach a distinct daylight painting");
  if (waiting.some((frame) => distance(frame, night) > range * 0.1)) {
    failures.push(label + " must retain the night painting while daylight is loading");
  }
  checkBlend(label + " sunrise", [night, ...sunrise], range, failures);
  await page.locator("body[data-palace]").waitFor({ state: "attached" });

  await switchTheme(page);
  const sunset = await sampleFrames(page, samplesPerSwitch);
  checkBlend(label + " sunset", [day, ...sunset], range, failures);
  assert.ok(distance(sunset.at(-1), night) < range * 0.1, label + " must return to the night painting");

  await switchTheme(page);
  const forward = await sampleFrames(page, 4);
  await switchTheme(page);
  const reverse = await sampleFrames(page, samplesPerSwitch);
  const pivot = distance(forward.at(-1), night) / range;
  if (pivot < 0.1 || pivot > 0.9 || distance(forward.at(-1), reverse[0]) > range * 0.35) {
    failures.push(label + " must reverse from the intermediate picture without snapping to either endpoint");
  }
  assert.ok(distance(reverse.at(-1), night) < range * 0.1, label + " must honor the last click");
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  const origin = "http://127.0.0.1:" + server.address().port;
  const failures = [];
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport, reducedMotion: "no-preference" });
      page.setDefaultTimeout(5000);
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
      );
      const start = new Date("2026-12-29T00:00:00Z");
      await page.clock.install({ time: start });
      await page.clock.pauseAt(new Date(start.getTime() + 1000));
      // Autoplay warms both exposures as soon as the banner is visible.
      const loading = await delayedSunrise(page);
      await page.goto(origin, { waitUntil: "domcontentloaded" });
      await page.clock.runFor(500);
      await page.evaluate(() => Promise.all(document.body.getAnimations().map((animation) => animation.finished)));
      await checkSwitch(page, viewport.width + "px", failures, loading);
      await page.close();
    }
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
