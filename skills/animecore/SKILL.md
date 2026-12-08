---
name: animecore
description: "Builds high-resolution painterly anime background scenes, seamless living loops, stills, and interactive web scenes inspired by Studio Ghibli, Makoto Shinkai, and cozy lofi night/rain aesthetics on a zero-dependency HD Canvas2D engine. Unlike pixelcore (low-res pixel art with 256-color palette snapping), animecore paints at native 1280x720 / 1920x1080 with smooth atmospheric gradients, gouache cluster brushwork, crisp architectural linework, optical radial halation, glassy water/asphalt reflections, and multi-plane weather. Use when the user asks for anime background art, Ghibli/Shinkai scenery, lofi night/rain loops, painterly landscapes, or high-res 2D anime environments."
license: MIT
metadata:
  version: "0.1.0"
---

# animecore

A method and zero-dependency HD engine (`skills/animecore/assets/engine/animecore.js`) for **Studio Ghibli / Makoto Shinkai / Cozy Lofi** anime background art, stills, and living atmospheric loops.

## RULE #1 — 2.5D Shader-Animated Artwork Pipeline (mandatory)

> [!IMPORTANT]
> **Never draw a full scene (landscape, trees, buildings, skyline) from scratch with primitive Canvas2D shapes (`arc` / `fillRect` / `ellipse`).** Procedural shapes cannot reach painted Ghibli/lofi fidelity.
> **Always start from a high-resolution painted or generated artwork texture** (`artworkUrl`) — a saved reference in `assets/references/`, a user-supplied image, or one produced with the `image-generator` subagent — and **code only motion & atmosphere** on top of it.

Use `createArtworkScene(opts)`. It loads the artwork (cover-fit to `1280×720`), auto-builds an **RGBA8 segmentation mask** from colour/luminance + a painted depth map, and animates it with a 3-pass WebGL2 pipeline:

| Mask channel | Built from | Drives |
|---|---|---|
| `R` foliage wind | green leaves (`g > r·1.02 && g > b·1.07`), pink blossoms, optional `maskMode: 'rainy-pine'` teal pines; zeroed inside `staticRects`; 2px feather | 48×32 mesh vertex shader: 4-octave fBm gust + macro sway, branch oscillation, cluster wobble, leaf flutter, clamped to `±5.5×3px` |
| `G` emissive | warm windows/lanterns (`r > .54 && r−b > .22 && lum > .34`) + hot lamp cores; minus `emissiveExcludeRects` | Selective dual-radius bloom (3px + 8px), subtle flicker, auto-dim in daylight |
| `B` depth | `opts.paintDepth(dCtx, w, h)` grayscale `z` | Depth-aware Day / Golden / Twilight / Night aerial scatter (`pow(z, 1.35)`) |
| `A` water | ramp below `waterlineY`; `preserveForegroundReeds` cuts out dark reeds & lotus buds | Multi-frequency UV ripple distortion + horizontal specular shimmer on pond / wet asphalt |

**Pass 1** wind mesh + water ripple + Day/Night grading → FBO. **Pass 2** transparent Canvas2D overlay with **only living elements**: 3-depth-layer sakura / autumn / rain (with `roofColliders`, splashes, eave drips) / snow / pollen, fireflies, ground mist, god rays, steam, ripple rings, glow halos. **Pass 3** composite + emissive bloom + 2.2% film grain.

Debug views via `__px.set({ view })`: `final`, `albedo` (raw artwork), `depth`, `emissive` (G mask + bloom), `light` (mask overlay: green = wind, amber = emissive, cyan = water). Always inspect `light` to confirm buildings, poles and trunks are not green.

