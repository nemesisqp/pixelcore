// @ts-check
// animecore.js — Zero-dependency HD Painterly Anime Background & Living Scene Engine.
// High-craft Studio Ghibli / Makoto Shinkai / Cozy Lofi painterly rendering:
// fBm-eroded alpine peaks, multi-depth nocturnal cityscapes, 4-pass micro-leaf gouache foliage,
// cantilevered Japanese pines, sakura petal sprays, curved kawara roofs, translucent wet glass,
// optical DoF foregrounds, Fresnel + light-smear reflections, and 60fps weather loops.

/**
 * Deterministic Mulberry32 PRNG.
 * @param {number} seed
 */
export function createRng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic 2D hash in [0, 1].
 * @param {number} x @param {number} y @param {number} seed
 */
export function hash2(x, y, seed = 0) {
  let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/**
 * Smooth 2D value noise in [0, 1].
 * @param {number} x @param {number} y @param {number} seed
 */
export function valueNoise2D(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy;
}

/**
 * Multi-octave fractal Brownian motion in [0, 1].
 * @param {number} x @param {number} y @param {number} seed @param {number} [octaves]
 */
export function fbm2D(x, y, seed = 0, octaves = 4) {
  let sum = 0, amp = 0.5, norm = 0, freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, y * freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / norm;
}

/**
 * Paint smooth vertical sky gradient + layered atmospheric cloud wisps.
 * @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h
 * @param {Array<[number, string]>} stops
 * @param {{ count?: number, color?: string, darkColor?: string, seed?: number }} [clouds]
 */
export function paintSkyGradient(ctx, w, h, stops, clouds) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [pos, col] of stops) g.addColorStop(pos, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  if (clouds && (clouds.count ?? 0) > 0) {
    const rng = createRng(clouds.seed ?? 7);
    const n = clouds.count ?? 18;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const cx = rng() * w;
      const cy = h * (0.04 + rng() * 0.42);
      const rx = w * (0.14 + rng() * 0.28);
      const ry = h * (0.045 + rng() * 0.09);
      const isDark = clouds.darkColor && rng() < 0.45;
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      cg.addColorStop(0, isDark ? /** @type {string} */ (clouds.darkColor) : (clouds.color ?? 'rgba(189, 218, 215, 0.14)'));
      cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cg;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

/**
 * Paint a horizontal atmospheric mist veil.
 * @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} y0 @param {number} y1 @param {string} color
 */
export function paintMistBand(ctx, w, y0, y1, color) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, 'rgba(0, 0, 0, 0)');
  g.addColorStop(0.5, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, w, y1 - y0);
}

/**
 * Paint a sweeping alpine mountain range with per-pixel fBm ravine snow erosion & layered mist.
 * @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h
 * @param {{ peakX?: number, peakY?: number, baseY?: number, seed?: number }} [o]
 */
