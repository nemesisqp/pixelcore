// @ts-check
import {
  createArtworkScene,
  paintDepthSkyAndWater,
  paintDepthRect,
  paintDepthEllipse,
} from '../engine/animecore.js';

const W = 1280;
const H = 720;
const WATER_Y = 556;

/** Depth map (z ∈ [0..1]): sky 1.0, skyscrapers 0.85, hillside 0.62, teahouse/bridge/sakura 0.35, pond 0.35->0.10, fore reeds 0.06 */
function paintDepth(dCtx, w, h) {
  paintDepthSkyAndWater(dCtx, w, h, WATER_Y);
  // Distant skyscrapers z = 0.85
  for (const [x, y, tw, th] of [[40, 0, 140, 320], [500, 0, 160, 290], [740, 0, 175, 340], [950, 0, 160, 330]]) {
    paintDepthRect(dCtx, x, y, tw, th, 0.85);
  }
  // Hillside forest canopy z = 0.62 (covers all upper-left, center, valley & right forest crowns cleanly)
  for (const [cx, cy, rx, ry] of [
    [90, 165, 195, 165],
    [350, 175, 225, 175],
    [600, 320, 175, 130],
    [790, 365, 210, 125],
    [1140, 220, 210, 165],
  ]) {
    paintDepthEllipse(dCtx, cx, cy, rx, ry, 0.62);
  }
  // Hero teahouse, footbridge & sakura crowns z = 0.35
  paintDepthRect(dCtx, 256, 270, 360, 290, 0.35);
  paintDepthRect(dCtx, 710, 488, 315, 76, 0.35);
  paintDepthEllipse(dCtx, 185, 365, 110, 78, 0.33);
  paintDepthEllipse(dCtx, 1158, 410, 145, 108, 0.33);
  // Foreground reeds & lotus buds z = 0.06
  paintDepthEllipse(dCtx, 170, h - 28, 220, 62, 0.06);
  paintDepthEllipse(dCtx, w - 180, h - 28, 240, 62, 0.06);
}

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
createArtworkScene({
  canvas,
  width: W,
  height: H,
  title: 'ANIMECORE · LAKESIDE TEAHOUSE',
  artworkUrl: '../references/lakeside-teahouse-twilight.jpg',
  waterlineY: WATER_Y,
  preserveForegroundReeds: true,
  weather: 'sakura',
  fireflies: true,
  pondActivity: true,
  groundMist: true,
  pollen: true,
  defaultTimeOfDay: 0.78,
  defaultWind: 0.9,
  // Lock painted architecture, signboard, distant pavilion, bridge & utility poles against GPU wind deformation
  staticRects: [
    [256, 270, 360, 290],
    [350, 398, 120, 42],
    [710, 395, 195, 95],
    [710, 488, 315, 76],
    [222, 65, 28, 355],
    [660, 260, 30, 240],
    [1024, 265, 30, 240],
  ],
  // Causal sakura petals from left & right painted sakura crowns
  sakuraZones: [
    { x: 185, y: 365, rx: 102, ry: 72 },
    { x: 1158, y: 410, rx: 138, ry: 102 },
  ],
  // Causal leaves from painted forest canopies
  leafZones: [
    { x: 150, y: 180, rx: 145, ry: 105 },
    { x: 430, y: 160, rx: 145, ry: 105 },
    { x: 1160, y: 220, rx: 130, ry: 95 },
  ],
  // Painted teahouse roof stops rain & drips off eaves
  roofColliders: [
    {
      x: 268,
      y: 286,
      w: 324,
      h: 52,
      dryBottom: 552,
      eaves: [[274, 344], [385, 344], [495, 344], [585, 344]],
    },
  ],
  steamSources: [
    { x: 496, y: 262, width: 8 },
  ],
  godRays: [
    { x: 650, y: 0, width: 135, angle: 0.30, alpha: 0.04 },
    { x: 960, y: 0, width: 110, angle: 0.32, alpha: 0.035 },
  ],
  glows: [
    { x: 405, y: 495, radius: 195, color: 'rgba(244, 184, 96, 1)', alpha: 0.28 },
    { x: 340, y: 492, radius: 135, color: 'rgba(255, 209, 128, 1)', alpha: 0.22 },
    { x: 485, y: 492, radius: 135, color: 'rgba(255, 209, 128, 1)', alpha: 0.22 },
    { x: 410, y: 392, radius: 160, color: 'rgba(255, 209, 128, 1)', alpha: 0.22 },
    { x: 410, y: 318, radius: 64, color: 'rgba(255, 240, 194, 1)', alpha: 0.20 },
    { x: 546, y: 504, radius: 78, color: 'rgba(255, 209, 128, 1)', alpha: 0.26 },
    { x: 562, y: 468, radius: 70, color: 'rgba(255, 209, 128, 1)', alpha: 0.24 },
  ],
  paintDepth,
});
