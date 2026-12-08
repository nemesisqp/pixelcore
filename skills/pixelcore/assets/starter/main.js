// @ts-check
// pixelcore starter — Studio Ghibli-inspired Cozy Lofi Night Lakeside Teahouse.
//
// Composed from the engine's general primitives (layerStack, paintSurface, buildWall/Roof/Deck, treeTrunk,
// crownMass, skyline, windowGrid, reflectBand, keyLight, createLife, createHero, createHanger, createLamp,
// createReflection, createWeather, createCritters, createUiTheme).
// Honours the full page-contract (window.__px, URL params, fixed 1/60 s loop, time(t)).

import {
  createApp, STEP, withUrlEnv, mergeEnv, setFrame,
  bakeScene, parseGrid, layerStack, Z, OCC_CAST,
  rampFrom, buildPalette, registerPalette, hexToLinear, mixRamps,
  valueNoise, hash1, hash2, clamp, dampTo, createSprite,
  shapeRect, shapePoly, shapeEllipse, shapeOp, shapeEdge, shapeFill, shapeFn, shapeMask,
  formFlat, formPlane, formRound, formBevel, formRelief,
  patternOf, paintSurface, bakeOcclusion, keyLight,
  Plate, skyline, ridgeline, windowGrid, glowSign, embers, treeTrunk, crownMass, buildWall, buildRoof, buildDeck, reflectBand,
  createParticles, createTilemap, createCamera, createHero, createWind, createLife, bridgeLife, createCollider,
  defineEmitters, createBlades, createHanger, createLamp, createAmbience, createWeather, createCloudDrift, createCritters,
  createField, createPart, createWarp, createReflection,
  createUiTheme, panel, uiText, FACE_MIN_H,
} from './engine/pixelcore.js';

// THE FRAME. Any size and aspect works.
const FRAME = { width: 640, height: 360, // px:size  (new-project --size rewrites this line)
};
const S = setFrame(FRAME.width, FRAME.height), px = S.px;

// ---- 1. Cozy Lofi Night Chiaroscuro Palette (warm-vs-cool) -------------------------------------
const FOREST = rampFrom([0x0d1512, 0x15221d, 0x1c2b25, 0x2b4536, 0x456847, 0x6f8e56, 0x9ab072], 12);
const WOOD = rampFrom([0x14100d, 0x261d17, 0x453326, 0x6e5038, 0x9c7450, 0xc99c6e], 10);
const SLATE = rampFrom([0x0d1512, 0x172420, 0x263832, 0x3d544c, 0x5d746b], 8);
const LANTERN = rampFrom([0x6b3e18, 0xb8722d, 0xf4b860, 0xffd180, 0xfff3d4], 8);
const SAKURA = rampFrom([0x361f28, 0x6b3f4f, 0xa8677b, 0xdf95aa, 0xf2b5c4, 0xfce0e8], 9);
const WATER = rampFrom([0x0d1512, 0x121f1a, 0x192b24, 0x243b32, 0x355046], 7);
const CREAM = rampFrom([0x242a27, 0x5c6862, 0x95a59e, 0xc8d0ca, 0xeaece8], 7);

const LAMP_COLOR = hexToLinear(0xf4b860), LAMP_POWER = 1.45, LAMP_EMIS = 122;
const LIT_RAMPS = mixRamps(
  [FOREST.slice(2, 9), WOOD.slice(1, 8), SAKURA.slice(2, 7)],
  [0.35, 0.7, 1].map((u) => LAMP_COLOR.map((c) => c * u * LAMP_POWER * 1.35)),
  { fill: [0.09, 0.13, 0.11], steps: 5 },
);
const LOFI_PALETTE = buildPalette({
  ramps: [FOREST, WOOD, SLATE, LANTERN, SAKURA, WATER, CREAM, ...LIT_RAMPS],
});
registerPalette('lofi-night', LOFI_PALETTE);
registerPalette('starter', LOFI_PALETTE);

// ---- 2. Layout + Stack --------------------------------------------------------------------------
/** Scene layout derived from the view size. @param {number} W @param {number} H */
function makeLayout(W, H) {
  const cols = Math.ceil((W * 1.12) / 8), rows = Math.ceil(H / 8);
  const ground = rows - Math.max(6, Math.round(rows * 0.25)); // shoreline ~75% down, bottom ~25% is pond
  const grid = [];
  for (let y = 0; y < rows; y++) {
    let s = '';
    for (let x = 0; x < cols; x++) {
      s += y >= ground ? '#' : '.';
    }
    grid.push(s);
  }
  const floorY = ground * 8;
  const shopW = px(152), shopX = Math.round(W * 0.19);
  const bridgeX = Math.round(W * 0.56), bridgeW = px(148);
  return {
    grid: parseGrid(grid),
    worldW: cols * 8,
    worldH: rows * 8,
    floorY,
    walkMin: shopX + px(14),
    walkMax: bridgeX + bridgeW - px(14),
    shop: { x: shopX, y: floorY, w: shopW, h1: px(42), h2: px(32) },
    bridge: { x: bridgeX, y: floorY - px(12), w: bridgeW, h: px(9) },
    lamp: { x: shopX + px(54), y: floorY - px(32) },
    hanger: { x: shopX + shopW - px(18), y: floorY - px(42) },
    toro: { x: shopX + shopW - px(4), y: floorY },
    sakuraL: { x: shopX - px(24), y: floorY },
    sakuraR: { x: bridgeX + bridgeW + px(28), y: floorY },
    wellX: Math.round(W * 0.72),
  };
}

const STACK = layerStack({
  planes: [{ name: 'mid', z: 0.80 }, { name: 'far', z: 0.92 }],
  near: 1,
  haze: { color: [0.045, 0.072, 0.062], near: [0.028, 0.045, 0.038], to: 0.60 },
});