```js
import { createArtworkScene, paintDepthSkyAndWater, paintDepthRect } from './engine/animecore.js';
createArtworkScene({
  canvas: document.getElementById('view'),
  artworkUrl: './references/lakeside-teahouse-twilight.jpg',
  waterlineY: 565, preserveForegroundReeds: true,
  weather: 'sakura', fireflies: true, pondActivity: true, groundMist: true,
  defaultTimeOfDay: 0.78, defaultWind: 0.9,
  staticRects: [[256, 270, 360, 290]],              // lock painted architecture / poles / bridge
  sakuraZones: [{ x: 185, y: 365, rx: 102, ry: 72 }], // petals only from painted blossom crowns
  roofColliders: [{ x: 268, y: 286, w: 324, h: 52, dryBottom: 552, eaves: [[274, 344]] }],
  glows: [{ x: 405, y: 495, radius: 195, color: 'rgba(244,184,96,1)', alpha: 0.28 }],
  paintDepth: (d, w, h) => { paintDepthSkyAndWater(d, w, h, 565); paintDepthRect(d, 256, 270, 360, 290, 0.35); },
});
```

Calibrate every zone (`waterlineY`, `staticRects`, `sakuraZones`, `roofColliders`, `glows`) in the **cover-fitted 1280×720 coordinate space** of the artwork. Reference implementations: `assets/starter/lakeside-teahouse.js`, `assets/starter/rainy-bus-stop.js`. The procedural `paint*` primitives and `createAnimeScene` remain only for small props, masks, depth maps, or when no artwork is available yet — generate one first.

## How `animecore` differs from `pixelcore`

| Aspect | `pixelcore` | `animecore` |
|---|---|---|
| **Resolution & Scaling** | Low-res internal grid (`320×180` / `640×360`), integer nearest-neighbor upscale | Native HD (`1280×720` / `1920×1080`), DPR-aware smooth antialiasing (`image-rendering: auto`) |
| **Color & Shading** | 256-color Oklab palette snap + Bayer ordered dither | Continuous smooth atmospheric gradients, gouache multi-pass brushwork, analog film grain |
| **Lighting & Glow** | Deferred pixel G-buffer + quantized bloom | Soft optical radial halation (`screen` / `lighter` composite passes), warm-vs-cool chiaroscuro |
| **Foliage & Surfaces** | Pixel clusters & tile patterns | Layered gouache leaf dabs, sweeping pine boughs, translucent sakura clouds, fine ink/cable lines |
| **Reflections & Weather** | Row-snapped pixel mirror & 1–2 px drops | Glassy scanline-rippled water & wet-asphalt reflections, 3-depth-layer Shinkai emitters & puddle ripples |

## Mandatory First Read (Low-Token Rule Book)
Read **`skills/animecore/references/common-sense.md`** first (`CS-01`–`CS-24`). It defines perspective `1H` scale ratios, causal particle emitters, shared wind physics, depth-driven day/night lighting, and roof/water collision rules in ~60 lines to minimize token cost.

## Saved Style Reference Anchors

| Anchor ID | File | Mood | Signature Elements |
|---|---|---|---|
| `lakeside-teahouse-twilight` | `skills/animecore/assets/references/lakeside-teahouse-twilight.jpg` | `twilight-lantern` | Gouache twilight forest, glowing shoji teahouse & green signboard, misty city towers, sakura trees, footbridge, lotus pond reflections |
| `rainy-mountain-bus-stop` | `skills/animecore/assets/references/rainy-mountain-bus-stop.jpg` | `rainy-teal-dusk` | Rain-drenched teal-emerald sky, snow-capped mountain mist, tiered pines, glass bus shelter with amber timetable, streetlamp halation, wet asphalt reflections |

## Codified Color Tokens

### 1. Cozy Lofi Night (`twilight-lantern`)
- **Backgrounds & Surfaces**: `#0d1512` (deep pond shadow), `#15221d` (forest slate), `#1c2b25` (elevated moss) — never `#000000` or `#ffffff`.
- **Primary Accents & Glows**: `#f4b860` (lantern amber), `#ffd180` (golden window light).
- **Secondary Highlights**: `#f2b5c4` (sakura blossom pink), `#daf582` (firefly yellow-green).
- **Typography**: `#eaece8` (warm off-white primary), `#95a59e` (muted sage secondary).

