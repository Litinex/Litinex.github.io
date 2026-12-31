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

async function advance(page, milliseconds) {
  // Keep real frame callbacks and the normal tab-suspension limit intact.
  for (let elapsed = 0; elapsed < milliseconds; elapsed += 100) await page.clock.fastForward(100);
}

async function sample(page) {
  const { width, height } = page.viewportSize();
  const clip = {
    x: Math.round(width * 0.62),
    y: Math.round(height * 0.15),
    width: Math.round(width * 0.33),
    height: 135,
  };
  const { data } = PNG.sync.read(await page.screenshot({ clip }));
  let sum = 0;
  for (let index = 0; index < data.length; index += 4) {
    sum += data[index] * 0.21 + data[index + 1] * 0.72 + data[index + 2] * 0.07;
  }
  const state = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    preference: localStorage.getItem("blog-theme"),
    verse: getComputedStyle(document.querySelector(".site-banner-content")).color,
    card: getComputedStyle(document.querySelector(".post-feed")).backgroundColor,
  }));
  return { ...state, light: sum / (data.length / 4) };
}

async function countFigures(page) {
  return page.locator(".sky-light").evaluate((canvas) => {
    // Look above the palace. Opaque dark feathers and lit lantern paper
    // distinguish the two flights from transparent flares or a static photo.
    const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height * 0.49).data;
    let feathers = 0;
    let amber = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] < 145) continue;
      const red = pixels[index];
      const green = pixels[index + 1];
      const blue = pixels[index + 2];
      if (red < 126 && green < 126 && blue < 126) feathers++;
      if (red > 180 && red > green + 21 && green > blue + 36) amber++;
    }
    return { feathers, amber };
  });
}

async function checkCycle(browser, origin, viewport, fallback) {
  const page = await browser.newPage({ viewport, reducedMotion: "no-preference", deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await page.addInitScript((disableWebGL) => {
    localStorage.setItem("blog-theme", "light");
    localStorage.setItem("blog-sky-paused", "1");
    if (!disableWebGL) return;
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (name, ...options) {
      return name === "webgl2" ? null : original.call(this, name, ...options);
    };
  }, fallback);

  const start = new Date("2026-12-31T00:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.goto(origin);
  await page.locator("body[data-palace]").waitFor({ state: "attached", timeout: 10000 });
  if (fallback) assert.equal(await page.locator("body").getAttribute("data-palace"), "canvas");
  await page.clock.runFor(400);
  await advance(page, 1100);
  const morning = await sample(page);
  const birds = await countFigures(page);

  await advance(page, 11500);
  const midnight = await sample(page);
  const lights = await countFigures(page);
  await advance(page, 18500);
  const nextMorning = await sample(page);
  const nextBirds = await countFigures(page);
  const label = viewport.width + "px";
  console.log(
    label,
    "day / night / day",
    [morning, midnight, nextMorning].map((frame) => Math.round(frame.light)),
    "crane pixels",
    birds.feathers,
    nextBirds.feathers,
    "lantern pixels",
    lights.amber,
  );
  for (const frame of [morning, midnight, nextMorning]) {
    assert.equal(frame.theme, "light");
    assert.equal(frame.preference, "light");
    assert.equal(frame.card, morning.card, "Reading surfaces must keep the selected theme");
  }
  assert.ok(
    Math.min(morning.light, nextMorning.light) - midnight.light > 55,
    "The sky must darken and brighten unaided",
  );
  assert.ok(Math.abs(morning.light - nextMorning.light) < 12, "The next cycle must return to the same exposure");
  assert.notEqual(morning.verse, midnight.verse, "The poem must stay legible as the sky changes");
  assert.equal(morning.verse, nextMorning.verse);
  assert.ok(Math.min(birds.feathers, nextBirds.feathers) > 15, "Cranes should fly through both mornings");
  assert.ok(lights.amber > 70, "Lit lanterns must rise into the sky without clicking");
  assert.deepEqual(errors, []);
  await page.close();
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  let browser;
  try {
    const origin = "http://127.0.0.1:" + server.address().port;
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    await checkCycle(browser, origin, { width: 1280, height: 720 }, false);
    await checkCycle(browser, origin, { width: 390, height: 844 }, true);
  } finally {
    await browser?.close();
    await closeServer(server);
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