// ---- 3. Surfaces & Bake Stages ------------------------------------------------------------------
const matOf = (ramp, body, kind, cell, seed, more) => ({
  ramp, body, pattern: patternOf(kind, { cell, seed }), wear: 0.25, seed, ...more,
});

/** Darken a color by stepping down into pond water tones for static reflections. */
function pondTone(c) {
  const r = (((c >> 16) & 255) * 0.42 + 13 * 0.58) | 0;
  const g = (((c >> 8) & 255) * 0.48 + 24 * 0.52) | 0;
  const b = ((c & 255) * 0.44 + 20 * 0.56) | 0;
  return (r << 16) | (g << 8) | b;
}

/** @param {ReturnType<typeof makeLayout>} L @param {number} seed @param {[number, number]} view */
function bake(L, seed, view) {
  const baked = bakeScene({
    seed,
    view,
    grid: L.grid,
    layers: STACK.layers,
    stages: [
      {
        // Far plane: misty nocturnal city towers with warm golden window dots + rolling forest hills
        name: 'far',
        paint(ctx) {
          const F = ctx.layers.far;
          const P = new Plate(F.w, F.h);
          const blocks = skyline(P, {
            base: 0.72, tone: 1, seed: seed + 11,
            minW: px(24), maxW: px(44), minH: px(70), maxH: px(185),
            gap: 0.42, setback: 0.4, roof: 0.1, spire: 0.15, edge: 2, detail: 0.9,
          });
          ridgeline(P, { base: 0.64, amp: 0.12, tone: 2, lit: 3, seed: seed + 3, freq: 0.008 / S.k, detail: 0.75 });
          P.flush(F.brush({ z: STACK.planes[1].z, occ: 0, emis: 0 }), [SLATE[0], SLATE[1], FOREST[1], FOREST[2]]);

          // Warm golden windows twinkling in the misty city towers
          for (const [bx, by, bw, bh] of blocks) {
            if (by > F.h * 0.56) continue;
            windowGrid(F, bx, by, bw, Math.min(bh, Math.round(F.h * 0.52) - by), {
              colors: [LANTERN[4], LANTERN[3]],
              seed: seed + bx,
              pw: 2, ph: 2, gx: 3, gy: 4, margin: 3,
              lit: 0.38, dim: 0.42, emis: 120, emisGI: 0,
            });
          }
          // Subtle warm stars/distant city lights in upper sky
          embers(F, 0, 0, F.w, Math.round(F.h * 0.4), {
            colors: [SLATE[4], LANTERN[2]], count: 28, emis: [40, 90], plus: 0, seed: seed + 99,
          });
        },
      },
      {
        // Mid plane: lush twilight forest canopy, distant warm pavilion, and wooden utility poles + wires
        name: 'mid',
        paint(ctx) {
          const M = ctx.layers.mid;
          const detail = STACK.planes[0].detail;

          // Dense background forest crowns behind the teahouse & right bank
          for (let i = 0, x = px(8); x < M.w; i++) {
            const rx = px(28) + Math.round(hash1(i, seed + 5) * px(22));
            const ry = px(24) + Math.round(hash1(i + 20, seed + 5) * px(20));
            const cy = Math.round(L.floorY - px(38) - hash1(i + 40, seed + 5) * px(58));
            // Keep a misty open valley above the bridge so the distant pavilion & city skyline peek through
            if (x > L.bridge.x - px(10) && x < L.bridge.x + L.bridge.w - px(25)) {
              x += px(36);
              continue;
            }
            M.brush({ z: STACK.planes[0].z, occ: 0, emis: 0 });
            crownMass(M, { x, y: cy, rx, ry, ramp: FOREST, body: 4, clumps: 5, gaps: 0.2, droop: 0.2, marks: 0.22, seed: seed + i * 7 });
            x += Math.round(rx * 1.15);
          }

          // Distant warm-lit pavilion peeking through the trees behind the bridge
          const pavX = L.bridge.x + px(14), pavY = L.floorY - px(38);
          M.brush({ z: STACK.planes[0].z - 0.01, occ: 0, emis: 0 });
          buildWall(M, pavX, pavY, px(64), px(24), {
            ramp: FOREST, body: 2, courses: 'plank', pitch: px(4), seed: seed + 30,
            openings: [
              { x: px(10), y: px(7), w: px(10), h: px(8), kind: 'lit', color: LANTERN[2], emis: 95 },
              { x: px(27), y: px(7), w: px(10), h: px(8), kind: 'lit', color: LANTERN[3], emis: 100 },
              { x: px(44), y: px(7), w: px(10), h: px(8), kind: 'lit', color: LANTERN[2], emis: 95 },
            ],
          });
          buildRoof(M, { x: pavX - px(4), y: pavY - px(10), w: px(72), h: px(11), kind: 'hip', ramp: SLATE, body: 2, seed: seed + 31 });

          // Weathered wooden utility poles + catenary power lines across the twilight sky
          const poles = [L.shop.x - px(10), L.bridge.x - px(12), L.bridge.x + L.bridge.w + px(8)];
          const poleTopY = Math.round(L.floorY - px(128));
          for (let i = 0; i < poles.length; i++) {
            const pxX = poles[i];
            const box = [pxX, poleTopY, px(4), L.floorY - poleTopY];
            paintSurface(M, shapeRect(box[0], box[1], box[2], box[3]),
              formRound({ of: 'cylinder', box }), matOf(WOOD, 3, 'none', [8, 8], seed + i, { detail, occ: 0 }));
            M.brush({ z: STACK.planes[0].z - 0.01, occ: 0, emis: 0 });
            M.rect(pxX - px(5), poleTopY + px(8), px(14), 2, WOOD[2]);
            M.rect(pxX - px(4), poleTopY + px(16), px(12), 2, WOOD[2]);
          }
          // Sagging power lines between poles
          M.brush({ z: STACK.planes[0].z - 0.01, occ: 0, emis: 0 });
          for (let i = 0; i < poles.length - 1; i++) {
            const x0 = poles[i] + 2, x1 = poles[i + 1] + 2;
            for (const wireOff of [px(9), px(17)]) {
              const y0 = poleTopY + wireOff;
              for (let x = x0; x <= x1; x++) {
                const u = (x - x0) / Math.max(1, x1 - x0);
                const sag = Math.round(Math.sin(u * Math.PI) * px(11));
                M.put(x, y0 + sag, SLATE[1]);
              }
            }
          }
        },
      },
      {
        // Play plane: stone bank, 2-story wooden teahouse, sakura trees, footbridge, and lotus pond
        name: 'surface',
        paint(ctx) {
          const P = ctx.layers.surface;
          const sh = L.shop, br = L.bridge;

          // 1. Reflective Pond Base (y >= floorY)
          P.brush({ z: Z.SURFACE, occ: 255, emis: 0 });
          paintSurface(P, shapeRect(0, L.floorY, P.w, P.h - L.floorY), formFlat(), {
            ramp: WATER, body: 2, occ: 255,
            light: { reflect: 0.82, receive: 0.45, gloss: 0.32 },
          }, { z: Z.SURFACE });

          // 2. Left & Right Stone/Moss Shorelines above the waterline
          const bankL = shapeEdge(shapeRect(0, L.floorY - px(8), sh.x + sh.w + px(16), px(10)), { kind: 'step', sides: 'top', amp: 2, cell: px(8), seed });
          paintSurface(P, bankL, formPlane({ pitch: 65 }), {
            ramp: FOREST, body: 2, pattern: patternOf('courses', { cell: [px(22), px(5)], seed }), occ: 255, seed,
          }, { z: Z.SURFACE });

          const bankR = shapeEdge(shapeRect(br.x + br.w - px(8), L.floorY - px(8), P.w - (br.x + br.w - px(8)), px(10)), { kind: 'step', sides: 'top', amp: 2, cell: px(8), seed: seed + 2 });
          paintSurface(P, bankR, formPlane({ pitch: 65 }), {
            ramp: FOREST, body: 2, pattern: patternOf('courses', { cell: [px(22), px(5)], seed: seed + 2 }), occ: 255, seed: seed + 2,
          }, { z: Z.SURFACE });

          // 3. Two-Story Traditional Wooden Teahouse (occ: 0 so warm lanterns illuminate walls)
          const w1Y = sh.y - sh.h1;
          P.brush({ z: Z.WALL, occ: 0, emis: 0 });
          // Ground floor storefront with warm glowing shoji windows & recessed doorway
          buildWall(P, sh.x, w1Y, sh.w, sh.h1, {
            ramp: WOOD, body: 4, courses: 'plank', pitch: px(4), side: px(12), sideOn: 'right', seed: seed + 40,
            openings: [
              { x: px(10), y: px(9), w: px(34), h: px(24), kind: 'lit', ramp: LANTERN, color: LANTERN[5], emis: 120 },
              { x: px(52), y: px(8), w: px(28), h: px(34), kind: 'lit', ramp: LANTERN, color: LANTERN[6], emis: 130 },
              { x: px(88), y: px(9), w: px(42), h: px(24), kind: 'lit', ramp: LANTERN, color: LANTERN[5], emis: 118 },
            ],
          });

          // Wooden shoji mullions + welcoming cream noren curtains over doorway
          P.brush({ z: Z.WALL - 0.01, occ: 0, emis: 0 });
          for (const mx of [px(21), px(33), px(102), px(116)]) {
            P.rect(sh.x + mx, w1Y + px(9), 1, px(24), WOOD[2]);
          }
          for (const my of [px(17), px(25)]) {
            P.rect(sh.x + px(10), w1Y + my, px(34), 1, WOOD[2]);
            P.rect(sh.x + px(88), w1Y + my, px(42), 1, WOOD[2]);
          }
          // Noren curtains hanging at top of doorway
          for (let i = 0; i < 3; i++) {
            P.rect(sh.x + px(53) + i * px(9), w1Y + px(8), px(8), px(9), CREAM[4]);
          }

          // Stone steps in front of storefront
          P.brush({ z: Z.PROP, occ: 0, emis: 0 });
          P.rect(sh.x + px(6), sh.y - px(4), sh.w - px(14), px(4), SLATE[3]);
          P.rect(sh.x + px(10), sh.y - px(7), sh.w - px(22), px(3), SLATE[2]);

          // First-floor tiled skirt roof & eaves (darker charcoal-slate for chiaroscuro contrast)
          P.brush({ z: Z.PROP, occ: 0, emis: 0 });
          buildRoof(P, { x: sh.x - px(6), y: w1Y - px(10), w: sh.w + px(18), h: px(12), kind: 'hip', ramp: SLATE, body: 1, rows: 'shingle', pitch: px(3), seed: seed + 41 });

          // Traditional dark-green wooden signboard above the entrance
          glowSign(P, sh.x + px(48), w1Y - px(9), px(44), px(11), {
            face: FOREST[4], frame: WOOD[4], ink: LANTERN[4], emis: 20, inkEmis: 105, pitch: 3, seed: seed + 42,
          });

          // Second floor wooden facade & warm glowing windows
          const w2X = sh.x + px(12), w2W = sh.w - px(24), w2Y = w1Y - px(10) - sh.h2;
          P.brush({ z: Z.WALL - 0.02, occ: 0, emis: 0 });
          buildWall(P, w2X, w2Y, w2W, sh.h2, {
            ramp: WOOD, body: 4, courses: 'plank', pitch: px(4), side: px(10), sideOn: 'right', seed: seed + 43,
            openings: [
              { x: px(10), y: px(7), w: px(30), h: px(18), kind: 'lit', ramp: LANTERN, color: LANTERN[5], emis: 118 },
              { x: px(48), y: px(7), w: px(30), h: px(18), kind: 'lit', ramp: LANTERN, color: LANTERN[4], emis: 112 },
              { x: px(86), y: px(7), w: px(28), h: px(18), kind: 'lit', ramp: LANTERN, color: LANTERN[5], emis: 116 },
            ],
          });
          // Second-floor shoji mullions
          P.brush({ z: Z.WALL - 0.03, occ: 0, emis: 0 });
          for (const mx of [px(20), px(30), px(58), px(68), px(96), px(105)]) {
            P.rect(w2X + mx, w2Y + px(7), 1, px(18), WOOD[2]);
          }

          // Upper gabled tiled roof + glowing arched attic dormer window
          P.brush({ z: Z.PROP, occ: 0, emis: 0 });
          buildRoof(P, { x: w2X - px(10), y: w2Y - px(24), w: w2W + px(28), h: px(26), kind: 'hip', ramp: SLATE, body: 1, rows: 'shingle', pitch: px(4), seed: seed + 44 });
          // Attic dormer window glowing softly
          const dormX = w2X + (w2W >> 1) - px(7), dormY = w2Y - px(15);
          P.brush({ z: Z.PROP - 0.01, occ: 0, emis: 0 });
          P.rect(dormX - 2, dormY - 2, px(14) + 4, px(10) + 2, SLATE[2]);
          P.brush({ z: Z.PROP - 0.01, occ: 0, emis: 115 });
          P.rect(dormX, dormY, px(14), px(8), LANTERN[5]);

          // Stone garden lantern (tōrō) beside the teahouse steps
          const tx = L.toro.x, ty = L.toro.y;
          P.brush({ z: Z.PROP, occ: 0, emis: 0 });
          P.rect(tx - 3, ty - px(16), 6, px(16), SLATE[3]);
          P.rect(tx - 6, ty - px(24), 12, 3, SLATE[4]);
          P.rect(tx - 4, ty - px(21), 8, px(5), SLATE[2]);
          P.brush({ z: Z.PROP, occ: 0, emis: 120 });
          P.rect(tx - 2, ty - px(20), 4, 4, LANTERN[5]);

          // Wooden bench on the left bank
          const bx = sh.x - px(46), by = L.floorY - px(8);
          P.brush({ z: Z.PROP, occ: 0, emis: 0 });
          P.rect(bx, by - px(6), px(22), 2, WOOD[5]);
          P.rect(bx + 2, by - px(4), 2, px(4), WOOD[2]);
          P.rect(bx + px(18), by - px(4), 2, px(4), WOOD[2]);

          // 4. Wooden Lakeside Footbridge
          P.brush({ z: Z.PROP, occ: 0, emis: 0 });
          buildDeck(P, br.x, br.y, br.w, br.h, { ramp: SLATE, body: 3, top: 3, pitch: px(8), seed: seed + 50 });
          // Bridge piers into pond + wooden railings
          for (let pxX = br.x + px(14); pxX < br.x + br.w - px(8); pxX += px(32)) {
            P.rect(pxX, br.y + br.h, px(4), L.floorY - (br.y + br.h) + px(6), SLATE[2]);
            P.rect(pxX, br.y - px(11), 2, px(11), WOOD[4]);
          }
          P.rect(br.x, br.y - px(11), br.w, 2, WOOD[5]);
          P.rect(br.x, br.y - px(6), br.w, 1, WOOD[3]);

          // 5. Sakura Blossom Trees (Left & Right framing the teahouse & bridge)
          P.brush({ z: Z.PROP - 0.02, occ: 0, emis: 0 });
          const tL = treeTrunk(P, { x: L.sakuraL.x, y: L.floorY - px(4), h: px(76), w: px(8), lean: px(10), limbs: 3, ramp: WOOD, body: 2, seed: seed + 60 });
          P.brush({ z: Z.PROP - 0.02, occ: 0, emis: 0, mat: { receive: 0.45 } });
          crownMass(P, { x: tL.top[0] + px(6), y: tL.top[1] + px(10), rx: px(36), ry: px(24), ramp: SAKURA, body: 4, clumps: 5, gaps: 0.22, marks: 0.25, seed: seed + 61 });
          for (let k = 0; k < tL.tips.length; k += 2) {
            crownMass(P, { x: tL.tips[k], y: tL.tips[k + 1], rx: px(22), ry: px(15), ramp: SAKURA, body: 5, clumps: 4, gaps: 0.2, marks: 0.25, seed: seed + 62 + k });
          }

          P.brush({ z: Z.PROP - 0.02, occ: 0, emis: 0, mat: 0 });
          const tR = treeTrunk(P, { x: L.sakuraR.x, y: L.floorY - px(4), h: px(82), w: px(9), lean: -px(12), limbs: 4, ramp: WOOD, body: 2, seed: seed + 70 });
          P.brush({ z: Z.PROP - 0.02, occ: 0, emis: 0, mat: { receive: 0.55 } });
          crownMass(P, { x: tR.top[0] - px(8), y: tR.top[1] + px(8), rx: px(46), ry: px(28), ramp: SAKURA, body: 4, clumps: 6, gaps: 0.22, marks: 0.25, seed: seed + 71 });
          for (let k = 0; k < tR.tips.length; k += 2) {
            crownMass(P, { x: tR.tips[k], y: tR.tips[k + 1], rx: px(24), ry: px(16), ramp: SAKURA, body: 5, clumps: 4, gaps: 0.2, marks: 0.25, seed: seed + 72 + k });
          }
          P.brush({ z: Z.PROP - 0.02, occ: 0, emis: 0, mat: 0 });
          // Lush green shrubs at tree bases
          crownMass(P, { x: L.sakuraR.x - px(16), y: L.floorY - px(6), rx: px(22), ry: px(11), ramp: FOREST, body: 4, clumps: 4, seed: seed + 79 });
          crownMass(P, { x: sh.x - px(12), y: L.floorY - px(7), rx: px(18), ry: px(10), ramp: FOREST, body: 4, clumps: 3, seed: seed + 80 });

          // 6. Bake static water reflections of the teahouse, sakura & bridge into the pond
          P.brush({ z: Z.SURFACE, occ: 255, emis: 0, mat: { reflect: 0.82, receive: 0.45, gloss: 0.32 } });
          reflectBand(P, P, {
            x: 0, y: L.floorY + 1, w: P.w, h: P.h - L.floorY - 1,
            srcY: L.floorY, tone: pondTone, gap: 0.38, jitter: 2, row: 1, stretch: 1.35, emis: 0.55, seed: seed + 88,
          });

          // 7. Floating Lily Pads & Soft Sakura-Pink Lotus Blossoms on the pond
          P.brush({ z: Z.SURFACE - 0.01, occ: 255, emis: 0, mat: { reflect: 0, receive: 0.7, gloss: 0.1 } });
          for (let i = 0; i < 24; i++) {
            const lx = Math.round(px(20) + hash2(i, 1, seed + 90) * (P.w - px(40)));
            const ly = Math.round(L.floorY + px(6) + hash2(i, 2, seed + 90) * (P.h - L.floorY - px(12)));
            const rx = px(4) + Math.round(hash2(i, 3, seed + 90) * px(5));
            const ry = Math.max(2, Math.round(rx * 0.42));
            shapeFill(P, shapeEllipse(lx, ly, rx, ry), FOREST[3 + (i % 2)]);
            if (i % 3 === 0) {
              // Pink lotus blossom
              P.rect(lx - 1, ly - 2, 3, 2, SAKURA[5]);
              P.put(lx, ly - 3, SAKURA[6]);
            }
          }

          bakeOcclusion(P);
          bakeOcclusion(ctx.layers.mid);

          // Segmentation windMask (0 = static teahouse/bridge/trunks/pond, 255 = supple canopies/shrubs/reeds)
          const markEllipse = (mask, w, h, cx, cy, rx, ry) => {
            const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(w - 1, Math.ceil(cx + rx));
            const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(h - 1, Math.ceil(cy + ry));
            for (let y = y0; y <= y1; y++) {
              const dy = (y - cy) / Math.max(1, ry);
              for (let x = x0; x <= x1; x++) {
                const dx = (x - cx) / Math.max(1, rx);
                const d2 = dx * dx + dy * dy;
                if (d2 <= 1) {
                  const v = Math.round(255 * Math.min(1, (1 - d2) * 1.8));
                  const idx = y * w + x;
                  if (v > mask[idx]) mask[idx] = v;
                }
              }
            }
          };

          const midLayer = ctx.layers.mid;
          midLayer.windMask = new Uint8Array(midLayer.w * midLayer.h);
          for (let i = 0, cx = px(8); cx < midLayer.w; i++) {
            const rx = px(28) + Math.round(hash1(i, seed + 5) * px(22));
            const ry = px(24) + Math.round(hash1(i + 20, seed + 5) * px(20));
            const cy = Math.round(L.floorY - px(38) - hash1(i + 40, seed + 5) * px(58));
            if (cx > L.bridge.x - px(10) && cx < L.bridge.x + L.bridge.w - px(25)) { cx += px(36); continue; }
            markEllipse(midLayer.windMask, midLayer.w, midLayer.h, cx, cy, rx + px(4), ry + px(4));
            cx += Math.round(rx * 1.15);
          }

          P.windMask = new Uint8Array(P.w * P.h);
          markEllipse(P.windMask, P.w, P.h, tL.top[0] + px(6), tL.top[1] + px(10), px(44), px(30));
          for (let k = 0; k < tL.tips.length; k += 2) markEllipse(P.windMask, P.w, P.h, tL.tips[k], tL.tips[k + 1], px(26), px(18));
          markEllipse(P.windMask, P.w, P.h, tR.top[0] - px(8), tR.top[1] + px(8), px(52), px(34));
          for (let k = 0; k < tR.tips.length; k += 2) markEllipse(P.windMask, P.w, P.h, tR.tips[k], tR.tips[k + 1], px(28), px(20));
          markEllipse(P.windMask, P.w, P.h, L.sakuraR.x - px(16), L.floorY - px(6), px(24), px(13));
          markEllipse(P.windMask, P.w, P.h, sh.x - px(12), L.floorY - px(7), px(20), px(12));
        },
      },
      {
        // Fore plane: dark twilight reeds & lotus buds framing the bottom corners
        name: 'fore',
        paint(ctx) {
          const N = ctx.layers.fore, end = N.w * 0.22;
          const rise = (/** @type {number} */ x) => N.h * (0.04 + 0.18 * Math.max(0, 1 - Math.min(x, N.w - x) / end));
          N.brush({ mat: { unlit: true } });
          for (const [k, tone, sd] of [[1, FOREST[2], 0], [0.68, FOREST[1], 3], [0.38, FOREST[0], 7]]) {
            shapeFill(
              N,
              shapeEdge(shapeFn(0, 0, N.w, N.h, (x, y) => (y >= N.h - rise(x) * k ? 1 : 0)), { kind: 'step', sides: 'top', amp: px(7), cell: px(9), seed: seed + sd }),
              tone,
            );
          }
          // Subtle foreground lotus accents in bottom corners & reeds
          for (const lx of [px(24), px(54), px(92), N.w - px(28), N.w - px(62), N.w - px(98)]) {
            const ly = N.h - px(10);
            N.rect(lx - 2, ly, 5, 3, SAKURA[3]);
            N.rect(lx - 1, ly - 1, 3, 2, SAKURA[5]);
          }
          // Root-anchored windMask for foreground reeds (0 at bottom edge -> 255 at tips)
          N.windMask = new Uint8Array(N.w * N.h);
          const bandH = Math.max(1, Math.round(N.h * 0.24));
          for (let y = N.h - bandH; y < N.h; y++) {
            const rootUp = Math.max(0, Math.min(1, (N.h - 1 - y) / bandH));
            const val = Math.round(255 * rootUp * rootUp);
            N.windMask.fill(val, y * N.w, (y + 1) * N.w);
          }
        },
      },
    ],
  });

  // Moving painted hanging shop sign / noren banner under the porch eaves
  const zP = Z.PROP - 0.02;
  const lanternBody = createSprite(px(6), px(9), { z: zP });
  paintSurface(lanternBody, shapeRect(0, 0, lanternBody.w, lanternBody.h), formBevel(shapeRect(0, 0, lanternBody.w, lanternBody.h), { width: 1 }), {
    ramp: LANTERN, body: 4, emis: 120, occ: 0,
  });
  return { baked, art: { lanternBody } };
}

