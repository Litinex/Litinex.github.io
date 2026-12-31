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

// Rectangles in the visible painting at DPR 1. Count the window glow
// independently from the lanterns in flight and the gilt edges of the roof.
const views = [
  {
    viewport: { width: 1280, height: 720 },
    windows: [840, 264, 99, 16],
    openSky: [465, 118, 340, 227],
    fallback: false,
  },
  {
    viewport: { width: 390, height: 844 },
    windows: [264, 516, 59, 17],
    openSky: [32, 155, 343, 252],
    fallback: true,
  },
];

function countEffects(canvas, { windows, openSky }) {
  const context = canvas.getContext("2d");
  const glass = context.getImageData(...windows).data;
  let windowGlow = 0;
  for (let index = 0; index < glass.length; index += 4) {
    const warmth = ((glass[index] - glass[index + 2]) * glass[index + 3]) / 255;
    windowGlow = Math.max(windowGlow, warmth);
  }

  const sky = context.getImageData(...openSky).data;
  let amberPixels = 0;
  for (let index = 0; index < sky.length; index += 4) {
    const red = sky[index],
      green = sky[index + 1],
      blue = sky[index + 2];
    if (sky[index + 3] >= 145 && red > 180 && red > green + 50 && green > blue + 36) amberPixels++;
  }
  const aboveRoof = context.getImageData(0, 0, canvas.width, canvas.height * 0.49).data;
  let feathers = 0;
  for (let index = 0; index < aboveRoof.length; index += 4) {
    if (
      aboveRoof[index + 3] >= 145 &&
      Math.max(aboveRoof[index], aboveRoof[index + 1], aboveRoof[index + 2]) < 126
    )
      feathers++;
  }
  // A few warm pixels also appear on the cranes' sunlit wings.
  return { windowGlow, amberPixels, hasLanterns: amberPixels > 70, feathers };
}

async function capture(page, view, delay) {
  await advance(page, delay);
  const state = await sample(page);
  const figures = await page.locator(".sky-light").evaluate(countEffects, view);
  const checked = await page.getByRole("switch", { name: "浅色外观" }).getAttribute("aria-checked");
  return { ...state, ...figures, checked };
}

async function toggle(page) {
  await page.getByRole("switch", { name: "浅色外观" }).click();
}

async function loadScene(page, origin, fallback) {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await page.addInitScript((disableWebGL) => {
    if (!localStorage.getItem("blog-theme")) localStorage.setItem("blog-theme", "light");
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
}

function checkState(label, frame, reference, theme, failures) {
  console.log(
    label,
    "sky",
    Math.round(frame.light),
    "window",
    frame.windowGlow.toFixed(1),
    "lantern pixels",
    frame.amberPixels,
    "crane pixels",
    frame.feathers,
  );
  assert.equal(frame.theme, theme);
  assert.equal(frame.preference, theme);
  assert.equal(frame.checked, String(theme === "light"));
  assert.equal(frame.card, reference.card);
  if (frame.verse !== reference.verse || Math.abs(frame.light - reference.light) >= 12)
    failures.push(label + " the sky or verse changed without the switch");
  if (theme === "light" && (frame.windowGlow > 1 || frame.hasLanterns))
    failures.push(label + " lamps lit during daylight");
  if (theme === "dark" && frame.windowGlow < 4) failures.push(label + " windows went dark in night mode");
}

async function checkThemeControl(browser, origin, view, failures) {
  const page = await browser.newPage({
    viewport: view.viewport,
    reducedMotion: "no-preference",
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await loadScene(page, origin, view.fallback);
  const label = view.viewport.width + "px";
  // Wait beyond the old cycle, including a sample midway through it.
  const day = await capture(page, view, 1100);
  const idleDay = await capture(page, view, 11500);
  const repeatDay = await capture(page, view, 18500);
  await toggle(page);
  const night = await capture(page, view, 3500);
  const idleNight = await capture(page, view, 17000);
  const repeatNight = await capture(page, view, 13000);
  await page.reload();
  await page.locator("body[data-palace]").waitFor({ state: "attached", timeout: 10000 });
  await page.clock.runFor(400);
  const restored = await capture(page, view, 2100);
  await toggle(page);
  const sunrise = await capture(page, view, 3900);
  const steadyDay = await capture(page, view, 11000);
  await page.close();

  for (const [name, frame] of Object.entries({ day, idleDay, repeatDay, sunrise, steadyDay }))
    checkState(label + " " + name, frame, day, "light", failures);
  for (const [name, frame] of Object.entries({ night, idleNight, repeatNight, restored }))
    checkState(label + " " + name, frame, night, "dark", failures);
  if (Math.min(day.light, sunrise.light) - night.light <= 55)
    failures.push(label + " the switch must reach distinct day and night skies");
  if (day.verse === night.verse) failures.push(label + " verse must match the chosen sky");
  if (Math.min(day.feathers, repeatDay.feathers, sunrise.feathers) <= 15)
    failures.push(label + " crane flights should continue in daylight");
  if (!night.hasLanterns) failures.push(label + " switching to dark should launch lanterns");
  if (idleNight.hasLanterns || repeatNight.hasLanterns || restored.hasLanterns)
    failures.push(label + " idle time or a reload replayed the lantern launch");
  assert.deepEqual(errors, []);
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  let browser;
  const failures = [];
  try {
    const origin = "http://127.0.0.1:" + server.address().port;
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    for (const view of views) await checkThemeControl(browser, origin, view, failures);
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
