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

async function scrollLineTo(page, selector, y) {
  await page.locator(selector).first().evaluate((element, targetY) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const firstLine = range.getClientRects()[0];
    window.scrollBy({ top: firstLine.top + firstLine.height / 2 - targetY, behavior: "instant" });
  }, y);
}

// Compare the same header with and without the text passing behind it.
// Allow a soft tint from frosted glass, but not high-contrast letter shapes.
function countBleedPixels(before, after) {
  let count = 0;
  for (let offset = 0; offset < before.data.length; offset += 4) {
    if (Math.abs(before.data[offset + 1] - after.data[offset + 1]) > 40) count++;
  }
  return count;
}

async function checkNavigation(page, origin) {
  await page.goto(origin + "/index.html");
  await page.evaluate(() => document.fonts.ready);
  const header = page.locator(".site-header");
  const nav = await page.locator(".site-nav").boundingBox();
  await scrollLineTo(page, ".essay-title", nav.y + nav.height / 2);
  const visible = PNG.sync.read(await header.screenshot());
  // Keep the glass panels and their outlines in both samples. Only remove the ink.
  await page.addStyleTag({ content: `
    .page-main, .page-main * {
      -webkit-text-fill-color: transparent !important;
      text-shadow: none !important;
    }
  ` });
  const hidden = PNG.sync.read(await header.screenshot());
  const bleed = countBleedPixels(visible, hidden);
  return bleed > 20 ? `${bleed} high-contrast pixels from article text show through the navigation` : "";
}

async function checkReadingArea(page) {
  const launcher = page.getByRole("button", { name: "展开音乐播放器" });
  const { y, height } = await launcher.boundingBox();
  await scrollLineTo(page, ".article-body p", y + height / 2);
  await launcher.click({ trial: true });
  const obscured = await launcher.evaluate((button) => {
    const bounds = button.getBoundingClientRect();
    const readingTop = document.querySelector(".article-toolbar").getBoundingClientRect().bottom;
    // Ignore text already outside the reading area, underneath the sticky toolbar.
    if (bounds.bottom <= readingTop) return false;
    const range = document.createRange();
    return Array.from(document.querySelectorAll(".article-body p")).some((paragraph) => {
      range.selectNodeContents(paragraph);
      return Array.from(range.getClientRects()).some((line) =>
        line.left < bounds.right && line.right > bounds.left &&
        line.top < bounds.bottom && line.bottom > Math.max(readingTop, bounds.top)
      );
    });
  });
  return obscured ? "music launcher covers a line of article text" : "";
}

async function checkToolbarButtons(page) {
  const theme = page.getByRole("switch", { name: "浅色外观" });
  const launcher = page.getByRole("button", { name: "展开音乐播放器" });
  for (const scrollTop of [0, 1000]) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), scrollTop);
    await theme.click({ trial: true });
    await launcher.click({ trial: true });
    const overlap = await theme.evaluate((button) => {
      const bounds = button.getBoundingClientRect();
      for (let y = Math.ceil(bounds.top); y < bounds.bottom; y++) {
        for (let x = Math.ceil(bounds.left); x < bounds.right; x++) {
          if (document.elementFromPoint(x, y)?.closest(".music-collapsed-button")) return true;
        }
      }
      return false;
    });
    if (overlap) return `music launcher intercepts theme switch clicks after scrolling ${scrollTop}px`;
  }
  return "";
}

async function checkArticleOverlays(page, origin) {
  await page.goto(origin + "/posts/week23-mt-dataset-mask-encoder-decoder.html");
  await page.evaluate(() => document.fonts.ready);
  return [await checkToolbarButtons(page), await checkReadingArea(page)];
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.addInitScript(() => {
      localStorage.setItem("blog-theme", matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    });
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const failures = [];
    for (const [width, height, colorScheme] of [
      [320, 640, "light"], [390, 844, "dark"], [768, 900, "light"], [1440, 900, "dark"],
    ]) {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme });
      const navigation = await checkNavigation(page, origin);
      const articleIssues = await checkArticleOverlays(page, origin);
      for (const issue of [navigation, ...articleIssues]) {
        if (issue) failures.push(`${width}px ${colorScheme}: ${issue}`);
      }
    }
    assert.deepEqual(failures, []);
    console.log("PASS: sticky navigation and collapsed player leave reading text unobstructed");
  } finally {
    if (browser) await browser.close();
    await closeServer(server);
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