// ---- 4. Lighting (Chiaroscuro Twilight + Warm Storefront Glow) ---------------------------------
const KEY = keyLight({ azimuth: 115, elevation: 52 });
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'lofi-night',
  sky: { top: [0.015, 0.028, 0.024], bottom: [0.045, 0.075, 0.065] },
  ambient: { near: [0.07, 0.105, 0.09], far: [0.12, 0.17, 0.15] },
  sun: {
    color: [0.38, 0.52, 0.48],
    intensity: 0.48,
    cast: { floor: 0.24, floorFar: 0.52 },
    cookie: { kind: 'cloud', contrast: 0.22, scale: 260, speed: 4 },
  },
  gi: { sky: [0.06, 0.10, 0.085], skyBelow: 0.14, emissiveGain: 2.1 },
  rim: { plane: true, width: 2, color: [0.55, 0.72, 0.68], gain: 0.7 },
  areas: [],
  shafts: {
    enabled: false,
    mode: 'parallel', dir: [0.14, 1], color: [0.45, 0.62, 0.58], intensity: 0, levels: 3,
    streak: { contrast: 0.15 }, source: { x: 0.72, y: 0, radius: 0.18, radiusY: 0.8, power: 2 },
  },
  bloom: {
    threshold: 0.85, intensity: 1.45, radius: S.len(9), halo: 0, quant: 0.05,
    glow: { gain: 1.25, radius: S.len(8), window: S.len(10) },
  },
  lights: { wobble: 0.22, dither: 0.02 },
  grade: { dither: 0.03, ditherFar: 0, splitTone: 0.30, grain: 0.024 },
  wind: { strength: 0.45, dir: [1, 0], maxDisp: 4.5 },
  toe: [0.018, 0.028, 0.024, 5],
  actorLight: [0.12, 0.16, 0.14],
  litClamp: 0.72,
  emissiveGain: 0.52,
}, KEY)));
Object.assign(ENV.sun.cookie, { scale: S.len(ENV.sun.cookie.scale), speed: S.len(ENV.sun.cookie.speed) });
const makeEnv = (/** @type {number} */ wellX) => Object.assign(ENV, { well: { x: wellX, parallax: STACK.depth.PARALLAX.FAR } });

