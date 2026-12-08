# Style Guide — Painterly Anime & Cozy Lofi Visual Grammar

**Read this when:** designing a new `animecore` scene, calibrating color contrast, or matching the two saved reference anchors (`lakeside-teahouse-twilight.jpg` and `rainy-mountain-bus-stop.jpg`).

## 1. Core Value Hierarchy

1. **Sky & Far Mist (Mid-Dark to Mid-Light)**: Never pitch black. Twilight night skies sit around `#0d1512`–`#1a2b25`; overcast rainy skies sit around `#214147`–`#5b8e90` with misty mountain highlights up to `#bddad7`.
2. **Midground Canopy & Architecture**: Rich desaturated forest greens (`#1c2b25` → `#456847` → `#6f8e56`) and dark weathered timber/slate (`#14100d` → `#263832`).
3. **Foreground Framing**: Darkest cool silhouettes (`#0a120f`–`#14211c`) anchoring the bottom corners so the eye is led straight into the illuminated center.
4. **Focal Warm Light**: High-luminance amber/gold (`#f4b860`, `#ffd180`, `#fff3d4`) strictly reserved for shoji windows, doorway curtains, streetlamps, timetable boxes, and their vertical reflections.

## 2. Brushwork & Edge Contrast

- **Soft vs. Crisp Pairing**: Foliage and clouds use overlapping organic ellipses and dabs with varied opacity; buildings, roof ridges, window mullions, bridge rails, and utility wires use crisp anti-aliased strokes.
- **Sakura & Floral Accents**: Keep blossoms (`#f2b5c4`, `#fce0e8`) grounded over dark shaded trunks and deep green undersides so the pink reads luminous without looking neon.
- **Selective Saturated Pops**: Small warm-red accents (e.g., a roadside Japanese postbox `#c9382b` in a cool teal rain scene) create instant narrative scale and visual balance.

## 3. Anti-Patterns to Avoid

- **Pixelation or `image-rendering: pixelated`**: Always render smoothly at native HD (`1280×720`+) with `image-rendering: auto`.
- **Flat Vector Fills or Geometric Shapes**: Never use solid triangles for snow gullies or large round circles for tree crowns. Use `fbm2D` ravine erosion for alpine peaks, 4-pass micro-leaf dabs (400–900 sprigs) for canopies, and cantilevered needle strokes for Japanese pines.
- **Unblurred Clipart Foregrounds**: Always apply `ctx.filter = 'blur(2.2px)'` to `paintForegroundFrame` so foreground reeds and lotus buds read as cinematic camera bokeh.
- **Pure `#000000` or `#ffffff`**: Tint darks toward deep forest green (`#0d1512`) or deep slate-teal (`#0e171b`), and tint highlights toward warm cream (`#eaece8`, `#fff3d4`) or misty mint (`#bddad7`).
