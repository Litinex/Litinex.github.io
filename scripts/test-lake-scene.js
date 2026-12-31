const assert = require("node:assert/strict");
const {
  browserExecutablePath,
  closeServer,
  createStaticServer,
  listen,
  requireWorkspaceDependency,
} = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");
const lake = ".home-banner canvas.lake-scene";
const themeSwitch = "[data-theme-toggle]";

async function checkCalendar(context, origin) {
  // Just after local midnight. A UTC month lookup would still see the previous season.
  const cases = [
    ["03-01", 701, "spring"],
    ["06-01", 700, "summer"],
    ["09-01", 1440, "autumn"],
    ["12-01", 390, "winter"],
    ["01-01", 390, "spring", "?season=spring"],
    ["01-01", 390, "winter"],
    ["02-28", 1440, "winter", "?season=unknown"],
  ];
  for (const [date, width, season, query = "?season=auto"] of cases) {
    // Resizing a loaded homepage can start a second painting request during navigation.
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(`2026-${date}T00:05:00+08:00`));
    await page.setViewportSize({ width, height: 844 });
    const requests = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/assets/lake-")) requests.push(pathname);
    });
    await page.goto(origin + "/" + query);
    await page.locator(`${lake}[data-sky="light"][data-running="false"]`).waitFor();
    const scenario = `${date} ${width}px ${query}`;
    assert.equal(await page.locator(lake).getAttribute("data-season"), season, scenario);
    const mobile = width <= 700 ? "-mobile" : "";
    assert.deepEqual(requests, [`/assets/lake-${season}-light${mobile}-v2.webp`],
      `${scenario} should load only the visible seasonal painting`);
    await page.close();
  }
}

// Sample the actual artwork, independently of the page theme and canvas state labels.
function paintedBrightness(page) {
  return page.locator(lake).evaluate((canvas) => {
    const sample = document.createElement("canvas");
    sample.width = 32;
    sample.height = 16;
    const context = sample.getContext("2d");
    context.drawImage(canvas, 0, 0, sample.width, sample.height);
    const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
    let total = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      total += (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3;
    }
    return total / (sample.width * sample.height);
  });
}

async function checkReducedMotion(page) {
  const canvas = page.locator(lake);
  await page.locator(`${lake}[data-sky="light"][data-running="false"]`).waitFor();
  assert.equal(await canvas.getAttribute("aria-hidden"), "true");
  assert.equal(await canvas.evaluate((node) => getComputedStyle(node).pointerEvents), "none");
  const daylight = await paintedBrightness(page);
  const visitedSkies = await canvas.evaluateHandle((node) => {
    const skies = [];
    new MutationObserver((changes, observer) => {
      for (const change of changes) skies.push(change.oldValue);
      if (node.dataset.sky === "dark") observer.disconnect();
    }).observe(node, { attributes: true, attributeOldValue: true, attributeFilter: ["data-sky"] });
    return skies;
  });
  await page.locator(themeSwitch).click();
  await page.locator(`${lake}[data-sky="dark"][data-running="false"]`).waitFor();
  assert.equal((await visitedSkies.jsonValue()).includes("twilight"), false,
    "Reduced motion skips the intermediate sky");
  const night = await paintedBrightness(page);
  assert.ok(daylight - night > 60, "The painting changes from day to night");
}

async function checkMotion(page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const toggle = page.locator(themeSwitch);
  const twilight = page.locator(`${lake}[data-sky="twilight"]`);
  const daytime = page.locator(`${lake}[data-sky="light"][data-running="true"]`);
  await page.locator(`${lake}[data-sky="dark"][data-running="true"]`).waitFor();
  const night = await paintedBrightness(page);
  await toggle.click();
  await twilight.waitFor();
  await daytime.waitFor();
  const daylight = await paintedBrightness(page);
  assert.ok(daylight - night > 60, "Sunrise reveals the lighter painting");

  await toggle.click();
  await twilight.waitFor();
  await toggle.press("Space");
  await daytime.waitFor();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
  const restored = await paintedBrightness(page);
  assert.ok(restored - night > 60, "Reversing sunset restores daylight");

  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await page.locator(`${lake}[data-running="false"]`).waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await daytime.waitFor();
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const context = await browser.newContext({
      colorScheme: "light", reducedMotion: "reduce", timezoneId: "Asia/Shanghai",
      viewport: { width: 1440, height: 900 },
    });
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const errors = [];
    context.on("weberror", (event) => errors.push(event.error().message));
    await checkCalendar(context, origin);

    const page = await context.newPage();
    await page.goto(origin + "/?season=winter");
    await checkReducedMotion(page);
    await checkMotion(page);
    assert.deepEqual(errors, []);
    console.log("PASS: seasonal paintings, responsive loading, sunrise, reversal, reduced motion and offscreen pause");
  } finally {
    if (browser) await browser.close();
    await closeServer(server);
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