// ---- 5. Living Scene & Motion -------------------------------------------------------------------
const AH = px(24), ACTOR_H = AH >= 20 && AH < FACE_MIN_H ? FACE_MIN_H : AH;
const ACTOR = createHero({
  H: ACTOR_H,
  skin: CREAM.slice(3, 6),
  top: CREAM.slice(2, 6),
  legs: SLATE.slice(0, 3),
  hair: SLATE.slice(0, 2),
  brow: SLATE[0],
  outline: FOREST[0],
  head: 0.32,
  z: Z.ACTOR,
  name: 'actor',
  face: true,
  states: { runSpeed: S.len(42) },
  cloth: { joint: 'neck', ramp: SAKURA, n: 6 },
  ground: () => FLOOR_Y,
});
let FLOOR_Y = 0;
const HEAD = new Float64Array(2);

const BRIDGE = {
  turn: { puff: [px(20), S.len(45), 0.25], burst: ['dust', 4, -90] },
  step: { disturb: [px(7), S.len(45)] },
  'lamp:lit': { burst: ['sparks', 4, -90] },
  'lamp:out': { puff: [px(24), S.len(35), 0.4] },
};

/**
 * @param {ReturnType<typeof makeLayout>} L @param {ReturnType<typeof bake>} B
 * @param {number} seed @param {number} W @param {number} H @param {any} events @param {string} weather
 */
