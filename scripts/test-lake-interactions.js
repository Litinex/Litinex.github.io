const assert = require("node:assert/strict");
const {
  browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency,
} = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");
// Click positions are fractions of the visible banner, including its CSS crop.
const desktop = { width: 1440, theme: "light", boat: [0.568, 0.743], pavilion: [0.831, 0.62] };
const phone = { width: 390, theme: "dark", boat: [0.245, 0.852], pavilion: [0.713, 0.782] };

async function openScene(browser, origin, screen, reduced = false) {
  const page = await browser.newPage({
    viewport: { width: screen.width, height: 900 }, hasTouch: screen === phone,
    colorScheme: screen.theme, reducedMotion: reduced ? "reduce" : "no-preference",
  });
  await page.route("**/*", route =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const start = new Date("2026-07-02T10:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.goto(origin + "/?season=summer");
  await page.locator(`.lake-scene[data-running="${!reduced}"]`).waitFor();
  await page.clock.runFor(1024);
  return page;
}

async function press(page, screen, [x, y]) {
  const box = await page.locator(".lake-scene").boundingBox();
  const point = [box.x + box.width * x, box.y + box.height * y];
  if (screen === phone) await page.touchscreen.tap(...point);
  else await page.mouse.click(...point);
}

function readPainting(page, screen) {
  return page.locator(".lake-scene").evaluate((canvas, mobile) => {
    const context = canvas.getContext("2d");
    // The mobile painting crops 648 units from the left and adds 376 units of sky.
    const scale = canvas.width / (mobile ? 888 : 1536);
    function redChannel(x, y, width, height) {
      const left = (x - (mobile ? 648 : 0)) * scale;
      const top = (y + (mobile ? 376 : 0)) * scale;
      const pixels = context.getImageData(left, top, width * scale, height * scale).data;
      return Array.from(pixels.filter((_, index) => index % 4 === 0));
    }
    return {
      // A ripple centered on the hull cannot reach this high above the fisherman.
      raisedRod: redChannel(812, 325, 66, 33),
      hat: redChannel(852, 354, 37, 17),
      lanterns: redChannel(1238, 298, 80, 44),
    };
  }, screen === phone);
}

async function captureScene(browser, origin, screen, target) {
  const page = await openScene(browser, origin, screen);
  try {
    if (target) await press(page, screen, screen[target]);
    // Look at the hat before a water ripple could expand up to its height.
    const frames = [];
    for (let frame = 0; frame < 3; frame++) {
      await page.clock.runFor(240);
      frames.push(await readPainting(page, screen));
    }
    return frames;
  } finally {
    await page.close();
  }
}

function changedPixels(idle, active, region) {
  return active[region].filter((value, i) => {
    const delta = value - idle[region][i];
    return region === "lanterns" ? delta >= 24 : Math.abs(delta) >= 32;
  }).length;
}

async function measureResponses(browser, origin, screen) {
  // Use a fresh page for each click and an idle control at the same three moments.
  const idle = await captureScene(browser, origin, screen);
  const results = [];
  for (const target of ["boat", "pavilion"]) {
    const active = await captureScene(browser, origin, screen, target);
    const peak = {};
    for (const region of ["raisedRod", "hat", "lanterns"]) {
      peak[region] = Math.max(...active.map((frame, i) => changedPixels(idle[i], frame, region)));
    }
    results.push({ width: screen.width, target, ...peak });
  }
  return results;
}

async function checkReducedMotion(browser, origin) {
  const page = await openScene(browser, origin, desktop, true);
  try {
    const initial = await readPainting(page, desktop);
    for (const point of [desktop.boat, desktop.pavilion]) {
      await press(page, desktop, point);
      await page.clock.runFor(480);
      assert.deepEqual(await readPainting(page, desktop), initial, "Reduced motion keeps the scene still");
    }
  } finally {
    await page.close();
  }
}

async function checkKeyboardTargets(browser, origin) {
  // Narrow tablets crop the rightmost pine near the desktop/mobile breakpoint.
  for (const width of [701, 768, 390]) {
    const page = await openScene(browser, origin, { ...desktop, width });
    try {
      const pine = page.getByRole("button", { name: "轻摇松枝" });
      await pine.focus();
      const layout = await pine.evaluate(button => ({
        edge: button.getBoundingClientRect().right,
        pageWidth: document.documentElement.scrollWidth,
      }));
      assert.equal(layout.pageWidth, width, width + "px: the scene must not introduce horizontal scrolling");
      assert.ok(layout.edge <= width, width + "px: the pine action stays within reach");
    } finally {
      await page.close();
    }
  }
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const origin = "http://127.0.0.1:" + server.address().port;
    const results = [];
    for (const screen of [desktop, phone]) results.push(...await measureResponses(browser, origin, screen));
    await checkReducedMotion(browser, origin);
    console.table(results);
    await checkKeyboardTargets(browser, origin);
    for (const { width, target, raisedRod, hat, lanterns } of results) {
      const scenario = width + "px " + target;
      assert.equal(raisedRod >= 24, target === "boat", scenario + ": only a boat tap lifts the rod");
      assert.equal(lanterns >= 100, target === "pavilion", scenario + ": only a pavilion tap lights it up");
      if (target === "boat") assert.ok(hat >= 100, scenario + ": the fisherman's posture changes");
    }
  } finally {
    if (browser) await browser.close();
    await closeServer(server);
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
