(() => {
  const root = document.documentElement;
  const banner = document.querySelector(".home-banner");
  const controls = banner?.querySelector(".sky-controls");
  const viewer = document.querySelector(".sky-viewer");
  if (!controls || !viewer || root.dataset.scene === "lake") return;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.className = "sky-light";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);

  const motionButton = controls.querySelector("[data-sky-motion]");
  const viewButton = controls.querySelector("[data-sky-view]");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const pauseKey = "blog-sky-paused";
  const tau = 2 * Math.PI;
  const random = (low, high) => low + Math.random() * (high - low);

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
      // Height of the mist, width, drift in painting pixels per second.
      mist: [[522, 520, 13], [664, 760, -24], [805, 980, 30]],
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
      mist: [[1220, 530, 15], [1410, 670, -20], [1595, 820, 32]],
    },
  };

  let width, height, artwork, scale, left, top, night, frameInterval, skyClip;
  let stars = [];
  let embers = [];
  let trails = [];
  let nextMeteor;
  let elapsed = 0;
  let lastFrame = null;
  let requestId = 0;
  let inView = true;
  let paused = reducedMotion.matches;
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };

  // Cache soft lights and mist once. No full-frame filters or pixel reads in the loop.
  function texture(w, h, paint) {
    const tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    paint(tile.getContext("2d"));
    return tile;
  }

  function glow(color, rays = false, core = "#fff") {
    return texture(128, 128, (brush) => {
      const gradient = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, core);
      gradient.addColorStop(0.09, color + "ef");
      gradient.addColorStop(0.28, color + "69");
      gradient.addColorStop(0.58, color + "26");
      gradient.addColorStop(1, color + "00");
      brush.fillStyle = gradient;
      brush.fillRect(0, 0, 128, 128);
      if (!rays) return;
      brush.translate(64, 64);
      brush.fillStyle = "#fff";
      for (let arm = 0; arm < 4; arm++) {
        brush.beginPath();
        brush.moveTo(-3, 0);
        brush.quadraticCurveTo(-0.7, -6, 0, -63);
        brush.quadraticCurveTo(0.7, -6, 3, 0);
        brush.fill();
        brush.rotate(tau / 4);
      }
    });
  }

  function mistTexture() {
    // Successively smaller curls form the wisps along the edges of each cloud.
    return texture(384, 112, (brush) => {
      for (let octave = 0; octave < 4; octave++) {
        const radius = 42 / (2 ** octave);
        const veil = brush.createRadialGradient(0, 0, 0, 0, 0, radius);
        veil.addColorStop(0, "rgb(233 239 255 / 36%)");
        veil.addColorStop(1, "rgb(207 222 245 / 0%)");
        brush.fillStyle = veil;
        for (let i = 0; i < 52 * 2 ** octave; i++) {
          const x = random(-1, 1);
          const y = 55 + Math.sin(6 * x) * 9 + random(-17, 17) * (1 - x * x);
          brush.setTransform(1, 0, 0, 1, 192 + x * 148, y);
          brush.globalAlpha = 1 - x * x;
          brush.fillRect(-radius, -radius, radius * 2, radius * 2);
        }
      }
    });
  }

  function resetMeteors() {
    trails = [];
    nextMeteor = elapsed + 1.1;
  }

  let light;
  function prepareScene() {
    const css = getComputedStyle(root);
    const portrait = css.getPropertyValue("--sky-aspect").trim() === "portrait";
    const [artWidth, artHeight] = portrait ? [1152, 2048] : [2048, 1152];
    artwork = portrait ? landmarks.portrait : landmarks.landscape;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    scale = Math.max(width / artWidth, height / artHeight);
    left = (width - artWidth * scale) * parseFloat(css.getPropertyValue("--sky-x")) / 100;
    top = (height - artHeight * scale) * parseFloat(css.getPropertyValue("--sky-y")) / 100;
    // Clip the sky once per crop, so stars and meteor trails pass behind the eaves.
    skyClip = new Path2D();
    skyClip.moveTo(left, top);
    for (const [x, y] of artwork.skyline) skyClip.lineTo(left + x * scale, top + y * scale);
    skyClip.lineTo(left + artWidth * scale, top);
    skyClip.closePath();
    const compact = width < 760 || matchMedia("(pointer: coarse)").matches;
    frameInterval = 1000 / (compact ? 20 : 30);
    const resolution = Math.min(devicePixelRatio, compact ? 1.25 : 1.5, Math.sqrt(2400000 / (width * height)));
    canvas.width = Math.round(width * resolution);
    canvas.height = Math.round(height * resolution);
    ctx.setTransform(resolution, 0, 0, resolution, 0, 0);
    const starCount = Math.min(150, Math.round(width * height / 8000));
    stars = Array.from({ length: starCount }, () => ({
      x: random(0, width), y: random(0, height * 0.49),
      radius: random(0.55, 1.65), phase: random(0, tau), speed: random(1, 3.2),
    }));
    embers = Array.from({ length: compact ? 22 : 50 }, () => ({
      x: random(0, width), y: random(0, height), depth: random(0.3, 1),
      phase: random(0, tau), speed: random(7, 19),
    }));
    resetMeteors();
    light ??= {
      star: glow("#b5dcff", true), glint: glow("#ffe5a3", true),
      candle: glow("#ff9228", false, "#ffc364"),
      gold: glow("#ffad47"), pearl: glow("#c6e4ff"), fog: mistTexture(),
    };
  }

  function shine(sprite, x, y, radius, opacity, radiusY = radius) {
    if (opacity <= 0 || x < -radius || y < -radius || x > width + radius || y > height + radius) return;
    ctx.globalAlpha = Math.min(opacity, 1);
    ctx.drawImage(sprite, x - radius, y - radiusY, radius * 2, radiusY * 2);
  }

  function drawGlints() {
    const anchors = night ? artwork.stars : artwork.dawn;
    anchors.forEach(([x, y, size], index) => {
      const strength = (0.5 + 0.5 * Math.cos(elapsed * (1 + index % 4 * 0.24) + index * 3.8)) ** 3;
      const radius = size * scale * (0.54 + 0.56 * strength);
      shine(night ? light.star : light.glint, x * scale + left, y * scale + top, radius, 0.85 * strength);
    });
  }

  function drawPalaceLights() {
    artwork.windows.forEach(([x, y, size], index) => {
      const phase = index * 2.4;
      const warmth = 0.25 + 0.12 * Math.sin(elapsed * 1.7 + phase) + 0.05 * Math.sin(elapsed * 3.1 + index);
      shine(light.candle, x * scale + left, y * scale + top, size * scale, warmth, size * scale * 0.56);
    });
    artwork.lanterns.forEach(([x, y], index) => {
      const beat = Math.sin(2.7 * elapsed + index) + 0.5 * Math.sin(4.8 * elapsed + 5 * index);
      shine(light.gold, x * scale + left, y * scale + top, 40 * scale, 0.25 + 0.09 * beat);
    });
  }

  function illuminate() {
    ctx.globalCompositeOperation = "lighter";
    if (!night) return drawGlints();
    ctx.save();
    ctx.clip(skyClip);
    drawGlints();
    for (const star of stars) {
      const flare = (0.5 + 0.5 * Math.sin(elapsed * star.speed + star.phase)) ** 5;
      if (flare > 0.03) shine(light.star, star.x, star.y, star.radius * (3 + flare * 5), flare * 0.92);
    }
    drawMeteors();
    ctx.restore();
    drawPalaceLights();
  }

  function castMeteor(x, y) {
    const length = Math.min(470, width * 0.42);
    const angle = random(0.45, 0.75);
    trails.push({ x, y, angle, length, born: elapsed, life: random(1.1, 1.45) });
    if (trails.length > 4) trails.shift();
  }

  function drawMeteors() {
    if (elapsed > nextMeteor) {
      castMeteor(width * random(0.16, 0.62), height * random(0.28, 0.43));
      nextMeteor = elapsed + random(6, 12);
    }
    trails = trails.filter((trail) => elapsed - trail.born < trail.life);
    for (const { x, y, angle, length, born, life } of trails) {
      const t = (elapsed - born) / life;
      const power = Math.sin(Math.PI * t);
      const tail = length * 0.65 * power;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-angle);
      ctx.translate(length * (1 - t), 0);
      const streak = ctx.createLinearGradient(0, 0, Math.max(1, tail), 0);
      streak.addColorStop(0, "#ffffff");
      streak.addColorStop(0.16, "#bce6ffcf");
      streak.addColorStop(0.52, "#74b9ff70");
      streak.addColorStop(1, "#93c9ff00");
      ctx.fillStyle = streak;
      ctx.globalAlpha = power;
      ctx.beginPath();
      ctx.moveTo(0, -1.25);
      ctx.lineTo(tail, 0);
      ctx.lineTo(0, 1.25);
      ctx.fill();
      ctx.drawImage(light.pearl, -19, -19, 38, 38);
      ctx.drawImage(light.star, -9, -9, 18, 18);
      for (let i = 1; i <= 10; i++) {
        ctx.globalAlpha = power * (1 - i / 11);
        ctx.drawImage(light.pearl, i * tail * 0.07, Math.sin(i * 43) * i * t - 2, 5, 5);
      }
      ctx.restore();
    }
  }

  function drawMist() {
    ctx.globalCompositeOperation = "source-over";
    artwork.mist.forEach(([level, size, speed], index) => {
      const span = size * scale;
      const cycle = span * 1.42;
      const depth = 0.5 + 0.4 * index;
      const offset = elapsed * speed * scale + index * cycle * 0.34 + pointer.x * depth;
      const altitude = top + level * scale + pointer.y * depth;
      for (let x = offset % cycle - cycle; x < width; x += cycle) {
        const swell = Math.sin(x / cycle * 2.8 + elapsed * 0.33 + index);
        const h = span * (0.28 + 0.07 * swell);
        ctx.globalAlpha = (night ? 0.14 : 0.36) + index * 0.055;
        ctx.drawImage(light.fog, x, altitude + swell * h * 0.24 - h / 2, span, h);
      }
    });
  }

  function drawWater() {
    ctx.fillStyle = night ? "#c2e3ff" : "#fff3d6";
    for (const [x, y, drop] of artwork.falls) {
      const start = top + scale * y;
      if (start > height) continue;
      for (let line = 0; line < 8; line++) {
        // Strands accelerate beyond the lip and dissolve into the spray.
        const progress = (elapsed * (0.64 + line * 0.031) + line * 0.37 + x) % 1;
        const spread = Math.sin(x + line * 5) * (6 + progress * 3);
        ctx.globalAlpha = 0.48 * Math.sin(progress * Math.PI);
        ctx.fillRect(left + scale * (x + spread), start + progress ** 2 * drop * scale,
          1.45 * scale, (5 + 24 * progress) * scale);
      }
    }
  }

  function drawEmbers() {
    ctx.globalCompositeOperation = "lighter";
    for (const particle of embers) {
      const { phase, speed, depth } = particle;
      const progress = (particle.y / height + elapsed * speed / height) % 1;
      const x = particle.x + 22 * Math.cos(elapsed * 0.41 + phase) + pointer.x * depth;
      const y = height * (0.97 - progress * 0.77) + pointer.y * depth;
      const brightness = Math.sin(progress * Math.PI) * (0.63 + 0.36 * Math.sin(elapsed * 1.7 + phase));
      shine(night ? light.candle : light.gold, x, y, 9 * depth, brightness * 0.68);
      if (!night) shine(light.glint, x, y, 3 * depth, brightness);
    }
  }

  function paint(delta) {
    // Keep the fog, particles and their clock alive across theme changes.
    const isNight = (document.body.dataset.skyTone || root.dataset.theme) !== "light";
    if (night !== isNight) {
      night = isNight;
      resetMeteors();
    }
    elapsed += delta;
    const ease = 1 - Math.exp(-3.2 * delta);
    pointer.x += (pointer.targetX - pointer.x) * ease;
    pointer.y += (pointer.targetY - pointer.y) * ease;
    ctx.clearRect(0, 0, width, height);
    illuminate();
    drawWater();
    drawMist();
    drawEmbers();
  }

  function tick(now) {
    const delta = now - (lastFrame ?? now);
    if (lastFrame === null || delta >= frameInterval - 1) {
      paint(Math.min(delta, 120) / 1000);
      lastFrame = now;
    }
    requestId = requestAnimationFrame(tick);
  }

  function syncPlayback() {
    cancelAnimationFrame(requestId);
    lastFrame = null;
    if (!paused && !document.hidden && (inView || viewer.open)) {
      requestId = requestAnimationFrame(tick);
    }
  }

  function setLabel(button, text) {
    button.setAttribute("aria-label", text);
    button.title = text;
  }

  function refresh() {
    motionButton.toggleAttribute("data-paused", paused);
    setLabel(motionButton, paused ? "播放动效" : "暂停动效");
    if (paused) {
      canvas.width = canvas.height = 1;
    } else {
      prepareScene();
    }
    syncPlayback();
  }

  function readPreference() {
    try {
      paused = reducedMotion.matches || localStorage.getItem(pauseKey) === "1";
    } catch {
      paused = reducedMotion.matches;
    }
    refresh();
  }

  motionButton.addEventListener("click", () => {
    paused = !paused;
    try {
      if (paused) localStorage.setItem(pauseKey, "1");
      else localStorage.removeItem(pauseKey);
    } catch {
      // The current page still works in a storage-restricted browser.
    }
    refresh();
  });

  // Reparent the light layer so the animation keeps its phase in the native dialog.
  viewButton.addEventListener("click", () => {
    if (viewer.open) {
      viewer.close();
      return;
    }
    viewer.append(canvas, controls);
    setLabel(viewButton, "退出观景");
    viewer.showModal();
    viewButton.focus({ preventScroll: true });
    syncPlayback();
  });
  viewer.addEventListener("close", () => {
    document.body.prepend(canvas);
    banner.append(controls);
    setLabel(viewButton, "全屏观景");
    viewButton.focus({ preventScroll: true });
    syncPlayback();
  });

  function resetPointer() {
    pointer.targetX = pointer.targetY = 0;
  }
  for (const area of [banner, viewer]) {
    area.addEventListener("pointermove", (event) => {
      if (paused || event.pointerType !== "mouse") return;
      pointer.targetX = (event.clientX / width - 0.5) * 48;
      pointer.targetY = (event.clientY / height - 0.5) * 32;
    }, { passive: true });
    area.addEventListener("pointerleave", resetPointer);
    area.addEventListener("click", (event) => {
      if (paused || !night || event.target.closest("a, button, .site-banner-content")) return;
      castMeteor(event.clientX, event.clientY + 24);
    });
  }

  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncPlayback();
  });
  visibility.observe(banner);
  reducedMotion.addEventListener("change", readPreference);
  document.addEventListener("visibilitychange", syncPlayback);
  window.addEventListener("resize", refresh);
  controls.hidden = false;
  viewButton.hidden = typeof viewer.showModal !== "function";
  readPreference();
})();