### 2. Rainy Teal-Dusk (`rainy-teal-dusk`)
- **Sky & Atmosphere**: `#163036` (zenith teal), `#29555b` (mid-sky mist), `#5b8e90` (horizon overcast), `#0e171b` (wet asphalt shadow).
- **Rain & Specular Highlights**: `#bddad7` (rain streaks, puddle rings, wet curb specular), `#c9382b` (postbox crimson accent), `#f4b860` / `#ffd180` (shelter timetable & streetlamp warm pool).

### 3. Seasonal Particle Palettes
- **Autumn Leaves**: `#d96b27`, `#b83b2a`, `#e6a938`, `#c85224`.
- **Snow & Pollen**: `#ebf5fa` (snowflakes), `rgba(255, 250, 232, ...)` (dandelion/pollen).

## Glassmorphic Storefront UI Pattern (`src/styles.css`)
Style panels, cards, and modals like cozy illuminated wooden storefronts at night:
```css
.storefront-panel,
.storefront-card {
  background: rgba(21, 34, 29, 0.76);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border: 1px solid rgba(244, 184, 96, 0.22);
  border-radius: 16px; /* 12px for inner controls */
  box-shadow:
    0 14px 38px rgba(6, 12, 10, 0.52),
    0 0 28px rgba(244, 184, 96, 0.07),
    inset 0 1px 0 rgba(255, 209, 128, 0.14);
  transition: border-color 300ms ease, box-shadow 300ms ease, transform 300ms ease;
}
/* Modals use solid #15221d over rgba(9, 15, 13, 0.88) + blur(14px) to prevent bleed-through. */
```

## 3-Depth-Layer Particle Architecture (Makoto Shinkai Parallax)

Split emitters across 3 depth planes (`plane 0`, `plane 1`, `plane 2`) using pre-baked radial-gradient bokeh sprites for `plane 2` (never per-frame `ctx.filter` inside the animation loop):

| Plane | Role | Size Scale | Speed Scale | Alpha | Physics & Interaction |
|---|---|---|---|---|---|
| `0` | **Background** | `0.52×` | `0.55×` | `0.34–0.42` | Slow distant drift; no ripples |
| `1` | **Midground** | `1.00×` | `1.00×` | `0.78–0.85` | Causal spawn (`sakuraZones` / `leafZones`), collides with `roofColliders`, spawns pond/puddle ripples or slides on water/ground |
| `2` | **Foreground Bokeh** | `1.85–2.30×` | `1.65×` | `0.42–0.58` | Pre-baked soft radial bokeh passing quickly near camera lens; no ripples |

### Four Environmental Categories Implemented in `animecore.js`
1. **Falling & Drifting Particles**:
   - **Sakura (`weather: 'sakura'`)**: 48 petals across 3 planes; sine sway + 3D tumble flip (`cos(tumble)`); midground spawns in `sakuraZones` and floats on `waterlineY`.
   - **Autumn Leaves (`weather: 'autumn'`)**: 44 tumbling warm leaves across 3 planes; midground slides downwind on `waterlineY`/ground before fading.
   - **Rain & Splashes (`weather: 'rain'`)**: 320 3-plane angled streaks + `roofColliders` bounce splashes + dry shelter interiors + `eaves` drips + water rings.
   - **Snow (`weather: 'snow'`)**: 110 flakes (crisp slow bg/mid + fast soft bokeh fg), blocked by covered roofs.
   - **Dandelion / Pollen (`pollen: true`)**: 32 warm-afternoon specs (`timeOfDay < 0.58`) drifting lazily upward and sideways.
