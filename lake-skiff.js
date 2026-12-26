// The landscape is a single painting. Fill the old boat's footprint once per
// image with water from either side at the same depth, keeping the horizon intact.
window.createLakeSkiff = function createLakeSkiff() {
  const clamp = value => Math.max(0, Math.min(1, value));
  const smooth = value => {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  };

  function prepare(image, origin) {
    const backdrop = document.createElement("canvas");
    backdrop.width = image.naturalWidth;
    backdrop.height = image.naturalHeight;
    const paint = backdrop.getContext("2d");
    paint.drawImage(image, 0, 0);

    // In the 2x painting, the patch covers (672,352)–(1072,452).
    // Its middle contains the baked-in rod, boat and reflection. Mirror
    // the untouched 210px / 203px banks of water inward and feather the join.
    const patch = document.createElement("canvas");
    patch.width = 800;
    patch.height = 200;
    const water = patch.getContext("2d", { willReadFrequently: true });
    const left = (672 + origin.x) * 2;
    const top = (352 + origin.y) * 2;
    water.drawImage(image, -left, -top);
    const region = water.getImageData(0, 0, patch.width, patch.height);
    const pixels = region.data;
    const first = 210;
    const last = 596;
    for (let row = 0; row < patch.height; row++) {
      const vertical = smooth(row / 20) * smooth((patch.height - row) / 56);
      const start = row * patch.width * 4;
      for (let column = first; column < last; column++) {
        const opacity = vertical * smooth((column - first) / 48) * smooth((last - column) / 48);
        const mix = smooth((column - first) / (last - first));
        const fromLeft = start + Math.round(first - 1 - (column - first) * 0.52) * 4;
        const fromRight = start + Math.round(last + 1 + (last - column) * 0.52) * 4;
        for (let channel = 0; channel < 3; channel++) {
          const i = start + column * 4 + channel;
          const tone = pixels[fromLeft + channel] * (1 - mix) + pixels[fromRight + channel] * mix;
          pixels[i] += (tone - pixels[i]) * opacity;
        }
      }
    }
    water.putImageData(region, 0, 0);
    paint.drawImage(patch, left, top);
    return backdrop;
  }

  // The small transparent stage lets the reflection follow every joint and
  // the rocking hull without reading pixels from the display canvas per frame.
  const stage = document.createElement("canvas");
  stage.width = 392;
  stage.height = 208;
  const ink = stage.getContext("2d");
  ink.setTransform(2, 0, 0, 2, 252, 176);
  ink.lineJoin = "round";
  ink.lineCap = "round";
  const outline = "#261e19";
  const paths = new Map();

  function brush(shape, fill, stroke = outline, width = 0.9) {
    if (!paths.has(shape)) paths.set(shape, new Path2D(shape));
    const path = paths.get(shape);
    if (fill) {
      ink.fillStyle = fill;
      ink.fill(path);
    }
    if (stroke) {
      ink.strokeStyle = stroke;
      ink.lineWidth = width;
      ink.stroke(path);
    }
  }

  function line(x, y, endX, endY, color, width) {
    ink.beginPath();
    ink.moveTo(x, y);
    ink.lineTo(endX, endY);
    ink.strokeStyle = color;
    ink.lineWidth = width;
    ink.stroke();
  }

  function hull(day) {
    // Bamboo awning, ribs, rolled reed edge and the recessed entrance.
    const bamboo = ink.createLinearGradient(0, -22, 0, -6);
    bamboo.addColorStop(0, "#573a26");
    bamboo.addColorStop(0.17, "#efc786");
    bamboo.addColorStop(0.52, "#a87436");
    bamboo.addColorStop(1, "#38291e");
    brush("M2 -5 Q2 -21 10 -21 L27 -22 Q36 -22 36 -7Z", bamboo);
    brush("M6 -20 Q13 -21 14 -7 L33 -8 Q34 -17 28 -21Z", "#f1c07966", null);
    for (let i = 0; i < 6; i++) {
      ink.save();
      ink.translate(i * 3.55, -i * 0.18);
      brush("M9 -20 Q14 -18 14 -6", null, "#462f21", 0.8);
      brush("M10 -20 Q14 -17 15 -9", null, "#fbe3a2", 0.48);
      ink.restore();
    }
    brush("M3 -6 Q3 -20 8 -20 Q14 -19 13 -6Z", "#281e18");
    brush("M2 -6 Q1 -25 11 -21 L28 -22", null, "#ffe2ae", 0.85);
    ink.save();
    ink.globalAlpha = (1 - day) * 0.48;
    brush("M2 -5 Q2 -21 10 -21 L27 -22 Q36 -22 36 -7Z", "#151e2a", null);
    ink.restore();
    brush("M-49 -7 Q-9 -3 45 -10 L52 -12 Q47 -6 36 -2 Q3 1 -38 0 Q-47 -2 -55 -9Z", "#493324");
    brush("M-50 -7 Q-13 -1 50 -11", null, "#e9bc80", 1.2);
    brush("M-48 -5 Q-10 1 47 -8 M-35 -1 Q6 1 37 -3", null, "#191c1a", 1.3);
    brush("M-31 -3 Q-10 -1 23 -4", null, "#b07845", 0.55);
  }

  function lantern(day) {
    if (day === 1) return;
    ink.save();
    ink.globalAlpha = 1 - day;
    const glow = ink.createRadialGradient(8, -12, 1, 8, -12, 16);
    glow.addColorStop(0, "#ffdb83");
    glow.addColorStop(0.3, "#ff8811a6");
    glow.addColorStop(1, "#ffaa0000");
    ink.fillStyle = glow;
    ink.fillRect(-8, -28, 32, 32);
    brush("M5 -10 Q4 -17 8 -17 Q12 -17 11 -10 Q8 -8 5 -10Z", "#fff5ba", "#fbaf48", 1.2);
    ink.restore();
  }

  function angler(lift, nod, day) {
    const robe = day > 0.45 ? "#bd4423" : "#8e2e1b";
    brush("M-34 -6 Q-25 -15 -15 -11 L-11 -6Z", "#693023");
    ink.save();
    ink.translate(-14, -6 - lift * 2);
    ink.rotate(0.34 * lift + nod);
    // The seated hip stays planted while the shoulders and hat lean back.
    brush("M-7 -11 Q-4 -17 0 -12 Q4 -10 5 0 L-8 0 Q-6 -5 -7 -11Z", robe);
    brush("M-5 -11 Q-1 -13 2 -5 L-3 -7Z", "#ff9964", null);
    brush("M-2 -6 L1 -1 M-7 -3 L-2 -1", null, "#4c2116", 0.7);
    ink.translate(-4, -14);
    ink.rotate(-0.25 * lift);
    brush("M-4 -4 L3 -4 L2 2 L0 4 L-4 2 L-5 0Z", "#ba7744");
    brush("M-4 -2 L3 -3 Q4 2 0 3 L0 -1Z", "#37251c", null);
    brush("M-9 -3 Q-5 -5 -1 -9 L1 -9 Q5 -5 9 -4 Q4 -2 -9 -3Z", "#d59a47");
    brush("M-8 -4 L0 -8 L-3 -4 M1 -8 L5 -4", null, "#ffe299", 0.7);
    brush("M-4 1 Q-3 4 0 4 L-4 6Z", "#594531", null);
    line(-3.6, -0.6, -3.1, -0.7, outline, 0.85);
    ink.restore();

    // Two arm segments meet at the elbow, with the wrist driving the rod.
    const wristX = -25 + lift * 7;
    const wristY = -14 - lift * 11 + nod * 8;
    const elbowX = -17 + lift * 5;
    const elbowY = -10 - lift * 9;
    for (const [width, color] of [[5.6, outline], [3.9, robe]]) {
      line(-16 + lift * 3, -16, elbowX, elbowY, color, width);
      line(elbowX, elbowY, wristX, wristY, color, width);
    }
    line(elbowX - 1, elbowY - 1, wristX, wristY - 1, "#ed8653", 0.7);
    line(wristX, wristY, wristX - 1, wristY - 1, "#edb477", 2.4);
    return { x: wristX, y: wristY };
  }

  function fishingLine(wrist, lift, flick, day) {
    const angle = 0.41 + 0.72 * lift + flick * 0.15;
    const tipX = wrist.x - 43 * Math.cos(angle);
    const tipY = wrist.y - 43 * Math.sin(angle);
    const bend = 1.6 + lift * 6 - flick * 5;
    ink.beginPath();
    ink.moveTo(wrist.x + 6 * Math.cos(angle), wrist.y + 6 * Math.sin(angle));
    ink.quadraticCurveTo((wrist.x + tipX) / 2, (wrist.y + tipY) / 2 - bend, tipX, tipY);
    ink.lineWidth = 1.15;
    ink.strokeStyle = day > 0.5 ? "#402d1c" : "#e7bb71";
    ink.stroke();

    const floatX = -75 + lift * 22 - flick * 14;
    const floatY = 1 - lift * 22 - flick * 8;
    ink.beginPath();
    ink.moveTo(tipX, tipY);
    ink.quadraticCurveTo(tipX, (floatY + tipY) / 2, floatX, floatY);
    ink.lineWidth = 0.63;
    ink.strokeStyle = day > 0.5 ? "#44382cbd" : "#ffe1a6b5";
    ink.stroke();
    line(floatX, floatY, floatX, floatY - 2, "#ce5826", 1.7);
  }

  function leapingFish(elapsed) {
    const t = (elapsed - 0.28) / 0.92;
    if (t <= 0 || t >= 1) return;
    ink.save();
    ink.beginPath();
    ink.rect(-126, -50, 80, 51);
    ink.clip();
    ink.translate(-74 - 38 * t, 3 - 116 * t * (1 - t));
    ink.rotate(Math.atan2(116 * (1 - 2 * t), 38));
    brush("M-9 0 Q-4 -7 5 -1 L8 1 Q-3 5 -9 0Z", "#ed8933", "#853f20", 0.75);
    brush("M-7 0 Q-3 3 4 1 Q-2 1 -5 -1Z", "#ffe6b1", null);
    brush("M-3 -3 L0 -6 L3 -2Z", "#b8481e", null);
    line(-6, -1, -5.8, -1, outline, 1.2);
    ink.translate(6, 0);
    ink.rotate(Math.sin(t * 20) * 0.55);
    brush("M0 0 Q5 -2 7 -5 L6 0 L7 4 Q3 3 0 0Z", "#d25c26", "#82391d", 0.55);
    ink.restore();
  }

  function splash(ctx, x, time) {
    if (time <= 0 || time > 1.2) return;
    ctx.save();
    ctx.translate(x, 0);
    ctx.globalAlpha = 0.85 * (1 - time / 1.2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#fff3ca";
    ctx.beginPath();
    ctx.ellipse(0, 0, 3 + 26 * time, 0.8 + 4 * time, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fff9e8";
    for (let i = 0; i < 9; i++) {
      const y = time * (160 * time - 54 - (i * 23) % 42);
      if (y > 0) continue;
      ctx.beginPath();
      ctx.ellipse(time * (i - 4) * 11, y, 0.8, 1.35, i - 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function reflection(ctx, seconds, night) {
    ctx.save();
    // Broken horizontal strokes leave slivers of the original water showing.
    for (let i = 0; i < 17; i++) {
      const dx = (0.8 + i * 0.24) * Math.sin(i * 7.3 + seconds * 2.1);
      ctx.globalAlpha = (0.49 - i * 0.024) * (0.8 + 0.2 * Math.sin(4 * i + seconds));
      ctx.drawImage(stage, 120, 172 - i * 4, 264, 4, -66 + dx, 1 + i * 1.55, 132, 1.22);
    }
    ctx.fillStyle = "#ffbd54";
    for (let i = 0; i < 20; i++) {
      ctx.globalAlpha = night * (0.65 - 0.03 * i);
      ctx.fillRect(3 + Math.sin(i * 7 + seconds * 2) * 5, 6 + i * 2.1, 8 + i % 6, 1.15);
    }
    ctx.restore();
  }

  function position(seconds) {
    return 884 + 9 * Math.sin(seconds * 0.37) + 2.5 * Math.sin(seconds * 0.92);
  }

  function draw(ctx, seconds, day, elapsed) {
    const lift = smooth(elapsed / 0.57) - smooth((elapsed - 1.24) / 0.72);
    const flick = Math.sin(Math.PI * clamp((elapsed - 1.48) / 0.72));
    const pitch = 0.016 * Math.sin(seconds * 1.7) + 0.05 * lift - 0.04 * flick;
    ink.clearRect(-126, -88, 196, 104);
    ink.save();
    ink.rotate(pitch);
    hull(day);
    lantern(day);
    const wrist = angler(lift, Math.sin(seconds * 1.65) * 0.048, day);
    fishingLine(wrist, lift, flick, day);
    ink.restore();
    leapingFish(elapsed);

    ctx.save();
    ctx.translate(position(seconds), 396 + 1.25 * Math.sin(seconds * 1.45) + lift);
    reflection(ctx, seconds, 1 - day);
    ctx.strokeStyle = day > 0.5 ? "#285b5b80" : "#bee6e68c";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(0, 0, 62 + 5 * Math.sin(seconds * 1.71), 2.3, -0.013, 0, Math.PI * 2);
    ctx.stroke();
    ctx.drawImage(stage, -126, -88, 196, 104);
    splash(ctx, -74, elapsed - 0.28);
    splash(ctx, -112, elapsed - 1.2);
    splash(ctx, -75, elapsed - 2.17);
    ctx.restore();
  }

  return { prepare, position, draw };
};