export function paintSnowMountain(ctx, w, h, o = {}) {
  const px = o.peakX ?? w * 0.54;
  const py = o.peakY ?? h * 0.24;
  const by = o.baseY ?? h * 0.64;
  const seed = o.seed ?? 19;

  // Render at half-res (640x360) for fast per-pixel fBm snow erosion, then upscale smoothly
  const mw = Math.round(w / 2), mh = Math.round(h / 2);
  const mpx = px / 2, mpy = py / 2, mby = by / 2;
  const buf = document.createElement('canvas');
  buf.width = mw;
  buf.height = mh;
  const g = /** @type {CanvasRenderingContext2D} */ (buf.getContext('2d'));
  const img = g.createImageData(mw, mh);
  const d = img.data;

  // Precompute mountain ridge height per column
  const ridgeY = new Float32Array(mw);
  const footY = new Float32Array(mw);
  for (let x = 0; x < mw; x++) {
    const dist = Math.abs(x - mpx) / (mw * 0.34);
    const cone = dist < 1.15 ? Math.pow(Math.max(0, 1 - Math.pow(dist, 1.35)), 1.35) : 0;
    const jag = (fbm2D(x * 0.028, 1.4, seed, 4) - 0.5) * 18;
    const shoulder = fbm2D(x * 0.012, 4.7, seed + 5, 3) * 34;
    ridgeY[x] = mby - (mby - mpy) * cone - shoulder * 0.45 + jag * (0.25 + cone * 0.75);
    footY[x] = mby - 28 - fbm2D(x * 0.015, 9.2, seed + 11, 3) * 46;
  }

  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const ry = ridgeY[x];
      if (y < ry || y > mby + 16) continue;
      const idx = (y * mw + x) * 4;
      const depth = (y - ry) / Math.max(1, mby - ry);
      const dx = (x - mpx) / (mw * 0.25);

      // Radial gully noise from peak downward
      const ang = Math.atan2(y - mpy + 8, x - mpx);
      const gully = fbm2D(ang * 5.2, depth * 4.5, seed + 23, 4);
      const rockRidge = fbm2D(x * 0.045, y * 0.045, seed + 37, 3);

      // Snow collects high and in gullies; dark rock ribs pierce along ridges
      const snowThreshold = 0.36 + depth * 0.85 - (1 - Math.abs(dx)) * 0.14;
      const isSnow = depth < 0.48 && gully + rockRidge * 0.32 > snowThreshold;

      let r, gr, b, a = 255;
      if (isSnow) {
        // Lit side (right/top) vs shaded facet (left/gully edge)
        const shade = (dx < -0.05 ? 0.14 : 0) + (rockRidge < 0.44 ? 0.18 : 0);
        r = Math.round(234 - shade * 78);
        gr = Math.round(246 - shade * 55);
        b = Math.round(244 - shade * 50);
      } else {
        // Deep misty alpine teal rock
        const mistMix = Math.min(1, depth * 1.15);
        r = Math.round(44 + mistMix * 56 + rockRidge * 14);
        gr = Math.round(88 + mistMix * 68 + rockRidge * 18);
        b = Math.round(92 + mistMix * 64 + rockRidge * 16);
      }

      // Soft atmospheric mist fade near base and upper peak haze
      const topHaze = depth < 0.22 ? 0.14 : 0;
      const mf = depth > 0.62 ? Math.min(1, (depth - 0.62) / 0.38) : topHaze;
      if (mf > 0) {
        r = Math.round(r * (1 - mf * 0.55) + 128 * mf * 0.55);
        gr = Math.round(gr * (1 - mf * 0.55) + 182 * mf * 0.55);
        b = Math.round(b * (1 - mf * 0.55) + 180 * mf * 0.55);
        if (depth > 0.62) a = Math.round(255 * (1 - mf * 0.65));
      }

      // Darker foreground foothill silhouette in front of mountain base
      if (y >= footY[x]) {
        const fd = (y - footY[x]) / Math.max(1, mby - footY[x]);
        const fr = 32 + fd * 38, fg = 72 + fd * 46, fb = 76 + fd * 44;
        r = Math.round(r * 0.3 + fr * 0.7);
        gr = Math.round(gr * 0.3 + fg * 0.7);
        b = Math.round(b * 0.3 + fb * 0.7);
        a = Math.max(a, 225);
      }

      d[idx] = r;
      d[idx + 1] = gr;
      d[idx + 2] = b;
      d[idx + 3] = a;
    }
  }
  g.putImageData(img, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(buf, 0, 0, w, h);

  // Soft misty cloud curtains hugging the lower slopes
  const rng = createRng(seed + 71);
  for (let i = 0; i < 12; i++) {
    const cx = w * (0.15 + rng() * 0.7);
    const cy = by - 36 - rng() * 75;
    const rad = 110 + rng() * 140;
    const mg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    mg.addColorStop(0, 'rgba(165, 214, 211, 0.22)');
    mg.addColorStop(1, 'rgba(165, 214, 211, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad, rad * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Paint multi-depth nocturnal city skyline + distant hillside bokeh lights.
 * @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h
 * @param {{ baseY?: number, towers?: Array<{ x: number, w: number, h: number }>, seed?: number }} [o]
 */
export function paintMistyCitySkyline(ctx, w, h, o = {}) {
  const baseY = o.baseY ?? h * 0.62;
  const seed = o.seed ?? 42;
  const rng = createRng(seed);

  ctx.save();
  // 1. Far misty hillside silhouettes studded with 220+ distant city bokeh lights
  ctx.fillStyle = 'rgba(16, 28, 24, 0.78)';
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  for (let x = 0; x <= w; x += 24) {
    const hy = baseY - 120 - fbm2D(x * 0.004, 2.1, seed + 3, 3) * 140;
    ctx.lineTo(x, hy);
  }
  ctx.lineTo(w, baseY);
  ctx.closePath();
  ctx.fill();

  for (let i = 0; i < 220; i++) {
    const lx = rng() * w;
    const ly = baseY - 24 - rng() * 210;
    const r = 1.0 + rng() * 1.6;
    const a = 0.16 + rng() * 0.42;
    ctx.fillStyle = rng() < 0.7 ? `rgba(244, 184, 96, ${a.toFixed(2)})` : `rgba(255, 232, 184, ${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Layered skyscraper silhouettes across upper left, center, and right
  const towers = o.towers ?? [
    { x: w * 0.04, w: 96, h: 295 },
    { x: w * 0.13, w: 122, h: 335 },
    { x: w * 0.25, w: 86, h: 240 },
    { x: w * 0.405, w: 112, h: 270 },
    { x: w * 0.615, w: 124, h: 365 },
    { x: w * 0.76, w: 108, h: 350 },
    { x: w * 0.86, w: 118, h: 235 },
  ];

  for (let ti = 0; ti < towers.length; ti++) {
    const t = towers[ti];
    const topY = baseY - t.h;
    const grad = ctx.createLinearGradient(0, topY, 0, baseY);
    grad.addColorStop(0, 'rgba(18, 30, 26, 0.94)');
    grad.addColorStop(0.6, 'rgba(26, 42, 36, 0.85)');
    grad.addColorStop(1, 'rgba(38, 58, 49, 0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(t.x, topY, t.w, t.h);

    // Rooftop structures (water tanks, AC housings, railings, spire)
    ctx.fillStyle = 'rgba(16, 27, 23, 0.92)';
    ctx.fillRect(t.x + t.w * 0.16, topY - 16, t.w * 0.26, 16);
    ctx.fillRect(t.x + t.w * 0.54, topY - 10, t.w * 0.22, 10);
    ctx.fillRect(t.x + t.w * 0.82, topY - 26, 2.5, 26);

    // Subtle cool rim edge on skyscraper side
    ctx.fillStyle = 'rgba(149, 165, 158, 0.14)';
    ctx.fillRect(t.x, topY, 1.5, t.h);

    // Realistic irregular office/apartment window strips
    const cols = Math.floor((t.w - 16) / 9);
    const rows = Math.floor((t.h - 26) / 10);
    for (let r = 0; r < rows; r++) {
      const floorRate = rng() < 0.55 ? 0.36 : 0.14;
      for (let c = 0; c < cols; c++) {
        if (rng() > floorRate) continue;
        const wx = t.x + 8 + c * 9;
        const wy = topY + 12 + r * 10;
        const ww = rng() < 0.3 ? 8 : 5;
        const a = 0.35 + rng() * 0.55;
        ctx.fillStyle = rng() < 0.78
          ? `rgba(244, 184, 96, ${a.toFixed(2)})`
          : `rgba(255, 224, 160, ${a.toFixed(2)})`;
        ctx.fillRect(wx, wy, ww, 3.5);
      }
    }
  }
  ctx.restore();
}

/**
 * Paint an irregular 6-lobe organic brush-stroke silhouette (zero uniform circles).
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} cx @param {number} cy @param {number} rx @param {number} ry @param {number} rot @param {() => number} rng
 */
function paintOrganicBrush(ctx, cx, cy, rx, ry, rot, rng) {
  const lobes = 6;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.beginPath();
  const pts = [];
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const j = 0.68 + rng() * 0.62;
    pts.push([Math.cos(a) * rx * j, Math.sin(a) * ry * j]);
  }
  const last = pts[lobes - 1];
  const first = pts[0];
  ctx.moveTo((last[0] + first[0]) * 0.5, (last[1] + first[1]) * 0.5);
  for (let i = 0; i < lobes; i++) {
    const cur = pts[i];
    const nxt = pts[(i + 1) % lobes];
    ctx.quadraticCurveTo(cur[0], cur[1], (cur[0] + nxt[0]) * 0.5, (cur[1] + nxt[1]) * 0.5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 4-pass painterly gouache foliage cluster: deep dark-olive core shadows (#0b140e) -> organic shadow dabs ->
 * mid-tone leaf sprigs -> directional upper-left golden-green rim highlights (#7d9654).
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, rx: number, ry: number, shadowColor?: string, midColor?: string, hiColor?: string, rimColor?: string, dabs?: number, lightDir?: number, seed?: number }} o
 */
export function paintGouacheFoliage(ctx, o) {
  const rng = createRng(o.seed ?? 1);
  const dabs = o.dabs ?? Math.min(950, Math.max(120, Math.round((o.rx * o.ry) / 16)));
  const ldir = o.lightDir ?? -0.75; // default upper-left key light

  ctx.save();
  // Pass 1: Deep dark-olive core shadow mass shifted slightly away from upper-left light
  ctx.fillStyle = o.shadowColor ?? '#0b140e';
  for (let i = 0; i < Math.max(10, Math.round(dabs * 0.08)); i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 0.72;
    const cx = o.x + Math.cos(a) * o.rx * rad - ldir * 6;
    const cy = o.y + Math.sin(a) * o.ry * rad + 8;
    const r = 13 + rng() * (o.rx * 0.22);
    paintOrganicBrush(ctx, cx, cy, r, r * (0.7 + rng() * 0.28), rng() * Math.PI, rng);
  }

  // Pass 2: Dark-olive organic shadow brush clusters
  ctx.fillStyle = o.shadowColor ?? '#0b140e';
  for (let i = 0; i < Math.round(dabs * 0.44); i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 0.96;
    const cx = o.x + Math.cos(a) * o.rx * rad;
    const cy = o.y + Math.sin(a) * o.ry * rad;
    const rw = 4.2 + rng() * 7.2;
    const rh = 2.6 + rng() * 4.8;
    ctx.globalAlpha = 0.68 + rng() * 0.28;
    paintOrganicBrush(ctx, cx, cy, rw, rh, rng() * Math.PI, rng);
  }

  // Pass 3: Lush olive-green mid-foliage organic brush sprigs
  ctx.fillStyle = o.midColor ?? '#2a4722';
  for (let i = 0; i < Math.round(dabs * 0.62); i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 0.92;
    const cx = o.x + Math.cos(a) * o.rx * rad + ldir * 4;
    const cy = o.y + Math.sin(a) * o.ry * rad - 4;
    const rw = 3.5 + rng() * 6.2;
    const rh = 2.2 + rng() * 4.2;
    ctx.globalAlpha = 0.58 + rng() * 0.36;
    paintOrganicBrush(ctx, cx, cy, rw, rh, rng() * Math.PI, rng);
  }

  // Pass 4: Directional upper-left warm golden-green rim highlights (#7d9654)
  ctx.fillStyle = o.hiColor ?? '#7d9654';
  for (let i = 0; i < Math.round(dabs * 0.36); i++) {
    const a = -Math.PI * 1.02 + rng() * Math.PI * 0.74;
    const rad = 0.34 + rng() * 0.64;
    const cx = o.x + Math.cos(a) * o.rx * rad + ldir * 10;
    const cy = o.y + Math.sin(a) * o.ry * rad - 8;
    const rw = 2.8 + rng() * 5.0;
    const rh = 1.9 + rng() * 3.4;
    ctx.globalAlpha = 0.52 + rng() * 0.38;
    paintOrganicBrush(ctx, cx, cy, rw, rh, rng() * Math.PI, rng);
  }

  if (o.rimColor) {
    ctx.fillStyle = o.rimColor;
    for (let i = 0; i < Math.round(dabs * 0.16); i++) {
      const a = -Math.PI * 1.04 + rng() * Math.PI * 0.68;
      const rad = 0.62 + rng() * 0.36;
      const cx = o.x + Math.cos(a) * o.rx * rad + ldir * 12;
      const cy = o.y + Math.sin(a) * o.ry * rad - 10;
      ctx.globalAlpha = 0.48 + rng() * 0.40;
      paintOrganicBrush(ctx, cx, cy, 2.4 + rng() * 3.6, 1.6 + rng() * 2.4, rng() * Math.PI, rng);
    }
  }
  ctx.restore();
}

/**
 * Paint a Japanese black-pine (matsu) with gnarled trunk, horizontal cantilevered limbs, and serrated needle pads.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, height: number, width: number, color?: string, midColor?: string, hiColor?: string, seed?: number }} o
 */
export function paintPineTree(ctx, o) {
  const rng = createRng(o.seed ?? 9);
  const dark = o.color ?? '#0e1e22';
  const mid = o.midColor ?? '#1a363b';
  const hi = o.hiColor ?? '#2b5257';

  ctx.save();
  // Gnarled trunk
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(5, o.width * 0.045);
  ctx.lineCap = 'round';
  const leanX = (rng() - 0.5) * 26;
  ctx.beginPath();
  ctx.moveTo(o.x, o.y);
  ctx.bezierCurveTo(o.x - leanX * 0.5, o.y - o.height * 0.35, o.x + leanX, o.y - o.height * 0.7, o.x + leanX * 0.4, o.y - o.height * 0.92);
  ctx.stroke();

  // Horizontal cantilevered limbs + lush flattened gouache pine-needle pads
  const levels = 6;
  for (let lv = 0; lv < levels; lv++) {
    const u = (lv + 1) / levels;
    const by = o.y - o.height * (0.28 + u * 0.64);
    const span = o.width * (1.06 - u * 0.54);
    for (const side of [-1, 1]) {
      if (lv === 0 && rng() < 0.25) continue;
      const limbLen = span * (0.34 + rng() * 0.22);
      const lx = o.x + leanX * u * 0.5 + side * limbLen;
      const ly = by + (rng() - 0.5) * 14;

      // Curved organic branch
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(2.5, 6.5 - u * 3.5);
      ctx.beginPath();
      ctx.moveTo(o.x + leanX * u * 0.4, by + 8);
      ctx.quadraticCurveTo(o.x + side * limbLen * 0.5, by + 3, lx, ly);
      ctx.stroke();

      // Lush flattened gouache pine-needle pad
      paintGouacheFoliage(ctx, {
        x: lx - side * 8,
        y: ly - 3,
        rx: 46 + (1 - u) * 32,
        ry: 16 + (1 - u) * 10,
        shadowColor: dark,
        midColor: mid,
        hiColor: hi,
        dabs: 90,
        seed: (o.seed ?? 9) + lv * 23 + (side > 0 ? 7 : 0),
      });
    }
  }
  // Crown pad at top of pine
  paintGouacheFoliage(ctx, {
    x: o.x + leanX * 0.4,
    y: o.y - o.height * 0.92,
    rx: 42,
    ry: 18,
    shadowColor: dark,
    midColor: mid,
    hiColor: hi,
    dabs: 85,
    seed: (o.seed ?? 9) + 99,
  });
  ctx.restore();
}

/**
 * Paint a blooming sakura tree with crooked dark trunk, fine twigs, and 4-pass micro-petal sprays.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, scale?: number, lean?: number, seed?: number }} o
 */
export function paintSakuraTree(ctx, o) {
  const sc = o.scale ?? 1;
  const lean = (o.lean ?? 0) * sc;
  const seed = o.seed ?? 21;
  const rng = createRng(seed);

  ctx.save();
  // Crooked dark trunk & subtle curved branches tucked behind blossoms
  ctx.strokeStyle = '#181211';
  ctx.lineWidth = 15 * sc;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(o.x, o.y);
  ctx.bezierCurveTo(o.x + lean * 0.25, o.y - 45 * sc, o.x + lean * 0.85, o.y - 95 * sc, o.x + lean, o.y - 134 * sc);
  ctx.stroke();

  ctx.strokeStyle = '#241a18';
  ctx.lineWidth = 5.5 * sc;
  for (const [bx, by] of [[-48, -112], [50, -118], [-22, -148], [30, -144]]) {
    ctx.beginPath();
    ctx.moveTo(o.x + lean * 0.65, o.y - 92 * sc);
    ctx.quadraticCurveTo(o.x + lean * 0.75 + bx * 0.4 * sc, o.y - 105 * sc, o.x + lean + bx * sc, o.y + by * sc);
    ctx.stroke();
  }

  // Multi-pass sakura blossom clouds
  const clusters = [
    { dx: -52, dy: -116, rx: 72, ry: 46 },
    { dx: 54, dy: -124, rx: 76, ry: 48 },
    { dx: 6, dy: -162, rx: 84, ry: 52 },
    { dx: -20, dy: -94, rx: 58, ry: 36 },
  ];
  for (let i = 0; i < clusters.length; i++) {
    const c = clusters[i];
    paintGouacheFoliage(ctx, {
      x: o.x + lean + c.dx * sc,
      y: o.y + c.dy * sc,
      rx: c.rx * sc,
      ry: c.ry * sc,
      shadowColor: '#4c2935',
      midColor: '#b3667c',
      hiColor: '#e69fb2',
      rimColor: '#fde0e7',
      dabs: Math.round(150 * sc),
      lightDir: lean < 0 ? -0.6 : 0.4,
      seed: seed + i * 19,
    });
  }

  // Outer airy petal wisps
  for (let i = 0; i < Math.round(95 * sc); i++) {
    const a = rng() * Math.PI * 2;
    const rad = (0.75 + rng() * 0.42) * 115 * sc;
    const px = o.x + lean + Math.cos(a) * rad * 1.1;
    const py = o.y - 132 * sc + Math.sin(a) * rad * 0.72;
    ctx.fillStyle = rng() < 0.5 ? '#f2b5c4' : '#ffe8ee';
    ctx.globalAlpha = 0.55 + rng() * 0.4;
    ctx.beginPath();
    ctx.ellipse(px, py, 2.8 * sc, 1.7 * sc, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Paint soft radial optical halation glow ('screen').
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} radius @param {string} color @param {number} alpha
 */
export function paintGlowHalo(ctx, x, y, radius, color, alpha = 0.35) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(0.35, color.replace(/[\d.]+\)$/, '0.36)'));
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Paint a detailed two-story Japanese wooden teahouse with curved kawara roofs,
 * 3-layer glowing shoji depth, green signboard, side balcony, tōrō lantern, and left bench.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, w?: number }} o
 */
export function paintTeahouse(ctx, o) {
  const w = o.w ?? 336;
  const x = o.x;
  const y = o.y;
  const h1 = 88;
  const h2 = 62;
  const w1Y = y - h1;
  const w2X = x + 22;
  const w2W = w - 44;
  const w2Y = w1Y - 20 - h2;

  ctx.save();
  // Stone foundation & 3-tier entry steps
  ctx.fillStyle = '#242c27';
  ctx.fillRect(x - 10, y - 14, w + 20, 14);
  for (let s = 0; s < 3; s++) {
    ctx.fillStyle = s === 0 ? '#3b443e' : s === 1 ? '#323a35' : '#29302b';
    ctx.fillRect(x + 14 - s * 5, y - 9 + s * 3, w - 28 + s * 10, 3);
  }
  // Warm step spill highlight
  ctx.fillStyle = 'rgba(244, 184, 96, 0.22)';
  ctx.fillRect(x + 92, y - 9, 92, 9);

  // Ground floor timber walls
  ctx.fillStyle = '#1e1712';
  ctx.fillRect(x, w1Y, w, h1 - 12);

  // 3-layer glowing shoji windows & open warm doorway
  const panes1 = [
    { px: x + 16, pw: 74, ph: 54, door: false },
    { px: x + 102, pw: 74, ph: 60, door: true },
    { px: x + 188, pw: 82, ph: 54, door: false },
  ];
  for (const p of panes1) {
    const py = w1Y + 14;
    const wg = ctx.createLinearGradient(0, py, 0, py + p.ph);
    wg.addColorStop(0, p.door ? '#fff4d4' : '#ffd58a');
    wg.addColorStop(0.55, '#f4b860');
    wg.addColorStop(1, '#a95e25');
    ctx.fillStyle = wg;
    ctx.fillRect(p.px, py, p.pw, p.ph);

    if (p.door) {
      // Interior counter & pendant lamps silhouette
      ctx.fillStyle = 'rgba(62, 34, 16, 0.55)';
      ctx.fillRect(p.px + 6, py + p.ph - 18, p.pw - 12, 18);
      ctx.fillStyle = '#fff8e3';
      ctx.beginPath();
      ctx.arc(p.px + 22, py + 24, 4, 0, Math.PI * 2);
      ctx.arc(p.px + 52, py + 24, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Fine wooden lattice mullions
      ctx.strokeStyle = '#241a13';
      ctx.lineWidth = 2;
      for (let cx = p.px + 18; cx < p.px + p.pw; cx += 18) {
        ctx.beginPath();
        ctx.moveTo(cx, py);
        ctx.lineTo(cx, py + p.ph);
        ctx.stroke();
      }
      for (let cy = py + 14; cy < py + p.ph; cy += 14) {
        ctx.beginPath();
        ctx.moveTo(p.px, cy);
        ctx.lineTo(p.px + p.pw, cy);
        ctx.stroke();
      }
    }
  }

  // Cream 3-panel noren doorway curtains with vertical fold shadows
  for (let i = 0; i < 3; i++) {
    const nx = x + 106 + i * 23;
    ctx.fillStyle = '#eaece8';
    ctx.fillRect(nx, w1Y + 14, 20, 21);
    ctx.fillStyle = 'rgba(149, 165, 158, 0.35)';
    ctx.fillRect(nx + 16, w1Y + 14, 4, 21);
  }

  // Right-side wooden porch awning + hanging paper lanterns (chōchin)
  ctx.fillStyle = '#18211e';
  ctx.beginPath();
  ctx.moveTo(x + w - 18, w1Y + 6);
  ctx.lineTo(x + w + 28, w1Y + 18);
  ctx.lineTo(x + w + 28, w1Y + 24);
  ctx.lineTo(x + w - 18, w1Y + 14);
  ctx.closePath();
  ctx.fill();
  for (const lx of [x + w - 4, x + w + 12]) {
    ctx.fillStyle = '#ffd180';
    ctx.beginPath();
    ctx.ellipse(lx, w1Y + 28, 5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Small chalkboard menu stand on left of steps
  ctx.fillStyle = '#1a201d';
  ctx.fillRect(x + 30, y - 24, 14, 18);
  ctx.strokeStyle = '#6e5038';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 30, y - 24, 14, 18);

  // First-floor curved kawara tiled skirt roof + eave scallops
  ctx.fillStyle = '#0e1715';
  ctx.beginPath();
  ctx.moveTo(x - 18, w1Y + 4);
  ctx.quadraticCurveTo(x + 4, w1Y - 10, x + 16, w1Y - 24);
  ctx.lineTo(x + w - 16, w1Y - 24);
  ctx.quadraticCurveTo(x + w - 4, w1Y - 10, x + w + 18, w1Y + 4);
  ctx.closePath();
  ctx.fill();
  for (let rx = x - 8; rx < x + w + 10; rx += 9) {
    const leanT = rx < x + w / 2 ? 6 : -6;
    ctx.strokeStyle = 'rgba(7, 13, 11, 0.85)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(rx + 2, w1Y + 3);
    ctx.lineTo(rx + leanT + 2, w1Y - 22);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(168, 196, 190, 0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(rx, w1Y + 2);
    ctx.lineTo(rx + leanT, w1Y - 22);
    ctx.stroke();
    ctx.fillStyle = '#202e2a';
    ctx.beginPath();
    ctx.arc(rx, w1Y + 3, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Traditional green wooden signboard with golden border & calligraphic marks
  const sx = x + w * 0.34, sy = w1Y - 18, sw = 104, sh = 24;
  ctx.fillStyle = '#23452d';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = '#9c784c';
  ctx.lineWidth = 2;
  ctx.strokeRect(sx, sy, sw, sh);
  ctx.fillStyle = '#ffd180';
  for (let k = 0; k < 4; k++) {
    ctx.fillRect(sx + 15 + k * 21, sy + 7, 12, 2);
    ctx.fillRect(sx + 20 + k * 21, sy + 5, 2, 13);
    ctx.fillRect(sx + 14 + k * 21, sy + 14, 14, 2);
  }

  // Second floor timber walls & 3 glowing shoji windows
  ctx.fillStyle = '#1e1712';
  ctx.fillRect(w2X, w2Y, w2W, h2);
  for (let i = 0; i < 3; i++) {
    const px = w2X + 18 + i * 90;
    const py = w2Y + 12;
    const pw = 74, ph = 38;
    const wg = ctx.createLinearGradient(0, py, 0, py + ph);
    wg.addColorStop(0, '#ffe3a3');
    wg.addColorStop(1, '#d98a38');
    ctx.fillStyle = wg;
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#241a13';
    ctx.lineWidth = 2;
    for (let cx = px + 18; cx < px + pw; cx += 18) {
      ctx.beginPath();
      ctx.moveTo(cx, py);
      ctx.lineTo(cx, py + ph);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(px, py + 19);
    ctx.lineTo(px + pw, py + 19);
    ctx.stroke();
  }

  // Second-floor right wooden balcony railing + cascading ivy
  ctx.strokeStyle = '#382a20';
  ctx.lineWidth = 2;
  ctx.strokeRect(w2X + w2W - 4, w2Y + 26, 32, 22);
  paintGouacheFoliage(ctx, {
    x: w2X + w2W + 6, y: w2Y + 34, rx: 22, ry: 14,
    shadowColor: '#0e1a13', midColor: '#2c4c29', hiColor: '#6b8c48', dabs: 45, seed: 88,
  });

  // Upper curved kawara gabled roof + chimney stack + glowing arched dormer
  ctx.fillStyle = '#0c1412';
  ctx.beginPath();
  ctx.moveTo(w2X - 28, w2Y + 4);
  ctx.quadraticCurveTo(w2X + 8, w2Y - 16, w2X + 30, w2Y - 52);
  ctx.lineTo(w2X + w2W - 30, w2Y - 52);
  ctx.quadraticCurveTo(w2X + w2W - 8, w2Y - 16, w2X + w2W + 28, w2Y + 4);
  ctx.closePath();
  ctx.fill();

  // Roof tile barrel ridges, nokigawara eave scallops & onigawara ridge caps
  for (let rx = w2X - 16; rx < w2X + w2W + 16; rx += 9) {
    const leanT = rx < w2X + w2W / 2 ? 11 : -11;
    ctx.strokeStyle = 'rgba(7, 13, 11, 0.85)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(rx + 2, w2Y + 3);
    ctx.lineTo(rx + leanT + 2, w2Y - 49);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(170, 198, 194, 0.30)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(rx, w2Y + 2);
    ctx.lineTo(rx + leanT, w2Y - 49);
    ctx.stroke();
    ctx.fillStyle = '#202e2a';
    ctx.beginPath();
    ctx.arc(rx, w2Y + 3, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#283632';
  ctx.fillRect(w2X + 26, w2Y - 55, w2W - 52, 5); // ridge beam
  ctx.fillRect(w2X + 23, w2Y - 59, 6, 7);        // left onigawara
  ctx.fillRect(w2X + w2W - 29, w2Y - 59, 6, 7);  // right onigawara
  ctx.fillRect(w2X + w2W - 52, w2Y - 76, 10, 26); // chimney

  // Glowing arched attic dormer
  const dx = w2X + w2W / 2, dy = w2Y - 24;
  ctx.fillStyle = '#151e1b';
  ctx.beginPath();
  ctx.arc(dx, dy, 18, Math.PI, 0);
  ctx.lineTo(dx + 18, dy + 8);
  ctx.lineTo(dx - 18, dy + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff2cf';
  ctx.beginPath();
  ctx.arc(dx, dy, 11, Math.PI, 0);
  ctx.fill();

  // 5-tier stone tōrō lantern on right of steps
  const tx = x + w + 24;
  ctx.fillStyle = '#47534c';
  ctx.fillRect(tx - 10, y - 8, 20, 8);
  ctx.fillRect(tx - 5, y - 34, 10, 26);
  ctx.fillRect(tx - 13, y - 44, 26, 6);
  ctx.fillRect(tx - 6, y - 50, 12, 6);
  ctx.fillStyle = '#ffd180';
  ctx.fillRect(tx - 4, y - 38, 8, 10);

  // Far-left weathered park bench, large boulder & wooden postbox
  const bx = x - 148;
  ctx.fillStyle = '#2a332d';
  ctx.beginPath();
  ctx.ellipse(bx + 70, y - 16, 36, 22, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#4a3524';
  ctx.fillRect(bx, y - 18, 52, 4);
  ctx.fillRect(bx + 2, y - 28, 48, 3);
  ctx.fillRect(bx + 6, y - 14, 4, 14);
  ctx.fillRect(bx + 42, y - 14, 4, 14);
  ctx.fillStyle = '#8b3e2f';
  ctx.fillRect(bx - 16, y - 36, 8, 20);

  ctx.restore();
}

/**
 * Paint a translucent glass & timber Japanese roadside bus shelter with glowing amber timetable & tactile strip.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, w?: number, h?: number }} o
 */
export function paintBusShelter(ctx, o) {
  const x = o.x, y = o.y, w = o.w ?? 470, h = o.h ?? 198;
  const topY = y - h;

  ctx.save();
  // Real translucent wet glass panes (foliage behind shows through)
  ctx.fillStyle = 'rgba(20, 46, 50, 0.34)';
  ctx.fillRect(x + 14, topY + 26, w - 28, h - 28);

  // Subtle diagonal glass reflections
  ctx.fillStyle = 'rgba(189, 218, 215, 0.08)';
  ctx.beginPath();
  ctx.moveTo(x + 145, topY + 26);
  ctx.lineTo(x + 195, topY + 26);
  ctx.lineTo(x + 145, y);
  ctx.lineTo(x + 95, y);
  ctx.closePath();
  ctx.fill();

  // Warm backlit amber route header sign + vertical schedule pillar + downward light cone
  const tx = x + 36, ty = topY + 34, tw = 64, th = 14;
  const cone = ctx.createLinearGradient(0, ty, 0, y);
  cone.addColorStop(0, 'rgba(255, 209, 128, 0.52)');
  cone.addColorStop(0.5, 'rgba(244, 184, 96, 0.22)');
  cone.addColorStop(1, 'rgba(244, 184, 96, 0.04)');
  ctx.fillStyle = cone;
  ctx.fillRect(tx - 14, ty + th, tw + 28, h - 48);

  ctx.fillStyle = '#ffbc5e';
  ctx.fillRect(tx, ty, tw, th);
  ctx.fillStyle = '#fff5da';
  ctx.fillRect(tx + 6, ty + 4, tw - 12, 3);
  ctx.fillRect(tx + 10, ty + 9, tw - 24, 2);

  // Vertical schedule pillar
  ctx.fillStyle = '#213134';
  ctx.fillRect(x + 80, topY + 56, 14, h - 58);
  ctx.fillStyle = '#ffd180';
  ctx.fillRect(x + 82, topY + 68, 10, 22);
  ctx.fillStyle = '#eaece8';
  ctx.fillRect(x + 42, y - 56, 22, 34); // timetable poster

  // Interior dark wooden bench
  ctx.fillStyle = '#2d2219';
  ctx.fillRect(x + 142, y - 34, 175, 6);
  ctx.fillRect(x + 156, y - 28, 5, 28);
  ctx.fillRect(x + 296, y - 28, 5, 28);

  // Yellow tactile paving strip along shelter curb
  ctx.fillStyle = 'rgba(244, 184, 96, 0.78)';
  ctx.fillRect(x + 14, y - 4, w - 34, 4);

  // Dark steel/timber structural columns & mullions
  ctx.strokeStyle = '#0c1417';
  ctx.lineWidth = 6;
  ctx.strokeRect(x + 14, topY + 24, w - 28, h - 24);
  for (const mx of [x + 126, x + 232, x + 314]) {
    ctx.beginPath();
    ctx.moveTo(mx, topY + 24);
    ctx.lineTo(mx, y);
    ctx.stroke();
  }

  // Corrugated dark overhang roof
  ctx.fillStyle = '#111e22';
  ctx.beginPath();
  ctx.moveTo(x - 18, topY + 24);
  ctx.lineTo(x + 8, topY);
  ctx.lineTo(x + w - 8, topY);
  ctx.lineTo(x + w + 18, topY + 24);
  ctx.closePath();
  ctx.fill();

  // Rain sheen along roof fascia & corrugated seams
  ctx.strokeStyle = 'rgba(189, 218, 215, 0.36)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 16, topY + 24);
  ctx.lineTo(x + w + 16, topY + 24);
  ctx.stroke();

  // Bright red Japanese roadside postbox on right pillar
  const rx = x + w - 26;
  ctx.fillStyle = '#c9382b';
  ctx.fillRect(rx, y - 82, 15, 50);
  ctx.fillStyle = '#8b2118';
  ctx.fillRect(rx + 2, y - 32, 11, 32);

  ctx.restore();
}

/**
 * Paint a lakeside footbridge with parapet, balusters, piers, and solitary wanderer.
 * @param {CanvasRenderingContext2D} ctx @param {{ x: number, y: number, w?: number }} o
 */
export function paintFootbridge(ctx, o) {
  const x = o.x, y = o.y, w = o.w ?? 276;
  ctx.save();
  ctx.fillStyle = '#18241f';
  for (let px = x + 36; px < x + w - 20; px += 70) {
    ctx.fillRect(px, y + 10, 12, 46);
  }
  ctx.fillStyle = '#33423b';
  ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = '#1b2722';
  ctx.fillRect(x, y - 22, w, 3.5);
  ctx.fillRect(x, y - 11, w, 2);
  for (let px = x + 6; px < x + w; px += 28) {
    ctx.fillRect(px, y - 22, 2.5, 22);
  }
  // Solitary wanderer figure
  const fx = x + w * 0.46;
  ctx.fillStyle = '#141a18';
  ctx.fillRect(fx - 3, y - 14, 6, 14);
  ctx.fillStyle = '#eaece8';
  ctx.fillRect(fx - 4.5, y - 30, 9, 16);
  ctx.fillStyle = '#181716';
  ctx.beginPath();
  ctx.arc(fx, y - 34, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Paint weathered utility poles with crossarms, transformers, and sagging catenary cables.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array<{ x: number, topY: number, baseY: number }>} poles
 * @param {{ color?: string, wireColor?: string }} [o]
 */
export function paintUtilityPoles(ctx, poles, o = {}) {
  ctx.save();
  ctx.fillStyle = o.color ?? '#171b19';
  for (let i = 0; i < poles.length; i++) {
    const p = poles[i];
    ctx.fillRect(p.x - 3.5, p.topY, 7, p.baseY - p.topY);
    ctx.fillRect(p.x - 20, p.topY + 14, 40, 3.5);
    ctx.fillRect(p.x - 16, p.topY + 32, 32, 3);
    // Ceramic insulator pins along crossarms
    ctx.fillStyle = '#2c3632';
    for (const ix of [-16, -6, 6, 16]) ctx.fillRect(p.x + ix - 1, p.topY + 11, 2.5, 4);
    ctx.fillStyle = o.color ?? '#171b19';
    // Cylindrical pole transformer on middle pole
    if (i === 1) {
      ctx.fillStyle = '#232a27';
      ctx.fillRect(p.x + 4, p.topY + 42, 14, 22);
      ctx.fillStyle = o.color ?? '#171b19';
    }
  }
  ctx.strokeStyle = o.wireColor ?? 'rgba(14, 22, 19, 0.82)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], b = poles[i + 1];
    for (const [off, sag] of [[15, 28], [20, 34], [33, 38], [46, 26]]) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.topY + off);
      ctx.quadraticCurveTo((a.x + b.x) / 2, Math.max(a.topY, b.topY) + off + sag, b.x, b.topY + off);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Paint a slender hooded streetlamp with glowing amber lamp head.
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} h
 */
export function paintStreetLamp(ctx, x, y, h) {
  ctx.save();
  ctx.fillStyle = '#0e171b';
  ctx.fillRect(x - 3, y - h, 6, h);
  ctx.beginPath();
  ctx.moveTo(x - 15, y - h);
  ctx.lineTo(x + 15, y - h);
  ctx.lineTo(x + 11, y - h - 13);
  ctx.lineTo(x - 11, y - h - 13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff5d8';
  ctx.beginPath();
  ctx.arc(x, y - h - 3, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Mirror the upper scene into a pond or wet asphalt surface with crisp horizontal wave distortion lines.
 * @param {CanvasRenderingContext2D} ctx @param {HTMLCanvasElement} source
 * @param {{ waterY: number, tint?: string, sliceH?: number, wobble?: number, blur?: number, seed?: number }} o
 */
export function paintReflectionBand(ctx, source, o) {
  const w = source.width, h = source.height, wy = o.waterY;
  const sliceH = o.sliceH ?? 1.5;
  const wobble = o.wobble ?? 2.4;
  const seed = o.seed ?? 5;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, wy, w, h - wy);
  ctx.clip();
  if (o.blur) ctx.filter = `blur(${o.blur}px)`;

  for (let y = wy; y < h; y += sliceH) {
    const d = y - wy;
    const srcY = Math.max(0, wy - d * 1.15 - sliceH);
    const wave = Math.sin(d * 0.42 + seed) * 1.35 + Math.sin(d * 0.16 + hash2(Math.round(y), 1, seed) * 2.6) * wobble;
    const shift = wave * (0.35 + d / (h - wy));
    ctx.globalAlpha = Math.max(0.24, 0.80 - (d / (h - wy)) * 0.42);
    ctx.drawImage(source, 0, srcY, w, sliceH, shift, y, w, sliceH + 0.35);
  }
  ctx.filter = 'none';

  // Darken water/wet road surface
  ctx.globalAlpha = 1;
  const wg = ctx.createLinearGradient(0, wy, 0, h);
  wg.addColorStop(0, o.tint ?? 'rgba(13, 21, 18, 0.36)');
  wg.addColorStop(1, o.tint ?? 'rgba(13, 21, 18, 0.74)');
  ctx.fillStyle = wg;
  ctx.fillRect(0, wy, w, h - wy);

  // Crisp fine horizontal water-wave distortion lines
  const rng = createRng(seed + 17);
  for (let y = wy + 6; y < h - 4; y += 5 + rng() * 5) {
    const rx = rng() * w * 0.85;
    const rw = 32 + rng() * 88;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(149, 165, 158, 0.08)' : 'rgba(10, 18, 15, 0.18)';
    ctx.fillRect(rx, y, rw, 1);
  }
  ctx.restore();
}

/**
 * Paint textured lily pads and multi-petal pink lotus blossoms with subtle pond reflections.
 * @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h @param {number} waterY @param {number} [seed]
 */
export function paintLotusPond(ctx, w, h, waterY, seed = 33) {
  const rng = createRng(seed);
  ctx.save();
  for (let i = 0; i < 46; i++) {
    const lx = 30 + rng() * (w - 60);
    const ly = waterY + 12 + rng() * (h - waterY - 22);
    const rx = 10 + rng() * 20;
    const ry = rx * 0.32;
    ctx.fillStyle = rng() < 0.5 ? '#182b20' : '#233d2d';
    ctx.beginPath();
    ctx.ellipse(lx, ly, rx, ry, 0, 0.25, Math.PI * 1.92);
    ctx.lineTo(lx, ly);
    ctx.closePath();
    ctx.fill();

    if (i % 3 === 0) {
      // Soft reflection under blossom
      ctx.fillStyle = 'rgba(242, 181, 196, 0.14)';
      ctx.beginPath();
      ctx.ellipse(lx, ly + 8, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Multi-petal lotus blossom
      ctx.fillStyle = '#9e4257';
      ctx.beginPath();
      ctx.ellipse(lx - 4, ly - 2, 5, 3, -0.3, 0, Math.PI * 2);
      ctx.ellipse(lx + 4, ly - 2, 5, 3, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2859c';
      ctx.beginPath();
      ctx.ellipse(lx, ly - 4, 6, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffdce6';
      ctx.beginPath();
      ctx.ellipse(lx, ly - 6, 3.2, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Paint optical depth-of-field blurred (3px) foreground reeds, grass blades & lotus flowers along the bottom 15%.
 * @param {CanvasRenderingContext2D} ctx @param {number} w @param {number} h @param {{ color?: string, lotus?: boolean, seed?: number }} [o]
 */
export function paintForegroundFrame(ctx, w, h, o = {}) {
  const rng = createRng(o.seed ?? 77);
  const fg = document.createElement('canvas');
  fg.width = w;
  fg.height = h;
  const g = /** @type {CanvasRenderingContext2D} */ (fg.getContext('2d'));
  const maxBandH = Math.round(h * 0.15);

  g.fillStyle = o.color ?? '#0a120f';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 72; i++) {
      const x = side < 0 ? rng() * w * 0.36 : w - rng() * w * 0.36;
      const edgeProx = 1 - (side < 0 ? x / (w * 0.38) : (w - x) / (w * 0.38));
      const bh = 28 + rng() * (maxBandH - 18) * Math.max(0.25, edgeProx);
      g.beginPath();
      g.moveTo(x - 5.5, h);
      g.quadraticCurveTo(x + side * 9, h - bh * 0.62, x + side * 15, h - bh);
      g.quadraticCurveTo(x + side * 2, h - bh * 0.5, x + 5.5, h);
      g.fill();
    }
  }
  // Low grass blades along bottom 15% rim
  for (let i = 0; i < 44; i++) {
    const x = rng() * w;
    const bh = 14 + rng() * (maxBandH * 0.42);
    g.beginPath();
    g.moveTo(x - 3, h);
    g.quadraticCurveTo(x + 4, h - bh * 0.6, x + 7, h - bh);
    g.quadraticCurveTo(x + 1, h - bh * 0.4, x + 3, h);
    g.fill();
  }
  if (o.lotus) {
    for (const lx of [w * 0.09, w * 0.18, w * 0.28, w * 0.68, w * 0.80, w * 0.91]) {
      const ly = h - 14 - rng() * 18;
      g.fillStyle = '#c4728a';
      g.beginPath();
      g.ellipse(lx - 5, ly + 1, 8, 4.5, -0.35, 0, Math.PI * 2);
      g.ellipse(lx + 5, ly + 1, 8, 4.5, 0.35, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#f8cdd9';
      g.beginPath();
      g.ellipse(lx, ly - 3, 7.5, 5, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  ctx.save();
  ctx.filter = 'blur(3px)';
  ctx.drawImage(fg, 0, 0);
  ctx.filter = 'none';
  ctx.restore();
}

/**
 * Create a subtle reusable analog film grain canvas.
 * @param {number} w @param {number} h @param {number} [seed]
 */
export function createGrainCanvas(w, h, seed = 9) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  const img = g.createImageData(w, h);
  const rng = createRng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 120 + Math.floor((rng() - 0.5) * 44);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/**
 * Real-world architectural & prop height ratios relative to human height 1H (CS-02).
 */
export const SCALE_RATIOS = Object.freeze({
  benchSeat: 0.28,
  railing: 0.62,
  door: 1.25,
  story: 1.75,
  busShelter: 2.05,
  streetLamp: 2.85,
  teahouse: 3.65,
  pole: 4.8,
});

/**
 * Perspective scale helper grounded in human height 1H at depth z in [0..1] (CS-01).
 * @param {{ horizonY: number, heroH: number }} o
 */
export function createPerspective(o) {
  const scale = (/** @type {number} */ z) => Math.max(0.18, 1.35 - z * 1.15);
  return {
    horizonY: o.horizonY,
    heroH: o.heroH,
    scale,
    unit: (/** @type {number} */ z = 0.35) => o.heroH * scale(z),
    height: (/** @type {number} */ ratio, /** @type {number} */ z = 0.35) => Math.round(o.heroH * ratio * scale(z)),
  };
}

/**
 * Shared spatial-temporal wind field (CS-09): prevailing breeze + traveling gusts.
 */
export function createWindField() {
  return {
    /** @param {number} x @param {number} _y @param {number} t @param {number} [strength] */
    sample(x, _y, t, strength = 1) {
      const s = Math.max(0, strength);
      const g1 = Math.sin(x * 0.0045 - t * 1.65);
      const g2 = Math.sin(x * 0.011 - t * 2.4 + 1.3) * 0.45;
      const gust = Math.max(0, 0.55 + 0.45 * (g1 * 0.7 + g2 * 0.3));
      const vx = -(22 + 34 * gust) * s;
      const vy = (Math.sin(t * 2.1 + x * 0.01) * 5) * s;
      return { vx, vy, gust: gust * s };
    },
  };
}

/**
 * Paint sky + water depth gradient into a depthCanvas (z in [0..1] -> grayscale 0..255).
 * @param {CanvasRenderingContext2D} dCtx @param {number} w @param {number} h @param {number} waterY
 */
export function paintDepthSkyAndWater(dCtx, w, h, waterY) {
  dCtx.fillStyle = '#ffffff'; // sky z = 1.0
  dCtx.fillRect(0, 0, w, waterY);
  const wg = dCtx.createLinearGradient(0, waterY, 0, h);
  wg.addColorStop(0, 'rgb(92,92,92)'); // z ~ 0.36 at shoreline
  wg.addColorStop(1, 'rgb(30,30,30)'); // z ~ 0.12 at near bottom
  dCtx.fillStyle = wg;
  dCtx.fillRect(0, waterY, w, h - waterY);
}

/**
 * Paint a grayscale depth rectangle (z in [0..1]).
 * @param {CanvasRenderingContext2D} dCtx @param {number} x @param {number} y @param {number} w @param {number} h @param {number} z
 */
export function paintDepthRect(dCtx, x, y, w, h, z) {
  const v = Math.round(Math.max(0, Math.min(1, z)) * 255);
  dCtx.fillStyle = `rgb(${v},${v},${v})`;
  dCtx.fillRect(x, y, w, h);
}

/**
 * Paint a grayscale depth ellipse (z in [0..1]).
 * @param {CanvasRenderingContext2D} dCtx @param {number} cx @param {number} cy @param {number} rx @param {number} ry @param {number} z
 */
export function paintDepthEllipse(dCtx, cx, cy, rx, ry, z) {
  const v = Math.round(Math.max(0, Math.min(1, z)) * 255);
  dCtx.fillStyle = `rgb(${v},${v},${v})`;
  dCtx.beginPath();
  dCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  dCtx.fill();
}

/**
 * Create a live 60fps painterly anime scene with depth-map Day/Night lighting, shared wind field,
 * causal particle emitters (sakuraZones/leafZones), roof-reactive rain, active water, and __px/__ac contract.
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   width?: number,
 *   height?: number,
 *   title?: string,
 *   waterlineY: number,
 *   weather?: 'rain' | 'sakura' | 'none',
 *   fireflies?: boolean,
 *   pondActivity?: boolean,
 *   defaultTimeOfDay?: number,
 *   defaultWind?: number,
 *   sakuraZones?: Array<{ x: number, y: number, rx: number, ry: number }>,
 *   leafZones?: Array<{ x: number, y: number, rx: number, ry: number, color?: string }>,
 *   roofColliders?: Array<{ x: number, y: number, w: number, h: number, dryBottom: number, eaves?: Array<[number, number]> }>,
 *   swayElements?: Array<
 *     | { kind: 'noren', x: number, y: number, w: number, h: number, count: number, gap: number, color?: string }
 *     | { kind: 'lantern', x: number, y: number, len: number, color?: string }
 *     | { kind: 'reed', x: number, y: number, h: number, color?: string }
 *   >,
 *   glows?: Array<{ x: number, y: number, radius: number, color: string, alpha: number }>,
 *   paintBase: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
 *   paintEmissive?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
 *   paintDepth?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
 *   paintAtmosphere?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
 * }} opts
 */
export function createAnimeScene(opts) {
  const W = opts.width ?? 1280;
  const H = opts.height ?? 720;
  const canvas = opts.canvas;
  canvas.width = W;
  canvas.height = H;

  // Offscreen 2D scene canvas; presented via WebGL2 GPU Wind Mesh + Post-Processing Shader
  const sceneCanvas = document.createElement('canvas');
  sceneCanvas.width = W;
  sceneCanvas.height = H;
  const ctx = /** @type {CanvasRenderingContext2D} */ (sceneCanvas.getContext('2d'));

  // Optional foliage segmentation mask (0 = static architecture/trunks, 255 = wind-deformed foliage)
  const windMaskCanvas = document.createElement('canvas');
  windMaskCanvas.width = W;
  windMaskCanvas.height = H;
  const windMaskCtx = /** @type {CanvasRenderingContext2D} */ (windMaskCanvas.getContext('2d'));
  windMaskCtx.fillStyle = '#000000';
  windMaskCtx.fillRect(0, 0, W, H);
  if (typeof /** @type {any} */ (opts).paintWindMask === 'function') {
    /** @type {any} */ (opts).paintWindMask(windMaskCtx, W, H);
  }

  // 1. Static Base, Emissive & Depth buffers
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = W;
  baseCanvas.height = H;
  const baseCtx = /** @type {CanvasRenderingContext2D} */ (baseCanvas.getContext('2d'));
  opts.paintBase(baseCtx, W, H);

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = W;
  emissiveCanvas.height = H;
  const emissiveCtx = /** @type {CanvasRenderingContext2D} */ (emissiveCanvas.getContext('2d'));
  if (opts.paintEmissive) opts.paintEmissive(emissiveCtx, W, H);

  const depthCanvas = document.createElement('canvas');
  depthCanvas.width = W;
  depthCanvas.height = H;
  const depthCtx = /** @type {CanvasRenderingContext2D} */ (depthCanvas.getContext('2d'));
  if (opts.paintDepth) opts.paintDepth(depthCtx, W, H);
  else paintDepthSkyAndWater(depthCtx, W, H, opts.waterlineY);

  const atmoCanvas = document.createElement('canvas');
  atmoCanvas.width = W;
  atmoCanvas.height = H;
  const atmoCtx = /** @type {CanvasRenderingContext2D} */ (atmoCanvas.getContext('2d'));
  if (opts.paintAtmosphere) opts.paintAtmosphere(atmoCtx, W, H);
  else atmoCtx.drawImage(baseCanvas, 0, 0);

  // Quarter-res cached depth-graded canvas for fast Day/Dusk/Night transitions
  const GW = 640, GH = 360;
  const baseSmall = document.createElement('canvas');
  baseSmall.width = GW; baseSmall.height = GH;
  /** @type {CanvasRenderingContext2D} */ (baseSmall.getContext('2d')).drawImage(baseCanvas, 0, 0, GW, GH);
  const basePixels = /** @type {CanvasRenderingContext2D} */ (baseSmall.getContext('2d')).getImageData(0, 0, GW, GH).data;

  const depthSmall = document.createElement('canvas');
  depthSmall.width = GW; depthSmall.height = GH;
  /** @type {CanvasRenderingContext2D} */ (depthSmall.getContext('2d')).drawImage(depthCanvas, 0, 0, GW, GH);
  const depthPixels = /** @type {CanvasRenderingContext2D} */ (depthSmall.getContext('2d')).getImageData(0, 0, GW, GH).data;

  const gradeCanvas = document.createElement('canvas');
  gradeCanvas.width = GW; gradeCanvas.height = GH;
  const gradeCtx = /** @type {CanvasRenderingContext2D} */ (gradeCanvas.getContext('2d'));
  const gradeImg = gradeCtx.createImageData(GW, GH);

  const grain = createGrainCanvas(256, 256, 17);
  const rng = createRng(101);
  const windField = createWindField();

  const defaultTime = opts.defaultTimeOfDay ?? 0.78;
  const defaultWind = opts.defaultWind ?? 1.0;
  const defaultWeather = opts.weather ?? 'sakura';

  const state = {
    paused: false,
    hud: true,
    view: 'final',
    bloom: 1.45,
    exposure: 1.0,
    mist: 0.83,
    timeOfDay: defaultTime,
    wind: defaultWind,
    weather: defaultWeather,
    fps: 60,
    ready: true,
    t: 0,
  };

  /** Sample normalized depth z ∈ [0..1] from quarter-res depth buffer */
  function sampleDepth(x, y) {
    const sx = Math.max(0, Math.min(GW - 1, Math.round((x / W) * (GW - 1))));
    const sy = Math.max(0, Math.min(GH - 1, Math.round((y / H) * (GH - 1))));
    return depthPixels[(sy * GW + sx) * 4] / 255;
  }

  /** Pre-bake soft radial bokeh sprite once for zero-cost 60fps foreground depth particles */
  function makeBokehSprite(r, rgb) {
    const size = Math.ceil(r * 2 + 4);
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const cx = size / 2;
    const grad = g.createRadialGradient(cx, cx, r * 0.1, cx, cx, r);
    grad.addColorStop(0, `rgba(${rgb}, 0.78)`);
    grad.addColorStop(0.55, `rgba(${rgb}, 0.36)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cx, r, 0, Math.PI * 2);
    g.fill();
    return c;
  }
  const sakuraBokeh = makeBokehSprite(12, '247, 207, 217');
  const snowBokeh = makeBokehSprite(11, '235, 245, 250');
  const autumnBokehs = [
    makeBokehSprite(12, '217, 107, 39'),
    makeBokehSprite(12, '184, 59, 42'),
    makeBokehSprite(12, '230, 169, 56'),
  ];

  let gradedTime = -1;
  let gradedMist = -1;

  /** Compute artificial light factor (dim in day, full at dusk/night) CS-15 */
  function nightLightFactor(tod) {
    if (tod <= 0.30) return 0.08;
    if (tod >= 0.65) return 1.0;
    const u = (tod - 0.30) / 0.35;
    return 0.08 + 0.92 * (u * u * (3 - 2 * u));
  }

  /** Rebuild depth-graded atmosphere whenever timeOfDay or mist changes (CS-13, CS-14) */
  function updateDepthGrade() {
    if (gradedTime === state.timeOfDay && gradedMist === state.mist) return;
    gradedTime = state.timeOfDay;
    gradedMist = state.mist;

    const tod = state.timeOfDay;
    // Keyframes: 0.0 Day, 0.42 Golden Hour, 0.78 Twilight (native base), 1.0 Deep Night
    let multR = 1, multG = 1, multB = 1;
    let fogR = 26, fogG = 46, fogB = 38, fogStr = 0;

    if (tod < 0.42) {
      const u = tod / 0.42; // Day -> Golden Hour
      multR = 1.65 - 0.15 * u;
      multG = 1.62 - 0.44 * u;
      multB = 1.55 - 0.65 * u;
      fogR = Math.round(135 + 95 * u);
      fogG = Math.round(186 - 30 * u);
      fogB = Math.round(215 - 105 * u);
      fogStr = 0.28 + 0.06 * state.mist;
    } else if (tod < 0.78) {
      const u = (tod - 0.42) / 0.36; // Golden Hour -> Twilight
      multR = 1.50 - 0.50 * u;
      multG = 1.18 - 0.18 * u;
      multB = 0.90 + 0.10 * u;
      fogR = Math.round(230 - 200 * u);
      fogG = Math.round(156 - 108 * u);
      fogB = Math.round(110 - 68 * u);
      fogStr = 0.28 * (1 - u);
    } else {
      const u = (tod - 0.78) / 0.22; // Twilight -> Deep Night
      multR = 1.0 - 0.24 * u;
      multG = 1.0 - 0.20 * u;
      multB = 1.0 - 0.12 * u;
      fogR = 10; fogG = 18; fogB = 22;
      fogStr = 0.18 * u;
    }

    const out = gradeImg.data;
    for (let i = 0; i < out.length; i += 4) {
      const z = depthPixels[i] / 255;
      const aer = Math.pow(z, 1.35) * fogStr;
      const r = Math.min(255, basePixels[i] * multR);
      const g = Math.min(255, basePixels[i + 1] * multG);
      const b = Math.min(255, basePixels[i + 2] * multB);
      out[i] = Math.round(r * (1 - aer) + fogR * aer);
      out[i + 1] = Math.round(g * (1 - aer) + fogG * aer);
      out[i + 2] = Math.round(b * (1 - aer) + fogB * aer);
      out[i + 3] = 255;
    }
    gradeCtx.putImageData(gradeImg, 0, 0);
  }

  // Dynamic ripple rings (rain hits, eave drips, landing petals, koi rings)
  /** @type {Array<{ x: number, y: number, t: number, speed: number, maxR: number, color: string }>} */
  const activeRipples = [];
  function spawnRipple(x, y, maxR = 16, speed = 1.1, color = 'rgba(189, 218, 215, 0.42)') {
    if (activeRipples.length > 64) activeRipples.shift();
    activeRipples.push({ x, y, t: 0, speed, maxR, color });
  }

  // Roof splash bounce droplets & eave drips
  /** @type {Array<{ x: number, y: number, vx: number, vy: number, t: number, life: number }>} */
  const roofSplashes = [];
  /** @type {Array<{ x: number, y: number, vy: number, dryBottom: number }>} */
  const eaveDrips = [];
  let eaveTimer = 0;

  // Rain drops (3 depth planes — always allocated for instant runtime weather toggle)
  const drops = Array.from({ length: 320 }, (_, idx) => {
    const plane = idx < 130 ? 0 : idx < 250 ? 1 : 2;
    return {
      plane,
      x: rng() * (W + 220),
      y: rng() * H,
      len: plane === 0 ? 14 + rng() * 14 : plane === 1 ? 24 + rng() * 22 : 36 + rng() * 30,
      speed: plane === 0 ? 430 + rng() * 160 : plane === 1 ? 740 + rng() * 240 : 1020 + rng() * 260,
      alpha: plane === 0 ? 0.09 + rng() * 0.08 : plane === 1 ? 0.16 + rng() * 0.14 : 0.24 + rng() * 0.18,
      w: plane === 2 ? 1.5 : 1,
    };
  });

  // 3-Depth-Layer Sakura Petals (Plane 0: bg, Plane 1: causal midground CS-05, Plane 2: fg bokeh)
  const sakuraZones = opts.sakuraZones ?? [];
  /** @param {any} p */
  function resetSakuraPetal(p) {
    if (p.plane === 1 && sakuraZones.length > 0) {
      const z = sakuraZones[Math.floor(rng() * sakuraZones.length)];
      const a = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng());
      p.x = z.x + Math.cos(a) * z.rx * rad;
      p.y = z.y + Math.sin(a) * z.ry * rad;
    } else {
      p.x = rng() * (W + 140);
      p.y = -20 - rng() * 90;
    }
    const mult = p.plane === 0 ? 0.55 : p.plane === 1 ? 1.0 : 1.65;
    p.vy = (15 + rng() * 15) * mult;
    p.size = (p.plane === 0 ? 2.1 + rng() * 1.1 : p.plane === 1 ? 3.2 + rng() * 2.6 : 6.2 + rng() * 3.4);
    p.rot = rng() * Math.PI * 2;
    p.tumble = rng() * Math.PI * 2;
    p.phase = rng() * Math.PI * 2;
    p.floating = false;
    p.floatLife = 2.8 + rng() * 2.5;
  }
  const petals = Array.from({ length: 48 }, (_, idx) => {
    const plane = idx < 14 ? 0 : idx < 40 ? 1 : 2;
    const p = { plane, x: 0, y: 0, vy: 18, size: 4, rot: 0, tumble: 0, phase: 0, floating: false, floatLife: 3 };
    resetSakuraPetal(p);
    p.y = p.plane === 1 ? p.y + rng() * 120 : rng() * H;
    return p;
  });

  // 3-Depth-Layer Autumn Leaves (warm swirl + ground/water slide)
  const leafZones = opts.leafZones ?? [];
  const AUTUMN_COLORS = ['#d96b27', '#b83b2a', '#e6a938', '#c85224'];
  /** @param {any} a */
  function resetAutumnLeaf(a) {
    if (a.plane === 1 && leafZones.length > 0) {
      const z = leafZones[Math.floor(rng() * leafZones.length)];
      const ang = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng());
      a.x = z.x + Math.cos(ang) * z.rx * rad;
      a.y = z.y + Math.sin(ang) * z.ry * rad;
    } else {
      a.x = rng() * (W + 160);
      a.y = -20 - rng() * 80;
    }
    const mult = a.plane === 0 ? 0.55 : a.plane === 1 ? 1.0 : 1.65;
    a.vy = (18 + rng() * 18) * mult;
    a.size = a.plane === 0 ? 2.3 + rng() * 1.2 : a.plane === 1 ? 3.8 + rng() * 2.6 : 7.0 + rng() * 3.2;
    a.rot = rng() * Math.PI * 2;
    a.tumble = rng() * Math.PI * 2;
    a.phase = rng() * Math.PI * 2;
    a.colorIdx = Math.floor(rng() * AUTUMN_COLORS.length);
    a.sliding = false;
    a.slideVx = 0;
    a.slideLife = 2.2 + rng() * 1.8;
  }
  const autumnLeaves = Array.from({ length: 44 }, (_, idx) => {
    const plane = idx < 12 ? 0 : idx < 36 ? 1 : 2;
    const a = { plane, x: 0, y: 0, vy: 22, size: 4, rot: 0, tumble: 0, phase: 0, colorIdx: 0, sliding: false, slideVx: 0, slideLife: 2.5 };
    resetAutumnLeaf(a);
    a.y = rng() * H;
    return a;
  });

  // Causal Green Leaves (spawned ONLY inside leafZones in sakura/clear modes) CS-06
  /** @param {any} l */
  function resetLeaf(l) {
    if (leafZones.length === 0) return;
    const z = leafZones[Math.floor(rng() * leafZones.length)];
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng());
    l.x = z.x + Math.cos(a) * z.rx * rad;
    l.y = z.y + Math.sin(a) * z.ry * rad;
    l.vy = 20 + rng() * 18;
    l.size = 3.5 + rng() * 2.8;
    l.rot = rng() * Math.PI * 2;
    l.phase = rng() * Math.PI * 2;
    l.color = z.color ?? 'rgba(104, 138, 66, 0.85)';
    l.floating = false;
    l.floatLife = 2.5 + rng() * 2.0;
  }
  const leaves = Array.from({ length: leafZones.length ? 16 : 0 }, () => {
    const l = { x: 0, y: 0, vy: 24, size: 4, rot: 0, phase: 0, color: '', floating: false, floatLife: 3 };
    resetLeaf(l);
    l.y += rng() * 90;
    return l;
  });

  // 3-Depth-Layer Snowflakes (Plane 0: slow crisp bg, Plane 1: mid, Plane 2: fast blurred fg bokeh)
  const snowflakes = Array.from({ length: 110 }, (_, idx) => {
    const plane = idx < 42 ? 0 : idx < 90 ? 1 : 2;
    const mult = plane === 0 ? 0.55 : plane === 1 ? 1.0 : 1.7;
    return {
      plane,
      x: rng() * (W + 120),
      y: rng() * H,
      vy: (22 + rng() * 18) * mult,
      r: plane === 0 ? 1.1 + rng() * 0.8 : plane === 1 ? 2.1 + rng() * 1.5 : 5.5 + rng() * 3.8,
      phase: rng() * Math.PI * 2,
      alpha: plane === 0 ? 0.35 + rng() * 0.2 : plane === 1 ? 0.72 + rng() * 0.2 : 0.45 + rng() * 0.2,
    };
  });

  // Dandelion Seeds / Pollen (warm afternoon upward-drifting specks across 3 depth planes)
  const pollen = Array.from({ length: opts.pollen !== false ? 32 : 0 }, (_, idx) => {
    const plane = idx < 10 ? 0 : idx < 24 ? 1 : 2;
    return {
      plane,
      x: rng() * W,
      y: rng() * (opts.waterlineY + 40),
      vy: -(5 + rng() * 9) * (plane === 2 ? 1.45 : plane === 1 ? 1.0 : 0.6),
      vx: (rng() - 0.35) * 10,
      phase: rng() * Math.PI * 2,
      r: plane === 0 ? 0.9 : plane === 1 ? 1.4 : 2.6,
    };
  });

  // Fireflies strictly near damp pond banks/reeds (CS-07) — warm yellow-green orbs
  const fireflies = Array.from({ length: opts.fireflies ? 22 : 0 }, () => ({
    x: rng() * W,
    y: opts.waterlineY - 32 + rng() * (H - opts.waterlineY + 18),
    vx: (rng() - 0.5) * 14,
    vy: (rng() - 0.5) * 8,
    phase: rng() * Math.PI * 2,
    r: 2.2 + rng() * 2.0,
  }));

  // Drifting Clouds (multi-layered cumulus in day, thin wisps at twilight/night)
  const cloudMaxY = opts.cloudMaxY ?? Math.round(opts.waterlineY * 0.44);
  const clouds = Array.from({ length: opts.clouds !== false ? 7 : 0 }, (_, idx) => ({
    layer: idx < 4 ? 0 : 1,
    x: rng() * W,
    y: 26 + rng() * Math.max(40, cloudMaxY - 36),
    rx: idx < 4 ? 95 + rng() * 75 : 135 + rng() * 90,
    ry: idx < 4 ? 22 + rng() * 14 : 28 + rng() * 16,
    speed: idx < 4 ? 3.5 + rng() * 2.5 : 6.0 + rng() * 3.5,
  }));

  // Ground Mist / Low Fog ribbons gliding just above waterline/road
  const groundMistBands = Array.from({ length: opts.groundMist !== false ? 6 : 0 }, (_, idx) => ({
    x: (idx / 6) * (W + 320) - 160,
    y: opts.waterlineY - 26 + (idx % 3) * 16,
    rx: 170 + rng() * 120,
    ry: 20 + rng() * 14,
    speed: 7 + rng() * 8,
    alpha: 0.08 + rng() * 0.06,
  }));

  // Steam & Smoke Wisps (rising curling puffs from vents/chimneys, drifting downwind CS-24)
  const steamSources = opts.steamSources ?? [];
  /** @type {Array<{ x: number, y: number, r: number, vy: number, age: number, life: number, color: string }>} */
  const steamPuffs = [];
  let steamTimer = 0;

  // Distant Birds (daylight / golden hour gliding flock)
  const birds = Array.from({ length: opts.birds ? 5 : 0 }, (_, idx) => ({
    x: 180 + idx * 24 + rng() * 12,
    y: 74 + Math.abs(idx - 2) * 11 + rng() * 8,
    speed: 18 + rng() * 4,
    phase: rng() * Math.PI * 2,
    span: 4.5 + rng() * 2,
  }));

  // Twinkling Stars & Occasional Shooting Star (masked to sky depth z >= 0.92)
  const starField = Array.from({ length: opts.stars ? 42 : 0 }, () => ({
    x: rng() * W,
    y: 12 + rng() * Math.max(60, opts.waterlineY * 0.45),
    r: 0.7 + rng() * 1.1,
    phase: rng() * Math.PI * 2,
    speed: 1.4 + rng() * 2.0,
  }));
  const shootingStar = { active: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, life: 0.65, cooldown: 4.5 };

  // Distant Train state
  const trainCfg = opts.distantTrain ?? null;
  let trainX = trainCfg ? (trainCfg.x0 - 160) : 0;

  let koiTimer = 1.6;
  let last = performance.now();
  let fpsAcc = 0, fpsCount = 0;

  function renderFrame(dt) {
    if (!state.paused) state.t += dt;
    ctx.clearRect(0, 0, W, H);
    ctx.save();

    if (state.view === 'albedo') {
      ctx.drawImage(baseCanvas, 0, 0);
    } else if (state.view === 'depth') {
      ctx.drawImage(depthCanvas, 0, 0);
    } else if (state.view === 'light') {
      ctx.drawImage(atmoCanvas, 0, 0);
    } else if (state.view === 'emissive') {
      ctx.fillStyle = '#0d1512';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(emissiveCanvas, 0, 0);
      for (const gl of opts.glows ?? []) {
        paintGlowHalo(ctx, gl.x, gl.y, gl.radius * 1.15, gl.color, Math.min(1, gl.alpha * state.bloom));
      }
    } else {
      updateDepthGrade();
      const nightK = nightLightFactor(state.timeOfDay);
      const dayK = Math.max(0, 1 - state.timeOfDay / 0.58);

      if (state.exposure !== 1.0) ctx.filter = `brightness(${state.exposure.toFixed(2)})`;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(gradeCanvas, 0, 0, W, H);
      ctx.filter = 'none';

      // Category 4: Twinkling Stars & Occasional Shooting Star (clear sky z >= 0.92 at night)
      if (starField.length && state.timeOfDay > 0.64 && state.weather !== 'rain' && state.weather !== 'snow') {
        const starVis = Math.min(1, (state.timeOfDay - 0.64) / 0.24);
        ctx.save();
        for (const s of starField) {
          if (sampleDepth(s.x, s.y) < 0.92) continue;
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(state.t * s.speed + s.phase));
          ctx.fillStyle = `rgba(234, 240, 232, ${(tw * starVis * 0.72).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        if (!state.paused) {
          if (shootingStar.active) {
            shootingStar.t += dt;
            shootingStar.x += shootingStar.vx * dt;
            shootingStar.y += shootingStar.vy * dt;
            if (shootingStar.t >= shootingStar.life) {
              shootingStar.active = false;
              shootingStar.cooldown = 6.5 + rng() * 6.5;
            }
          } else {
            shootingStar.cooldown -= dt;
            if (shootingStar.cooldown <= 0) {
              shootingStar.active = true;
              shootingStar.t = 0;
              shootingStar.x = W * (0.18 + rng() * 0.55);
              shootingStar.y = 26 + rng() * 75;
              shootingStar.vx = 280 + rng() * 140;
              shootingStar.vy = 95 + rng() * 55;
            }
          }
        }
        if (shootingStar.active && sampleDepth(shootingStar.x, shootingStar.y) >= 0.90) {
          const p = shootingStar.t / shootingStar.life;
          const alpha = Math.sin(p * Math.PI) * starVis * 0.85;
          const grad = ctx.createLinearGradient(
            shootingStar.x - 52, shootingStar.y - 18,
            shootingStar.x, shootingStar.y,
          );
          grad.addColorStop(0, 'rgba(255, 244, 214, 0)');
          grad.addColorStop(1, `rgba(255, 244, 214, ${alpha.toFixed(3)})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(shootingStar.x - 52, shootingStar.y - 18);
          ctx.lineTo(shootingStar.x, shootingStar.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Category 4: Multi-layer Drifting Clouds (cumulus in day, thin wisps at twilight/night)
      if (clouds.length) {
        ctx.save();
        for (const cl of clouds) {
          if (!state.paused) {
            cl.x -= cl.speed * Math.max(0.25, state.wind) * dt;
            if (cl.x < -cl.rx * 1.5) cl.x = W + cl.rx * 1.5;
          }
          if (sampleDepth(cl.x, cl.y) < 0.86) continue;
          const isDay = state.timeOfDay < 0.56;
          const col = isDay
            ? (state.timeOfDay > 0.34 ? '255, 216, 174' : '250, 246, 236')
            : '158, 192, 188';
          const alpha = (isDay ? 0.22 : 0.08) * (cl.layer === 1 ? 1.0 : 0.65);
          const cg = ctx.createRadialGradient(cl.x, cl.y, cl.ry * 0.15, cl.x, cl.y, cl.rx);
          cg.addColorStop(0, `rgba(${col}, ${alpha.toFixed(3)})`);
          cg.addColorStop(0.55, `rgba(${col}, ${(alpha * 0.45).toFixed(3)})`);
          cg.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.ellipse(cl.x, cl.y, cl.rx, cl.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Category 4: Distant Gliding Birds (daylight / golden hour)
      if (birds.length && dayK > 0.08 && state.weather !== 'rain' && state.weather !== 'snow') {
        ctx.save();
        ctx.strokeStyle = `rgba(28, 44, 38, ${(0.55 * Math.min(1, dayK * 1.4)).toFixed(2)})`;
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        for (const b of birds) {
          if (!state.paused) {
            b.x += b.speed * dt;
            if (b.x > W + 60) b.x = -60;
          }
          const flap = Math.sin(state.t * 4.8 + b.phase) * 2.6;
          ctx.beginPath();
          ctx.moveTo(b.x - b.span, b.y + flap);
          ctx.quadraticCurveTo(b.x - b.span * 0.4, b.y - 2, b.x, b.y);
          ctx.quadraticCurveTo(b.x + b.span * 0.4, b.y - 2, b.x + b.span, b.y + flap);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Category 4: Distant Passing Train with Lit Windows
      if (trainCfg) {
        const cars = trainCfg.cars ?? 5;
        const carW = trainCfg.carW ?? 26;
        const carH = trainCfg.carH ?? 9;
        const totalW = cars * (carW + 3);
        if (!state.paused) {
          trainX += (trainCfg.speed ?? 26) * dt;
          if (trainX > trainCfg.x1 + 90) trainX = trainCfg.x0 - totalW - 70;
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(trainCfg.x0, trainCfg.y - 16, trainCfg.x1 - trainCfg.x0, 32);
        ctx.clip();
        for (let c = 0; c < cars; c++) {
          const cx = trainX + c * (carW + 3);
          ctx.fillStyle = '#121d19';
          ctx.fillRect(cx, trainCfg.y, carW, carH);
          if (nightK > 0.18) {
            ctx.fillStyle = `rgba(255, 214, 138, ${(0.82 * nightK).toFixed(2)})`;
            for (let wIdx = 0; wIdx < 4; wIdx++) {
              ctx.fillRect(cx + 3 + wIdx * 5.5, trainCfg.y + 2.5, 3.6, 3.5);
            }
          }
        }
        ctx.restore();
      }

      // Emissive lights & windows auto-kindle at dusk/night, dim in daylight (CS-15)
      if (nightK > 0.02) {
        ctx.save();
        ctx.globalAlpha = nightK;
        ctx.globalCompositeOperation = 'screen';
        ctx.drawImage(emissiveCanvas, 0, 0);
        ctx.restore();
      }

      // Category 4: Blinking Red Skyscraper Aviation Beacons (night)
      if (nightK > 0.42 && opts.skyscraperBeacons) {
        for (const bk of opts.skyscraperBeacons) {
          const pulse = Math.max(0, Math.sin(state.t * 2.1 + (bk.phase ?? 0)));
          const intensity = Math.pow(pulse, 4) * nightK;
          if (intensity > 0.05) {
            paintGlowHalo(ctx, bk.x, bk.y, 12, 'rgba(242, 74, 74, 1)', intensity * 0.72);
            ctx.fillStyle = `rgba(255, 135, 135, ${intensity.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(bk.x, bk.y, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Category 2: Volumetric God Rays (sunlight shafts by day, moonlight by night)
      if (opts.godRays && opts.godRays.length) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const rayCol = state.timeOfDay < 0.62 ? '255, 224, 152' : '168, 214, 222';
        const weatherDim = state.weather === 'rain' ? 0.42 : 1.0;
        for (let i = 0; i < opts.godRays.length; i++) {
          const gr = opts.godRays[i];
          const len = gr.length ?? (opts.waterlineY + 40);
          const ang = (gr.angle ?? 0.32) + Math.sin(state.t * 0.4 + i) * 0.015;
          const rw = gr.width ?? 110;
          const alpha = (gr.alpha ?? 0.10) * weatherDim * (0.85 + 0.15 * Math.sin(state.t * 0.7 + i * 1.4));
          ctx.save();
          ctx.translate(gr.x, gr.y ?? 0);
          ctx.rotate(ang);
          const rg = ctx.createLinearGradient(0, 0, 0, len);
          rg.addColorStop(0, `rgba(${rayCol}, ${alpha.toFixed(3)})`);
          rg.addColorStop(0.65, `rgba(${rayCol}, ${(alpha * 0.45).toFixed(3)})`);
          rg.addColorStop(1, `rgba(${rayCol}, 0)`);
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.moveTo(-rw * 0.35, 0);
          ctx.lineTo(rw * 0.35, 0);
          ctx.lineTo(rw * 0.75, len);
          ctx.lineTo(-rw * 0.75, len);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // Anchored wind-reactive elements (noren, hanging lanterns, reeds, vines, foliage tufts) CS-10, CS-11
      for (const el of opts.swayElements ?? []) {
        const wSample = windField.sample(el.x, el.y, state.t, state.wind);
        if (el.kind === 'noren') {
          for (let i = 0; i < el.count; i++) {
            const nx = el.x + i * (el.w + el.gap);
            const ang = (wSample.vx * 0.0022) + Math.sin(state.t * 3.1 + i * 0.9) * 0.045 * state.wind;
            ctx.save();
            ctx.translate(nx + el.w / 2, el.y);
            ctx.transform(1, 0, Math.sin(ang) * 0.45, 1, 0, 0);
            ctx.fillStyle = el.color ?? '#eaece8';
            ctx.fillRect(-el.w / 2, 0, el.w, el.h);
            ctx.restore();
          }
        } else if (el.kind === 'lantern') {
          const ang = (wSample.vx * 0.0035) + Math.sin(state.t * 2.4 + el.x) * 0.06 * state.wind;
          ctx.save();
          ctx.translate(el.x, el.y);
          ctx.rotate(ang);
          ctx.strokeStyle = '#181412';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, el.len);
          ctx.stroke();
          ctx.fillStyle = nightK > 0.35 ? (el.color ?? '#ffd180') : '#b89468';
          ctx.beginPath();
          ctx.ellipse(0, el.len + 5, 5, 7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (el.kind === 'reed') {
          const bend = (wSample.vx * 0.18) * (0.5 + 0.5 * Math.sin(state.t * 2.2 + el.x * 0.04));
          ctx.save();
          ctx.strokeStyle = el.color ?? '#13221a';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(el.x, el.y);
          ctx.quadraticCurveTo(el.x + bend * 0.35, el.y - el.h * 0.55, el.x + bend, el.y - el.h);
          ctx.stroke();
          ctx.restore();
        } else if (el.kind === 'vine') {
          const bend = (wSample.vx * 0.22) * (0.55 + 0.45 * Math.sin(state.t * 2.1 + el.x * 0.05));
          ctx.save();
          ctx.strokeStyle = el.color ?? '#1c3422';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(el.x, el.y);
          ctx.quadraticCurveTo(el.x + bend * 0.4, el.y + el.len * 0.55, el.x + bend, el.y + el.len);
          ctx.stroke();
          ctx.fillStyle = el.leafColor ?? '#4d7236';
          for (let li = 1; li <= 4; li++) {
            const u = li / 4.4;
            const lx = el.x + bend * u * u;
            const ly = el.y + el.len * u;
            ctx.beginPath();
            ctx.ellipse(lx + (li % 2 === 0 ? 3 : -3), ly, 3.2, 1.8, (li % 2 === 0 ? 0.4 : -0.4), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else if (el.kind === 'foliage') {
          const ang = (wSample.vx * 0.0028) + Math.sin(state.t * 2.6 + el.x * 0.03) * 0.05 * state.wind;
          ctx.save();
          ctx.translate(el.x, el.y);
          ctx.rotate(ang);
          ctx.fillStyle = el.color ?? '#5a7e3a';
          for (let s = -1; s <= 1; s++) {
            ctx.beginPath();
            ctx.ellipse(s * 5, -6 - Math.abs(s) * 2, 5.5, 3, s * 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // Category 4: Steam & Smoke Wisps (rising, curling, drifting strictly downwind CS-24)
      if (steamSources.length) {
        if (!state.paused) {
          steamTimer -= dt;
          if (steamTimer <= 0) {
            steamTimer = 0.24;
            for (const src of steamSources) {
              if (steamPuffs.length < 45) {
                steamPuffs.push({
                  x: src.x + (rng() - 0.5) * (src.width ?? 10),
                  y: src.y,
                  r: 4 + rng() * 3,
                  vy: -(16 + rng() * 10),
                  age: 0,
                  life: 2.6 + rng() * 1.4,
                  color: src.color ?? 'rgba(234, 236, 232, 0.20)',
                });
              }
            }
          }
        }
        ctx.save();
        for (let i = steamPuffs.length - 1; i >= 0; i--) {
          const sp = steamPuffs[i];
          if (!state.paused) {
            const ws = windField.sample(sp.x, sp.y, state.t, state.wind);
            sp.age += dt;
            sp.x += (ws.vx * 0.45 + Math.sin(sp.age * 2.5) * 4) * dt;
            sp.y += sp.vy * dt;
            sp.r += 4.2 * dt;
          }
          if (sp.age >= sp.life) { steamPuffs.splice(i, 1); continue; }
          const p = sp.age / sp.life;
          const fade = Math.sin(p * Math.PI);
          ctx.globalAlpha = Math.max(0, fade * 0.65);
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, Math.max(0.5, sp.r), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Category 3: Active Water Reflections, Shimmer & Wet Surface Specularity
      ctx.save();
      ctx.fillStyle = `rgba(255, 224, 168, ${(0.03 + 0.025 * state.wind).toFixed(3)})`;
      for (let i = 0; i < 10; i++) {
        const sy = opts.waterlineY + 14 + i * 16;
        if (sy >= H - 10) break;
        const sx = (W * 0.18 + i * 95 + state.t * (12 * state.wind) + Math.sin(state.t * 1.2 + i) * 18) % W;
        ctx.fillRect(sx, sy, 44 + (i % 3) * 26, 1.5);
      }
      if (nightK > 0.15 && opts.glows) {
        ctx.fillStyle = `rgba(255, 209, 128, ${(0.075 * nightK).toFixed(3)})`;
        for (const gl of opts.glows) {
          for (let r = 0; r < 4; r++) {
            const wy = opts.waterlineY + 12 + r * 22;
            if (wy >= H - 8) break;
            const wx = gl.x - 24 + Math.sin(state.t * 2.1 + r * 1.5) * (6 + state.wind * 4);
            ctx.fillRect(wx, wy, 48 - r * 7, 2);
          }
        }
      }
      if (opts.wetSurface || state.weather === 'rain') {
        const wsY = opts.wetSurface?.y ?? opts.waterlineY;
        ctx.globalCompositeOperation = 'screen';
        for (const hl of opts.wetSurface?.highlights ?? [{ x: W * 0.3, w: 180 }]) {
          const wg = ctx.createLinearGradient(hl.x, wsY, hl.x + hl.w, wsY);
          wg.addColorStop(0, 'rgba(189, 218, 215, 0)');
          wg.addColorStop(0.5, state.weather === 'rain' ? 'rgba(189, 218, 215, 0.16)' : 'rgba(255, 209, 128, 0.09)');
          wg.addColorStop(1, 'rgba(189, 218, 215, 0)');
          ctx.fillStyle = wg;
          ctx.fillRect(hl.x, wsY, hl.w, 3);
        }
      }
      ctx.restore();

      if (!state.paused && opts.pondActivity) {
        koiTimer -= dt;
        if (koiTimer <= 0) {
          koiTimer = 1.4 + rng() * 2.2;
          spawnRipple(W * (0.18 + rng() * 0.68), opts.waterlineY + 24 + rng() * (H - opts.waterlineY - 45), 18 + rng() * 14, 0.75, 'rgba(244, 210, 170, 0.30)');
        }
      }

      // Category 2: Ground Mist / Low Fog & Atmospheric Mist Band
      if (groundMistBands.length && state.mist > 0.05) {
        ctx.save();
        for (const gm of groundMistBands) {
          if (!state.paused) {
            gm.x -= gm.speed * Math.max(0.3, state.wind) * dt;
            if (gm.x < -gm.rx * 1.5) gm.x = W + gm.rx * 1.5;
          }
          const a = gm.alpha * Math.min(1.4, state.mist) * (0.55 + 0.45 * nightK);
          const mg = ctx.createRadialGradient(gm.x, gm.y, gm.ry * 0.15, gm.x, gm.y, gm.rx);
          mg.addColorStop(0, `rgba(189, 218, 215, ${a.toFixed(3)})`);
          mg.addColorStop(1, 'rgba(189, 218, 215, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.ellipse(gm.x, gm.y, gm.rx, gm.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if (state.mist > 0.05) {
        const mistAlpha = Math.max(0, (state.mist - 0.4) * 0.22);
        if (mistAlpha > 0) paintMistBand(ctx, W, opts.waterlineY - 120, opts.waterlineY + 20, `rgba(189, 218, 215, ${mistAlpha.toFixed(3)})`);
      }

      // Optical radial halation scaled by nightLightFactor
      const bloomScale = (state.bloom / 1.45) * nightK;
      if (bloomScale > 0.02) {
        for (const gl of opts.glows ?? []) {
          paintGlowHalo(ctx, gl.x, gl.y, gl.radius, gl.color, Math.min(0.85, gl.alpha * bloomScale));
        }
      }

      // Category 1: Roof-reactive Rain & Eave Drips (CS-20, CS-21, CS-22, CS-23)
      const roofs = opts.roofColliders ?? [];
      if (state.weather === 'rain') {
        const slant = 0.06 + state.wind * 0.11;
        ctx.save();
        ctx.lineCap = 'round';
        for (const d of drops) {
          if (!state.paused) {
            d.x -= d.speed * slant * dt;
            d.y += d.speed * dt;
            let hitRoof = false;
            for (const r of roofs) {
              if (d.x >= r.x && d.x <= r.x + r.w && d.y >= r.y && d.y <= r.y + r.h) {
                hitRoof = true;
                if (d.plane >= 1 && roofSplashes.length < 48 && rng() < 0.35) {
                  roofSplashes.push({ x: d.x, y: r.y, vx: (rng() - 0.5) * 40 - state.wind * 15, vy: -28 - rng() * 35, t: 0, life: 0.22 });
                }
                break;
              }
              if (d.x >= r.x + 8 && d.x <= r.x + r.w - 8 && d.y > r.y + r.h && d.y < r.dryBottom) {
                hitRoof = true;
                break;
              }
            }
            if (!hitRoof && d.y >= opts.waterlineY && d.plane >= 1 && rng() < 0.08) {
              spawnRipple(d.x, opts.waterlineY + rng() * (H - opts.waterlineY - 12), 12 + rng() * 14, 1.3, 'rgba(189, 218, 215, 0.35)');
            }
            if (hitRoof || d.y > H + 40) {
              d.y = -40 - rng() * 40;
              d.x = rng() * (W + 220);
            }
          }
          ctx.strokeStyle = `rgba(189, 218, 215, ${d.alpha.toFixed(2)})`;
          ctx.lineWidth = d.w;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * slant, d.y + d.len);
          ctx.stroke();
        }

        // Roof splashes
        for (let i = roofSplashes.length - 1; i >= 0; i--) {
          const sp = roofSplashes[i];
          if (!state.paused) {
            sp.t += dt;
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.vy += 260 * dt;
          }
          if (sp.t >= sp.life) { roofSplashes.splice(i, 1); continue; }
          ctx.fillStyle = `rgba(195, 224, 222, ${(1 - sp.t / sp.life) * 0.55})`;
          ctx.fillRect(sp.x, sp.y, 2, 2);
        }

        // Eave drips (CS-23)
        if (!state.paused && roofs.length) {
          eaveTimer -= dt;
          if (eaveTimer <= 0) {
            eaveTimer = 0.09;
            const r = roofs[Math.floor(rng() * roofs.length)];
            if (r.eaves && r.eaves.length) {
              const [ex, ey] = r.eaves[Math.floor(rng() * r.eaves.length)];
              eaveDrips.push({ x: ex + (rng() - 0.5) * 8, y: ey, vy: 80, dryBottom: r.dryBottom });
            }
          }
        }
        ctx.fillStyle = 'rgba(204, 232, 230, 0.65)';
        for (let i = eaveDrips.length - 1; i >= 0; i--) {
          const dr = eaveDrips[i];
          if (!state.paused) {
            dr.vy += 420 * dt;
            dr.y += dr.vy * dt;
            dr.x -= state.wind * 10 * dt;
          }
          if (dr.y >= opts.waterlineY) {
            spawnRipple(dr.x, opts.waterlineY + 4 + rng() * 14, 14, 1.2, 'rgba(189, 218, 215, 0.4)');
            eaveDrips.splice(i, 1);
            continue;
          }
          ctx.fillRect(dr.x, dr.y, 1.6, 5);
        }
        ctx.restore();
      }

      // Category 1: 3-Depth-Layer Snowflakes
      if (state.weather === 'snow') {
        ctx.save();
        for (const sf of snowflakes) {
          if (!state.paused) {
            const ws = windField.sample(sf.x, sf.y, state.t, state.wind);
            sf.phase += dt * 1.4;
            sf.x += (ws.vx * 0.65 + Math.sin(sf.phase) * 14) * dt;
            sf.y += sf.vy * dt;
            let blocked = false;
            if (sf.plane === 1) {
              for (const r of roofs) {
                if (sf.x >= r.x + 6 && sf.x <= r.x + r.w - 6 && sf.y > r.y && sf.y < r.dryBottom) {
                  blocked = true;
                  break;
                }
              }
            }
            if (blocked || sf.y > (sf.plane === 1 ? opts.waterlineY + 18 : H + 20) || sf.x < -30) {
              sf.x = rng() * (W + 140);
              sf.y = -15 - rng() * 35;
            }
          }
          if (sf.plane === 2) {
            ctx.globalAlpha = sf.alpha;
            ctx.drawImage(snowBokeh, sf.x - sf.r, sf.y - sf.r, sf.r * 2, sf.r * 2);
          } else {
            ctx.globalAlpha = sf.alpha;
            ctx.fillStyle = '#ebf5fa';
            ctx.beginPath();
            ctx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // Category 1: 3-Depth-Layer Sakura Petals (CS-05, CS-12, CS-18)
      if (state.weather === 'sakura') {
        for (const p of petals) {
          if (!state.paused) {
            if (p.floating) {
              const ws = windField.sample(p.x, p.y, state.t, state.wind);
              p.x += ws.vx * 0.16 * dt;
              p.floatLife -= dt;
              if (p.floatLife <= 0 || p.x < -20) resetSakuraPetal(p);
            } else {
              const ws = windField.sample(p.x, p.y, state.t, state.wind);
              const pMult = p.plane === 0 ? 0.55 : p.plane === 1 ? 1.0 : 1.55;
              p.phase += dt * 1.8;
              p.tumble += dt * 2.4;
              p.x += (ws.vx * pMult + Math.sin(p.phase) * 16 * pMult) * dt;
              p.y += (p.vy + ws.vy * 0.4) * dt;
              p.rot += dt * (0.9 + state.wind * 0.6);
              if (p.plane === 1 && p.y >= opts.waterlineY + 6 + rng() * 32) {
                p.floating = true;
                spawnRipple(p.x, p.y, 10, 1.1, 'rgba(242, 181, 196, 0.35)');
              } else if (p.x < -30 || p.y > H + 20) {
                resetSakuraPetal(p);
              }
            }
          }
          if (p.plane === 2) {
            ctx.save();
            ctx.globalAlpha = 0.56;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.drawImage(sakuraBokeh, -p.size * 1.4, -p.size, p.size * 2.8, p.size * 2);
            ctx.restore();
          } else {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.floating ? 0 : p.rot);
            const flip = p.floating ? 0.35 : Math.max(0.22, Math.abs(Math.cos(p.tumble))) * 0.55;
            ctx.fillStyle = p.plane === 0 ? 'rgba(242, 181, 196, 0.38)' : (p.floating ? 'rgba(242, 181, 196, 0.55)' : 'rgba(242, 181, 196, 0.82)');
            ctx.beginPath();
            ctx.ellipse(0, 0, Math.max(0.4, p.size), Math.max(0.4, p.size * flip), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // Category 1: 3-Depth-Layer Autumn Leaves (swirl + ground/water slide)
      if (state.weather === 'autumn') {
        for (const a of autumnLeaves) {
          if (!state.paused) {
            const ws = windField.sample(a.x, a.y, state.t, state.wind);
            if (a.sliding) {
              a.x += (ws.vx * 0.32 + a.slideVx) * dt;
              a.slideVx *= 0.96;
              a.slideLife -= dt;
              if (a.slideLife <= 0 || a.x < -25) resetAutumnLeaf(a);
            } else {
              const pMult = a.plane === 0 ? 0.55 : a.plane === 1 ? 1.0 : 1.6;
              a.phase += dt * 2.2;
              a.tumble += dt * 2.8;
              a.x += (ws.vx * pMult + Math.sin(a.phase) * 22 * pMult) * dt;
              a.y += a.vy * dt;
              a.rot += dt * (1.4 + state.wind * 0.7);
              if (a.plane === 1 && a.y >= opts.waterlineY + 4 + rng() * 28) {
                a.sliding = true;
                a.slideVx = ws.vx * 0.35;
                spawnRipple(a.x, a.y, 11, 1.0, 'rgba(230, 169, 56, 0.32)');
              } else if (a.x < -30 || a.y > H + 20) {
                resetAutumnLeaf(a);
              }
            }
          }
          if (a.plane === 2) {
            ctx.save();
            ctx.globalAlpha = 0.54;
            ctx.translate(a.x, a.y);
            ctx.rotate(a.rot);
            const spr = autumnBokehs[a.colorIdx % autumnBokehs.length];
            ctx.drawImage(spr, -a.size * 1.35, -a.size, a.size * 2.7, a.size * 2);
            ctx.restore();
          } else {
            ctx.save();
            ctx.globalAlpha = a.sliding ? Math.max(0, Math.min(0.75, a.slideLife * 0.5)) : (a.plane === 0 ? 0.42 : 0.85);
            ctx.translate(a.x, a.y);
            ctx.rotate(a.sliding ? 0.08 : a.rot);
            const flip = a.sliding ? 0.32 : Math.max(0.24, Math.abs(Math.cos(a.tumble))) * 0.54;
            ctx.fillStyle = AUTUMN_COLORS[a.colorIdx];
            ctx.beginPath();
            ctx.ellipse(0, 0, Math.max(0.5, a.size), Math.max(0.5, a.size * flip), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // Causal Deciduous Leaves (CS-06, CS-12, CS-18) in non-autumn/non-snow scenes
      if (state.weather !== 'autumn' && state.weather !== 'snow') {
        for (const l of leaves) {
          if (!state.paused) {
            if (l.floating) {
              const ws = windField.sample(l.x, l.y, state.t, state.wind);
              l.x += ws.vx * 0.15 * dt;
              l.floatLife -= dt;
              if (l.floatLife <= 0 || l.x < -20) resetLeaf(l);
            } else {
              const ws = windField.sample(l.x, l.y, state.t, state.wind);
              l.phase += dt * 2.1;
              l.x += (ws.vx * 0.9 + Math.sin(l.phase) * 12) * dt;
              l.y += l.vy * dt;
              l.rot += dt * (1.2 + state.wind * 0.5);
              if (l.y >= opts.waterlineY + 4 + rng() * 28) {
                l.floating = true;
                spawnRipple(l.x, l.y, 10, 1.0, 'rgba(160, 195, 130, 0.32)');
              } else if (l.x < -24 || l.y > H + 12) {
                resetLeaf(l);
              }
            }
          }
          ctx.save();
          ctx.translate(l.x, l.y);
          ctx.rotate(l.floating ? 0.1 : l.rot);
          ctx.fillStyle = l.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, Math.max(0.4, l.size), Math.max(0.4, l.floating ? l.size * 0.34 : l.size * 0.48), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Category 1: Dandelion Seeds / Pollen (lazy upward + sideways drift in warm daylight)
      if (pollen.length && dayK > 0.08 && state.weather !== 'rain' && state.weather !== 'snow') {
        ctx.save();
        for (const po of pollen) {
          if (!state.paused) {
            const ws = windField.sample(po.x, po.y, state.t, state.wind * 0.6);
            po.phase += dt * 1.5;
            po.x += (po.vx + ws.vx * 0.25 + Math.sin(po.phase) * 7) * dt;
            po.y += (po.vy + Math.cos(po.phase * 0.8) * 3) * dt;
            if (po.y < -12 || po.x < -20 || po.x > W + 20) {
              po.x = rng() * W;
              po.y = opts.waterlineY + 10 + rng() * 35;
            }
          }
          const a = (po.plane === 0 ? 0.32 : po.plane === 1 ? 0.65 : 0.45) * Math.min(1, dayK * 1.3);
          ctx.fillStyle = `rgba(255, 250, 232, ${a.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(po.x, po.y, po.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Category 3: Concentric Active Water Ripple Rings
      ctx.save();
      ctx.lineWidth = 1.2;
      for (let i = activeRipples.length - 1; i >= 0; i--) {
        const rp = activeRipples[i];
        if (!state.paused) rp.t += rp.speed * dt;
        if (rp.t >= 1) { activeRipples.splice(i, 1); continue; }
        const rx = Math.max(0.2, rp.t * rp.maxR);
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = Math.max(0, 1 - rp.t);
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rx, Math.max(0.2, rx * 0.28), 0, 0, Math.PI * 2);
        ctx.stroke();
        if (rp.maxR >= 14 && rp.t > 0.22) {
          const rx2 = Math.max(0.2, (rp.t - 0.18) * rp.maxR * 0.72);
          ctx.globalAlpha = Math.max(0, (1 - rp.t) * 0.55);
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rx2, Math.max(0.2, rx2 * 0.28), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // Category 2: Fireflies (yellow-green glowing orbs at twilight/night, never in rain/snow) CS-07
      if (nightK > 0.45 && state.weather !== 'rain' && state.weather !== 'snow') {
        for (const f of fireflies) {
          if (!state.paused) {
            f.phase += dt * 1.8;
            const ws = windField.sample(f.x, f.y, state.t, state.wind * 0.25);
            f.x += (f.vx + ws.vx * 0.12 + Math.sin(f.phase * 0.7) * 8) * dt;
            f.y += (f.vy + Math.cos(f.phase * 0.6) * 5) * dt;
            if (f.x < 0) f.x = W;
            if (f.x > W) f.x = 0;
          }
          const a = (0.25 + 0.58 * (0.5 + 0.5 * Math.sin(f.phase * 2.1))) * nightK;
          paintGlowHalo(ctx, f.x, f.y, f.r * 5.8, 'rgba(218, 245, 130, 1)', a * 0.68);
          ctx.fillStyle = `rgba(255, 248, 196, ${Math.min(1, a * 1.1).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(f.x, f.y, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Subtle analog film grain (handled by WebGL2 shader when GPU pipeline active; 2D fallback only)
      if (!gpuPost) {
        ctx.save();
        ctx.globalAlpha = 0.025;
        const pat = ctx.createPattern(grain, 'repeat');
        if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); }
        ctx.restore();
      }
    }

    // Optional studio HUD tag
    if (state.hud && opts.title) {
      ctx.save();
      ctx.fillStyle = 'rgba(21, 34, 29, 0.84)';
      ctx.strokeStyle = 'rgba(244, 184, 96, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(18, 18, 224, 30, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#eaece8';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(opts.title, 30, 37);
      ctx.restore();
    }
    ctx.restore();

    if (gpuPost) {
      gpuPost.present(state.view === 'final', state.wind, state.t, state.bloom, nightLightFactor(state.timeOfDay));
    } else if (fallbackCtx) {
      fallbackCtx.drawImage(sceneCanvas, 0, 0);
    }
  }

  /**
   * 2-Pass WebGL2 GPU Pipeline:
   *   Pass 1: 32x24 Subdivided 2D Mesh Wind Deformation (4-octave fBm + 4-layer foliage + mask clamp)
   *   Pass 2: Screen-Space Warm-vs-Cool Color Grading, Soft Radial Bloom & 2.5% Film Grain
   */
  function createAnimeWebGLPipeline() {
    const gl = /** @type {WebGL2RenderingContext|null} */ (canvas.getContext('webgl2', {
      preserveDrawingBuffer: true, alpha: false, antialias: false, depth: false, stencil: false,
    }));
    if (!gl) return null;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn('[animecore-gl] shader error:', gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const link = (vsSrc, fsSrc) => {
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return null;
      const p = gl.createProgram();
      if (!p) return null;
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        console.warn('[animecore-gl] link error:', gl.getProgramInfoLog(p));
        gl.deleteProgram(p);
        return null;
      }
      return p;
    };

    const WIND_VS = `#version 300 es
    precision highp float;
    layout(location = 0) in vec2 a_uv;
    uniform sampler2D u_windMask;
    uniform vec4 u_wind;     // x = strength [0..1], y = dir.x, z = dir.y, w = time
    uniform vec2 u_res;
    uniform vec2 u_maxDisp;  // px clamp
    out vec2 v_uv;
    float h2(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float vn(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float fbm4(vec2 p) {
      float s = 0.0, a = 0.5, f = 1.0;
      for (int i = 0; i < 4; i++) { s += vn(p * f) * a; f *= 2.02; a *= 0.5; }
      return s;
    }
    void main() {
      float mask = textureLod(u_windMask, a_uv, 0.0).r;
      vec2 px = a_uv * u_res;
      float str = clamp(u_wind.x, 0.0, 1.0);
      vec2 dir = normalize(length(u_wind.yz) > 1e-4 ? u_wind.yz : vec2(1.0, 0.0));
      float t = u_wind.w;
      float gust = fbm4(px * 0.008 - dir * (t * 0.52));
      float macroSway = sin(t * 1.15 + px.x * 0.007 + gust * 1.8) * 3.4;
      float branchOsc = sin(t * 2.75 + px.x * 0.025 - px.y * 0.018 + gust * 3.0) * 1.8;
      float ph = h2(floor(px * 0.04)) * 6.2831853;
      vec2 clusterWobble = vec2(cos(t * 3.8 + ph), sin(t * 4.6 + ph)) * 1.1;
      vec2 leafFlutter = vec2(sin(t * 11.8 + px.x * 0.14), cos(t * 13.2 + px.y * 0.12)) * (0.35 + gust * gust * 1.2) * 0.85;
      vec2 disp = (dir * (macroSway + branchOsc) + vec2(0.0, abs(macroSway) * 0.12) + clusterWobble + leafFlutter) * (mask * str);
      disp = clamp(disp, -u_maxDisp, u_maxDisp);
      v_uv = a_uv;
      gl_Position = vec4((a_uv + disp / u_res) * 2.0 - 1.0, 0.0, 1.0);
    }`;

    const WIND_FS = `#version 300 es
    precision highp float;
    uniform sampler2D u_scene;
    in vec2 v_uv;
    out vec4 o;
    void main() { o = texture(u_scene, v_uv); }`;

    const POST_VS = `#version 300 es
    precision highp float;
    out vec2 v_uv;
    void main() {
      vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
      v_uv = p;
      gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
    }`;

    const POST_FS = `#version 300 es
    precision highp float;
    uniform sampler2D u_tex;
    uniform vec2 u_invRes;
    uniform vec4 u_post; // x = active (1/0), y = bloom, z = time, w = nightK
    in vec2 v_uv;
    out vec4 o;
    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    void main() {
      vec3 col = texture(u_tex, v_uv).rgb;
      if (u_post.x > 0.5) {
        // 9-tap soft warm radial bloom around glowing windows & lanterns
        vec3 bsum = vec3(0.0);
        vec2 stepUv = u_invRes * 3.5;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec3 s = texture(u_tex, v_uv + vec2(float(i), float(j)) * stepUv).rgb;
            float bl = max(0.0, luma(s) - 0.78);
            bsum += s * bl;
          }
        }
        col += (bsum / 9.0) * (0.22 * u_post.y * (0.3 + 0.7 * u_post.w));

        // Warm-vs-Cool color grading: shadows toward deep teal/slate, highlights toward warm amber
        float lm = luma(col);
        float shW = 1.0 - smoothstep(0.06, 0.46, lm);
        float hiW = smoothstep(0.50, 0.92, lm);
        float gradeK = 0.35 + 0.65 * u_post.w;
        col += (vec3(-0.022, 0.012, 0.022) * shW + vec3(0.048, 0.024, -0.020) * hiW) * gradeK;

        // Subtle 2.5% animated film grain
        float gn = fract(sin(dot(gl_FragCoord.xy + fract(u_post.z) * 173.0, vec2(12.9898, 78.233))) * 43758.5453);
        col += (gn - 0.5) * 0.025;
      }
      o = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`;

    const windProg = link(WIND_VS, WIND_FS);
    const postProg = link(POST_VS, POST_FS);
    if (!windProg || !postProg) return null;

    // 32x24 subdivided 2D mesh
    const COLS = 32, ROWS = 24;
    const verts = new Float32Array((COLS + 1) * (ROWS + 1) * 2);
    let vi = 0;
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) { verts[vi++] = c / COLS; verts[vi++] = r / ROWS; }
    const idx = new Uint16Array(COLS * ROWS * 6);
    let ii = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i0 = r * (COLS + 1) + c, i1 = i0 + 1, i2 = i0 + COLS + 1, i3 = i2 + 1;
      idx[ii++] = i0; idx[ii++] = i2; idx[ii++] = i1;
      idx[ii++] = i1; idx[ii++] = i2; idx[ii++] = i3;
    }
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ebo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    const makeTex = (srcCanvas) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, srcCanvas);
      return t;
    };
    const sceneTex = makeTex(sceneCanvas);
    const maskTex = makeTex(windMaskCanvas);

    // Internal FBO for wind-deformed scene
    const fboTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const locW = {
      scene: gl.getUniformLocation(windProg, 'u_scene'),
      mask: gl.getUniformLocation(windProg, 'u_windMask'),
      wind: gl.getUniformLocation(windProg, 'u_wind'),
      res: gl.getUniformLocation(windProg, 'u_res'),
      maxDisp: gl.getUniformLocation(windProg, 'u_maxDisp'),
    };
    const locP = {
      tex: gl.getUniformLocation(postProg, 'u_tex'),
      invRes: gl.getUniformLocation(postProg, 'u_invRes'),
      post: gl.getUniformLocation(postProg, 'u_post'),
    };

    return {
      present(isFinal, windVal, timeSec, bloomVal, nightK) {
        gl.viewport(0, 0, W, H);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, sceneTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sceneCanvas);

        // Pass 1: 2D GPU Mesh Wind Deformation into FBO
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.useProgram(windProg);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sceneTex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, maskTex);
        gl.uniform1i(locW.scene, 0);
        gl.uniform1i(locW.mask, 1);
        gl.uniform4f(locW.wind, isFinal ? Math.min(1, windVal / 2.2) : 0, 1, 0, timeSec);
        gl.uniform2f(locW.res, W, H);
        gl.uniform2f(locW.maxDisp, 5.5, 3.0);
        gl.bindVertexArray(vao);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);

        // Pass 2: Screen-space Color Grading, Bloom & Film Grain
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindVertexArray(null);
        gl.useProgram(postProg);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fboTex);
        gl.uniform1i(locP.tex, 0);
        gl.uniform2f(locP.invRes, 1 / W, 1 / H);
        gl.uniform4f(locP.post, isFinal ? 1 : 0, bloomVal, timeSec, nightK);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }

  const gpuPost = createAnimeWebGLPipeline();
  const fallbackCtx = gpuPost ? null : /** @type {CanvasRenderingContext2D|null} */ (canvas.getContext('2d'));

  function loop(now) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    fpsAcc += dt;
    fpsCount++;
    if (fpsAcc >= 0.5) {
      state.fps = Math.round(fpsCount / fpsAcc);
      fpsAcc = 0;
      fpsCount = 0;
    }
    renderFrame(dt);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);

  const contract = {
    get ready() { return state.ready; },
    stats: () => ({ fps: state.fps, scene: opts.title ?? 'animecore', paused: state.paused, timeOfDay: state.timeOfDay, wind: state.wind, weather: state.weather }),
    pause(on = true) { state.paused = !!on; return state.paused; },
    set(patch = {}) {
      if ('hud' in patch) state.hud = !!patch.hud;
      if ('view' in patch && typeof patch.view === 'string') state.view = patch.view;
      if ('env' in patch) {
        if (patch.env === null) {
          state.bloom = 1.45;
          state.exposure = 1.0;
          state.mist = 0.83;
          state.timeOfDay = defaultTime;
          state.wind = defaultWind;
          state.weather = defaultWeather;
        } else if (patch.env && typeof patch.env === 'object') {
          if (patch.env.bloom?.intensity !== undefined) state.bloom = Number(patch.env.bloom.intensity);
          if (patch.env.grade?.exposure !== undefined) state.exposure = Number(patch.env.grade.exposure);
          if (patch.env.fog?.density !== undefined) state.mist = Number(patch.env.fog.density);
          if (patch.env.timeOfDay !== undefined) state.timeOfDay = Math.max(0, Math.min(1, Number(patch.env.timeOfDay)));
          if (patch.env.wind !== undefined) {
            const wv = typeof patch.env.wind === 'number'
              ? patch.env.wind
              : (patch.env.wind?.raw !== undefined ? Number(patch.env.wind.raw) : Number(patch.env.wind?.strength ?? state.wind) * 2.2);
            state.wind = Math.max(0, Math.min(2.5, Number(wv)));
          }
          if (typeof patch.env.weather === 'string') {
            state.weather = patch.env.weather === 'auto' ? defaultWeather : patch.env.weather;
          }
        }
      }
      renderFrame(0);
      return state;
    },
    capture(view = 'final', scale = 1) {
      const prevView = state.view;
      state.view = view || prevView;
      renderFrame(0);
      const url = (() => {
        if (scale <= 1) return canvas.toDataURL('image/png');
        const out = document.createElement('canvas');
        out.width = W * scale;
        out.height = H * scale;
        const g = /** @type {CanvasRenderingContext2D} */ (out.getContext('2d'));
        g.drawImage(canvas, 0, 0, out.width, out.height);
        return out.toDataURL('image/png');
      })();
      state.view = prevView;
      renderFrame(0);
      return url;
    },
  };

  /** @type {any} */ (globalThis).__ac = contract;
  /** @type {any} */ (globalThis).__px = contract;
  return contract;
}


/**
 * Create a 2.5D Shader-Animated Artwork scene: uses a high-resolution painted/generated artwork texture
 * as the base scene and animates it via WebGL2 shaders (color/luminance wind masking, water ripple &
 * reflection distortion, depth-aware Day/Night lighting, selective emissive window/lantern bloom)
 * plus a transparent Canvas2D overlay for 3-depth-layer particles, fireflies, steam, and mist.
 * @param {any} opts
 */
export function createArtworkScene(opts) {
  const W = opts.width ?? 1280;
  const H = opts.height ?? 720;
  const canvas = opts.canvas;
  canvas.width = W;
  canvas.height = H;

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = W;
  baseCanvas.height = H;
  const baseCtx = /** @type {CanvasRenderingContext2D} */ (baseCanvas.getContext('2d'));

  const depthCanvas = document.createElement('canvas');
  depthCanvas.width = W;
  depthCanvas.height = H;
  const depthCtx = /** @type {CanvasRenderingContext2D} */ (depthCanvas.getContext('2d'));
  if (typeof opts.paintDepth === 'function') opts.paintDepth(depthCtx, W, H);
  else paintDepthSkyAndWater(depthCtx, W, H, opts.waterlineY);

  const maskBytes = new Uint8Array(W * H * 4);

  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.width = W;
  overlayCanvas.height = H;
  const oCtx = /** @type {CanvasRenderingContext2D} */ (overlayCanvas.getContext('2d'));

  const rng = createRng(101);
  const windField = createWindField();
  const defaultTime = opts.defaultTimeOfDay ?? 0.78;
  const defaultWind = opts.defaultWind ?? 0.9;
  const defaultWeather = opts.weather ?? 'sakura';

  let urlEnv = {};
  let urlView = 'final';
  let urlHud = true;
  try {
    const sp = new URLSearchParams(globalThis.location?.search ?? '');
    if (sp.get('nohud') === '1' || sp.get('hud') === '0') urlHud = false;
    if (sp.get('view')) urlView = String(sp.get('view'));
    if (sp.get('env')) urlEnv = JSON.parse(String(sp.get('env')));
  } catch {}

  const state = {
    paused: false,
    hud: urlHud,
    view: urlView,
    bloom: Number(urlEnv.bloom?.intensity ?? 1.45),
    exposure: Number(urlEnv.grade?.exposure ?? 1.0),
    mist: Number(urlEnv.fog?.density ?? 0.83),
    timeOfDay: Math.max(0, Math.min(1, Number(urlEnv.timeOfDay ?? defaultTime))),
    wind: Math.max(0, Math.min(2.5, Number(typeof urlEnv.wind === 'number' ? urlEnv.wind : defaultWind))),
    weather: typeof urlEnv.weather === 'string' && urlEnv.weather !== 'auto' ? urlEnv.weather : defaultWeather,
    fps: 60,
    ready: false,
    t: 0,
  };

  function nightLightFactor(tod) {
    if (tod <= 0.30) return 0.08;
    if (tod >= 0.65) return 1.0;
    const u = (tod - 0.30) / 0.35;
    return 0.08 + 0.92 * (u * u * (3 - 2 * u));
  }

  function makeBokehSprite(r, rgb) {
    const size = Math.ceil(r * 2 + 4);
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const cx = size / 2;
    const grad = g.createRadialGradient(cx, cx, r * 0.1, cx, cx, r);
    grad.addColorStop(0, `rgba(${rgb}, 0.78)`);
    grad.addColorStop(0.55, `rgba(${rgb}, 0.36)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cx, r, 0, Math.PI * 2);
    g.fill();
    return c;
  }
  const sakuraBokeh = makeBokehSprite(12, '247, 207, 217');
  const snowBokeh = makeBokehSprite(11, '235, 245, 250');
  const autumnBokehs = [
    makeBokehSprite(12, '217, 107, 39'),
    makeBokehSprite(12, '184, 59, 42'),
    makeBokehSprite(12, '230, 169, 56'),
  ];

  // Build RGBA8 segmentation mask from artwork colors/luminance + softly feathered depth map + staticRects
  function buildArtworkMask() {
    const imgData = baseCtx.getImageData(0, 0, W, H);
    const dRaw = depthCtx.getImageData(0, 0, W, H).data;
    // Feather depthCanvas with blur(24px) so day/dawn aerial scattering never shows hard rectangle/oval seams
    const blurDepth = document.createElement('canvas');
    blurDepth.width = W;
    blurDepth.height = H;
    const bdCtx = /** @type {CanvasRenderingContext2D} */ (blurDepth.getContext('2d'));
    bdCtx.filter = 'blur(24px)';
    bdCtx.drawImage(depthCanvas, 0, 0);
    bdCtx.filter = 'none';
    const dData = bdCtx.getImageData(0, 0, W, H).data;
    const src = imgData.data;

    // Step 1: Raw foliage wind mask onto temp canvas so we can feather it 2px
    const rawWind = document.createElement('canvas');
    rawWind.width = W;
    rawWind.height = H;
    const rwCtx = /** @type {CanvasRenderingContext2D} */ (rawWind.getContext('2d'));
    const rwImg = rwCtx.createImageData(W, H);
    const rw = rwImg.data;
    const dst = maskBytes;
    const wy = opts.waterlineY;
    const rainyPine = opts.maskMode === 'rainy-pine';
    const staticRects = opts.staticRects ?? [];
    const excludeEmis = opts.emissiveExcludeRects ?? [];

    const inRect = (x, y, rects) => {
      for (let i = 0; i < rects.length; i++) {
        const q = rects[i];
        if (x >= q[0] && x <= q[0] + q[2] && y >= q[1] && y <= q[1] + q[3]) return true;
      }
      return false;
    };

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;
        const r = src[idx] / 255;
        const g = src[idx + 1] / 255;
        const b = src[idx + 2] / 255;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const rawZ = dRaw[idx]; // >= 200 is sky/far skyscraper/alpine backdrop (never foliage)

        // R: Foliage & Sakura Blossom wind mask (strictly restricted to mid/near trees, never sky or towers)
        let wMask = 0;
        const isSakura = r > g * 1.06 && r > b * 1.02 && b > 0.26 && (r - b) < 0.36 && lum > 0.28;
        if (y < wy + 8 && !inRect(x, y, staticRects) && rawZ < 195) {
          const isGreen = g >= r * 0.96 && g > b * 1.18 && lum > 0.04 && lum < 0.72;
          const isPine = rainyPine && g >= r * 1.04 && b >= r * 0.88 && lum > 0.04 && lum < 0.44 && y > H * 0.12;
          if (isGreen || isPine || isSakura) wMask = 255;
        }
        rw[idx] = wMask;
        rw[idx + 1] = wMask;
        rw[idx + 2] = wMask;
        rw[idx + 3] = 255;

        // G: Warm Emissive Window & Lantern mask (exclude pink sakura blossoms so only warm lights bloom)
        let eMask = 0;
        if (!inRect(x, y, excludeEmis) && !isSakura) {
          const warmHue = r > 0.56 && g > 0.34 && (r - b) > 0.28 && lum > 0.34;
          const hotLamp = lum > 0.88 && r >= b * 0.98 && y > H * 0.28;
          if (warmHue || hotLamp) {
            eMask = Math.min(255, Math.round(Math.max((r - b) * 1.5, lum) * 255));
          }
        }

        // A: Water / Wet-Surface Reflection mask
        let waterMask = 0;
        if (y >= wy - 4) {
          const ramp = Math.min(1, (y - (wy - 4)) / 16);
          waterMask = Math.round(ramp * 255);
          if (opts.preserveForegroundReeds) {
            const isDarkReed = y > H * 0.84 && lum < 0.095;
            const isLotusBud = y > H * 0.87 && r > g * 1.12;
            if (isDarkReed || isLotusBud) waterMask = 0;
          }
        }

        dst[idx] = 0;
        dst[idx + 1] = eMask;
        dst[idx + 2] = dData[idx]; // B: normalized depth z
        dst[idx + 3] = waterMask;  // A: water mask
      }
    }
    rwCtx.putImageData(rwImg, 0, 0);

    // Feather R wind mask by 2px so foliage-to-static transitions stay seamless
    const blurWind = document.createElement('canvas');
    blurWind.width = W;
    blurWind.height = H;
    const bwCtx = /** @type {CanvasRenderingContext2D} */ (blurWind.getContext('2d'));
    bwCtx.filter = 'blur(2px)';
    bwCtx.drawImage(rawWind, 0, 0);
    bwCtx.filter = 'none';
    const bwData = bwCtx.getImageData(0, 0, W, H).data;
    for (let i = 0; i < dst.length; i += 4) dst[i] = bwData[i];
  }

  // ---- Particle Pools (3 Depth Planes) ----
  const activeRipples = [];
  function spawnRipple(x, y, maxR = 16, speed = 1.1, color = 'rgba(189, 218, 215, 0.42)') {
    if (activeRipples.length > 64) activeRipples.shift();
    activeRipples.push({ x, y, t: 0, speed, maxR, color });
  }
  const roofSplashes = [];
  const eaveDrips = [];
  let eaveTimer = 0;

  const drops = Array.from({ length: 320 }, (_, idx) => {
    const plane = idx < 130 ? 0 : idx < 250 ? 1 : 2;
    return {
      plane,
      x: rng() * (W + 220),
      y: rng() * H,
      len: plane === 0 ? 14 + rng() * 14 : plane === 1 ? 24 + rng() * 22 : 36 + rng() * 30,
      speed: plane === 0 ? 430 + rng() * 160 : plane === 1 ? 740 + rng() * 240 : 1020 + rng() * 260,
      alpha: plane === 0 ? 0.09 + rng() * 0.08 : plane === 1 ? 0.16 + rng() * 0.14 : 0.24 + rng() * 0.18,
      w: plane === 2 ? 1.5 : 1,
    };
  });

  const sakuraZones = opts.sakuraZones ?? [];
  function resetSakuraPetal(p) {
    if (p.plane === 1 && sakuraZones.length > 0) {
      const z = sakuraZones[Math.floor(rng() * sakuraZones.length)];
      const a = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng());
      p.x = z.x + Math.cos(a) * z.rx * rad;
      p.y = z.y + Math.sin(a) * z.ry * rad;
    } else {
      p.x = rng() * (W + 140);
      p.y = -20 - rng() * 90;
    }
    const mult = p.plane === 0 ? 0.55 : p.plane === 1 ? 1.0 : 1.65;
    p.vy = (15 + rng() * 15) * mult;
    p.size = p.plane === 0 ? 2.1 + rng() * 1.1 : p.plane === 1 ? 3.2 + rng() * 2.6 : 6.2 + rng() * 3.4;
    p.rot = rng() * Math.PI * 2;
    p.tumble = rng() * Math.PI * 2;
    p.phase = rng() * Math.PI * 2;
    p.floating = false;
    p.floatLife = 2.8 + rng() * 2.5;
  }
  const petals = Array.from({ length: 48 }, (_, idx) => {
    const plane = idx < 14 ? 0 : idx < 40 ? 1 : 2;
    const p = { plane, x: 0, y: 0, vy: 18, size: 4, rot: 0, tumble: 0, phase: 0, floating: false, floatLife: 3 };
    resetSakuraPetal(p);
    p.y = p.plane === 1 ? p.y + rng() * 120 : rng() * H;
    return p;
  });

  const leafZones = opts.leafZones ?? [];
  const AUTUMN_COLORS = ['#d96b27', '#b83b2a', '#e6a938', '#c85224'];
  function resetAutumnLeaf(a) {
    if (a.plane === 1 && leafZones.length > 0) {
      const z = leafZones[Math.floor(rng() * leafZones.length)];
      const ang = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng());
      a.x = z.x + Math.cos(ang) * z.rx * rad;
      a.y = z.y + Math.sin(ang) * z.ry * rad;
    } else {
      a.x = rng() * (W + 160);
      a.y = -20 - rng() * 80;
    }
    const mult = a.plane === 0 ? 0.55 : a.plane === 1 ? 1.0 : 1.65;
    a.vy = (18 + rng() * 18) * mult;
    a.size = a.plane === 0 ? 2.3 + rng() * 1.2 : a.plane === 1 ? 3.8 + rng() * 2.6 : 7.0 + rng() * 3.2;
    a.rot = rng() * Math.PI * 2;
    a.tumble = rng() * Math.PI * 2;
    a.phase = rng() * Math.PI * 2;
    a.colorIdx = Math.floor(rng() * AUTUMN_COLORS.length);
    a.sliding = false;
    a.slideVx = 0;
    a.slideLife = 2.2 + rng() * 1.8;
  }
  const autumnLeaves = Array.from({ length: 44 }, (_, idx) => {
    const plane = idx < 12 ? 0 : idx < 36 ? 1 : 2;
    const a = { plane, x: 0, y: 0, vy: 22, size: 4, rot: 0, tumble: 0, phase: 0, colorIdx: 0, sliding: false, slideVx: 0, slideLife: 2.5 };
    resetAutumnLeaf(a);
    a.y = rng() * H;
    return a;
  });

  // Causal Green Leaves (spawned ONLY inside leafZones so scenes with both green trees & sakura have both)
  function resetLeaf(l) {
    if (leafZones.length === 0) return;
    const z = leafZones[Math.floor(rng() * leafZones.length)];
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng());
    l.x = z.x + Math.cos(a) * z.rx * rad;
    l.y = z.y + Math.sin(a) * z.ry * rad;
    l.vy = 18 + rng() * 16;
    l.size = 3.4 + rng() * 2.6;
    l.rot = rng() * Math.PI * 2;
    l.tumble = rng() * Math.PI * 2;
    l.phase = rng() * Math.PI * 2;
    l.color = z.color ?? 'rgba(104, 138, 66, 0.85)';
    l.floating = false;
    l.floatLife = 2.5 + rng() * 2.0;
  }
  const leaves = Array.from({ length: leafZones.length ? 18 : 0 }, () => {
    const l = { x: 0, y: 0, vy: 22, size: 4, rot: 0, tumble: 0, phase: 0, color: '', floating: false, floatLife: 3 };
    resetLeaf(l);
    l.y += rng() * 90;
    return l;
  });

  const snowflakes = Array.from({ length: 110 }, (_, idx) => {
    const plane = idx < 42 ? 0 : idx < 90 ? 1 : 2;
    const mult = plane === 0 ? 0.55 : plane === 1 ? 1.0 : 1.7;
    return {
      plane,
      x: rng() * (W + 120),
      y: rng() * H,
      vy: (22 + rng() * 18) * mult,
      r: plane === 0 ? 1.1 + rng() * 0.8 : plane === 1 ? 2.1 + rng() * 1.5 : 5.5 + rng() * 3.8,
      phase: rng() * Math.PI * 2,
      alpha: plane === 0 ? 0.35 + rng() * 0.2 : plane === 1 ? 0.72 + rng() * 0.2 : 0.45 + rng() * 0.2,
    };
  });

  const pollen = Array.from({ length: opts.pollen !== false ? 32 : 0 }, (_, idx) => {
    const plane = idx < 10 ? 0 : idx < 24 ? 1 : 2;
    return {
      plane,
      x: rng() * W,
      y: rng() * (opts.waterlineY + 40),
      vy: -(5 + rng() * 9) * (plane === 2 ? 1.45 : plane === 1 ? 1.0 : 0.6),
      vx: (rng() - 0.35) * 10,
      phase: rng() * Math.PI * 2,
      r: plane === 0 ? 0.9 : plane === 1 ? 1.4 : 2.6,
    };
  });

  const fireflies = Array.from({ length: opts.fireflies ? 24 : 0 }, () => ({
    x: rng() * W,
    y: opts.waterlineY - 34 + rng() * (H - opts.waterlineY + 18),
    vx: (rng() - 0.5) * 14,
    vy: (rng() - 0.5) * 8,
    phase: rng() * Math.PI * 2,
    r: 2.2 + rng() * 2.0,
  }));

  const groundMistBands = Array.from({ length: opts.groundMist !== false ? 6 : 0 }, (_, idx) => ({
    x: (idx / 6) * (W + 320) - 160,
    y: opts.waterlineY - 22 + (idx % 3) * 16,
    rx: 175 + rng() * 120,
    ry: 20 + rng() * 14,
    speed: 7 + rng() * 8,
    alpha: 0.08 + rng() * 0.05,
  }));

  const steamSources = opts.steamSources ?? [];
  const steamPuffs = [];
  let steamTimer = 0;
  let koiTimer = 1.6;

  // ---- WebGL2 3-Pass 2.5D Shader Pipeline ----
  function createArtworkWebGLPipeline() {
    const gl = /** @type {WebGL2RenderingContext|null} */ (canvas.getContext('webgl2', {
      preserveDrawingBuffer: true, alpha: false, antialias: false, depth: false, stencil: false,
    }));
    if (!gl) return null;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn('[animecore-2.5d] shader error:', gl.getShaderInfoLog(sh));
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };
    const link = (vsSrc, fsSrc) => {
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return null;
      const p = gl.createProgram();
      if (!p) return null;
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        console.warn('[animecore-2.5d] link error:', gl.getProgramInfoLog(p));
        gl.deleteProgram(p);
        return null;
      }
      return p;
    };

    // Pass 1 VS: 48x32 subdivided 2D mesh wind (4-octave fBm + 4-layer foliage + color/luminance mask)
    const ARTWORK_WIND_VS = `#version 300 es
    precision highp float;
    layout(location = 0) in vec2 a_uv;
    uniform sampler2D u_mask;
    uniform vec4 u_wind;     // x = strength [0..1], y = dir.x, z = dir.y, w = time
    uniform vec2 u_res;
    uniform vec2 u_maxDisp;
    out vec2 v_uv;
    float h2(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float vn(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float fbm4(vec2 p) {
      float s = 0.0, a = 0.5, f = 1.0;
      for (int i = 0; i < 4; i++) { s += vn(p * f) * a; f *= 2.02; a *= 0.5; }
      return s;
    }
    void main() {
      float mask = textureLod(u_mask, a_uv, 0.0).r;
      vec2 px = a_uv * u_res;
      float str = clamp(u_wind.x, 0.0, 1.0);
      vec2 dir = normalize(length(u_wind.yz) > 1e-4 ? u_wind.yz : vec2(1.0, 0.0));
      float t = u_wind.w;
      float gust = fbm4(px * 0.008 - dir * (t * 0.55));
      float macroSway = sin(t * 1.15 + px.x * 0.007 + gust * 1.8) * 3.2;
      float branchOsc = sin(t * 2.75 + px.x * 0.024 - px.y * 0.018 + gust * 3.0) * 1.65;
      float ph = h2(floor(px * 0.045)) * 6.2831853;
      vec2 clusterWobble = vec2(cos(t * 3.8 + ph), sin(t * 4.6 + ph)) * 1.05;
      vec2 leafFlutter = vec2(sin(t * 11.8 + px.x * 0.15), cos(t * 13.2 + px.y * 0.13)) * (0.35 + gust * gust * 1.2) * 0.80;
      vec2 disp = (dir * (macroSway + branchOsc) + vec2(0.0, abs(macroSway) * 0.10) + clusterWobble + leafFlutter) * (mask * str);
      disp = clamp(disp, -u_maxDisp, u_maxDisp);
      v_uv = a_uv;
      gl_Position = vec4((a_uv + disp / u_res) * 2.0 - 1.0, 0.0, 1.0);
    }`;

    // Pass 1 FS: Water ripple & reflection distortion + depth-aware Day/Night lighting + emissive flicker
    const ARTWORK_SURFACE_FS = `#version 300 es
    precision highp float;
    uniform sampler2D u_art;
    uniform sampler2D u_mask;
    uniform vec4 u_env; // x = timeOfDay, y = mist, z = exposure, w = timeSec
    uniform vec4 u_wind;
    uniform vec2 u_res;
    uniform float u_waterNormY; // bottom-up UV y of waterline (1.0 - waterlineY / H)
    in vec2 v_uv;
    out vec4 o;

    float nightFactor(float tod) {
      if (tod <= 0.30) return 0.08;
      if (tod >= 0.65) return 1.0;
      float u = (tod - 0.30) / 0.35;
      return 0.08 + 0.92 * (u * u * (3.0 - 2.0 * u));
    }

    void main() {
      vec4 m = texture(u_mask, v_uv);
      vec2 sampleUv = v_uv;
      float waterMask = m.a;
      float t = u_env.w;

      // Water ripple & reflection distortion over pond / wet road
      float shimmer = 0.0;
      if (waterMask > 0.02) {
        float depthBelow = clamp((u_waterNormY - v_uv.y) / max(0.08, u_waterNormY), 0.0, 1.0);
        float px = v_uv.x * u_res.x;
        float py = v_uv.y * u_res.y;
        float amp = (0.65 + 0.55 * u_wind.x) * (0.35 + 0.65 * depthBelow);
        float wx = (sin(py * 0.24 + t * 2.4) * 0.85 + sin(py * 0.09 - t * 1.6 + px * 0.018) * 0.65) * amp;
        float wy = cos(py * 0.32 - t * 2.1) * amp * 0.28;
        sampleUv = clamp(v_uv + vec2(wx, wy) / u_res, vec2(0.001), vec2(0.999));
        shimmer = pow(0.5 + 0.5 * sin(py * 0.34 - t * 2.8 + px * 0.014), 10.0) * waterMask * (0.04 + 0.04 * u_wind.x);
      }

      vec3 col = texture(u_art, sampleUv).rgb;
      float z = m.b;
      float tod = u_env.x;
      float nightK = nightFactor(tod);

      // Subtle emissive flicker on warm windows & lanterns at dusk/night, natural tone in daylight
      float emis = m.g;
      if (emis > 0.05) {
        float flick = 1.0 + 0.045 * sin(t * 3.1 + v_uv.x * 18.0 + v_uv.y * 11.0) * nightK;
        float dayDim = mix(0.88, 1.0, nightK);
        col *= mix(1.0, flick * dayDim, emis);
      }

      // Smooth highlight-preserving Day / Golden Hour / Twilight / Deep Night relighting
      float dayW = clamp(1.0 - tod / 0.42, 0.0, 1.0);
      float goldW = tod < 0.42 ? (tod / 0.42) : clamp(1.0 - (tod - 0.42) / 0.34, 0.0, 1.0);
      float nightW = clamp((tod - 0.76) / 0.24, 0.0, 1.0);

      vec3 dayLifted = pow(max(col, vec3(0.0001)), vec3(0.76)) * vec3(1.04, 1.06, 1.12);
      vec3 goldLifted = pow(max(col, vec3(0.0001)), vec3(0.86)) * vec3(1.14, 1.02, 0.90);
      vec3 nightGraded = col * vec3(0.78, 0.82, 0.90);

      vec3 baseGraded = mix(col, dayLifted, dayW * (1.0 - emis * 0.5));
      baseGraded = mix(baseGraded, goldLifted, goldW * 0.85 * (1.0 - emis * 0.4));
      baseGraded = mix(baseGraded, nightGraded, nightW * (1.0 - emis * 0.78));

      vec3 fogCol = mix(vec3(0.10, 0.18, 0.15), vec3(0.58, 0.76, 0.88), dayW);
      fogCol = mix(fogCol, vec3(0.86, 0.62, 0.44), goldW * 0.75);
      fogCol = mix(fogCol, vec3(0.04, 0.07, 0.09), nightW);

      float fogStr = dayW * (0.12 + 0.04 * u_env.y) + goldW * 0.09 + nightW * 0.14;
      float aer = pow(z, 1.35) * fogStr * (1.0 - emis * 0.35 * nightK);

      vec3 shimCol = mix(vec3(0.82, 0.94, 1.0), vec3(1.0, 0.84, 0.56), nightK);
      col = mix(baseGraded, fogCol, aer) + shimCol * shimmer * (0.45 + 0.55 * nightK);
      col *= u_env.z;
      o = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`;

    const POST_VS = `#version 300 es
    precision highp float;
    out vec2 v_uv;
    void main() {
      vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
      v_uv = p;
      gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
    }`;

    // Pass 3 FS: Composite + Selective Dual-Radius Emissive Bloom + Warm-vs-Cool Polish + Grain + Debug Views
    const POST_COMPOSITE_FS = `#version 300 es
    precision highp float;
    uniform sampler2D u_surf;
    uniform sampler2D u_art;
    uniform sampler2D u_mask;
    uniform sampler2D u_overlay;
    uniform vec2 u_invRes;
    uniform vec4 u_post; // x = viewMode (0 final, 1 albedo, 2 depth, 3 emissive, 4 light/mask), y = bloom, z = time, w = nightK
    in vec2 v_uv;
    out vec4 o;

    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

    void main() {
      int mode = int(u_post.x + 0.5);
      if (mode == 1) { o = vec4(texture(u_art, v_uv).rgb, 1.0); return; }
      if (mode == 2) { float z = texture(u_mask, v_uv).b; o = vec4(vec3(1.0 - z), 1.0); return; }

      // Selective dual-radius bloom strictly from warm emissive windows & lanterns (u_mask.g)
      vec3 glow = vec3(0.0);
      vec2 s1 = u_invRes * 3.0;
      vec2 s2 = u_invRes * 8.0;
      for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
          vec2 off = vec2(float(i), float(j));
          float m1 = texture(u_mask, v_uv + off * s1).g;
          float m2 = texture(u_mask, v_uv + off * s2).g;
          vec3 c1 = texture(u_art, v_uv + off * s1).rgb;
          vec3 c2 = texture(u_art, v_uv + off * s2).rgb;
          glow += c1 * m1 * 0.6 + c2 * m2 * 0.4;
        }
      }
      glow /= 9.0;

      if (mode == 3) {
        float em = texture(u_mask, v_uv).g;
        vec3 base = texture(u_art, v_uv).rgb * em;
        o = vec4(clamp(base + glow * u_post.y * 0.85 + vec3(0.02, 0.04, 0.03), 0.0, 1.0), 1.0);
        return;
      }
      if (mode == 4) {
        vec4 m = texture(u_mask, v_uv);
        vec3 art = texture(u_art, v_uv).rgb * 0.32;
        vec3 vis = art + vec3(0.15, 0.85, 0.35) * m.r + vec3(1.0, 0.72, 0.25) * m.g + vec3(0.22, 0.72, 0.82) * (m.a * 0.55);
        o = vec4(clamp(vis, 0.0, 1.0), 1.0);
        return;
      }

      vec3 col = texture(u_surf, v_uv).rgb;
      col += glow * (0.24 * u_post.y * u_post.w);

      // Composite transparent 2D particles, fireflies, steam, mist & HUD
      vec4 ov = texture(u_overlay, v_uv);
      col = col * (1.0 - ov.a) + ov.rgb;

      // Subtle 2.2% animated film grain
      float gn = fract(sin(dot(gl_FragCoord.xy + fract(u_post.z) * 173.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (gn - 0.5) * 0.022;
      o = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`;

    const windProg = link(ARTWORK_WIND_VS, ARTWORK_SURFACE_FS);
    const postProg = link(POST_VS, POST_COMPOSITE_FS);
    if (!windProg || !postProg) return null;

    // 48x32 subdivided 2D grid mesh for smooth GPU foliage wind deformation
    const COLS = 48, ROWS = 32;
    const verts = new Float32Array((COLS + 1) * (ROWS + 1) * 2);
    let vi = 0;
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) { verts[vi++] = c / COLS; verts[vi++] = r / ROWS; }
    const idx = new Uint16Array(COLS * ROWS * 6);
    let ii = 0;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i0 = r * (COLS + 1) + c, i1 = i0 + 1, i2 = i0 + COLS + 1, i3 = i2 + 1;
      idx[ii++] = i0; idx[ii++] = i2; idx[ii++] = i1;
      idx[ii++] = i1; idx[ii++] = i2; idx[ii++] = i3;
    }
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ebo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    const makeTex1 = (rgba) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
      return t;
    };
    const artTex = makeTex1([13, 21, 18, 255]);
    const maskTex = makeTex1([0, 0, 255, 0]);
    const overlayTex = makeTex1([0, 0, 0, 0]);
    gl.bindTexture(gl.TEXTURE_2D, overlayTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    const fboTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const loc1 = {
      art: gl.getUniformLocation(windProg, 'u_art'),
      mask: gl.getUniformLocation(windProg, 'u_mask'),
      wind: gl.getUniformLocation(windProg, 'u_wind'),
      res: gl.getUniformLocation(windProg, 'u_res'),
      maxDisp: gl.getUniformLocation(windProg, 'u_maxDisp'),
      env: gl.getUniformLocation(windProg, 'u_env'),
      waterNormY: gl.getUniformLocation(windProg, 'u_waterNormY'),
    };
    const loc2 = {
      surf: gl.getUniformLocation(postProg, 'u_surf'),
      art: gl.getUniformLocation(postProg, 'u_art'),
      mask: gl.getUniformLocation(postProg, 'u_mask'),
      overlay: gl.getUniformLocation(postProg, 'u_overlay'),
      invRes: gl.getUniformLocation(postProg, 'u_invRes'),
      post: gl.getUniformLocation(postProg, 'u_post'),
    };

    return {
      uploadArtwork() {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.bindTexture(gl.TEXTURE_2D, artTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, baseCanvas);
        gl.bindTexture(gl.TEXTURE_2D, maskTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, maskBytes);
      },
      render() {
        gl.viewport(0, 0, W, H);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        // Canvas2D uses premultiplied pixels natively; matching UNPACK_PREMULTIPLY_ALPHA_WEBGL = true avoids 8-bit unpremultiply banding & additive blowouts
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.bindTexture(gl.TEXTURE_2D, overlayTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, overlayCanvas);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

        const viewMode = state.view === 'albedo' ? 1 : state.view === 'depth' ? 2 : state.view === 'emissive' ? 3 : state.view === 'light' ? 4 : 0;
        const nightK = nightLightFactor(state.timeOfDay);

        // Pass 1: 2D Mesh Wind + Water Ripples + Depth Day/Night
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.useProgram(windProg);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, artTex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, maskTex);
        gl.uniform1i(loc1.art, 0);
        gl.uniform1i(loc1.mask, 1);
        gl.uniform4f(loc1.wind, viewMode === 0 ? Math.min(1, state.wind / 2.2) : 0, 1, 0, state.t);
        gl.uniform2f(loc1.res, W, H);
        gl.uniform2f(loc1.maxDisp, 5.5, 3.0);
        gl.uniform4f(loc1.env, state.timeOfDay, state.mist, state.exposure, state.t);
        gl.uniform1f(loc1.waterNormY, 1.0 - opts.waterlineY / H);
        gl.bindVertexArray(vao);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);

        // Pass 3: Selective Emissive Bloom + Overlay Composite + Film Grain
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindVertexArray(null);
        gl.useProgram(postProg);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fboTex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, artTex);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, maskTex);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, overlayTex);
        gl.uniform1i(loc2.surf, 0);
        gl.uniform1i(loc2.art, 1);
        gl.uniform1i(loc2.mask, 2);
        gl.uniform1i(loc2.overlay, 3);
        gl.uniform2f(loc2.invRes, 1 / W, 1 / H);
        gl.uniform4f(loc2.post, viewMode, state.bloom, state.t, nightK);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }

  const gpu = createArtworkWebGLPipeline();

  // ---- Pass 2: Transparent Atmosphere & Particle Overlay ----
  function renderFrame(dt) {
    if (!state.paused) state.t += dt;
    oCtx.clearRect(0, 0, W, H);

    if (state.ready && state.view === 'final') {
      const nightK = nightLightFactor(state.timeOfDay);
      const dayK = Math.max(0, 1 - state.timeOfDay / 0.58);

      // Subtle volumetric god rays
      if (opts.godRays && opts.godRays.length) {
        oCtx.save();
        oCtx.globalCompositeOperation = 'screen';
        const rayCol = state.timeOfDay < 0.62 ? '255, 224, 152' : '168, 214, 222';
        const wDim = state.weather === 'rain' ? 0.42 : 1.0;
        for (let i = 0; i < opts.godRays.length; i++) {
          const gr = opts.godRays[i];
          const len = gr.length ?? (opts.waterlineY + 30);
          const ang = (gr.angle ?? 0.30) + Math.sin(state.t * 0.4 + i) * 0.015;
          const rw = gr.width ?? 110;
          const alpha = (gr.alpha ?? 0.045) * wDim * (0.85 + 0.15 * Math.sin(state.t * 0.7 + i * 1.4));
          oCtx.save();
          oCtx.translate(gr.x, gr.y ?? 0);
          oCtx.rotate(ang);
          const rg = oCtx.createLinearGradient(0, 0, 0, len);
          rg.addColorStop(0, `rgba(${rayCol}, ${(alpha * 0.6).toFixed(3)})`);
          rg.addColorStop(0.5, `rgba(${rayCol}, ${alpha.toFixed(3)})`);
          rg.addColorStop(1, `rgba(${rayCol}, 0)`);
          oCtx.fillStyle = rg;
          oCtx.beginPath();
          oCtx.moveTo(-rw * 0.35, 0);
          oCtx.lineTo(rw * 0.35, 0);
          oCtx.lineTo(rw * 0.75, len);
          oCtx.lineTo(-rw * 0.75, len);
          oCtx.closePath();
          oCtx.fill();
          oCtx.restore();
        }
        oCtx.restore();
      }

      // Soft curling steam wisps from painted chimney/vents
      if (steamSources.length) {
        if (!state.paused) {
          steamTimer -= dt;
          if (steamTimer <= 0) {
            steamTimer = 0.28;
            for (const src of steamSources) {
              if (steamPuffs.length < 36) {
                steamPuffs.push({
                  x: src.x + (rng() - 0.5) * (src.width ?? 6),
                  y: src.y,
                  r: 5 + rng() * 3,
                  vy: -(14 + rng() * 8),
                  age: 0,
                  life: 2.6 + rng() * 1.4,
                  color: src.color ?? '234, 236, 232',
                });
              }
            }
          }
        }
        oCtx.save();
        for (let i = steamPuffs.length - 1; i >= 0; i--) {
          const sp = steamPuffs[i];
          if (!state.paused) {
            const ws = windField.sample(sp.x, sp.y, state.t, state.wind);
            sp.age += dt;
            sp.x += (ws.vx * 0.45 + Math.sin(sp.age * 2.5) * 4) * dt;
            sp.y += sp.vy * dt;
            sp.r += 4.5 * dt;
          }
          if (sp.age >= sp.life) { steamPuffs.splice(i, 1); continue; }
          const fade = Math.sin((sp.age / sp.life) * Math.PI);
          const a = Math.max(0, fade * 0.16);
          const sg = oCtx.createRadialGradient(sp.x, sp.y, sp.r * 0.1, sp.x, sp.y, Math.max(0.5, sp.r));
          sg.addColorStop(0, `rgba(${sp.color}, ${a.toFixed(3)})`);
          sg.addColorStop(1, `rgba(${sp.color}, 0)`);
          oCtx.fillStyle = sg;
          oCtx.beginPath();
          oCtx.arc(sp.x, sp.y, Math.max(0.5, sp.r), 0, Math.PI * 2);
          oCtx.fill();
        }
        oCtx.restore();
      }

      // Drifting low ground mist above pond/road
      if (groundMistBands.length && state.mist > 0.05) {
        oCtx.save();
        for (const gm of groundMistBands) {
          if (!state.paused) {
            gm.x -= gm.speed * Math.max(0.3, state.wind) * dt;
            if (gm.x < -gm.rx * 1.5) gm.x = W + gm.rx * 1.5;
          }
          const a = gm.alpha * 0.48 * Math.min(1.3, state.mist) * (0.45 + 0.55 * nightK);
          const mg = oCtx.createRadialGradient(gm.x, gm.y, gm.ry * 0.1, gm.x, gm.y, gm.rx);
          mg.addColorStop(0, `rgba(189, 218, 215, ${a.toFixed(3)})`);
          mg.addColorStop(1, 'rgba(189, 218, 215, 0)');
          oCtx.fillStyle = mg;
          oCtx.beginPath();
          oCtx.ellipse(gm.x, gm.y, gm.rx, gm.ry, 0, 0, Math.PI * 2);
          oCtx.fill();
        }
        oCtx.restore();
      }

      // Soft warm radial halation around painted windows & lanterns
      const bloomScale = (state.bloom / 1.45) * nightK;
      if (bloomScale > 0.02) {
        for (const glw of opts.glows ?? []) {
          paintGlowHalo(oCtx, glw.x, glw.y, glw.radius, glw.color, Math.min(0.40, glw.alpha * 0.72 * bloomScale));
        }
      }

      // Pond koi/activity rings
      if (!state.paused && opts.pondActivity) {
        koiTimer -= dt;
        if (koiTimer <= 0) {
          koiTimer = 1.4 + rng() * 2.2;
          spawnRipple(W * (0.18 + rng() * 0.68), opts.waterlineY + 20 + rng() * (H - opts.waterlineY - 40), 18 + rng() * 14, 0.75, 'rgba(244, 210, 170, 0.30)');
        }
      }

      // Roof-reactive 3-plane Rain + Roof Splashes + Eave Drips
      const roofs = opts.roofColliders ?? [];
      if (state.weather === 'rain') {
        const slant = 0.06 + state.wind * 0.11;
        oCtx.save();
        oCtx.lineCap = 'round';
        for (const d of drops) {
          if (!state.paused) {
            d.x -= d.speed * slant * dt;
            d.y += d.speed * dt;
            let hitRoof = false;
            for (const r of roofs) {
              if (d.x >= r.x && d.x <= r.x + r.w && d.y >= r.y && d.y <= r.y + r.h) {
                hitRoof = true;
                if (d.plane >= 1 && roofSplashes.length < 48 && rng() < 0.35) {
                  roofSplashes.push({ x: d.x, y: r.y, vx: (rng() - 0.5) * 40 - state.wind * 15, vy: -28 - rng() * 35, t: 0, life: 0.22 });
                }
                break;
              }
              if (d.x >= r.x + 8 && d.x <= r.x + r.w - 8 && d.y > r.y + r.h && d.y < r.dryBottom) {
                hitRoof = true;
                break;
              }
            }
            if (!hitRoof && d.y >= opts.waterlineY && d.plane >= 1 && rng() < 0.08) {
              spawnRipple(d.x, opts.waterlineY + rng() * (H - opts.waterlineY - 12), 12 + rng() * 14, 1.3, 'rgba(189, 218, 215, 0.35)');
            }
            if (hitRoof || d.y > H + 40) {
              d.y = -40 - rng() * 40;
              d.x = rng() * (W + 220);
            }
          }
          oCtx.strokeStyle = `rgba(189, 218, 215, ${d.alpha.toFixed(2)})`;
          oCtx.lineWidth = d.w;
          oCtx.beginPath();
          oCtx.moveTo(d.x, d.y);
          oCtx.lineTo(d.x - d.len * slant, d.y + d.len);
          oCtx.stroke();
        }
        for (let i = roofSplashes.length - 1; i >= 0; i--) {
          const sp = roofSplashes[i];
          if (!state.paused) { sp.t += dt; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 260 * dt; }
          if (sp.t >= sp.life) { roofSplashes.splice(i, 1); continue; }
          oCtx.fillStyle = `rgba(195, 224, 222, ${(1 - sp.t / sp.life) * 0.55})`;
          oCtx.fillRect(sp.x, sp.y, 2, 2);
        }
        if (!state.paused && roofs.length) {
          eaveTimer -= dt;
          if (eaveTimer <= 0) {
            eaveTimer = 0.09;
            const r = roofs[Math.floor(rng() * roofs.length)];
            if (r.eaves && r.eaves.length) {
              const [ex, ey] = r.eaves[Math.floor(rng() * r.eaves.length)];
              eaveDrips.push({ x: ex + (rng() - 0.5) * 8, y: ey, vy: 80 });
            }
          }
        }
        oCtx.fillStyle = 'rgba(204, 232, 230, 0.65)';
        for (let i = eaveDrips.length - 1; i >= 0; i--) {
          const dr = eaveDrips[i];
          if (!state.paused) { dr.vy += 420 * dt; dr.y += dr.vy * dt; dr.x -= state.wind * 10 * dt; }
          if (dr.y >= opts.waterlineY) {
            spawnRipple(dr.x, opts.waterlineY + 4 + rng() * 14, 14, 1.2, 'rgba(189, 218, 215, 0.4)');
            eaveDrips.splice(i, 1);
            continue;
          }
          oCtx.fillRect(dr.x, dr.y, 1.6, 5);
        }
        oCtx.restore();
      }

      // 3-Layer Snowflakes
      if (state.weather === 'snow') {
        oCtx.save();
        for (const sf of snowflakes) {
          if (!state.paused) {
            const ws = windField.sample(sf.x, sf.y, state.t, state.wind);
            sf.phase += dt * 1.4;
            sf.x += (ws.vx * 0.65 + Math.sin(sf.phase) * 14) * dt;
            sf.y += sf.vy * dt;
            let blocked = false;
            if (sf.plane === 1) {
              for (const r of roofs) {
                if (sf.x >= r.x + 6 && sf.x <= r.x + r.w - 6 && sf.y > r.y && sf.y < r.dryBottom) { blocked = true; break; }
              }
            }
            if (blocked || sf.y > (sf.plane === 1 ? opts.waterlineY + 18 : H + 20) || sf.x < -30) {
              sf.x = rng() * (W + 140);
              sf.y = -15 - rng() * 35;
            }
          }
          oCtx.globalAlpha = sf.alpha;
          if (sf.plane === 2) {
            oCtx.drawImage(snowBokeh, sf.x - sf.r, sf.y - sf.r, sf.r * 2, sf.r * 2);
          } else {
            oCtx.fillStyle = '#ebf5fa';
            oCtx.beginPath();
            oCtx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
            oCtx.fill();
          }
        }
        oCtx.restore();
      }

      // 3-Layer Sakura Petals
      if (state.weather === 'sakura') {
        for (const p of petals) {
          if (!state.paused) {
            if (p.floating) {
              const ws = windField.sample(p.x, p.y, state.t, state.wind);
              p.x += ws.vx * 0.16 * dt;
              p.floatLife -= dt;
              if (p.floatLife <= 0 || p.x < -20) resetSakuraPetal(p);
            } else {
              const ws = windField.sample(p.x, p.y, state.t, state.wind);
              const pMult = p.plane === 0 ? 0.55 : p.plane === 1 ? 1.0 : 1.55;
              p.phase += dt * 1.8;
              p.tumble += dt * 2.4;
              p.x += (ws.vx * pMult + Math.sin(p.phase) * 16 * pMult) * dt;
              p.y += (p.vy + ws.vy * 0.4) * dt;
              p.rot += dt * (0.9 + state.wind * 0.6);
              if (p.plane === 1 && p.y >= opts.waterlineY + 6 + rng() * 32) {
                p.floating = true;
                spawnRipple(p.x, p.y, 10, 1.1, 'rgba(242, 181, 196, 0.35)');
              } else if (p.x < -30 || p.y > H + 20) {
                resetSakuraPetal(p);
              }
            }
          }
          if (p.plane === 2) {
            oCtx.save();
            oCtx.globalAlpha = 0.56;
            oCtx.translate(p.x, p.y);
            oCtx.rotate(p.rot);
            oCtx.drawImage(sakuraBokeh, -p.size * 1.4, -p.size, p.size * 2.8, p.size * 2);
            oCtx.restore();
          } else {
            oCtx.save();
            oCtx.translate(p.x, p.y);
            oCtx.rotate(p.floating ? 0 : p.rot);
            const flip = p.floating ? 0.35 : Math.max(0.22, Math.abs(Math.cos(p.tumble))) * 0.55;
            oCtx.fillStyle = p.plane === 0 ? 'rgba(242, 181, 196, 0.38)' : (p.floating ? 'rgba(242, 181, 196, 0.55)' : 'rgba(242, 181, 196, 0.82)');
            oCtx.beginPath();
            oCtx.ellipse(0, 0, Math.max(0.4, p.size), Math.max(0.4, p.size * flip), 0, 0, Math.PI * 2);
            oCtx.fill();
            oCtx.restore();
          }
        }
      }

      // 3-Layer Autumn Leaves
      if (state.weather === 'autumn') {
        for (const a of autumnLeaves) {
          if (!state.paused) {
            const ws = windField.sample(a.x, a.y, state.t, state.wind);
            if (a.sliding) {
              a.x += (ws.vx * 0.32 + a.slideVx) * dt;
              a.slideVx *= 0.96;
              a.slideLife -= dt;
              if (a.slideLife <= 0 || a.x < -25) resetAutumnLeaf(a);
            } else {
              const pMult = a.plane === 0 ? 0.55 : a.plane === 1 ? 1.0 : 1.6;
              a.phase += dt * 2.2;
              a.tumble += dt * 2.8;
              a.x += (ws.vx * pMult + Math.sin(a.phase) * 22 * pMult) * dt;
              a.y += a.vy * dt;
              a.rot += dt * (1.4 + state.wind * 0.7);
              if (a.plane === 1 && a.y >= opts.waterlineY + 4 + rng() * 28) {
                a.sliding = true;
                a.slideVx = ws.vx * 0.35;
                spawnRipple(a.x, a.y, 11, 1.0, 'rgba(230, 169, 56, 0.32)');
              } else if (a.x < -30 || a.y > H + 20) {
                resetAutumnLeaf(a);
              }
            }
          }
          if (a.plane === 2) {
            oCtx.save();
            oCtx.globalAlpha = 0.54;
            oCtx.translate(a.x, a.y);
            oCtx.rotate(a.rot);
            oCtx.drawImage(autumnBokehs[a.colorIdx % autumnBokehs.length], -a.size * 1.35, -a.size, a.size * 2.7, a.size * 2);
            oCtx.restore();
          } else {
            oCtx.save();
            oCtx.globalAlpha = a.sliding ? Math.max(0, Math.min(0.75, a.slideLife * 0.5)) : (a.plane === 0 ? 0.42 : 0.85);
            oCtx.translate(a.x, a.y);
            oCtx.rotate(a.sliding ? 0.08 : a.rot);
            const flip = a.sliding ? 0.32 : Math.max(0.24, Math.abs(Math.cos(a.tumble))) * 0.54;
            oCtx.fillStyle = AUTUMN_COLORS[a.colorIdx];
            oCtx.beginPath();
            oCtx.ellipse(0, 0, Math.max(0.5, a.size), Math.max(0.5, a.size * flip), 0, 0, Math.PI * 2);
            oCtx.fill();
            oCtx.restore();
          }
        }
      }

      // Causal Green Leaves from leafZones (coexists with sakura in mixed-tree scenes)
      if (state.weather !== 'autumn' && state.weather !== 'snow') {
        for (const l of leaves) {
          if (!state.paused) {
            if (l.floating) {
              const ws = windField.sample(l.x, l.y, state.t, state.wind);
              l.x += ws.vx * 0.15 * dt;
              l.floatLife -= dt;
              if (l.floatLife <= 0 || l.x < -20) resetLeaf(l);
            } else {
              const ws = windField.sample(l.x, l.y, state.t, state.wind);
              l.phase += dt * 2.0;
              l.tumble += dt * 2.4;
              l.x += (ws.vx * 0.9 + Math.sin(l.phase) * 12) * dt;
              l.y += l.vy * dt;
              l.rot += dt * (1.2 + state.wind * 0.5);
              if (l.y >= opts.waterlineY + 4 + rng() * 28) {
                l.floating = true;
                spawnRipple(l.x, l.y, 10, 1.0, 'rgba(160, 195, 130, 0.32)');
              } else if (l.x < -24 || l.y > H + 12) {
                resetLeaf(l);
              }
            }
          }
          oCtx.save();
          oCtx.translate(l.x, l.y);
          oCtx.rotate(l.floating ? 0.1 : l.rot);
          const flip = l.floating ? 0.34 : Math.max(0.24, Math.abs(Math.cos(l.tumble))) * 0.52;
          oCtx.fillStyle = l.color;
          oCtx.beginPath();
          oCtx.ellipse(0, 0, Math.max(0.4, l.size), Math.max(0.4, l.size * flip), 0, 0, Math.PI * 2);
          oCtx.fill();
          oCtx.restore();
        }
      }

      // Warm-daylight Dandelion / Pollen motes
      if (pollen.length && dayK > 0.08 && state.weather !== 'rain' && state.weather !== 'snow') {
        oCtx.save();
        for (const po of pollen) {
          if (!state.paused) {
            const ws = windField.sample(po.x, po.y, state.t, state.wind * 0.6);
            po.phase += dt * 1.5;
            po.x += (po.vx + ws.vx * 0.25 + Math.sin(po.phase) * 7) * dt;
            po.y += (po.vy + Math.cos(po.phase * 0.8) * 3) * dt;
            if (po.y < -12 || po.x < -20 || po.x > W + 20) {
              po.x = rng() * W;
              po.y = opts.waterlineY + 10 + rng() * 35;
            }
          }
          const a = (po.plane === 0 ? 0.32 : po.plane === 1 ? 0.65 : 0.45) * Math.min(1, dayK * 1.3);
          oCtx.fillStyle = `rgba(255, 250, 232, ${a.toFixed(2)})`;
          oCtx.beginPath();
          oCtx.arc(po.x, po.y, po.r, 0, Math.PI * 2);
          oCtx.fill();
        }
        oCtx.restore();
      }

      // Concentric water ripple rings
      oCtx.save();
      oCtx.lineWidth = 1.2;
      for (let i = activeRipples.length - 1; i >= 0; i--) {
        const rp = activeRipples[i];
        if (!state.paused) rp.t += rp.speed * dt;
        if (rp.t >= 1) { activeRipples.splice(i, 1); continue; }
        const rx = Math.max(0.2, rp.t * rp.maxR);
        oCtx.strokeStyle = rp.color;
        oCtx.globalAlpha = Math.max(0, 1 - rp.t);
        oCtx.beginPath();
        oCtx.ellipse(rp.x, rp.y, rx, Math.max(0.2, rx * 0.28), 0, 0, Math.PI * 2);
        oCtx.stroke();
        if (rp.maxR >= 14 && rp.t > 0.22) {
          const rx2 = Math.max(0.2, (rp.t - 0.18) * rp.maxR * 0.72);
          oCtx.globalAlpha = Math.max(0, (1 - rp.t) * 0.55);
          oCtx.beginPath();
          oCtx.ellipse(rp.x, rp.y, rx2, Math.max(0.2, rx2 * 0.28), 0, 0, Math.PI * 2);
          oCtx.stroke();
        }
      }
      oCtx.restore();

      // Yellow-green fireflies near pond & reeds
      if (nightK > 0.45 && state.weather !== 'rain' && state.weather !== 'snow') {
        for (const f of fireflies) {
          if (!state.paused) {
            f.phase += dt * 1.8;
            const ws = windField.sample(f.x, f.y, state.t, state.wind * 0.25);
            f.x += (f.vx + ws.vx * 0.12 + Math.sin(f.phase * 0.7) * 8) * dt;
            f.y += (f.vy + Math.cos(f.phase * 0.6) * 5) * dt;
            if (f.x < 0) f.x = W;
            if (f.x > W) f.x = 0;
          }
          const a = (0.25 + 0.58 * (0.5 + 0.5 * Math.sin(f.phase * 2.1))) * nightK;
          paintGlowHalo(oCtx, f.x, f.y, f.r * 5.8, 'rgba(218, 245, 130, 1)', a * 0.68);
          oCtx.fillStyle = `rgba(255, 248, 196, ${Math.min(1, a * 1.1).toFixed(2)})`;
          oCtx.beginPath();
          oCtx.arc(f.x, f.y, 1.3, 0, Math.PI * 2);
          oCtx.fill();
        }
      }
    }

    if (state.hud && opts.title) {
      oCtx.save();
      oCtx.fillStyle = 'rgba(21, 34, 29, 0.84)';
      oCtx.strokeStyle = 'rgba(244, 184, 96, 0.45)';
      oCtx.lineWidth = 1.2;
      oCtx.beginPath();
      oCtx.roundRect(18, 18, 240, 30, 10);
      oCtx.fill();
      oCtx.stroke();
      oCtx.fillStyle = '#eaece8';
      oCtx.font = '600 12px -apple-system, BlinkMacSystemFont, sans-serif';
      oCtx.fillText(opts.title, 30, 37);
      oCtx.restore();
    }

    if (gpu) gpu.render();
  }

  // Load painted artwork texture & build color/luminance segmentation masks
  const artImg = new Image();
  artImg.crossOrigin = 'anonymous';
  artImg.onload = () => {
    const scale = Math.max(W / artImg.naturalWidth, H / artImg.naturalHeight);
    const dw = artImg.naturalWidth * scale;
    const dh = artImg.naturalHeight * scale;
    const dx = (W - dw) * 0.5;
    const dy = (H - dh) * 0.5;
    baseCtx.drawImage(artImg, dx, dy, dw, dh);
    buildArtworkMask();
    if (gpu) gpu.uploadArtwork();
    state.ready = true;
    renderFrame(0);
  };
  artImg.onerror = () => {
    console.error('[animecore-2.5d] Failed to load artwork:', opts.artworkUrl);
  };
  artImg.src = opts.artworkUrl;

  let last = performance.now();
  let fpsAcc = 0, fpsCount = 0;
  function loop(now) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    fpsAcc += dt;
    fpsCount++;
    if (fpsAcc >= 0.5) {
      state.fps = Math.round(fpsCount / fpsAcc);
      fpsAcc = 0;
      fpsCount = 0;
    }
    renderFrame(dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  const contract = {
    get ready() { return state.ready; },
    stats: () => ({ fps: state.fps, scene: opts.title ?? 'animecore-2.5d', paused: state.paused, timeOfDay: state.timeOfDay, wind: state.wind, weather: state.weather }),
    pause(on = true) { state.paused = !!on; return state.paused; },
    set(patch = {}) {
      if ('hud' in patch) state.hud = !!patch.hud;
      if ('view' in patch && typeof patch.view === 'string') state.view = patch.view;
      if ('env' in patch) {
        if (patch.env === null) {
          state.bloom = 1.45;
          state.exposure = 1.0;
          state.mist = 0.83;
          state.timeOfDay = defaultTime;
          state.wind = defaultWind;
          state.weather = defaultWeather;
        } else if (patch.env && typeof patch.env === 'object') {
          if (patch.env.bloom?.intensity !== undefined) state.bloom = Number(patch.env.bloom.intensity);
          if (patch.env.grade?.exposure !== undefined) state.exposure = Number(patch.env.grade.exposure);
          if (patch.env.fog?.density !== undefined) state.mist = Number(patch.env.fog.density);
          if (patch.env.timeOfDay !== undefined) state.timeOfDay = Math.max(0, Math.min(1, Number(patch.env.timeOfDay)));
          if (patch.env.wind !== undefined) {
            const wv = typeof patch.env.wind === 'number'
              ? patch.env.wind
              : (patch.env.wind?.raw !== undefined ? Number(patch.env.wind.raw) : Number(patch.env.wind?.strength ?? state.wind) * 2.2);
            state.wind = Math.max(0, Math.min(2.5, Number(wv)));
          }
          if (typeof patch.env.weather === 'string') {
            state.weather = patch.env.weather === 'auto' ? defaultWeather : patch.env.weather;
          }
        }
      }
      renderFrame(0);
      return state;
    },
    capture(view = 'final', scale = 1) {
      const prevView = state.view;
      state.view = view || prevView;
      renderFrame(0);
      const url = (() => {
        if (scale <= 1) return canvas.toDataURL('image/png');
        const out = document.createElement('canvas');
        out.width = W * scale;
        out.height = H * scale;
        const g = /** @type {CanvasRenderingContext2D} */ (out.getContext('2d'));
        g.drawImage(canvas, 0, 0, out.width, out.height);
        return out.toDataURL('image/png');
      })();
      state.view = prevView;
      renderFrame(0);
      return url;
    },
  };

  /** @type {any} */ (globalThis).__ac = contract;
  /** @type {any} */ (globalThis).__px = contract;
  return contract;
}