2. **Lighting & Atmospheric Glows**:
   - **Fireflies (`fireflies: true`)**: 22 yellow-green (`#daf582`) orbs pulsing near reeds/water at night (`nightK > 0.45`, off in rain/snow).
   - **God Rays (`godRays`)**: Diagonal `screen`-blended volumetric shafts (`rgba(255,224,152)` by day, `rgba(168,214,222)` by night).
   - **Lantern & Window Bloom (`glows`)**: Radial halation scaled by `(bloom / 1.45) * nightLightFactor(tod)`.
   - **Ground Mist (`groundMist: true`)**: 6 slow-moving low-fog ribbons gliding just above `waterlineY`.
3. **Water & Surface Reactions**:
   - **Concentric Ripples (`pondActivity`, rain, petals)**: Expanding `0.28`-aspect ellipses with secondary inner rings (`rx * 0.72`).
   - **Reflections & Shimmer**: `paintReflectionBand` + animated horizontal wave & warm-light shimmer bars.
   - **Wet Surface Specularity (`wetSurface`)**: Horizontal glossy sheen highlights along wet asphalt/curbs/decks.
4. **Background & Ambient Motion**:
   - **Drifting Clouds (`clouds: true`)**: Multi-layer cumulus puffs in daylight, thin wisps at twilight/night (`depth >= 0.86`).
   - **Swaying Foliage (`swayElements`)**: Anchored `noren`, `lantern`, `reed`, `vine`, and `foliage` tufts flexing with `createWindField()`.
   - **Steam & Smoke (`steamSources`)**: Rising, curling translucent puffs leaning downwind (`CS-24`).
   - **Distant Background Life**: `distantTrain` (lit carriages gliding across valley gap), `skyscraperBeacons` (blinking `#f24a4a` tower lights), `birds` (daylight gliding flock), `stars` (twinkling stars masked to `depth >= 0.92` + occasional shooting star).

## Depth-Map Day/Night Lighting Settings
- **Keyframes**: `0.00` Day (`#87bad7` aerial scatter), `0.42` Golden Hour (`#e69c6e`), `0.78` Twilight (native base), `1.00` Deep Night (`#0a1216`).
- **Aerial Scatter**: `aer = Math.pow(z, 1.35) * fogStr` computed on a quarter-res (`640×360`) buffer only when `timeOfDay` or `mist` changes.
- **Emissive Auto-Kindle**: `nightLightFactor(tod)` smoothly ramps from `0.08` (daylight) to `1.0` (dusk/night >= `0.65`).
- **Default Studio Values**: `bloom: 1.45`, `exposure: 1.0`, `mist: 0.83`.

## 2D GPU Mesh Wind Deformation Shader (4-Octave fBm + 4-Layer Foliage)
Both `animecore` (`animecore.js`) and `pixelcore` (`gfx/shaders/gbuffer.glsl.js` + `gfx/passes/gbuffer.js`) implement a subdivided **`32×24` 2D grid mesh** WebGL2 vertex shader for organic foliage motion without 3D models:
1. **4-Octave Scrolling fBm Wind Field**: `fbm4(px * freq - windDir * time * 0.55)` drives continuous gusts across the scene, controlled by `windStrength` (`0.0–1.0`).
2. **4-Layer Hierarchical Foliage Motion**:
   - **Trunk / Macro Sway**: slow, large-wavelength spring bend (`sin(t * 1.15 + ...)`) anchored at the root/base.
   - **Branch Oscillation**: medium-frequency push-and-rebound (`sin(t * 2.75 + ...)`).
   - **Leaf Cluster Wobble**: localized phase-offset circular motion (`cos/sin(t * 3.8..4.6 + hash(cell))`).
   - **High-Frequency Leaf Flutter**: rapid micro-vibration (`sin(t * 11.8..)`) scaled by local gust intensity (`gust * gust`).
3. **Segmentation Masking & Texture Preservation**: `paintWindMask` / `layer.windMask` (`R8`/`RGBA` mask, `0` = rigid teahouse/trunks/poles/water, `1` = supple canopies/reeds) and `clamp(disp, -u_maxDisp, u_maxDisp)` keep painted & pixel textures crisp with zero smearing.

