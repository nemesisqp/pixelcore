# Surfaces, Architecture & Foliage Painting

**Read this when:** composing scenes with `skills/animecore/assets/engine/animecore.js`.

## 1. Backdrops
- **`paintSkyGradient(ctx, w, h, stops, clouds?)`**: Smooth vertical gradient with multi-tone painted cloud wisps.
- **`paintSnowMountain(ctx, w, h, opts)`**: Half-res per-pixel `fbm2D` radial ravine snow erosion over a sweeping foothill silhouette, with misty cloud curtains at its base (zero geometric triangles).
- **`paintMistyCitySkyline(ctx, w, h, opts)`**: Two depth layers—distant hillsides with 220+ glowing bokeh city lights, plus layered skyscrapers with rooftop water tanks, spires, and irregular warm window grids.

## 2. Botanicals
- **`paintGouacheFoliage(ctx, opts)`**: 4-pass micro-leaf sprig canopy (`shadowColor` crevice AO -> dark shadow sprigs -> lush mid leaf sprigs -> directional `hiColor` / `rimColor` highlights, 400–950 dabs).
- **`paintPineTree(ctx, opts)`**: Gnarled trunk with horizontal cantilevered limbs and serrated pine-needle cluster pads.
- **`paintSakuraTree(ctx, opts)`**: Crooked dark trunk + fine twigs interleaved with 4-step pink blossom clouds and outer airy petal wisps.
- **`paintForegroundFrame(ctx, w, h, opts)`**: Optical DoF-blurred (`ctx.filter = 'blur(2.2px)'`) dark reeds and lotus buds framing the bottom corners.

## 3. Architecture & Props
- **`paintTeahouse(ctx, opts)`**: Two-story Japanese wooden storefront with tiled gabled roofs, glowing arched dormer, shoji lattice windows, cream noren curtains, green signboard, stone steps, and *tōrō* lantern.
- **`paintBusShelter(ctx, opts)`**: Weathered timber/steel roadside shelter with corrugated roof, translucent rain-streaked glass panels, bench, glowing amber timetable, and red postbox.
- **`paintFootbridge(ctx, opts)`**: Lakeside bridge with piers, railings, and solitary wanderer figure.
- **`paintUtilityPoles(ctx, poles, opts)`**: Wooden/concrete poles with crossarms, transformers, and sagging quadratic catenary wires.
- **`paintStreetLamp(ctx, x, y, h, opts)`**: Slender dark lamp post with glowing head and rain halation.
