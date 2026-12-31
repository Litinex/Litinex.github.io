(() => {
  const root = document.documentElement;
  const banner = document.querySelector(".home-banner");
  if (!banner || root.dataset.scene === "lake" || !window.createSkyPainting || !window.createSkyEffects) return;

  const base = document.currentScript.src;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let staticMode = reduced.matches;
  const period = 30;
  const sunsetEnd = 10.8;
  const lanternStart = 10.25;
  const maxPixels = 2780000;
  const masks = {
    landscape: ["sky-masks-8f48292b.webp", "sky-light-c881be7a.webp"],
    portrait: ["sky-masks-mobile-641fb166.webp", "sky-light-mobile-f8c1829c.webp"],
  };

  // Coordinates belong to the paintings. Map them with the same cover crop as CSS.
  const landmarks = {
    landscape: {
      skyline: [
        [0, 639], [692, 621], [860, 542], [944, 513], [972, 465], [1116, 489],
        [1172, 439], [1236, 423], [1241, 392], [1312, 383], [1252, 331],
        [1352, 308], [1416, 227], [1460, 220], [1476, 162], [1486, 224],
        [1544, 202], [1597, 290], [1686, 295], [1710, 368], [1832, 316],
        [1871, 356], [2048, 379],
      ],
      stars: [
        [115, 204, 21], [137, 132, 17], [227, 468, 18], [245, 68, 18],
        [408, 301, 26], [540, 374, 28], [621, 136, 44], [722, 100, 28],
        [777, 431, 17], [800, 112, 58], [833, 340, 30], [950, 237, 46],
        [1001, 120, 30], [1107, 128, 55], [1154, 344, 21], [1245, 239, 51],
        [1522, 129, 25], [1667, 90, 19], [2022, 132, 29],
      ],
      // Center and spread of light passing through each group of windows.
      windows: [
        [1379, 442, 54], [1457, 436, 42], [1495, 434, 25], [1567, 439, 27],
        [1769, 476, 37], [1815, 470, 43], [1661, 603, 48], [1316, 612, 52],
        [862, 790, 34], [892, 619, 22], [1194, 544, 19],
      ],
      lanterns: [
        [1149, 646], [1203, 636], [1290, 657], [1394, 630], [1490, 637],
        [989, 777], [1058, 785], [1191, 804], [1294, 794], [1348, 796], [1444, 786],
      ],
      dawn: [[1418, 262, 31], [1472, 267, 45], [1527, 230, 28], [1374, 371, 22], [1829, 345, 19]],
      falls: [[767, 844, 209], [786, 849, 270], [804, 847, 188], [826, 847, 142]],
    },
    portrait: {
      skyline: [
        [0, 1195], [387, 1200], [540, 1205], [647, 1156], [727, 1160],
        [828, 1083], [861, 1094], [872, 1066], [888, 1090], [925, 1063],
        [1008, 1138], [1081, 1103], [1152, 1098],
      ],
      stars: [
        [119, 205, 25], [271, 65, 44], [371, 237, 36], [617, 159, 47],
        [923, 106, 32], [1083, 257, 42], [176, 345, 25], [557, 512, 44],
        [831, 445, 90], [1076, 475, 41], [737, 640, 48], [363, 774, 24],
        [480, 965, 28], [145, 909, 31], [364, 1066, 44], [1088, 711, 29],
      ],
      windows: [
        [771, 1276, 40], [818, 1275, 28], [862, 1276, 37], [940, 1284, 22],
        [1086, 1244, 46], [1080, 1298, 32], [502, 1300, 24], [794, 1988, 44],
      ],
      lanterns: [[358, 1439], [475, 1462], [617, 1463], [653, 1323], [778, 1333], [910, 1340]],
      dawn: [[826, 1112, 32], [876, 1119, 41], [922, 1097, 27], [770, 1214, 17], [1080, 1139, 22]],
      falls: [[766, 1378, 106], [793, 1378, 150], [820, 1380, 115], [835, 1381, 98]],
    },
  };

  function smooth(start, end, value) {
    const ratio = Math.max(0, Math.min(1, (value - start) / (end - start)));
    return ratio * ratio * (3 - 2 * ratio);
  }

  function wantsNight() {
    return root.dataset.theme === "light" ? 0 : 1;
  }

  // Never write the automatic exposure back to the reader's theme preference.
  // Wind, water and flicker run on continuous time, independent of the sun.
  let time = 0;
  let night = wantsNight();
  let phase = night ? sunsetEnd : 0;
  let shift = null;
  let lastLaunch = -Infinity;
  function followTheme() {
    const target = wantsNight();
    if (!running()) {
      night = target;
      phase = target ? sunsetEnd : 0;
      shift = null;
      if (document.body.dataset.palace && !document.hidden) draw(0);
      return;
    }
    if (!shift && target === night) return;
    shift = { from: night, target, start: time };
  }

  function advance(seconds) {
    time += seconds;
    phase = (phase + seconds) % period;
    if (!shift) {
      const sunset = smooth(6.65, sunsetEnd, phase);
      const sunrise = smooth(23.45, 28.35, phase);
      night = sunset * (1 - sunrise);
      return;
    }

    // Handle a second switch from the visible exposure, even mid-sunset.
    const ratio = Math.min(1, (time - shift.start) / 1.08);
    const progress = 1 - (1 - ratio) ** 1.5;
    night = shift.from + (shift.target - shift.from) * progress;
    if (progress === 1) {
      phase = shift.target ? sunsetEnd : period - 1.45;
      if (shift.target) lastLaunch = time;
      shift = null;
    }
  }

  let lastTint;
  function shadeVerse() {
    // Only the verse follows the sun. Do not re-style the article list,
    // navigation or the rest of the document on each frame.
    if (night === lastTint) return;
    lastTint = night;
    const tone = night < 0.5 ? "light" : "dark";
    if (banner.dataset.skyTone !== tone) banner.dataset.skyTone = tone;
    banner.style.setProperty("--dusk", night.toFixed(4));
  }

  function draw(seconds) {
    advance(seconds);
    // A manual nightfall begins with unlit lanterns, not a half-lit first frame.
    const lanternAge = Math.min(phase - lanternStart, time - lastLaunch);
    const wave = lanternAge > 0 && lanternAge < 1.3 ? lanternAge / 1.3 : 0;
    const flightAge = (phase + 1.45) % period;
    const frame = { time, phase, night, lanternAge, flightAge, wave, view };
    painting.draw(frame);
    effects.draw(frame);
    shadeVerse();
  }

  function makeCanvas(className) {
    const canvas = document.createElement("canvas");
    canvas.className = className;
    canvas.setAttribute("aria-hidden", "true");
    return canvas;
  }

  let painting;
  let effects;
  let view;
  let pending;
  let suspended = false;
  let inView = false;
  let lastFrame = null;
  let frameId = 0;
  const light = makeCanvas("sky-light");

  function visible() {
    return !suspended && !document.hidden && !staticMode && inView;
  }

  function running() {
    return visible() && !!view && !!document.body.dataset.palace;
  }

  function tick(now) {
    frameId = 0;
    if (!running()) return;
    const highRate = painting.accelerated && (!view.phone || shift);
    const interval = 1000 / (highRate ? 60 : 30);
    const elapsed = lastFrame === null ? 0 : now - lastFrame;
    if (lastFrame === null || elapsed >= interval - 1.5) {
      draw(Math.min(elapsed / 1000, 0.12));
      lastFrame = now;
    }
    frameId = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    lastFrame = null;
  }

  function showPoster() {
    stop();
    delete document.body.dataset.palace;
    delete banner.dataset.skyTone;
    banner.style.removeProperty("--dusk");
    lastTint = undefined;
  }

  function mountPainting() {
    const canvas = makeCanvas("sky-painting");
    document.body.prepend(canvas, light);
    painting = window.createSkyPainting(canvas);
    painting.canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      suspended = true;
      pending = null;
      view = null;
      showPoster();
    });
    painting.canvas.addEventListener("webglcontextrestored", () => {
      painting = window.createSkyPainting(canvas);
      suspended = false;
      sync();
    });
  }

  function sizing(form, style) {
    const phone = form === "portrait";
    const [w, h] = phone ? [1152, 2048] : [2048, 1152];
    const { width, height } = light.getBoundingClientRect();
    const scale = Math.max(width / w, height / h);
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(maxPixels / (width * height)));
    const vw = width / scale;
    const vh = height / scale;
    const x = (vw - w) * parseFloat(style.getPropertyValue("--sky-x")) / 100;
    const y = (vh - h) * parseFloat(style.getPropertyValue("--sky-y")) / 100;
    return { width, height, w, h, x, y, vw, vh, scale, dpr, phone, form, art: landmarks[form] };
  }

  function layout(form, style) {
    const next = sizing(form, style);
    if (!next.width || !next.height) return false;
    if (view?.form === form && view.width === next.width && view.height === next.height &&
        view.dpr === next.dpr && view.x === next.x && view.y === next.y) return true;
    view = next;
    for (const canvas of [painting.canvas, light]) {
      canvas.width = Math.round(view.width * view.dpr);
      canvas.height = Math.round(view.height * view.dpr);
    }
    painting.layout(view);
    effects.layout(view);
    return true;
  }

  async function loadImage(source) {
    const image = new Image();
    image.decoding = "async";
    image.src = new URL(source, base).href;
    await image.decode();
    return image;
  }

  async function prepare(form, style) {
    const request = { form };
    pending = request;
    showPoster();
    try {
      if (!painting) mountPainting();
      // Reuse the exact URLs (including version strings) already used by CSS.
      const urls = ["--day-painting", "--night-painting"].map(property =>
        style.getPropertyValue(property).trim().match(/^url\("(.+)"\)$/)[1]
      );
      if (painting.accelerated) urls.push(...masks[form].map(file => "assets/" + file));
      const [images, bird] = await Promise.all([
        Promise.all(urls.map(loadImage)),
        effects ? null : loadImage("assets/sky-crane-fad92d59.webp"),
      ]);
      if (pending !== request) return;
      if (!effects) effects = window.createSkyEffects(light, bird);
      painting.install(images);
      if (!layout(form, getComputedStyle(root))) {
        pending = null;
        return;
      }
    } catch (error) {
      if (pending !== request) return;
      console.warn("Using the static palace painting", error);
      pending = null;
      return;
    }
    pending = null;
    sync();
  }

  function sync() {
    if (!visible()) {
      stop();
      if (staticMode) showPoster();
      return;
    }
    const style = getComputedStyle(root);
    const form = style.getPropertyValue("--sky-aspect").trim();
    if (view?.form !== form) {
      if (pending?.form !== form) prepare(form, style);
      return;
    }
    pending = null;
    if (!layout(form, style)) return;
    // Allow a manual transition already using the CSS poster to finish first.
    if (!document.body.dataset.palace && document.body.dataset.skyFrom) return;
    draw(0);
    document.body.dataset.palace = painting.accelerated ? "webgl" : "canvas";
    if (!frameId) frameId = requestAnimationFrame(tick);
  }

  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    sync();
  });
  visibility.observe(banner);
  new MutationObserver(followTheme).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  new MutationObserver(() => {
    if (!document.body.dataset.skyFrom && !document.body.dataset.palace) sync();
  }).observe(document.body, { attributes: true, attributeFilter: ["data-sky-from"] });

  const content = banner.querySelector(".site-banner-content");
  const refreshText = () => effects?.measureText();
  new ResizeObserver(refreshText).observe(content);
  new MutationObserver(refreshText).observe(content, { childList: true, subtree: true });
  document.fonts.ready.then(refreshText);
  window.addEventListener("scroll", () => {
    if (running()) refreshText();
  }, { passive: true });
  window.addEventListener("resize", sync);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", event => {
    staticMode = event.matches;
    sync();
    if (staticMode) followTheme();
  });
  window.addEventListener("pagehide", () => { suspended = true; stop(); });
  window.addEventListener("pageshow", event => {
    if (event.persisted) { suspended = false; sync(); }
  });
})();