```glsl
float gust = fbm4(px * 0.008 - dir * (t * 0.52));
float macroSway = sin(t * 1.15 + px.x * 0.007 + gust * 1.8) * 3.4;
float branchOsc = sin(t * 2.75 + px.x * 0.025 - px.y * 0.018 + gust * 3.0) * 1.8;
float ph = h2(floor(px * 0.04)) * 6.2831853;
vec2 clusterWobble = vec2(cos(t * 3.8 + ph), sin(t * 4.6 + ph)) * 1.1;
vec2 leafFlutter = vec2(sin(t * 11.8 + px.x * 0.14), cos(t * 13.2 + px.y * 0.12)) * (0.35 + gust * gust * 1.2) * 0.85;
vec2 disp = clamp((dir * (macroSway + branchOsc) + clusterWobble + leafFlutter) * (mask * strength), -u_maxDisp, u_maxDisp);
```

## Painterly Craft, Depth Fog, Foreground Bokeh & Post-Processing Pass
1. **Irregular Organic Foliage (`paintGouacheFoliage`)**: Uses 6-lobe irregular `paintOrganicBrush` contours (never uniform circles) with `#0b140e` dark-olive core shadows and `#7d9654` warm golden-green rim highlights strictly on the upper-left light-facing arc.
2. **Multi-Plane Atmospheric Depth Fog**: Insert twilight mist bands (`rgba(16, 26, 22, 0.45)`) between distant skyscrapers -> forest hillside -> hero teahouse so background planes recede naturally.
3. **Bottom-15% Foreground Bokeh Framing (`paintForegroundFrame`)**: Dark pond reeds, grass blades, and lotus blossoms spanning the bottom 15% of the frame, baked through `ctx.filter = 'blur(3px)'`.
4. **Fine Architectural & Water Details**: Curved *kawara* tile barrel ridges + *nokigawara* eave scallops (`paintTeahouse`), insulator pins + sagging catenary power lines (`paintUtilityPoles`), and crisp `sliceH: 1.5` horizontal wave distortion lines (`paintReflectionBand`, `blur: 0`).
5. **WebGL2 Post-Processing Color Grading, Bloom & Film Grain**: Pushes shadows toward deep teal/slate, highlights toward warm amber, adds 9-tap soft radial window/lantern bloom, and overlays 2.5% animated film grain.

## Canonical Reference Files & Reusable Template

| File | Purpose |
|---|---|
| `skills/animecore/assets/engine/animecore.js` | Zero-dependency HD painterly engine, `createAnimeScene`, `createPerspective`, `createWindField` |
| `skills/animecore/assets/starter/lakeside-teahouse.js` | Twilight teahouse reference implementation (sakura, train, beacons, steam, fireflies, pond) |
| `skills/animecore/assets/starter/rainy-bus-stop.js` | Rainy teal-dusk reference implementation (3-plane rain, roof colliders, eave drips, wet asphalt) |
| `skills/animecore/references/common-sense.md` | Compact 60-line physics & perspective rule book (`CS-01`–`CS-24`) |
| `skills/animecore/references/motion-and-weather.md` | Detailed weather, 3-layer emitter, and surface reaction guide |
| `src/styles.css` | Cozy Lofi Night glassmorphic storefront CSS tokens & modal layering |

