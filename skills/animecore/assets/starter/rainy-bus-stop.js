// @ts-check
import {
  createArtworkScene,
  paintDepthSkyAndWater,
  paintDepthRect,
  paintDepthEllipse,
} from '../engine/animecore.js';

const W = 1280;
const H = 720;
const ROAD_Y = 580;

/** Depth map (z ∈ [0..1]): sky 1.0, snow mountain 0.86, pines & forest 0.62, bus shelter & lamp 0.34, wet asphalt 0.34->0.10 */
function paintDepth(dCtx, w, h) {
  paintDepthSkyAndWater(dCtx, w, h, ROAD_Y);
  paintDepthEllipse(dCtx, w * 0.56, h * 0.42, w * 0.28, h * 0.22, 0.86);
  paintDepthRect(dCtx, 0, 120, 420, ROAD_Y - 120, 0.62);
  paintDepthEllipse(dCtx, 1090, 360, 210, 180, 0.60);
  paintDepthRect(dCtx, 428, 240, 32, 340, 0.34);
  paintDepthRect(dCtx, 448, 346, 496, 232, 0.34);
}

const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
createArtworkScene({
  canvas,
  width: W,
  height: H,
  title: 'ANIMECORE · RAINY BUS STOP',
  artworkUrl: '../references/rainy-mountain-bus-stop.jpg',
  waterlineY: ROAD_Y,
  maskMode: 'rainy-pine',
  weather: 'rain',
  fireflies: false,
  pondActivity: false,
  groundMist: true,
  pollen: true,
  defaultTimeOfDay: 0.65,
  defaultWind: 1.15,
  // Lock painted bus shelter, streetlamp & snow peak against wind mesh deformation
  staticRects: [
    [448, 346, 496, 232],
    [428, 240, 32, 340],
    [400, 140, 560, 210],
  ],
  // Exclude snow-capped peak from warm emissive bloom
  emissiveExcludeRects: [
    [390, 130, 580, 230],
  ],
  // Painted shelter roof stops rain, spawns roof splashes, keeps interior dry & drips off eaves
  roofColliders: [
    {
      x: 454,
      y: 350,
      w: 488,
      h: 40,
      dryBottom: 576,
      eaves: [[462, 392], [560, 392], [690, 392], [820, 392], [932, 392]],
    },
  ],
  leafZones: [
    { x: 1090, y: 360, rx: 175, ry: 145 },
  ],
  godRays: [
    { x: 560, y: 0, width: 130, angle: 0.28, alpha: 0.04 },
    { x: 820, y: 0, width: 115, angle: 0.30, alpha: 0.035 },
  ],
  glows: [
    { x: 446, y: 256, radius: 135, color: 'rgba(255, 224, 165, 1)', alpha: 0.34 },
    { x: 568, y: 422, radius: 155, color: 'rgba(244, 184, 96, 1)', alpha: 0.30 },
    { x: 568, y: 632, radius: 110, color: 'rgba(255, 209, 128, 1)', alpha: 0.22 },
  ],
  paintDepth,
});
