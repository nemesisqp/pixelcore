# Lighting & Mood Recipes

**Read this when:** configuring `paintSkyGradient`, `paintGlowHalo`, `paintReflectionBand`, or adding custom moods to `animecore`.

## 1. Flagship Mood: `twilight-lantern`
*Reference: `assets/references/lakeside-teahouse-twilight.jpg`*
- **Sky Gradient**: `#0b1411` (zenith) → `#162620` (mid) → `#24392f` (horizon mist).
- **Foliage Ambient**: Deep pine shadow `#0f1a15`, mid leaf `#2d4732`, warm-moonlit crown tips `#6e8c4c`.
- **Focal Warm Lights**:
  - Shoji windows & doorway: `#f4b860` / `#ffd180` / `#fff3d4` with 2-stage radial `screen` halation (`radius: 140–220px`, `alpha: 0.24`).
  - Stone *tōrō* lantern: `#ffd180` core + `70px` warm spill.
  - Distant city towers: `#f4b860` window grids at `0.55–0.85` opacity behind `35%` mist veil.

## 2. Flagship Mood: `rainy-teal-dusk`
*Reference: `assets/references/rainy-mountain-bus-stop.jpg`*
- **Sky Gradient**: `#1b383f` (storm cloud top) → `#38696e` (mid rain haze) → `#6aa09f` (mountain mist glow).
- **Mountain & Pines**: Snow peak `#d4ece9` / `#77a6a5` shaded facets; pines `#102024` → `#1b3438`.
- **Focal Warm Lights**:
  - Bus shelter timetable box: `#f4b860` → `#fff1cc` with `160px` radial amber wash onto wet pavement.
  - Lone streetlamp: `#fff3d4` bulb + `180px` misty rain halation halo.
  - Wet asphalt reflections: Vertical golden streak smears (`alpha: 0.35–0.55`) broken by horizontal puddle ripples.

## 3. Optical Halation & Exposure Controls
`createAnimeScene` binds live studio sliders (`bloom`, `exposure`, `mist`) to:
- `bloom`: scales additive radial halation opacity (`0.0` to `2.6`, default `1.0`–`1.45`).
- `exposure`: applies a smooth brightness/contrast multiplier on the final composite (`0.55` to `1.5`, default `1.0`).
- `mist`: adjusts atmospheric fog veil and mist-band opacity (`0.0` to `1.4`, default `0.83`).
