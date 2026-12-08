# Common Sense Logic Rule Book (`animecore`)
*Ultra-compact physical-reality & perspective rules. Load this first to keep scenes believable and token-efficient.*

## 1. Perspective & Scale (`1H` = Human Height ≈ 1.7m)
- **CS-01**: Anchor every plane to `1H` scaled by depth `scale(z) = max(0.18, 1.35 - z * 1.15)`. Never mix arbitrary scales on the same plane.
- **CS-02**: Real-world height ratios (`× 1H`):
  - Bench seat `0.28` · Bridge rail `0.62` · Doorway `1.25` · 1-story floor `1.75` · Bus shelter `2.05` · Streetlamp `2.85` · 2-story teahouse `3.65` · Utility pole `4.8` · Mature tree `3.8–6.0`
- **CS-03**: Ground-plane bases align to the horizon line; far planes (`z > 0.7`) shrink monotonically and compress value contrast.
- **CS-04**: Foreground bokeh (`z < 0.15`) scales `1.3–1.8×` with optical blur.

## 2. Causal Particle Emitters (Zero Screen-Wide Magic)
- **CS-05**: **Petals spawn ONLY from flowering trees** (`sakuraZones`). Never spawn petals in open sky or above pines/roofs.
- **CS-06**: **Leaves spawn ONLY from deciduous canopies** (`leafZones`), matching that canopy's hue.
- **CS-07**: **Fireflies spawn ONLY near damp pond banks/reeds** at twilight/night (`timeOfDay > 0.55`), never in heavy rain or daylight.
- **CS-08**: **Rain originates from the cloud ceiling**, never spawns inside covered shelters or below roofs.

## 3. Shared Wind & Anchored Physics
- **CS-09**: **One shared wind field** `wind(x, y, t, strength)` drives all flexible elements and airborne particles in sync.
- **CS-10**: **Rigid vs. Supple**: Trunks, walls, roofs, stone lanterns, bridges, and poles have `0` sway. **Never wobble whole trees.**
- **CS-11**: **Anchored flex**: Noren curtains, hanging lanterns, wires, reeds, and outer twigs pivot from their attachment point with gust-proportional angle.
- **CS-12**: **Airborne particles obey wind**: Fallen petals/leaves inherit `wind.vx` + aerodynamic flutter/drag; gusts accelerate all airborne particles together.

## 4. Depth Map & Day/Night Lighting (`timeOfDay ∈ [0..1]`)
- **CS-13**: Paint a per-scene **Depth Map** (`z ∈ [0..1]`: foreground `0.08`, hero `0.36`, mid `0.62`, far `0.84`, sky `1.0`).
- **CS-14**: **Aerial perspective scales with `z`** (`z^1.4`): day scatters bright azure haze; golden hour scatters warm peach; twilight/night scatters deep forest/teal mist.
- **CS-15**: **Artificial light realism**: Windows, lanterns, streetlamps, city lights, and fireflies auto-dim to `~8%` in daylight (`timeOfDay < 0.35`) and kindle smoothly to `100%` at dusk/night (`timeOfDay > 0.65`).
- **CS-16**: Water/asphalt reflections inherit the live sky tint and artificial-light state.

## 5. Active Water & Surface Reactions
- **CS-17**: Pond water is alive: traveling breeze shimmer, landing-petal ripple rings, and occasional gentle fish/koi surface rings.
- **CS-18**: Petals/leaves landing on water **float and drift** slowly along surface current instead of vanishing instantly.
- **CS-19**: Wet asphalt mirrors sky + active lights with micro-roughness blur and vertical light smears.
- **CS-20**: Raindrops hitting water/puddles spawn expanding elliptical splash rings.
- **CS-21**: **Roof colliders**: Rain terminates on `roofColliders` and spawns micro-splash bounce droplets + fine roof mist.
- **CS-22**: **Dry shelter zones**: Zero rain passes beneath a roof collider's covered zone (`dryBottom`).
- **CS-23**: **Roof eave drips**: Water runs off roof edges (`eaves`) as rhythmic vertical drops deflected slightly by wind, splashing into puddles/pond below.
- **CS-24**: **Smoke/steam/mist** drifts strictly downwind following the shared wind field.
