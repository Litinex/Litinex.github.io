const {
  browserExecutablePath,
  closeServer,
  createStaticServer,
  listen,
  requireWorkspaceDependency,
} = require("./test-helpers");

const port = Number.parseInt(process.env.TEST_PORT || "4181", 10);
const minContrastRatio = 4.5;

const { PNG } = requireWorkspaceDependency("pngjs");
const { chromium } = requireWorkspaceDependency("playwright");

function parseColor(value) {
  const normalizedValue = value.trim();

  if (normalizedValue.startsWith("#")) {
    const hex = normalizedValue.slice(1);
    const expandedHex = hex.length === 3
      ? hex.split("").map((character) => character + character).join("")
      : hex;

    if (expandedHex.length === 6) {
      return [
        Number.parseInt(expandedHex.slice(0, 2), 16),
        Number.parseInt(expandedHex.slice(2, 4), 16),
        Number.parseInt(expandedHex.slice(4, 6), 16),
      ];
    }
  }

  const match = normalizedValue.match(/rgba?\(([^)]+)\)/);
  if (!match) {
    throw new Error(`Unsupported color value: ${value}`);
  }

  return match[1]
    .split(",")
    .slice(0, 3)
    .map((part) => Number.parseFloat(part.trim()));
}

function relativeLuminance([red, green, blue]) {
  const channels = [red, green, blue].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(foreground, background) {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

function pixelAt(png, point) {
  const x = Math.max(0, Math.min(png.width - 1, point.x));
  const y = Math.max(0, Math.min(png.height - 1, point.y));
  const index = (y * png.width + x) * 4;
  const alpha = png.data[index + 3] / 255;

  if (alpha === 0) {
    return [255, 255, 255];
  }

  return [
    Math.round(png.data[index] * alpha + 255 * (1 - alpha)),
    Math.round(png.data[index + 1] * alpha + 255 * (1 - alpha)),
    Math.round(png.data[index + 2] * alpha + 255 * (1 - alpha)),
  ];
}

function rgbText([red, green, blue]) {
  return `rgb(${red}, ${green}, ${blue})`;
}

function isInsideRect(point, rect) {
  return (
    point.x >= rect.left &&
    point.x <= rect.right &&
    point.y >= rect.top &&
    point.y <= rect.bottom
  );
}

function switchAndMeasureTitle({ theme, useSwitch }) {
  if (useSwitch) document.querySelector("[data-theme-toggle]").click();
  else document.documentElement.dataset.theme = theme;
  if (document.documentElement.dataset.theme !== theme) throw new Error("Theme did not change to " + theme);

  const title = document.querySelector(".essay-item.is-latest .essay-title");
  const card = document.querySelector(".essay-item.is-latest .post-card-inner");
  // Hold the first frame so a fast transition cannot finish between the color read and screenshot.
  for (const animation of title.getAnimations()) {
    animation.pause();
    animation.currentTime = 0;
  }
  const titleStyle = window.getComputedStyle(title);
  const textRange = document.createRange();
  textRange.selectNodeContents(title);
  const textRect = textRange.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const y = Math.round(textRect.top + textRect.height / 2);
  const candidatePoints = [
    { x: Math.round(textRect.right + 24), y },
    { x: Math.round(textRect.left - 24), y },
    { x: Math.round(textRect.right + 48), y },
    { x: Math.round(textRect.left - 48), y },
  ];
  const samplePoint = candidatePoints.find((point) => {
    return (
      point.x >= cardRect.left + 12 &&
      point.x <= cardRect.right - 12 &&
      !(
        point.x >= textRect.left &&
        point.x <= textRect.right &&
        point.y >= textRect.top &&
        point.y <= textRect.bottom
      )
    );
  });

  if (!samplePoint) {
    throw new Error("Unable to find a background sample point near the latest essay title.");
  }

  return {
    title: title.textContent.trim(),
    titleColor: titleStyle.color,
    backgroundSamplePoint: samplePoint,
    textRect: {
      left: textRect.left,
      right: textRect.right,
      top: textRect.top,
      bottom: textRect.bottom,
    },
  };

}

async function checkFirstFrame(page, theme, useSwitch) {
  const result = await page.evaluate(switchAndMeasureTitle, { theme, useSwitch });
  const png = PNG.sync.read(await page.screenshot());
  const foreground = parseColor(result.titleColor);
  const background = pixelAt(png, result.backgroundSamplePoint);
  const ratio = contrastRatio(foreground, background);
  if (isInsideRect(result.backgroundSamplePoint, result.textRect)) {
    throw new Error("Background sample point overlaps the latest essay title text.");
  }
  const scenario = (useSwitch ? "Theme button" : "Theme sync") + " → " + theme;
  console.log(scenario + " first frame: " + ratio.toFixed(2) + ":1");
  await page.locator(".essay-item.is-latest .essay-title").evaluate((title) => {
    for (const transition of title.getAnimations()) transition.finish();
  });
  if (ratio < minContrastRatio) {
    return scenario + " needs at least " + minContrastRatio + ":1. Got " + ratio.toFixed(2) + ":1 for " +
      result.title + " in " + result.titleColor + " on " + rgbText(background);
  }
}

async function run() {
  const server = createStaticServer();
  await listen(server, port);
  let browser;

  try {
    const launchOptions = {};
    const executablePath = browserExecutablePath();
    if (executablePath) {
      launchOptions.executablePath = executablePath;
    }

    browser = await chromium.launch(launchOptions);

    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const origin = "http://127.0.0.1:" + port;
    await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(origin + "/index.html", { waitUntil: "networkidle" });
    await page.waitForSelector(".essay-item.is-latest .essay-title");
    const failures = [];
    for (const useSwitch of [true, false]) {
      for (const theme of ["light", "dark"]) {
        const issue = await checkFirstFrame(page, theme, useSwitch);
        if (issue) failures.push(issue);
      }
    }
    if (failures.length) throw new Error(failures.join("\n"));
  } finally {
    try {
      if (browser) {
        await browser.close();
      }
    } finally {
      await closeServer(server);
    }
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