```js
import { createAnimeScene } from './engine/animecore.js';

createAnimeScene({
  canvas: document.getElementById('view'),
  width: 1280, height: 720,
  title: 'ANIMECORE · SCENE',
  waterlineY: 518,
  weather: 'sakura', // 'sakura' | 'autumn' | 'rain' | 'snow' | 'clear'
  fireflies: true, pondActivity: true, clouds: true, stars: true, birds: true, pollen: true, groundMist: true,
  defaultTimeOfDay: 0.78, defaultWind: 0.9,
  sakuraZones: [{ x: 204, y: 380, rx: 98, ry: 62 }],
  leafZones: [{ x: 365, y: 175, rx: 140, ry: 95 }],
  roofColliders: [{ x: 266, y: 296, w: 332, h: 48, dryBottom: 506, eaves: [[274, 346], [588, 346]] }],
  godRays: [{ x: 690, y: 0, width: 130, angle: 0.32, alpha: 0.11 }],
  steamSources: [{ x: 492, y: 282, width: 12 }],
  distantTrain: { y: 444, x0: 684, x1: 998, speed: 26, cars: 5 },
  skyscraperBeacons: [{ x: 848, y: 54, phase: 1.8 }],
  swayElements: [{ kind: 'vine', x: 520, y: 388, len: 26 }, { kind: 'foliage', x: 132, y: 488 }],
  glows: [{ x: 438, y: 466, radius: 205, color: 'rgba(244, 184, 96, 1)', alpha: 0.36 }],
  paintBase, paintEmissive, paintDepth, paintAtmosphere,
});
```

## Quickstart
```sh
node skills/animecore/scripts/new-scene.mjs my-lakeside --preset lakeside
node skills/animecore/scripts/new-scene.mjs my-rainy-stop --preset rainy-bus-stop
```
Each generated project exposes `window.__ac` and `window.__px` (`ready`, `stats()`, `pause()`, `set({ env, hud, view })`, `capture(view, scale)`).

## Visual QA Verification Checklist
Run before marking any `animecore` task complete:
- [ ] **Real Artwork Base**: The scene renders a painted/generated artwork texture via `createArtworkScene` — no full scene drawn from primitive shapes.
- [ ] **Mask Accuracy (`light` view)**: Only leaves/blossoms are green; buildings, signboards, poles, bridges and trunks are unmasked; the water mask stops at `waterlineY`.
- [ ] **Emissive Accuracy (`emissive` view)**: Only warm windows, lanterns and lamps glow; snow, sky and clouds do not bloom.
- [ ] **Warm-vs-Cool Chiaroscuro**: Shadows stay in `#0d1512`/`#0e171b` (no `#000000`/`#ffffff`), focal lights glow `#f4b860`/`#ffd180` with soft radial halation.
- [ ] **3-Layer Depth Parallax**: Foreground bokeh particles move fast and soft; midground particles interact with roofs/water; background particles drift slow and faint.
- [ ] **Common Sense Physics (`CS-01`–`CS-24`)**: Petals/leaves spawn from real tree crowns; trunks/walls remain rigid; covered shelter interiors stay dry; rain, sway, and steam share one wind vector.
- [ ] **Surface & Water Life**: Concentric pond/puddle ripples, vertical light reflection streaks, wet specularity during rain, and gentle horizontal shimmer.
- [ ] **Day/Night Depth Transitions**: Scrubbing `timeOfDay` smoothly shifts aerial scatter (`z^1.35`), dims lamps/stars/beacons/fireflies in daylight, and activates pollen/birds/cumulus clouds.
- [ ] **Performance & Stability**: Locked **55–60 fps** at `1280×720`, **0 console/page errors**, `dt` clamped (`<= 0.05s`), and all ellipse/arc radii guarded (`>= 0.2`).
- [ ] **GPU Wind Mesh & Masking**: Foliage canopies & reed tips sway smoothly via 4-octave fBm + 4-layer motion while static teahouse, poles, trunks, and bridges stay locked (`windMask = 0`) without texture smearing.
- [ ] **Painterly Silhouettes, Depth Fog & Post-Grading**: Organic non-circular brush foliage (`#0b140e` cores + upper-left `#7d9654` rims), `rgba(16, 26, 22, 0.45)` inter-plane mist, `blur(3px)` bottom-15% foreground bokeh, crisp horizontal water waves, and warm-vs-cool split-tone + 2.5% grain.
