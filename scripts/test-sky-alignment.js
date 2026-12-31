const assert = require("node:assert/strict");
const { browserExecutablePath, closeServer, createStaticServer, listen, requireWorkspaceDependency } = require("./test-helpers");

const { chromium } = requireWorkspaceDependency("playwright");
const { PNG } = requireWorkspaceDependency("pngjs");

// CSS pixel crops on the visible page. Keep the lettering and controls out
// of the comparison so identical UI cannot hide a moving building.
const views = [
  {
    viewport: { width: 1440, height: 900 },
    roof: { x: 870, y: 144, width: 472, height: 308 },
    terrace: { x: 510, y: 415, width: 640, height: 270 },
  },
  {
    viewport: { width: 390, height: 844 },
    roof: { x: 206, y: 442, width: 178, height: 122 },
    terrace: { x: 115, y: 505, width: 260, height: 160 },
  },
];

async function luminance(page, clip) {
  const { data, width, height } = PNG.sync.read(await page.screenshot({ clip }));
  const pixels = new Float32Array(width * height);
  for (let i = 0; i < pixels.length; i++) {
    const offset = 4 * i;
    pixels[i] = 0.21 * data[offset] + 0.72 * data[offset + 1] + 0.07 * data[offset + 2];
  }
  return { pixels, width, height };
}

// Compare horizontal and vertical edges at the same coordinates. A change in
// exposure can brighten the stone steps without changing their contours.
function edgeAgreement(night, day) {
  const { pixels, width, height } = night;
  let shared = 0;
  let nightEnergy = 0;
  let dayEnergy = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const center = y * width + x;
      for (const step of [1, width]) {
        const darkEdge = pixels[center + step] - pixels[center - step];
        const lightEdge = day.pixels[center + step] - day.pixels[center - step];
        shared += darkEdge * lightEdge;
        nightEnergy += darkEdge ** 2;
        dayEnergy += lightEdge ** 2;
      }
    }
  }
  return shared / Math.sqrt(nightEnergy * dayEnergy);
}

async function captureScene(page, view) {
  // A completed navigation says nothing about a new CSS image after a click.
  await page.evaluate(async () => {
    const background = getComputedStyle(document.body, "::before").backgroundImage;
    const source = background.match(/^url\("(.+)"\)$/)?.[1];
    if (!source) throw new Error("The current painting has no image URL");
    const image = new Image();
    image.src = source;
    await image.decode();
  });
  const roof = await luminance(page, view.roof);
  // Isolate the same fixed background under the cards without a viewer UI.
  const isolate = await page.addStyleTag({ content: `
    body > *, body::after { visibility: hidden !important; }
  ` });
  const terrace = await luminance(page, view.terrace);
  const sky = await luminance(page, { x: 35, y: 94, width: 190, height: 110 });
  await isolate.evaluate((style) => style.remove());
  const brightness = sky.pixels.reduce((sum, value) => sum + value, 0) / sky.pixels.length;
  return { roof, terrace, brightness };
}

async function checkView(browser, origin, view, failures) {
  // Exclude moving stars and mist while comparing the two settled scenes.
  const page = await browser.newPage({ viewport: view.viewport, reducedMotion: "reduce" });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
  );
  await page.goto(origin);
  const night = await captureScene(page, view);
  await page.getByRole("switch", { name: "浅色外观" }).click();
  const day = await captureScene(page, view);
  const label = view.viewport.width + "px";
  assert.ok(day.brightness - night.brightness > 45, label + " daylight must brighten the sky");
  for (const area of ["roof", "terrace"]) {
    const agreement = edgeAgreement(night[area], day[area]);
    console.log(label, area, "edge agreement", agreement.toFixed(3));
    if (!(agreement >= 0.8)) failures.push(label + " " + area + " should stay in place across themes");
  }
  await page.close();
}

async function run() {
  const server = createStaticServer();
  await listen(server, 0);
  const failures = [];
  let browser;
  try {
    browser = await chromium.launch({ executablePath: browserExecutablePath() });
    const origin = "http://127.0.0.1:" + server.address().port;
    for (const view of views) await checkView(browser, origin, view, failures);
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
