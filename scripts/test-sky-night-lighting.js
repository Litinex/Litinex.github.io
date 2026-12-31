const assert = require("node:assert/strict");
const { browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency } = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");
const { PNG } = requireWorkspaceDependency("pngjs");

// Original artwork coordinates, [left, top, right, bottom]. The full-screen
// viewer at the same aspect ratio shows the whole scene without the page veil.
const scenes = [
  {
    viewport: { width: 1280, height: 720 },
    artworkWidth: 2048,
    roof: [1270, 230, 1547, 370],
    steps: [1082, 684, 1175, 736],
    wall: [1620, 675, 1695, 750],
    windows: [[1343, 423, 1508, 452], [1735, 459, 1839, 488]],
  },
  {
    viewport: { width: 450, height: 800 },
    artworkWidth: 1152,
    roof: [726, 1100, 931, 1184],
    steps: [578, 1385, 636, 1435],
    wall: [993, 1317, 1100, 1350],
    windows: [[728, 1250, 881, 1294], [1045, 1225, 1120, 1256]],
  },
];

function lighting(image, bounds, artworkWidth) {
  const [left, top, right, bottom] = bounds.map((v) => Math.round(v * image.width / artworkWidth));
  const brightness = [];
  let amber = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const offset = (y * image.width + x) * 4;
      const [red, green, blue] = image.data.subarray(offset, offset + 3);
      brightness.push(0.21 * red + 0.72 * green + 0.07 * blue);
      if (red > 155 && green > 70 && red - green > 25 && green - blue > 32) amber++;
    }
  }
  // A few sparkles are fine. Check the bright areas, not a single white pixel.
  brightness.sort((a, b) => a - b);
  return { highlight: brightness[Math.floor(brightness.length * 0.95)], warmShare: amber / brightness.length };
}

async function capturePainting(page) {
  await page.getByRole("button", { name: "全屏观景" }).click();
  const viewer = page.getByRole("dialog", { name: "云宫观景" });
  await viewer.evaluate(async (node) => {
    const image = new Image();
    image.src = getComputedStyle(node).backgroundImage.match(/^url\("(.+)"\)$/)[1];
    await image.decode();
  });
  const frame = PNG.sync.read(await page.screenshot());
  await page.keyboard.press("Escape");
  await viewer.waitFor({ state: "hidden" });
  return frame;
}

async function checkScene(browser, origin, scene, failures) {
  // The lights must still be visible when the visitor has paused animation.
  const page = await browser.newPage({ viewport: scene.viewport, reducedMotion: "reduce" });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
  );
  await page.goto(origin);
  const night = await capturePainting(page);
  await page.getByRole("switch", { name: "浅色外观" }).click();
  const day = await capturePainting(page);
  await page.close();

  const label = scene.viewport.width + "px";
  let brightestExterior = 0;
  for (const area of ["roof", "steps", "wall"]) {
    const evening = lighting(night, scene[area], scene.artworkWidth).highlight;
    const morning = lighting(day, scene[area], scene.artworkWidth).highlight;
    console.log(label, area, "night / day highlights", evening.toFixed(1), morning.toFixed(1));
    brightestExterior = Math.max(brightestExterior, evening);
    if (!(evening < 0.7 * morning)) failures.push(label + " " + area + " still looks sunlit at night");
  }
  for (const [index, bounds] of scene.windows.entries()) {
    const { warmShare, highlight } = lighting(night, bounds, scene.artworkWidth);
    console.log(label, "window", index + 1, "amber fraction", warmShare.toFixed(2), "highlight", highlight.toFixed(1));
    if (warmShare < 0.1 || highlight < Math.max(145, brightestExterior + 30)) {
      failures.push(label + " window " + (index + 1) + " should glow warmer and brighter than the exterior");
    }
  }
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  let browser;
  const failures = [];
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const origin = "http://127.0.0.1:" + server.address().port;
    for (const scene of scenes) await checkScene(browser, origin, scene, failures);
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