function createWorld(L, B, seed, W, H, events, weather) {
  const wind = createWind({ x: S.len(7), gust: S.len(12), seed });
  const ps = createParticles({ capacity: 384, seed });
  const emit = defineEmitters(ps, {
    dust: { colors: [CREAM[3], CREAM[2]] },
    sparks: { colors: [LANTERN[5], LANTERN[4], LANTERN[2]] },
  });
  const col = createCollider({ tilemap: createTilemap(L.grid, { walls: false }), rects: [[L.bridge.x, L.bridge.y, L.bridge.w, 3]] });
  const life = createLife({ wind, particles: ps, events, collider: col, emit, view: [W, H], seed });

  const pond = life.add(createField('ripple', { x: 0, w: L.worldW, y: L.floorY, swell: 1 }));
  const mirror = life.add(createReflection({
    line: L.floorY, x: 0, y: L.floorY, w: L.worldW, h: H - L.floorY,
    onMat: true, field: pond, alpha: 0.72, fade: 0.45, seed,
  }));

  // Swaying lakeside reeds along the banks
  life.add(createBlades({ x: px(16), y: L.floorY, w: px(78), colors: FOREST.slice(2, 6), preset: 'grass', seed }));
  life.add(createBlades({ x: L.bridge.x + L.bridge.w - px(6), y: L.floorY, w: px(64), colors: FOREST.slice(2, 6), preset: 'grass', seed: seed + 12 }));

  // Hanging lantern under teahouse porch eaves (kindles when wanderer nears)
  const lantern = life.add(createHanger({
    x: L.hanger.x, y: L.hanger.y, len: px(12), preset: 'lantern',
    colors: [WOOD[1], WOOD[3], LANTERN[3], LANTERN[5]],
    light: {
      color: LAMP_COLOR, radius: px(78), model: 'flame', lit: true,
      proximity: { radius: px(68), hold: 3.5 },
      spill: { w: px(125), h: px(85), gain: 0.52, falloff: 0.68, onMaterial: 0.6 },
    },
  }));

  // Warm storefront doorway lantern (primary hero warm light)
  const post = life.add(createLamp({
    x: L.lamp.x, y: L.lamp.y, color: LAMP_COLOR, intensity: 1.25, radius: px(94),
    model: 'steady', important: true, name: 'lamp',
    spill: { w: px(125), h: px(85), gain: 0.35, falloff: 0.65, onMaterial: 0.5 },
  }));

  // Upper floor shoji window soft glow + stone garden lantern glow
  const upperGlow = life.add(createLamp({
    x: L.shop.x + px(74), y: L.shop.y - L.shop.h1 - px(24),
    color: hexToLinear(0xffd180), intensity: 0.35, soft: true, radius: px(88), model: 'steady', name: 'upper',
  }));
  const toroLamp = life.add(createLamp({
    x: L.toro.x, y: L.toro.y - px(20),
    color: LAMP_COLOR, intensity: 0.85, radius: px(66), model: 'flame', name: 'toro',
  }));

  // Warm motes around the storefront & stone lantern
  const amb = life.add(createAmbience(ps, [
    { source: 'light', lamp: post, emit: 'motes', colors: [LANTERN[5], LANTERN[4]], rate: 3 },
    { source: 'light', lamp: lantern.lamp, emit: 'motes', colors: [LANTERN[5], LANTERN[3]], rate: 2 },
    { source: 'light', lamp: toroLamp, emit: 'motes', colors: [LANTERN[5], LANTERN[4]], rate: 2 },
  ], { seed }));

  // Gently drifting sakura petals + optional weather override
  life.add(createWeather(ps, {
    kind: weather || 'petals',
    view: [W, H],
    density: weather ? 0.8 : 0.48,
    colors: weather ? [CREAM[4], CREAM[2]] : [SAKURA[4], SAKURA[5]],
    seed,
  }));

  // Warm golden fireflies hovering over the lotus pond
  life.add(createCritters({
    spots: [
      [L.shop.x - px(20), L.floorY + px(14)],
      [L.bridge.x - px(18), L.floorY + px(18)],
      [L.bridge.x + px(48), L.floorY + px(12)],
      [L.sakuraR.x - px(24), L.floorY + px(16)],
      [L.sakuraR.x + px(12), L.floorY + px(8)],
    ],
    preset: 'insects',
    colors: [LANTERN[4], LANTERN[3], LANTERN[6]],
    emis: 215,
    roam: px(14),
    speed: S.len(18),
    seed: seed + 55,
  }));

  // Soft twilight mist wisps drifting slowly in the far sky
  life.add(createCloudDrift({
    x: 0, y: Math.round(H * 0.06), w: W * 2, h: Math.round(H * 0.2), count: 10, speed: S.len(5),
    kind: 'mix', size: [px(26), px(62)], colors: [SLATE[2], SLATE[3], FOREST[3]], plane: STACK.planes[1], seed,
  }));

  const bridge = bridgeLife(events, life, BRIDGE);
  const dispose = () => { bridge.dispose(); };
  return { wind, ps, col, life, amb, pond, mirror, post, upperGlow, toroLamp, dispose };
}

