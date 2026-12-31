const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { browserExecutablePath, requireWorkspaceDependency } = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");
const { PNG } = requireWorkspaceDependency("pngjs");

const previewCases = [
  { file: "index.html", width: 1440, theme: "dark" },
  { file: "posts/python-tuple-basic-usage.html", width: 1280, theme: "light" },
  { file: "index.html", width: 390, theme: "light" },
];

function visiblePixelCount(before, after) {
  assert.equal(before.width, after.width);
  assert.equal(before.height, after.height);
  let count = 0;
  for (let i = 0; i < before.data.length; i += 4) {
    if (Math.abs(before.data[i + 1] - after.data[i + 1]) > 40) count++;
  }
  return count;
}

async function checkIcon(page, selector, layer) {
  const control = page.locator(selector);
  const visible = PNG.sync.read(await control.screenshot());
  // Preserve the text and layout. Only the icon itself should disappear.
  const hideIcon = await page.addStyleTag({ content: layer + " { visibility: hidden !important; }" });
  const hidden = PNG.sync.read(await control.screenshot());
  await hideIcon.evaluate((style) => style.remove());
  return visiblePixelCount(visible, hidden);
}

async function checkFile(browser, { file, width, theme }) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
  try {
    await page.route("**/*", (route) =>
      route.request().url().startsWith("file:") ? route.continue() : route.abort()
    );
    await page.goto(pathToFileURL(path.resolve(__dirname, "..", file)).href);
    await page.evaluate((appearance) => { document.documentElement.dataset.theme = appearance; }, theme);
    await page.evaluate(() => document.fonts.ready);
    const icons = { music: await checkIcon(page, ".music-collapsed-button", ".music-collapsed-disc-art::after") };
    if (width >= 480) {
      icons.brand = await checkIcon(page, ".site-brand, .article-site-brand", ".site-brand::before, .article-site-brand::before");
    }
    return icons;
  } finally {
    await page.close();
  }
}

async function run() {
  const browser = await chromium.launch({ executablePath: browserExecutablePath() });
  const failures = [];
  try {
    for (const scenario of previewCases) {
      const icons = await checkFile(browser, scenario);
      const label = [scenario.file, scenario.width, scenario.theme].join(" ");
      console.log(label, icons);
      for (const [name, pixels] of Object.entries(icons)) {
        if (pixels < 24) failures.push(label + " missing " + name + " icon (" + pixels + " visible pixels)");
      }
    }
    assert.deepEqual(failures, [], "The local file preview must render its navigation icons");
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
