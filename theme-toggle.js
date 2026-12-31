(() => {
  const storageKey = "blog-theme";
  const root = document.documentElement;
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const portrait = window.matchMedia("(max-aspect-ratio: 9/10)");
  const assetBase = document.currentScript?.src || document.baseURI;
  const namespace = "http://www.w3.org/2000/svg";
  // One fixed name plus aria-checked keeps the switch semantics unambiguous.
  const label = "浅色外观";
  const themeColors = { dark: "#111318", light: "#edf0f4" };
  const titles = {
    light: "当前是浅色外观，点击切换到暗色",
    dark: "当前是暗色外观，点击切换到浅色",
  };

  function getStoredTheme() {
    try {
      const stored = localStorage.getItem(storageKey);
      return stored === "light" || stored === "dark" ? stored : "";
    } catch (error) {
      return "";
    }
  }

  const initialTheme = getStoredTheme() || root.dataset.theme ||
    (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  const initialPosition = initialTheme === "light" ? 1 : 0;
  const motion = { position: initialPosition, velocity: 0, target: initialPosition, frameId: 0, lastTime: 0 };
  const pixelMotion = { position: initialPosition, velocity: 0, target: initialPosition };
  let appliedTheme = initialTheme;
  let button = null;
  let pixels = [];

  // A 9x9 lattice keeps every dot visible at the control's real size; the
  // 13x13 grid it replaced rendered each square under a pixel wide.
  const gridSize = 9;
  const gridScale = gridSize / 13;

  function shapePoints(shape) {
    const points = [];
    const center = (gridSize + 1) / 2;
    for (let row = 1; row <= gridSize; row += 1) {
      for (let column = 1; column <= gridSize; column += 1) {
        const x = column - center;
        const y = row - center;
        const distance = Math.hypot(x, y);
        const rayDistance = Math.abs(Math.sin(Math.atan2(y, x) * 4));
        // Float equality is brittle here; treat the ring as a thin band instead.
        const ring = Math.abs(distance - 3 * gridScale) < 0.05;
        const visible = shape === "moon"
          ? distance < 5.8 * gridScale &&
            Math.hypot(x - 3 * gridScale, y + 2 * gridScale) > 5.2 * gridScale
          : distance < 2.9 * gridScale || ring ||
            (distance > 4.2 * gridScale && distance < 6.3 * gridScale && rayDistance < 0.36);
        if (visible) points.push({ x: column * 2 + 1, y: row * 2 + 1 });
      }
    }
    return points;
  }

  function pairPixels(moon, sun) {
    const candidates = moon.flatMap((from, moonIndex) => sun.map((to, sunIndex) => ({
      from, to, moonIndex, sunIndex, distance: Math.hypot(to.x - from.x, to.y - from.y),
    })));
    candidates.sort((a, b) => a.distance - b.distance);
    const usedMoon = new Set();
    const usedSun = new Set();
    const pairs = [];
    for (const candidate of candidates) {
      if (usedMoon.has(candidate.moonIndex) || usedSun.has(candidate.sunIndex)) continue;
      usedMoon.add(candidate.moonIndex);
      usedSun.add(candidate.sunIndex);
      pairs.push(candidate);
      if (pairs.length === moon.length) break;
    }
    return pairs;
  }

  function createPixels(svg) {
    // Equal endpoint counts let every square keep its identity during reversal.
    return pairPixels(shapePoints("moon"), shapePoints("sun")).map((pair, index) => {
      const dot = document.createElementNS(namespace, "rect");
      dot.setAttribute("width", "1.35");
      dot.setAttribute("height", "1.35");
      dot.setAttribute("rx", "0.2");
      svg.appendChild(dot);
      const direction = pair.distance ? Math.atan2(pair.to.y - pair.from.y, pair.to.x - pair.from.x) : index * 2.4;
      const bend = pair.distance ? (index % 2 ? 1 : -1) * 2.2 : 0.8;
      return { ...pair, dot, arcX: -Math.sin(direction) * bend, arcY: Math.cos(direction) * bend, delay: index % 7 * 0.018 };
    });
  }

  function renderPixels(progress) {
    pixels.forEach((pixel) => {
      const local = Math.min(1, Math.max(0, (progress - pixel.delay) / (1 - pixel.delay)));
      const eased = local * local * (3 - 2 * local);
      const arc = 4 * eased * (1 - eased);
      const x = pixel.from.x + (pixel.to.x - pixel.from.x) * eased + pixel.arcX * arc;
      const y = pixel.from.y + (pixel.to.y - pixel.from.y) * eased + pixel.arcY * arc;
      pixel.dot.setAttribute("transform", `translate(${x.toFixed(3)} ${y.toFixed(3)})`);
    });
  }

  function renderMotion() {
    if (!button) return;
    button.style.setProperty("--toggle-position", motion.position.toFixed(5));
    renderPixels(Math.min(1, Math.max(0, pixelMotion.position)));
  }

  function settleMotion() {
    if (motion.frameId) window.cancelAnimationFrame(motion.frameId);
    motion.frameId = 0;
    motion.position = motion.target;
    motion.velocity = 0;
    pixelMotion.position = pixelMotion.target;
    pixelMotion.velocity = 0;
    renderMotion();
  }

  function advanceSpring(state, elapsed, frequency, dampingRatio) {
    const decayRate = frequency * dampingRatio;
    const dampedFrequency = frequency * Math.sqrt(1 - dampingRatio ** 2);
    const displacement = state.position - state.target;
    const decay = Math.exp(-decayRate * elapsed);
    const cosine = Math.cos(dampedFrequency * elapsed);
    const sine = Math.sin(dampedFrequency * elapsed);
    // Exact integration preserves velocity and stays stable at any refresh rate.
    state.position = state.target + decay * (
      displacement * cosine + (state.velocity + decayRate * displacement) / dampedFrequency * sine
    );
    state.velocity = decay * (
      state.velocity * cosine - (decayRate * state.velocity + frequency ** 2 * displacement) / dampedFrequency * sine
    );
  }

  function isAtRest(state) {
    return Math.abs(state.position - state.target) < 0.0005 && Math.abs(state.velocity) < 0.005;
  }

  function animateMotion(timestamp) {
    motion.frameId = 0;
    // Cap the step so a throttled tab slows the motion instead of teleporting it.
    const elapsed = Math.min(0.05, Math.max(0, (timestamp - motion.lastTime) / 1000));
    motion.lastTime = timestamp;
    if (sky?.ready) advanceSky(elapsed);
    advanceSpring(motion, elapsed, 18, 0.86);
    // The pixels finish more slowly so the rearrangement remains visible.
    advanceSpring(pixelMotion, elapsed, 10, 0.92);
    if (isAtRest(motion) && isAtRest(pixelMotion)) {
      settleMotion();
      if (!sky?.ready) return;
    } else {
      renderMotion();
    }
    motion.frameId = window.requestAnimationFrame(animateMotion);
  }

  function startMotion() {
    if (motion.frameId) return;
    motion.lastTime = performance.now();
    motion.frameId = window.requestAnimationFrame(animateMotion);
  }

  let sky = null;
  let preparedPainting = null;

  function skyLayer(tone) {
    const layer = document.createElement("div");
    layer.className = "sky-layer";
    layer.dataset.skyTone = tone;
    layer.setAttribute("aria-hidden", "true");
    return layer;
  }

  function finishSky() {
    if (!sky) return;
    if (sky.light?.parentNode === sky.night || sky.light?.parentNode === sky.day) {
      document.body.prepend(sky.light);
    }
    sky.day.remove();
    sky.night.remove();
    delete document.body.dataset.skyFrom;
    delete document.body.dataset.skyTone;
    sky.light?.style.removeProperty("opacity");
    sky = null;
  }

  function drawSky() {
    const { start, position, day, night, light, effects } = sky;
    const daylight = Math.min(1, Math.max(0, position));
    day.style.opacity = daylight;
    const time = Math.abs(daylight - start) * 1000;
    for (const effect of effects ?? []) effect.currentTime = time;
    // Exchange stars and highlights while their canvas is transparent.
    if (light) light.style.opacity = Math.abs(2 * daylight - 1);
    const tone = daylight < 0.5 ? "dark" : "light";
    // Once the ink matches the destination, inherit from the root again.
    // A theme sync from another page then changes the ink and glass together.
    const override = tone === appliedTheme ? "" : tone;
    if (document.body.dataset.skyTone === override) return;
    document.body.dataset.skyTone = override;
    const activeLayer = tone === "dark" ? night : day;
    if (light && light.parentNode !== activeLayer && !light.closest("dialog")) activeLayer.append(light);
  }

  function advanceSky(elapsed) {
    // The first paint installs paused keyframes at the current exposure. Read
    // them once on a frame, without forcing a layout inside the click handler.
    sky.effects ??= document.getAnimations().filter((effect) => effect.animationName?.startsWith("sky-"));
    // A second click changes the destination without throwing away velocity.
    advanceSpring(sky, elapsed, 7.8, 0.9);
    if (Math.abs(sky.position - sky.target) < 1 / 255 && Math.abs(sky.velocity) < 0.08) {
      finishSky();
      return;
    }
    drawSky();
  }

  function preparePainting(theme) {
    // Warm just the other exposure on pointer or keyboard intent. Styles and
    // scripts live beside one another even when the article is in posts/.
    if (preparedPainting?.theme === theme) return preparedPainting.ready;
    const property = theme === "light" ? "--day-painting" : "--night-painting";
    const background = getComputedStyle(root).getPropertyValue(property).trim();
    const source = background.match(/^url\("(.+)"\)$/)?.[1];
    if (!source) return;
    const image = new Image();
    image.src = new URL(source, assetBase).href;
    const ready = image.decode().catch(() => {
      // Fade to the layer's fallback color and allow a retry next time.
      if (preparedPainting?.image === image) preparedPainting = null;
    });
    preparedPainting = { theme, image, ready };
    return ready;
  }

  async function transitionSky(from, to, ready) {
    const target = to === "light" ? 1 : 0;
    if (sky) {
      sky.target = target;
      if (sky.position === target) finishSky();
      else drawSky();
      return;
    }

    const start = from === "light" ? 1 : 0;
    const transition = {
      day: skyLayer("light"), night: skyLayer("dark"),
      light: document.querySelector(".sky-light"),
      start, position: start, target, velocity: 0, ready: false, effects: null,
    };
    sky = transition;
    document.body.dataset.skyFrom = from;
    document.body.prepend(sky.night, sky.day);
    drawSky();

    await ready;
    // A second click can cancel this switch while the image decodes.
    if (sky !== transition) return;
    sky.ready = true;
    startMotion();
  }

  function applyTheme(theme, { animate = false } = {}) {
    const previous = appliedTheme;
    appliedTheme = theme === "light" ? "light" : "dark";
    const isLight = appliedTheme === "light";
    const moving = animate && !reducedMotion.matches && !document.hidden;
    const changeSky = moving && previous !== appliedTheme && root.dataset.scene !== "lake";
    // Resolve the responsive URL before invalidating the whole theme.
    const painting = changeSky && !sky ? preparePainting(appliedTheme) : null;
    // Writing the same value back would only re-trigger the mutation observer.
    if (root.dataset.theme !== appliedTheme) root.dataset.theme = appliedTheme;
    if (metaThemeColor) metaThemeColor.content = themeColors[appliedTheme];
    if (button) {
      button.setAttribute("aria-checked", String(isLight));
      button.title = isLight ? titles.light : titles.dark;
    }
    motion.target = isLight ? 1 : 0;
    pixelMotion.target = motion.target;
    if (!moving) {
      stopMotion();
      return;
    }
    startMotion();
    if (changeSky) transitionSky(previous, appliedTheme, painting);
  }

  function mount() {
    const target = document.querySelector(".header-actions") || document.querySelector(".article-toolbar");
    if (!target || target.querySelector("[data-theme-toggle]")) return;
    button = document.createElement("button");
    button.className = "theme-toggle";
    button.type = "button";
    button.setAttribute("data-theme-toggle", "");
    button.setAttribute("role", "switch");
    button.setAttribute("aria-label", label);
    button.innerHTML = `<span class="theme-toggle-track" aria-hidden="true"><span class="theme-toggle-thumb"><svg class="theme-toggle-pixels" viewBox="0 0 24 24"></svg></span></span>`;
    pixels = createPixels(button.querySelector("svg"));
    target.appendChild(button);
    applyTheme(appliedTheme);

    function warmAlternate() {
      if (!sky && !reducedMotion.matches && root.dataset.scene !== "lake") {
        preparePainting(appliedTheme === "light" ? "dark" : "light");
      }
    }
    button.addEventListener("pointerenter", warmAlternate);
    button.addEventListener("focus", warmAlternate);
    button.addEventListener("click", () => {
      const nextTheme = appliedTheme === "light" ? "dark" : "light";
      try {
        localStorage.setItem(storageKey, nextTheme);
      } catch (error) {
        // Reading and toggling remain available when storage is blocked.
      }
      applyTheme(nextTheme, { animate: true });
    });

    // The continuous-music shell also changes this document's theme from its iframe.
    new MutationObserver(() => {
      if (root.dataset.theme !== appliedTheme) applyTheme(root.dataset.theme);
    }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  }

  function stopMotion() {
    finishSky();
    settleMotion();
  }

  portrait.addEventListener("change", () => {
    preparedPainting = null;
    finishSky();
  });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) stopMotion();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopMotion();
  });
  window.addEventListener("pagehide", stopMotion);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) applyTheme(getStoredTheme() || appliedTheme);
  });
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey && (event.newValue === "light" || event.newValue === "dark")) {
      applyTheme(event.newValue);
    }
  });
  applyTheme(initialTheme);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
})();
