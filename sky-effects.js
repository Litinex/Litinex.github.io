// All effects are painted in the same source coordinates as the two exposures.
window.createSkyEffects = function createSkyEffects(canvas, bird) {
  const brush = canvas.getContext("2d");
  const tau = 2 * Math.PI;
  const limit = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const smooth = (a, b, time) => {
    const progress = limit((time - a) / (b - a));
    return progress * progress * (3 - 2 * progress);
  };
  const crane = rigCrane(bird);
  const lights = {
    star: shadeSprite(181, 218, 255, true),
    gilt: shadeSprite(255, 224, 154, true),
    gold: shadeSprite(255, 177, 72),
    ember: shadeSprite(255, 119, 37),
    silver: shadeSprite(197, 228, 255),
  };
  let sky;
  let quietAreas = [];

  // Keep moving silhouettes away from the ink, even with a longer verse.
  // Measurements are refreshed on layout changes, never per bird or per frame.
  function measureText() {
    const heading = document.querySelector("[data-hero-poem]");
    const range = document.createRange();
    range.selectNodeContents(heading);
    const fixed = document.querySelectorAll(
      ".site-header, .hero-actions > *, .hero-poem-source, [data-change-poem]",
    );
    quietAreas = [...Array.from(fixed, (node) => node.getBoundingClientRect()), ...range.getClientRects()].filter(
      (rect) => rect.width && rect.height,
    );
  }

  function clearance(x, y, size) {
    const left = (x + sky.x) * sky.scale;
    const top = (y + sky.y) * sky.scale;
    const margin = Math.min(14, 0.27 * size * sky.scale);
    let distance = Infinity;
    for (const rect of quietAreas) {
      const dx = Math.max(0, rect.left - left, left - rect.right);
      const dy = Math.max(0, rect.top - top, top - rect.bottom);
      distance = Math.min(distance, Math.hypot(dx, dy));
    }
    return smooth(margin, margin + (sky.phone ? 21 : 33), distance);
  }

  function layout(view) {
    const { w, h, art, phone } = view;
    const air = new Path2D();
    air.moveTo(0, 0);
    for (const [x, y] of art.skyline) air.lineTo(x, y);
    air.lineTo(w, 0);
    air.closePath();
    let seed = 7734;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const dust = Array.from({ length: phone ? 78 : 135 }, () => ({
      x: w * next(),
      y: h * next() * 0.59,
      r: 3 + next() * 9,
      speed: 1 + next() * 2.75,
      phase: next() * tau,
    }));
    sky = { ...view, air, dust, lights };
    measureText();
  }
  function shadeSprite(r, g, b, rays = false) {
    const a = document.createElement("canvas");
    a.width = a.height = 160;
    const c = a.getContext("2d");
    c.translate(80, 80);
    const color = (f) => "rgba(" + r + "," + g + "," + b + "," + f + ")";
    const radial = c.createRadialGradient(0, 0, 0, 0, 0, 79);
    for (const [n, f] of [
      [0, 1],
      [0.054, 0.85],
      [0.17, 0.47],
      [0.42, 0.18],
      [0.67, 0.055],
      [1, 0],
    ])
      radial.addColorStop(n, color(f));
    c.fillStyle = radial;
    c.fillRect(-80, -80, 160, 160);
    if (rays)
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2);
        const line = c.createLinearGradient(0, 0, 79, 0);
        line.addColorStop(0, "#fff");
        line.addColorStop(1, color(0));
        c.fillStyle = line;
        c.beginPath();
        c.moveTo(0, -1.8);
        c.lineTo(80, 0);
        c.lineTo(0, 1.8);
        c.fill();
      }
    return a;
  }
  function flare(c, sprite, x, y, r, alpha, ry = r) {
    if (alpha < 0.003 || r < 0.01) return;
    c.globalAlpha = limit(alpha);
    c.drawImage(sprite, x - r, y - ry, 2 * r, 2 * ry);
  }
  function glimmers(context, scene, time, night) {
    const art = scene.art,
      lights = scene.lights;
    const after = smooth(0.42, 0.91, night);
    context.save();
    context.globalCompositeOperation = "lighter";
    if (night < 0.65) {
      art.dawn.forEach(([x, y, r], i) => {
        const g = (0.5 + 0.5 * Math.cos(time * 0.92 + i * 0.64)) ** 4;
        flare(context, lights.gilt, x, y, r * (1 + g * 0.8), (0.23 + g * 0.48) * (1 - smooth(0.15, 0.65, night)));
      });
    }
    if (after > 0.002) {
      context.save();
      context.clip(scene.air);
      for (const star of scene.dust) {
        const peak = (0.5 + 0.5 * Math.sin(time * star.speed + star.phase)) ** 4;
        flare(context, lights.star, star.x, star.y, star.r * (0.48 + peak * 0.95), (0.1 + 0.79 * peak) * after);
      }
      art.stars.forEach(([x, y, r], i) => {
        const peak = (0.5 + 0.5 * Math.cos(time * (0.87 + (i % 4) * 0.18) + i * 2.4)) ** 4;
        flare(context, lights.star, x, y, r * (1.12 + peak * 0.62), (0.12 + 0.7 * peak) * after);
      });
      {
        const phase = (scene.phase - 19.4) / 1.76;
        if (phase >= 0 && phase < 1) {
          const x = scene.phone ? 905 - 555 * phase : 1130 - 615 * phase;
          const y = scene.phone ? 126 + 652 * phase : 12 + 373 * phase;
          context.save();
          context.translate(x, y);
          context.rotate(scene.phone ? -0.865 : -0.545);
          const k = Math.sin(Math.PI * phase);
          context.globalAlpha = k * after;
          const tail = context.createLinearGradient(0, 0, 400, 0);
          tail.addColorStop(0, "#fffcea");
          tail.addColorStop(0.24, "#d4eaff98");
          tail.addColorStop(1, "#b2deff00");
          context.fillStyle = tail;
          context.beginPath();
          context.moveTo(0, -1.35);
          context.lineTo(435, 0);
          context.lineTo(0, 1.35);
          context.fill();
          flare(context, lights.star, 0, 0, 31, k * after);
          context.restore();
        }
      }
      context.restore();
      art.windows.forEach(([x, y, r], i) => {
        const turn =
          0.49 +
          0.26 * ((0.37 * x) / scene.w + 0.63 * limit((y / scene.h - 0.17) / 0.54)) +
          0.025 * Math.cos(i * 5);
        const power =
          smooth(turn, turn + 0.2, night) *
          (0.17 + 0.093 * Math.sin(time * 1.72 + 2.11 * i) + 0.049 * Math.sin(3 * time + 4 * i));
        flare(context, lights.ember, x, y, r * 1.28, power, r * 0.55);
      });
      art.lanterns.forEach(([x, y], i) => {
        const power =
          smooth(0.62 + i * 0.013, 0.75 + i * 0.013, night) *
          (0.28 + 0.099 * Math.sin(time * 2.6 + i) + 0.034 * Math.cos(time * 4.8 + 2 * i));
        flare(context, lights.gold, x, y, 49, power);
        flare(context, lights.gold, x, y + 13, 67, power * 0.57, 13);
      });
    }
    context.restore();
  }
  function stream(context, scene, time, night) {
    context.save();
    context.globalCompositeOperation = "screen";
    const color =
      "rgb(" +
      Math.round(255 - 53 * night) +
      "," +
      Math.round(251 - 26 * night) +
      "," +
      Math.round(237 + 18 * night) +
      ")";
    for (const [x, y, h] of scene.art.falls) {
      context.fillStyle = color;
      for (let i = 0; i < 17; i++) {
        const f = (i * 0.31 + x * 0.034 + time * (0.64 + (i % 5) * 0.037)) % 1;
        const xx = x + 6 * Math.sin(i * 44 + x * 0.49) * (1 + f);
        const fall = y + h * (0.21 * f + 0.79 * f * f);
        context.globalAlpha = Math.sin(f * Math.PI) * (0.24 + 0.18 * Math.sin(i * 3.1));
        context.fillRect(xx, fall, 1.23 + 0.48 * Math.sin(i), 6 + f * 30);
      }
      for (let i = 0; i < 5; i++) {
        const f = (time * 0.53 + i * 0.97 + x * 0.044) % 1;
        flare(
          context,
          scene.lights.silver,
          x + (i - 2) * 20 + f * 22,
          y + h * (0.92 + f * 0.132),
          42 + 69 * f,
          0.065 * Math.sin(f * Math.PI),
          40 + 31 * f,
        );
      }
    }
    context.restore();
  }

  // Texture coordinates from the leading crane in the author's Krea 2 cloud-palace painting.
  function rigCrane(pic) {
    const make = (outline) => {
      const tile = document.createElement("canvas");
      tile.width = 110;
      tile.height = 74;
      const b = tile.getContext("2d");
      b.translate(-186, -42);
      b.clip(new Path2D(outline));
      b.drawImage(pic, 186, 42);
      return tile;
    };
    const body = make(
      "M190 79.5 L199 78.7 Q205 75.1 206 79 Q208 82 223 85 Q233 82 243 83 L251 89 L258 95 L269 101 L273 101.4 L277.5 103.7 L274 104.2 L274.5 106 L268.5 104.3 L253 96 L250 99 L248 96.6 Q243 101 232 92 Q225 88.6 219 87.2 L202 81 L190 80 Z",
    );
    const near = make(
      "M234 84 Q243 81 247 69 C258 64 278 58 280 46 L280 51 L285 49 L283 54 L286 53.4 L285 56 L288 55 L287 60 L277 68 L265.5 78 L266 80 L262 80 L264 82 L260.7 82.5 L263 84 L259 85 L260.5 87 L258 87 L259 89 L256 89 L258 92 L250 91 Z",
    );
    const far = make(
      "M228 85 Q227 77 218.7 71.8 L220.3 57 L222.6 60.5 L224.6 59.4 L225.5 63 L228 61 L227.3 64.5 L230 63 L229 66 L232.5 66.5 L231 68 L234 69 L232.2 70 L236 72 Q240 79 245 82 L240 86 Z",
    );
    return { body, near, far };
  }
  function wing(c, tile, near, angle, fold, bank) {
    const root = near ? [54, 44] : [49, 43],
      tip = near ? [95, 4] : [33, 15];
    const dx = tip[0] - root[0],
      dy = tip[1] - root[1],
      span = Math.hypot(dx, dy);
    const ux = dx / span,
      uy = dy / span;
    const a = near ? 1 : -1;
    // Project shoulder, wrist and primaries independently. The outer feathers lag the downstroke.
    const sections = [-0.25, 0.0, 0.43, 0.72, 1.2];
    const x0 = root[0],
      y0 = root[1];
    const points = [[x0, y0]];
    for (let i = 1; i < sections.length; i++) {
      const extent = (sections[i] - Math.max(0, sections[i - 1])) * span;
      const theta = angle + (i <= 2 ? 0 : fold * (i === 3 ? 0.6 : 1.15)) + a * bank;
      const depth = Math.cos(theta) * extent;
      const last = points[i - 1];
      points.push([
        last[0] + (0.19 + 0.5 * a) * depth + (near ? 0.045 : -0.034) * extent,
        last[1] - Math.sin(theta) * extent + 0.12 * a * depth,
      ]);
    }
    points[0] = [x0 - (points[2][0] - x0) * 0.58, y0 - (points[2][1] - y0) * 0.58];
    for (let i = 1; i < sections.length; i++) {
      const p = points[i - 1],
        q = points[i],
        l = sections[i - 1] * span,
        len = (sections[i] - sections[i - 1]) * span;
      const vx = (q[0] - p[0]) / len,
        vy = (q[1] - p[1]) / len;
      const hx = -uy,
        hy = ux * (0.4 + 0.6 * Math.sin(angle));
      c.save();
      c.translate(p[0], p[1]);
      c.transform(vx, vy, hx, hy, 0, 0);
      c.beginPath();
      c.rect(-0.5, -40, len + 1, 80);
      c.clip();
      c.translate(-l, 0);
      c.transform(ux, -uy, uy, ux, 0, 0);
      c.drawImage(tile, -x0, -y0);
      c.restore();
    }
  }
  function drawCrane(c, crane, x, y, size, t, seed, opacity, bank) {
    const beat = 4.4 * t + seed;
    const glide = 0.5 + 0.5 * Math.cos(0.94 * t + seed * 0.38);
    const stroke = 0.31 + 0.64 * smooth(0.1, 0.91, glide);
    const angle = 0.19 + stroke * Math.sin(beat);
    const fold = -0.37 * stroke * Math.cos(beat - 0.18);
    c.save();
    c.globalAlpha = opacity;
    c.translate(x, y - size * 0.03 * Math.sin(beat - 0.8));
    c.rotate(bank * 0.35 + 0.028 * Math.cos(beat));
    c.scale(size / 96, size / 96);
    c.translate(-55, -44);
    wing(c, crane.far, false, angle, fold, bank);
    c.drawImage(crane.body, 0, 0);
    wing(c, crane.near, true, angle, fold, bank);
    c.restore();
  }

  // The lead bird crosses the loop boundary. Its age never resets in mid-flight.
  const birds = [
    [0, 0, 1, 0],
    [0.074, -0.059, 0.73, 2.26],
    [0.12, 0.067, 0.79, 3.38],
    [0.196, -0.008, 0.54, 1.13],
    [0.231, 0.098, 0.48, 2.93],
  ];
  function drawFlock({ flightAge, night, time }) {
    if (night > 0.91 || flightAge > 11.5) return;
    const { phone, vw, vh } = sky;
    const drift = flightAge / (phone ? 7.95 : 10.85);
    brush.save();
    brush.clip(sky.air);
    for (const [dx, dy, ratio, seed] of birds) {
      const path = (phone ? 0.982 : 0.892) - drift * 1.14 + dx;
      if (path < -0.15 || path > 1.2) continue;
      const x = path * vw - sky.x;
      const y = ((phone ? 0.443 : 0.196) + 0.055 * Math.sin(4.8 * drift - 0.37) - 0.083 * drift + dy) * vh - sky.y;
      const width = (phone ? 124 : 121) * ratio * (1.2 - 0.47 * drift);
      const fade =
        smooth(0, 0.55, flightAge) *
        (1 - smooth(0.3, 0.78, night)) *
        (0.6 + 0.38 * ratio) *
        clearance(x, y, width);
      if (fade > 0.005)
        drawCrane(
          brush,
          crane,
          x,
          y + 5 * Math.sin(seed + 1.16 * time),
          width,
          flightAge,
          seed,
          fade,
          0.18 * Math.cos(0.91 * time + seed),
        );
    }
    brush.restore();
  }

  function paperLight(c, scene, x, y, size, phase, tilt, opacity, spin) {
    const flame = 0.8 + 0.1 * Math.sin(phase * 8) + 0.07 * Math.sin(phase * 13.1);
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(size, size);
    c.globalCompositeOperation = "lighter";
    flare(c, scene.lights.ember, 0, 0.2, 1.61, opacity * (0.36 + 0.12 * flame));
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = opacity;
    const rings = [
      [-0.6, 0.36],
      [-0.51, 0.422],
      [-0.3, 0.447],
      [0.06, 0.426],
      [0.36, 0.317],
      [0.53, 0.24],
    ];
    const sides = 12,
      points = rings.map(([up, r]) =>
        Array.from({ length: sides }, (_, i) => {
          const a = spin + (i * tau) / sides;
          return [r * Math.cos(a), up + 0.22 * r * Math.sin(a), Math.sin(a)];
        }),
      );
    const grad = c.createLinearGradient(0, -0.61, 0, 0.56);
    for (const [p, col] of [
      [0, "#c95329"],
      [0.1, "#f07a2d"],
      [0.38, "#ffa642"],
      [0.73, "#ffcd69"],
      [0.93, "#ffd989"],
      [1, "#ffbb58"],
    ])
      grad.addColorStop(p, col);
    const rib = (i, rev) => {
      const arr = points.map((row) => row[i]);
      return rev ? arr.reverse() : arr;
    };
    const shape = (verts) => {
      c.beginPath();
      for (const p of verts) c.lineTo(p[0], p[1]);
      c.closePath();
    };
    c.fillStyle = "#a34123";
    shape(points[0]);
    c.fill();
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      const z = (points[1][i][2] + points[1][k][2]) * 0.5;
      if (z < 0) continue;
      shape([...rib(i), ...rib(k, true)]);
      c.fillStyle = grad;
      c.fill();
      c.fillStyle = "rgba(116,25,9," + 0.43 * (1 - z) + ")";
      c.fill();
      c.strokeStyle = "rgba(131,44,18,.41)";
      c.lineWidth = 0.009;
      c.stroke();
    }
    c.beginPath();
    c.ellipse(0, 0.525, 0.235, 0.063, 0, 0, tau);
    c.fillStyle = "#94441d";
    c.fill();
    c.strokeStyle = "#ffcb6b";
    c.lineWidth = 0.019;
    c.stroke();
    c.globalCompositeOperation = "lighter";
    flare(c, scene.lights.gold, 0.012, 0.22, 0.492, opacity * flame * 0.55, 0.61);
    flare(c, scene.lights.gold, 0.0, 0.5, 0.21, opacity * flame, 0.149);
    c.globalAlpha = opacity * flame;
    c.fillStyle = "#fff8ce";
    c.beginPath();
    c.ellipse(0.01, 0.52, 0.06, 0.026, 0, 0, tau);
    c.fill();
    c.restore();
  }

  // Launch from the open space between the poem and the terrace. Farther
  // lanterns are clipped by the painted skyline and recede more quickly.
  const portraitLights = [
    [0.74, 0.641, 0.78, 0, false],
    [0.826, 0.55, 0.43, 0.39, true],
    [0.295, 0.574, 0.335, 1.14, true],
    [0.62, 0.59, 0.3, 1.95, true],
  ];
  const landscapeLights = [
    [0.498, 0.56, 0.89, 0, false],
    [0.43, 0.492, 0.44, 0.44, true],
    [0.546, 0.556, 0.41, 1.18, false],
    [0.474, 0.52, 0.27, 2.06, true],
    [0.126, 0.485, 0.26, 0.07, true],
  ];

  function drawLanterns({ night, lanternAge, time }) {
    const active = smooth(0.48, 0.87, night);
    if (active <= 0 || lanternAge < 0 || lanternAge > 15) return;
    const group = sky.phone ? portraitLights : landscapeLights;
    for (const [u, v, z, delay, far] of group) {
      const age = lanternAge - delay;
      if (age < 0 || age > 12.8) continue;
      const wind = u * 12 + v * 5 + (time - lanternAge) * 1.84;
      const depth = 1 / (1 + age * (far ? 0.116 : 0.071));
      const lift = age - 0.76 * (1 - Math.exp(-age / 0.76));
      const y = (v - lift * (0.095 + z * 0.018) * Math.pow(depth, 0.41)) * sky.vh - sky.y;
      const x =
        u * sky.vw -
        sky.x +
        ((0.013 + 0.01 * z) * sky.vw * age + Math.sin(age * 1.22 + wind) * 17 - Math.sin(wind) * 17) * depth;
      const size = z * (sky.phone ? 108 : 80) * depth * (0.91 + 0.09 * smooth(0, 0.69, age));
      const opacity =
        active * smooth(0, 0.75, age) * (1 - smooth(8.2, 12.8, age)) * (0.71 + 0.29 * z) * clearance(x, y, size);
      if (opacity < 0.005) continue;
      const roll = 0.078 * Math.sin(age * 1.72 + wind) + 0.058 + 0.036 * Math.cos(age * 2.35 + wind);
      brush.save();
      if (far) brush.clip(sky.air);
      paperLight(brush, sky, x, y, size, wind + age, roll, opacity, 0.13 * age + wind);
      brush.restore();
    }
  }

  function draw(frame) {
    const scale = sky.dpr * sky.scale;
    brush.resetTransform();
    brush.clearRect(0, 0, canvas.width, canvas.height);
    brush.setTransform(scale, 0, 0, scale, sky.x * scale, sky.y * scale);
    sky.phase = frame.phase;
    glimmers(brush, sky, frame.time, frame.night);
    stream(brush, sky, frame.time, frame.night);
    drawFlock(frame);
    drawLanterns(frame);
  }

  return { layout, draw, measureText };
};
