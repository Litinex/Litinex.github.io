const assert = require("node:assert/strict");
const { browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency } = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");
const verse = { content: "落霞与孤鹜齐飞，秋水共长天一色。", author: "王勃", origin: "滕王阁序" };

async function loadHome(page, origin) {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === "v1.jinrishici.com") return route.fulfill({ json: verse });
    return route.abort();
  });
  await page.goto(origin);
  await page.waitForFunction((text) => document.querySelector("h1").textContent === text, verse.content);
  await page.evaluate(() => document.fonts.ready);
}

// Observe actual repaints on the decorative canvas, including in the modal.
function countSkyFrames() {
  window.skyFrames = 0;
  const clear = CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect = function (...args) {
    if (this.canvas.matches(".sky-light")) window.skyFrames++;
    return clear.apply(this, args);
  };
}

async function expectAnimation(page) {
  const start = await page.evaluate(() => window.skyFrames);
  await page.waitForFunction((previous) => window.skyFrames >= previous + 3, start, { timeout: 4000 });
  const painted = await page.locator(".sky-light").evaluate((canvas) =>
    canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some((channel, i) => i % 4 === 3 && channel > 5)
  );
  assert.ok(painted, "The animation must draw visible light, even in day mode");
}

async function expectStill(page, message) {
  const frames = await page.evaluate(() => window.skyFrames);
  await page.evaluate(() => new Promise((resolve) => {
    let remaining = 12;
    function sample() {
      if (--remaining > 0) requestAnimationFrame(sample);
      else resolve();
    }
    requestAnimationFrame(sample);
  }));
  assert.equal(await page.evaluate(() => window.skyFrames), frames, message);
}

async function checkSky(page, file) {
  const scene = await page.evaluate(() => ({
    image: getComputedStyle(document.body, "::before").backgroundImage,
    overflow: document.documentElement.scrollWidth - innerWidth,
    lines: document.querySelector("h1").offsetHeight / parseFloat(getComputedStyle(document.querySelector("h1")).lineHeight),
    controls: [...document.querySelectorAll(".sky-controls button, .hero-actions a, [data-change-poem]")].map((button) => {
      const box = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    }),
  }));
  assert.ok(scene.image.includes(file), scene.image);
  assert.ok(scene.overflow <= 0, "No horizontal scrolling");
  assert.equal(Math.round(scene.lines), 2, "A long couplet still takes two lines");
  assert.ok(scene.controls.every(Boolean), "The sky controls and poem actions are reachable and do not overlap");
}

async function checkViewer(page) {
  const viewer = page.getByRole("dialog", { name: "云宫观景" });
  await page.getByRole("button", { name: "全屏观景" }).click();
  assert.ok(await viewer.isVisible());
  assert.ok(await viewer.locator(".sky-light").isVisible());
  await viewer.click({ position: { x: 240, y: 160 } });
  await expectAnimation(page);
  await viewer.getByRole("button", { name: "暂停动效" }).click();
  await expectStill(page, "Pause should stop the animation in the viewer");
  await page.keyboard.press("Escape");
  await viewer.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement.matches("[data-sky-view]"));
  await page.reload();
  await expectStill(page, "Pause is remembered across visits");
  await page.getByRole("button", { name: "播放动效" }).click();
  await expectAnimation(page);
}

async function checkHomepage(page) {
  await checkSky(page, "sky-midnight.webp");
  await expectAnimation(page);
  await checkViewer(page);
  await page.locator("[data-change-poem]").click();
  assert.notEqual(await page.locator("h1").textContent(), verse.content);
  const randomLink = await page.locator("[data-random-essay]").getAttribute("href");
  assert.ok((await page.request.head(new URL(randomLink, page.url()).href)).ok());

  await page.evaluate(() => window.scrollTo({ top: innerHeight, behavior: "instant" }));
  await page.waitForFunction(() => document.querySelector(".home-banner").getBoundingClientRect().bottom < 0);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expectStill(page, "Reading below the fold should stop animation work");
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expectAnimation(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "播放动效" }).waitFor();
  await expectStill(page, "The scene follows a change to reduced motion");
}

async function checkPhone(page) {
  await checkSky(page, "sky-midnight-mobile.webp");
  await expectStill(page, "Reduced motion should be respected on the first visit");
  assert.equal(await page.evaluate(() => window.skyFrames), 0);
  await page.getByRole("button", { name: "播放动效" }).click();
  await expectAnimation(page);
  await page.locator(".theme-toggle").click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === "light");
  await checkSky(page, "sky-dawn-mobile.webp");
  await expectAnimation(page);
  await page.reload();
  await checkSky(page, "sky-dawn-mobile.webp");
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const errors = [];
    for (const [width, height, motion] of [[1440, 900, "no-preference"], [390, 844, "reduce"]]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion, colorScheme: "light" });
      page.setDefaultTimeout(5000);
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(countSkyFrames);
      await loadHome(page, origin);
      if (width === 390) await checkPhone(page);
      else await checkHomepage(page);
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log("PASS: sky paintings, verse controls, real canvas playback, reduced motion, pause, viewer, offscreen suspension.");
  } finally {
    await browser?.close();
    await closeServer(server);
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