/** @param {ReturnType<typeof makeLayout>} L @param {ReturnType<typeof bake>} B @param {any} app */
function createSim(L, B, app) {
  const W = app.width, H = app.height, seed = app.seed, weather = String(app.param('weather', ''));
  FLOOR_Y = L.floorY;
  const EV = { x: 0, y: 0, dir: 1 };
  const sim = {
    x: 0, y: 0, vx: 0, vy: 0, dir: 1, phase: 0, foot: 0,
    anim: { x: 0, y: 0, vx: 0, vy: 0, facing: 1, grounded: true },
    world: /** @type {ReturnType<typeof createWorld>} */ (/** @type {any} */ (null)),
    cam: createCamera({ viewW: W, viewH: H, seed }),
    focus: { x: 0, y: 0, w: px(8), h: ACTOR_H + 2, vx: 0, onGround: true },
    walkY() {
      // Step smoothly up onto the bridge deck when crossing the pond
      if (sim.x >= L.bridge.x - px(4) && sim.x <= L.bridge.x + L.bridge.w + px(4)) return L.bridge.y;
      return L.floorY;
    },
    aim() {
      const gy = sim.walkY();
      sim.focus.x = sim.x - sim.focus.w / 2;
      sim.focus.y = gy - sim.focus.h;
      sim.focus.vx = sim.vx;
      return sim.focus;
    },
    reset() {
      sim.x = L.bridge.x + Math.round(L.bridge.w * 0.45);
      sim.y = sim.vx = sim.vy = 0;
      sim.dir = -1;
      sim.phase = 0;
      sim.foot = 0;
      FLOOR_Y = sim.walkY();
      ACTOR.reset(sim.x, FLOOR_Y, sim.dir);
      sim.pose(0);
      if (sim.world) sim.world.dispose();
      ENV.areas.length = 0;
      sim.world = createWorld(L, B, seed, W, H, app.events, weather);
      sim.cam.setScene({ pxW: L.worldW, pxH: L.worldH });
      sim.cam.snap(sim.aim());
    },
    /** @param {string} type */
    fact(type) { EV.x = sim.x; EV.y = FLOOR_Y - 1; EV.dir = sim.dir; app.events.emit(type, EV); },
    /** @param {number} dt @param {any} input @param {any} [audio] */
    step(dt, input, audio) {
      const { life, ps, col, wind, pond } = sim.world;
      const steer = input ? input.axisX() : 0;
      let want = steer !== 0 ? steer : sim.dir;
      if (!steer && (sim.x <= L.walkMin || sim.x >= L.walkMax)) want = sim.x <= L.walkMin ? 1 : -1;
      if (want !== sim.dir) {
        sim.dir = want;
        sim.fact('turn');
        if (audio) audio.play('step', { x: sim.x, y: FLOOR_Y, gain: 0.3 });
      }
      sim.vx = dampTo(sim.vx, sim.dir * S.len(26), 6, dt); // calm unhurried evening stroll
      sim.x = clamp(sim.x + sim.vx * dt, L.walkMin, L.walkMax);
      FLOOR_Y = sim.walkY();
      sim.phase += (Math.abs(sim.vx) * dt * 0.22) / S.k;
      const foot = Math.floor(sim.phase * 0.5 / Math.PI);
      if (foot !== sim.foot) {
        sim.foot = foot;
        sim.fact('step');
        pond.splash(sim.x, S.len(45));
      }
      sim.pose(dt, wind.sample);
      life.actor(sim.aim(), sim.vx, 0);
      life.update(dt, sim.cam);
      ps.update(dt, col, wind.sample);
      sim.cam.update(dt, sim.aim());
    },
    /** @param {number} dt @param {any} [windFn] */
    pose(dt, windFn) {
      const A = sim.anim, R = ACTOR.R;
      A.x = sim.x; A.y = FLOOR_Y + sim.y; A.vx = sim.vx; A.vy = sim.vy; A.facing = sim.dir; A.grounded = true;
      if (dt > 0) ACTOR.update(dt, A, windFn);
      R.at(R.J.headU, R.J.headV + R.J.headR, HEAD);
    },
    headY() { return FLOOR_Y + sim.y + HEAD[1]; },
    /** @param {any} r */
    draw(r) {
      const { life, ps, amb, mirror, post, toroLamp } = sim.world;
      life.draw(r.batch, 0, r.camera);
      ACTOR.draw(r);
      life.draw(r.batch, 1);
      ps.drawInto(r.batch, r.fx, amb.styles);
      mirror.light(post.x, L.floorY, 0xf4b860, px(120));
      mirror.light(toroLamp.x, L.floorY, 0xffd180, px(58));
      life.drawFx(r.fx);
      life.lights(r);
      life.areas(ENV);
    },
  };
  sim.reset();
  return sim;
}

