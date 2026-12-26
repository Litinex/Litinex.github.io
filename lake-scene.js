(() => {
  const root = document.documentElement;
  const canvas = document.querySelector(".lake-scene");
  const banner = canvas.closest(".home-banner");
  const ctx = canvas.getContext("2d");
  const small = matchMedia("(max-width: 700px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const seasons = ["spring", "summer", "autumn", "winter"];
  const preview = new URLSearchParams(location.search).get("season");
  const turnDuration = 1900;
  const tau = Math.PI * 2;
  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = value => value * value * (3 - 2 * value);
  const target = () => root.dataset.theme === "light" ? 1 : 0;

  function currentSeason() {
    if (seasons.includes(preview)) return preview;
    // March starts the cycle, with December through February sharing the last painting.
    const monthFromMarch = (new Date().getMonth() + 10) % 12;
    return seasons[Math.floor(monthFromMarch / 3)];
  }

  // Keep the animation and pointer positions in logical units, before CSS crops the painting.
  const wide = {
    width: 1536, height: 512, water: 344, reflection: 886,
    sky: new Path2D("M730 0H1000V95L965 114 925 143 888 155 852 178 830 170 807 160 788 163 730 202Z"),
    orbit: { x: 879, high: 109, low: 203, radius: 18 }
  };
  const narrow = {
    width: 888, height: 888, water: 722, reflection: 237,
    sky: new Path2D("M550 0H888V414L850 402 816 422 784 415 756 427 721 438 694 425 665 420 620 389 597 397 566 407 550 402Z"),
    orbit: { x: 738, high: 266, low: 468, radius: 21 }
  };

  let view;
  let season;
  let plates = [];
  let generation = 0;
  let light = target();
  let seconds = 0;
  let frame = 0;
  let lastTick = 0;
  let visible = false;
  let suspended = false;
  let midnightTimer;
  const ripples = [];

  // A distributed sequence keeps the landscape stable between paused frames.
  const seed = index => (index * 0.61803398875) % 1;

  function haze(x, y, width, height, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width, height);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color + "00");
    ctx.globalAlpha = alpha;
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function drawCelestialBody(day) {
    const { x, high, low, radius } = view.orbit;
    const isSun = light > 0.5;
    const altitude = Math.sin(Math.abs(light - 0.5) * Math.PI);
    const centerX = x + (isSun ? 1 : -1) * (view === wide ? 19 - altitude * 24 : 34 - altitude * 34);
    const centerY = low - (low - high) * altitude;
    const twilight = day === 1 ? 0 : Math.sin(Math.PI * day);

    ctx.save();
    if (twilight > 0) {
      haze(x, low - 36, 540, 255, "#f89377", twilight * 0.39);
      haze(x, low - 12, 241, 140, "#ffb766", twilight * 0.6);
    }
    haze(centerX, centerY, radius * 3.1, radius * 3.1,
      isSun ? "#ffbd69" : "#ffe3ac", altitude * (isSun ? 0.26 : 0.49));
    ctx.clip(view.sky);
    ctx.translate(centerX, centerY);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, tau);
    ctx.clip();
    const disk = ctx.createLinearGradient(0, -radius, 0, radius);
    disk.addColorStop(0, isSun ? "#ee743e" : "#fffdf1");
    disk.addColorStop(0.56, isSun ? "#ff9a54db" : "#fff1cd");
    disk.addColorStop(1, isSun ? "#ffb86855" : "#ffdfa3");
    ctx.fillStyle = disk;
    ctx.globalAlpha = isSun ? 0.86 : 1;
    ctx.fill();
    if (!isSun) {
      ctx.fillStyle = "#ab8764";
      ctx.globalAlpha = 0.13;
      for (let i = 1; i <= 25; i++) {
        ctx.beginPath();
        ctx.arc(Math.sin(i * 9) * 13, (seed(i) - 0.5) * 30, 1 + i % 5, 0, tau);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawBirds(day) {
    if (!day) return;
    const mobile = view === narrow;
    const flight = (seconds / 27 + 0.38) % 1;
    const left = mobile ? 595 : 672;
    const x = left + flight * (mobile ? 104 : 145);
    const y = (mobile ? 303 : 147) - flight * (mobile ? 7 : 35) + 4 * Math.sin(seconds * 0.75);
    ctx.save();
    ctx.globalAlpha = day * 0.78 * clamp(6 * Math.min(flight, 1 - flight));
    ctx.fillStyle = "#3c382e";
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(x + i * 21, y + [6, 13, -7, 0][i]);
      ctx.rotate(-0.18);
      const wing = 3 + 2.9 * Math.sin(seconds * 4.6 + i * 1.4);
      ctx.beginPath();
      ctx.moveTo(-7, -wing);
      ctx.quadraticCurveTo(-3, -wing - 0.6, 0, -1);
      ctx.quadraticCurveTo(3, -wing - 1.1, 7, -wing);
      ctx.quadraticCurveTo(3, -wing + 1.5, 0, 1.5);
      ctx.quadraticCurveTo(-3, -wing + 1.1, -7, -wing);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawMist(day) {
    const drift = Math.sin(seconds * 0.23);
    const color = day > 0.5 ? "#fffaf0" : "#98d3ef";
    const opacity = (0.15 + day * 0.33) * Math.abs(day * 2 - 1);
    const { water, reflection } = view;
    haze(reflection - 90 + drift * 95, water - 37, 194, 16, color, opacity);
    haze(reflection + 74 - drift * 57, water - 93 + drift * 3, 148, 18, color, opacity);
    haze(reflection + drift * 121, water + 4, 230, 10, color, opacity * 0.72);
  }

  function drawReflections(day) {
    const { reflection, water } = view;
    ctx.save();
    ctx.fillStyle = "#fff0ba";
    for (let i = 1; i <= 40; i++) {
      const wave = seconds * 2.1 + i * 3.5;
      const offset = (seed(i) - 0.5) * 59 + 7 * Math.sin(wave);
      const depth = (i * 19) % 119;
      if (depth > 22 && depth < 56) continue; // Keep glints off the fishing boat.
      ctx.globalAlpha = (0.5 + 0.48 * Math.sin(wave * 1.4)) * (0.72 - day * 0.21);
      ctx.fillRect(reflection + offset, water + 5 + depth, 4 + 12 * seed(i * 3), 1.25);
    }
    ctx.restore();
  }

  function drawRipples() {
    ctx.save();
    ctx.lineWidth = 1.6;
    for (const ripple of ripples) {
      for (let ring = 0; ring < 3; ring++) {
        const age = (seconds - ripple.start - ring * 0.25) / 2.1;
        if (age <= 0 || age >= 1) continue;
        const radius = 3 + 82 * (2 * age - age * age);
        ctx.globalAlpha = 0.82 * (1 - age);
        ctx.beginPath();
        ctx.ellipse(ripple.x, ripple.y, radius, radius * 0.16, 0, 0, tau);
        ctx.strokeStyle = "#fff8da";
        ctx.stroke();
        ctx.translate(0, 1.8);
        ctx.strokeStyle = "rgba(24, 67, 78, 0.55)";
        ctx.stroke();
        ctx.translate(0, -1.8);
      }
    }
    ctx.restore();
    while (ripples.length && seconds - ripples[0].start > 2.6) ripples.shift();
  }

  function drawSnow() {
    ctx.save();
    ctx.fillStyle = "#fff";
    for (let i = 1; i <= 92; i++) {
      const depth = seed(i * 19);
      const y = (seed(i * 5) * view.height + seconds * (14 + 30 * depth)) % view.height;
      const x = view.width * (0.27 + seed(i) * 0.76) + 17 * Math.sin(seconds * 0.8 + i) - y * 0.1;
      ctx.globalAlpha = (0.32 + depth * 0.57) * clamp((view.water + 50 - y) / 70);
      ctx.beginPath();
      ctx.arc(x, y, 0.7 + depth * depth * 1.9, 0, tau);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawLeaves() {
    const spring = season === "spring";
    ctx.save();
    for (let i = 1; i <= 15; i++) {
      const fall = (seed(i * 7) + seconds * (0.085 + 0.05 * seed(i))) % 1;
      const phase = i * 35 + fall * 10;
      const x = view.width * (0.74 + seed(i) * 0.29) - fall * 175 + 19 * Math.sin(phase);
      const y = view.water - (1 - fall) * (115 + seed(i * 4) * 103) + 63 * fall;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.9 * Math.sin(phase) - 0.48);
      ctx.globalAlpha = 0.88 * clamp(5 * Math.min(fall, 1 - fall));
      ctx.fillStyle = spring ? (i % 2 ? "#f5a2b7" : "#ffe2dd") : (i % 2 ? "#cf5522" : "#f4ad42");
      ctx.beginPath();
      ctx.ellipse(0, 0, spring ? 3.8 : 5.2, 0.7 + 1.6 * Math.abs(Math.cos(phase)), 0, 0, tau);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawStars(night) {
    if (!night || season === "winter") return;
    ctx.save();
    ctx.fillStyle = "#fff9e7";
    for (let i = 1; i <= 32; i++) {
      const x = view.width * (0.21 + 0.47 * seed(i));
      const y = view.orbit.high * (0.18 + 0.93 * seed(i * 13));
      ctx.globalAlpha = night * (0.51 + 0.31 * Math.sin(seconds * 0.85 + i));
      ctx.beginPath();
      ctx.arc(x, y, 0.55 + seed(i * 5) * 0.63, 0, tau);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFireflies(night) {
    if (!night) return;
    for (let i = 1; i <= 17; i++) {
      const pulse = 0.5 + 0.5 * Math.sin(i * 13 + seconds * 2);
      const x = (0.56 + seed(i) * 0.4) * view.width + 12 * Math.sin(i + seconds);
      const y = view.water + 26 - seed(3 * i) * 94 + 9 * Math.cos(i * 7 + seconds * 0.75);
      haze(x, y, 7, 7, "#eaff80", night * pulse * 0.38);
      haze(x, y, 2, 2, "#ffffc2", night * pulse);
    }
  }

  function syncPaper(day) {
    const tone = day >= 0.48 ? "light" : "dark";
    const sky = light === 0 || light === 1 ? tone : "twilight";
    if (canvas.dataset.sky !== sky) canvas.dataset.sky = sky;
    if (document.body.dataset.tone !== tone) document.body.dataset.tone = tone;

    // The header, page and article list share one paper color, including the
    // edge of the painting where its transparency fades to the page.
    if (sky === "twilight") {
      const white = (ease(day) * 100).toFixed(1);
      document.body.style.setProperty("--bg", "color-mix(in srgb, #fbfaf6 " + white + "%, #0d1c21)");
    } else if (document.body.style.getPropertyValue("--bg")) {
      document.body.style.removeProperty("--bg");
    }
  }

  function render() {
    const day = ease(clamp((light - 0.14) / 0.72));
    if (day < 1) ctx.drawImage(plates[0], 0, 0, view.width, view.height);
    if (day > 0) {
      ctx.globalAlpha = day;
      ctx.drawImage(plates[1], 0, 0, view.width, view.height);
      ctx.globalAlpha = 1;
    }

    drawStars(1 - day);
    drawCelestialBody(day);
    drawBirds(ease(clamp((day - 0.45) / 0.55)));
    drawMist(day);
    drawReflections(day);
    if (season === "winter") drawSnow();
    else if (season === "summer") drawFireflies(1 - day);
    else drawLeaves();
    if (ripples.length) drawRipples();

    syncPaper(day);
  }

  function canMove() {
    return visible && !suspended && !reduced.matches && !document.hidden &&
      !root.classList.contains("music-shell-active") &&
      window.frameElement?.getAttribute("aria-hidden") !== "true";
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const next = target();
    const changing = plates[next] && light !== next;
    const elapsed = now - lastTick;
    // Limit idle scenery only. Ripples and theme changes follow the display.
    if (!changing && !ripples.length && elapsed < 1000 / 24 - 1) return;
    lastTick = now;
    seconds += Math.min(elapsed, 100) / 1000;
    if (changing) light = clamp(light + (next ? 1 : -1) * elapsed / turnDuration);
    render();
  }

  function updateMotion() {
    if (!view) return;
    if (canMove()) {
      if (!frame) {
        lastTick = performance.now();
        frame = requestAnimationFrame(tick);
      }
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      ripples.length = 0;
      if (plates[target()]) light = target();
    }
    canvas.dataset.running = String(Boolean(frame));
    render();
  }

  function useStaticLake() {
    cancelAnimationFrame(frame);
    frame = 0;
    view = null;
    plates = [];
    delete root.dataset.lake;
    delete document.body.dataset.tone;
    document.body.style.removeProperty("--bg");
    canvas.dataset.running = "false";
  }

  async function refresh() {
    const request = ++generation;
    const nextView = small.matches ? narrow : wide;
    const nextSeason = currentSeason();
    const next = target();
    const replaceView = nextView !== view || nextSeason !== season;
    if (!replaceView && plates[next]) {
      updateMotion();
      return;
    }

    const image = new Image();
    image.fetchPriority = "high";
    image.src = "assets/lake-" + nextSeason + "-" + (next ? "light" : "dark") +
      (nextView === narrow ? "-mobile" : "") + "-v2.webp";
    try {
      await image.decode();
    } catch {
      if (request === generation) useStaticLake();
      return;
    }
    // A second click or a phone rotation can finish before the previous image decodes.
    if (request !== generation) return;
    if (replaceView) {
      plates = [];
      view = nextView;
      season = nextSeason;
      light = next;
      // Draw the painting at its native resolution, with the same scale for every effect.
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      ctx.setTransform(canvas.width / view.width, 0, 0, canvas.height / view.height, 0, 0);
      canvas.dataset.season = season;
      ripples.length = 0;
    }
    plates[next] = image;
    root.dataset.lake = "ready";
    updateMotion();
  }

  function checkCalendar() {
    clearTimeout(midnightTimer);
    refresh();
    if (seasons.includes(preview) || suspended || document.hidden) return;
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    midnightTimer = setTimeout(checkCalendar, midnight - now + 100);
  }

  function touchWater(event) {
    if (!view || !canMove() || event.target.closest("a, button")) return;
    // Map screen coordinates through the same cover scale and crop used in CSS.
    const rect = canvas.getBoundingClientRect();
    const scale = Math.max(rect.width / view.width, rect.height / view.height);
    const [left, top] = getComputedStyle(canvas).objectPosition.split(" ").map(parseFloat);
    const x = (event.clientX - rect.left - (rect.width - view.width * scale) * left / 100) / scale;
    const y = (event.clientY - rect.top - (rect.height - view.height * scale) * top / 100) / scale;
    if (y < view.water || x < 0 || x > view.width * 0.9) return;
    if (x > view.width * (view === narrow ? 0.53 : 0.71) && y < view.water + 45) return;
    if (ripples.length === 5) ripples.shift();
    ripples.push({ x, y, start: seconds });
  }

  if (!ctx) {
    useStaticLake();
    return;
  }
  banner.addEventListener("click", touchWater);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateMotion();
  }).observe(canvas);
  new MutationObserver(refresh).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  new MutationObserver(updateMotion).observe(root, { attributes: true, attributeFilter: ["class"] });
  if (window.frameElement) {
    new MutationObserver(updateMotion).observe(window.frameElement, { attributes: true, attributeFilter: ["aria-hidden"] });
  }
  small.addEventListener("change", refresh);
  reduced.addEventListener("change", updateMotion);
  document.addEventListener("visibilitychange", () => {
    updateMotion();
    checkCalendar();
  });
  window.addEventListener("pagehide", () => {
    suspended = true;
    clearTimeout(midnightTimer);
    updateMotion();
  });
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    suspended = false;
    checkCalendar();
  });
  checkCalendar();
})();
