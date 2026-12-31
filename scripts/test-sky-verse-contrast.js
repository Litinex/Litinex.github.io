const assert = require("node:assert/strict");
const {
  browserExecutablePath,
  closeServer,
  createStaticServer,
  listen,
  requireWorkspaceDependency,
} = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");
const { PNG } = requireWorkspaceDependency("pngjs");

const cases = [
  {
    viewport: { width: 390, height: 844 },
    theme: "dark",
    verse: { author: "苏轼", content: "人生如逆旅，我亦是行人。", origin: "临江仙·送钱穆父" },
    beforeTransition: 13800,
    sky: { x: 288, y: 380, width: 85, height: 65 },
  },
  {
    viewport: { width: 1440, height: 900 },
    theme: "light",
    verse: { author: "王勃", content: "落霞与孤鹜齐飞，秋水共长天一色。", origin: "滕王阁序" },
    beforeTransition: 7500,
    sky: { x: 810, y: 110, width: 120, height: 120 },
  },
];

// Select the glyphs of the actual, laid-out verse. The temporary high contrast
// style locates the strokes only. All measurements use the unmodified page.
async function locateStrokes(page, selector) {
  const clip = await page.locator(selector).boundingBox();
  const mask = PNG.sync.read(
    await page.screenshot({
      clip,
      style: `
      ${selector} { background: black !important; }
      ${selector}, ${selector} * {
        color: white !important;
        -webkit-text-fill-color: white !important;
        text-shadow: none !important;
      }
      ${selector}::before { visibility: hidden !important; }
    `,
    }),
  );
  const edges = [];
  for (let y = 0; y < mask.height; y++) {
    for (let x = 0; x < mask.width; x++) {
      const ink = 4 * (y * mask.width + x);
      if (mask.data[ink] < 205) continue;
      const outside = [];
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, -1],
        [0, 1],
      ]) {
        for (let distance = 1; distance <= 3; distance++) {
          const left = x + dx * distance;
          const top = y + dy * distance;
          if (left < 0 || left >= mask.width || top < 0 || top >= mask.height) break;
          const adjacent = (top * mask.width + left) * 4;
          if (mask.data[adjacent] > 15) continue;
          outside.push(adjacent);
          break;
        }
      }
      if (outside.length) edges.push({ ink, outside });
    }
  }
  assert.ok(edges.length > 70, "Expected visible text in " + selector);
  return { clip, edges };
}

const linear = Array.from({ length: 256 }, (_, index) => {
  const channel = index / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
});

async function strokeContrast(page, { clip, edges }) {
  const { data } = PNG.sync.read(await page.screenshot({ clip }));
  function luminance(index) {
    return 0.2126 * linear[data[index]] + 0.7152 * linear[data[index + 1]] + 0.0722 * linear[data[index + 2]];
  }
  // Count local shadow as part of the separation a reader can actually see.
  const ratios = edges.map(({ ink, outside }) => {
    const stroke = luminance(ink) + 0.05;
    return Math.max(
      ...outside.map((index) => {
        const background = luminance(index) + 0.05;
        return Math.max(stroke, background) / Math.min(stroke, background);
      }),
    );
  });
  ratios.sort((a, b) => a - b);
  return ratios[Math.floor(ratios.length / 2)];
}

async function skyBrightness(page, clip) {
  const { data, width, height } = PNG.sync.read(await page.screenshot({ clip }));
  let total = 0;
  for (let index = 0; index < data.length; index += 4) {
    total += data[index] * 0.21 + data[index + 1] * 0.72 + data[index + 2] * 0.07;
  }
  return total / (width * height);
}

function verifyExposure(levels, theme) {
  const direction = theme === "dark" ? 1 : -1;
  const change = levels.map((level) => (level - levels[0]) * direction);
  const range = change.at(-1);
  const middle = change.filter((value) => value > range * 0.2 && value < range * 0.8);
  console.log(theme, "sky", levels.map(Math.round).join(" "));
  const scene = theme === "dark" ? "sunrise" : "sunset";
  assert.ok(range > 45 && middle.length >= 3, "The sampled frames must cover a gradual " + scene);
}

async function checkTransition(browser, origin, scenario, failures) {
  const { viewport, theme, verse, beforeTransition } = scenario;
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: "no-preference" });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === "v1.jinrishici.com") return route.fulfill({ json: verse });
    return route.abort();
  });
  await page.addInitScript((value) => localStorage.setItem("blog-theme", value), theme);
  const start = new Date("2026-12-31T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.goto(origin);
  await page.locator("body[data-palace]").waitFor({ state: "attached", timeout: 8000 });
  await page.clock.runFor(400);
  assert.equal(await page.locator("h1").textContent(), verse.content);
  await page.evaluate(() => document.fonts.ready);
  const title = await locateStrokes(page, ".home-banner h1");
  const credit = await locateStrokes(page, ".hero-poem-source");
  for (let elapsed = 0; elapsed < beforeTransition; elapsed += 100) await page.clock.fastForward(100);

  // Sweep across dawn on the phone and dusk on desktop without any clicks.
  const samples = [];
  const levels = [];
  for (let frame = 0; frame < 19; frame++) {
    await page.clock.fastForward(100);
    levels.push(await skyBrightness(page, scenario.sky));
    samples.push([await strokeContrast(page, title), await strokeContrast(page, credit)]);
  }
  await page.close();
  verifyExposure(levels, theme);
  for (const [index, label] of ["poem", "credit"].entries()) {
    const values = samples.map((sample) => sample[index]);
    console.log(viewport.width, label, values.map((value) => value.toFixed(1)).join(" "));
    if (Math.min(...values) < 3)
      failures.push(viewport.width + "px " + label + " fades into the sky during autoplay");
  }
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  const failures = [];
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const origin = "http://127.0.0.1:" + server.address().port;
    for (const scenario of cases) await checkTransition(browser, origin, scenario, failures);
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