// ---- 6. The Scene and App -----------------------------------------------------------------------
const theme = createUiTheme();
let lifeStats = () => /** @type {any} */ (null);

/** @param {any} app */
function demoScene(app) {
  const W = app.width, H = app.height, L = makeLayout(W, H);
  const B = bake(L, app.seed, [W, H]);
  const sim = createSim(L, B, app);
  lifeStats = () => sim.world.life.stats;
  return {
    camera: sim.cam,
    enter() {
      app.renderer?.setEnvironment(makeEnv(L.wellX));
      app.renderer?.preloadPalette('lofi-night');
      app.setLayers(B.baked);
    },
    update(/** @type {number} */ dt) { sim.step(dt, app.input, app.audio); },
    time(/** @type {number} */ t) {
      sim.reset();
      for (let i = 0, n = Math.round(t / STEP); i < n; i++) sim.step(STEP, null);
    },
    render(/** @type {any} */ r) { sim.draw(r); },
    drawUi(/** @type {any} */ ui) {
      panel(ui, 8, 8, 102, 15, theme.panels.tag);
      uiText(ui, 'COZY LOFI NIGHT', 13, 11, theme);
    },
    inspect() {
      return {
        x: sim.x, y: sim.y, vx: sim.vx, dir: sim.dir, pose: ACTOR.states.state,
        particles: sim.world.ps.count, life: { ...sim.world.life.stats },
      };
    },
    boxes() {
      const f = sim.aim();
      return [{ name: 'actor', role: 'hero', state: ACTOR.states.state, x: f.x - 2, y: sim.headY() - 4, w: f.w + 4, h: FLOOR_Y - sim.headY() + 4 }];
    },
  };
}

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const app = await createApp({
  canvas, ...FRAME, seed: 1,
  scenes: { demo: demoScene },
  initial: 'demo',
  input: { preset: 'platformer' },
  rendererOptions: { depth: STACK.depth, letterbox: [13 / 255, 21 / 255, 18 / 255] },
  audio: { manifest: {}, storageKey: 'starter.audio' },
});
{
  const dbg = /** @type {any} */ (globalThis).__px, fl = dbg && dbg.lights;
  if (dbg) {
    Object.assign(dbg, {
      life: () => lifeStats(),
      lights: () => fl().map((/** @type {any} */ l) => (l.name === 'lamp' ? { ...l, emis: LAMP_EMIS } : l)),
    });
  }
}
app.start();
canvas.focus();
