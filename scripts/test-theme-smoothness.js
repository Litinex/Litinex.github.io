const assert = require("node:assert/strict");
const { browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency } = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");
const { PNG } = requireWorkspaceDependency("pngjs");
const sampleMs = 48;
const verse = { author: "王维", content: "明月松间照，清泉石上流。", origin: "山居秋暝" };

// A small set of glyphs can flash even when the average sky color is smooth.
// Follow the pixels that change most between the two settled themes.
function measureSteps(frames) {
  const first = frames[0];
  const last = frames.at(-1);
  const steps = new Float64Array(frames.length - 1);
  let count = 0;
  for (let pixel = 0; pixel < first.length; pixel += 4) {
    // White strokes become dark blue as the surrounding sky gets brighter.
    if (first[pixel + 1] - last[pixel + 1] < 140) continue;
    count++;
    for (let i = 1; i < frames.length; i++) {
      steps[i - 1] += Math.abs(frames[i][pixel + 1] - frames[i - 1][pixel + 1]);
    }
  }
  assert.ok(count > 100, "Expected visible poem strokes in both light and dark themes");
  return Math.max(...steps) / count;
}

async function checkSwitch(page, clip, direction, failures) {
  const capture = async () => PNG.sync.read(await page.screenshot({ clip })).data;
  const frames = [await capture()];
  await page.getByRole("switch", { name: "浅色外观" }).evaluate((button) => button.click());
  for (let i = 0; i < 26; i++) {
    await page.clock.runFor(sampleMs);
    frames.push(await capture());
  }
  if (direction === "dark") frames.reverse();
  const largestStep = measureSteps(frames);
  const label = page.viewportSize().width + "px to " + direction;
  console.log(label, "largest stroke change per", sampleMs, "ms:", largestStep.toFixed(1));
  if (largestStep > 95) failures.push(label + " flashes the poem in a single step");
}

async function checkViewport(browser, origin, viewport, failures) {
  const page = await browser.newPage({ viewport, reducedMotion: "no-preference" });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === "v1.jinrishici.com") return route.fulfill({ json: verse });
    return route.abort();
  });
  const start = new Date("2026-12-31T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.goto(origin);
  await page.clock.runFor(600);
  await page.getByRole("button", { name: "暂停动效" }).evaluate((button) => button.click());
  await page.evaluate(() => document.fonts.ready);
  const clip = await page.getByRole("heading", { level: 1, name: /明月松间照/ }).boundingBox();
  await checkSwitch(page, clip, "light", failures);
  await checkSwitch(page, clip, "dark", failures);
  await page.close();
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  let browser;
  const failures = [];
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const origin = "http://127.0.0.1:" + server.address().port;
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await checkViewport(browser, origin, viewport, failures);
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
