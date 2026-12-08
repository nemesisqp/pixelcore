# Motion, Weather & Living Reflections

**Read this when:** animating weather, 3-depth-layer particles, water shimmer, or ambient life in `createAnimeScene`. Follows `references/common-sense.md` (`CS-05`–`CS-24`).

## 1. Static Cache + Dynamic Overlay Architecture
Painterly Canvas2D scenes contain thousands of gouache leaf dabs and architectural details. To guarantee a locked 60 fps:
1. Paint all static layers (`sky`, `mountain`/`skyline`, `midground`, `architecture`, `foliage`, `baseReflection`, `foregroundFrame`) **once** into `baseCanvas`, plus `emissiveCanvas` (lights that kindle at dusk/night) and `depthCanvas` (`z ∈ [0..1]` grayscale).
2. Recompute the depth-graded `gradedCanvas` only when `timeOfDay` or `mist` changes.
3. Pre-bake foreground bokeh sprites (`sakuraBokeh`, `snowBokeh`, `autumnBokehs`) once on initialization so foreground depth particles render via fast `drawImage` instead of per-frame `ctx.filter`.
4. Each frame, composite `gradedCanvas` + `emissiveCanvas * nightLightFactor`, then run:
   - **Shared Wind (`createWindField`)**: Drives anchored `swayElements` (`noren`, `lantern`, `reed`, `vine`, `foliage`), airborne particles, steam drift, and rain slant.
   - **Causal Emitters**: `sakuraZones` spawn midground petals only from flowering crowns; `leafZones` spawn midground leaves only from deciduous crowns; both float/slide on water upon landing.
   - **Roof Colliders (`roofColliders`)**: Rain/snow stops on roofs, rain spawns bounce splashes, covered zones stay dry, and `eaves` drip onto water/ground.
   - **Active Water & Specularity**: Breeze shimmer, warm light shimmer, concentric ripples, and wet-surface specularity (`wetSurface`).

## 2. 3-Depth-Layer Particle Architecture
- **Plane 0 (Background)**: `0.52×` size, `0.55×` speed, faint `0.34–0.42` alpha, no surface collisions.
- **Plane 1 (Midground)**: `1.0×` size, `1.0×` speed, crisp `0.78–0.85` alpha, causal spawn + roof/water interaction.
- **Plane 2 (Foreground Bokeh)**: `1.85–2.3×` size, `1.65×` speed, soft pre-baked radial-gradient bokeh passing quickly across the camera.

## 3. Environmental Elements Supported in `createAnimeScene`
- **Weather & Flora**: `'sakura'` (sine-sway + tumble flip), `'autumn'` (warm swirl + ground/water slide), `'rain'` (3-plane streaks + roof splashes + eave drips), `'snow'` (blurred fg bokeh + crisp bg/mid flakes), plus `'pollen'` (warm-daylight upward dandelion specks).
- **Lighting & Glows**: Yellow-green `fireflies`, volumetric diagonal `godRays`, radial `glows`, and drifting `groundMist`.
- **Water & Surface Reactions**: Concentric `activeRipples`, `pondActivity` koi rings, horizontal reflection shimmer, and `wetSurface` specular highlights.
- **Background & Ambient Motion**: Multi-layer `clouds`, anchored `vine`/`foliage`/`reed`/`noren`/`lantern` sway, downwind `steamSources`, `distantTrain`, `skyscraperBeacons`, daylight `birds`, and depth-masked `stars` (`z >= 0.92`) with occasional shooting stars.
