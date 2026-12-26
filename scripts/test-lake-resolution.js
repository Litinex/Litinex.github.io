const assert = require("node:assert/strict");
const {
  browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency,
} = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");

// Both the decoded picture and the intermediate canvas must cover the
// display pixels. Enlarging either a small source or a small canvas loses detail.
const screens = [
  { width: 1920, scale: 1, theme: "dark", season: "winter" },
  { width: 1440, scale: 2, theme: "light", season: "winter" },
  { width: 1920, scale: 1.5, theme: "light", season: "summer" },
  { width: 390, scale: 3, theme: "dark", season: "autumn" },
  { width: 700, scale: 2, theme: "light", season: "spring" },
];

async function measurePainting(browser, origin, { width, scale, theme, season }) {
  const page = await browser.newPage({
    viewport: { width, height: 900 }, deviceScaleFactor: scale,
    colorScheme: theme, reducedMotion: "reduce",
  });
  try {
    await page.route("**/*", route =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const response = page.waitForResponse(res =>
      new URL(res.url()).pathname.startsWith("/assets/lake-" + season + "-" + theme));
    await page.goto(origin + "/?season=" + season);
    const scene = page.locator(`.lake-scene[data-sky="${theme}"][data-season="${season}"]`);
    const url = (await response).url();
    return await scene.evaluate(async (canvas, src) => {
      const source = new Image();
      source.src = src;
      await source.decode();
      const rect = canvas.getBoundingClientRect();
      const ratio = source.naturalWidth / source.naturalHeight;
      // object-fit: cover can crop the sides, especially on narrow screens.
      const requiredWidth = Math.round(Math.max(rect.width, rect.height * ratio) * devicePixelRatio);
      return {
        screen: innerWidth + "px @" + devicePixelRatio,
        requiredWidth, sourceWidth: source.naturalWidth, canvasWidth: canvas.width,
        requiredHeight: Math.round(requiredWidth / ratio),
        sourceHeight: source.naturalHeight, canvasHeight: canvas.height,
      };
    }, url);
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
    const results = [];
    for (const screen of screens) results.push(await measurePainting(browser, origin, screen));
    console.table(results);
    for (const result of results) {
      for (const stage of ["source", "canvas"]) {
        assert.ok(result[stage + "Width"] >= result.requiredWidth &&
          result[stage + "Height"] >= result.requiredHeight,
          result.screen + ": " + stage + " would blur the pine and mountains by upscaling");
      }
    }
  } finally {
    if (browser) await browser.close();
    await closeServer(server);
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
