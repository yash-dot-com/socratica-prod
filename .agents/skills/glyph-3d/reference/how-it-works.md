# How the effect is built (reverse engineered)

Read from modal.com's production bundle on 2 Dec 2026
(`/_app/immutable/chunks/B-5PVhO4.js`, entry `mountMarketingWebGL`, three.js r180)
and context.dev's landing page. Our engine is a from-scratch rebuild of the
same pipeline with no dependencies. Nothing below is copied code; it is what
the code does, with the numbers that make it look right.

## Modal: "Hero raymarch" with a "pattern" layer

The four hero figures (wire cube, stacked slabs, corner cubes, staircase) are
one fullscreen shader each, not meshes and not particles.

### 1. Shape pass (low resolution)

- Signed distance functions: `sdRoundBox`, `sdBoxFrame`, a slab stack, eight
  corner cubes, a four-step staircase, and their logo as two round boxes in an
  isometric basis. Every shape fills the unit cube; bevel 0.08 is subtracted
  from the core so rounding never changes the size.
- Shapes morph by `mix(sdA, sdB, blend)` over 0.9 s, ease `(0.64, 0, 0.03, 1)`,
  cycling every 5 s.
- Orthographic camera: azimuth 45, elevation 35.33 (true isometric), ortho
  scale 3.7, distance 6. Pointer x rotates the camera up to 0.3 rad with a
  damped spring (damping 4.5).
- Raymarch: 72 steps, surface 0.0015, bounding sphere 1.9 for early out.
- Lighting, in this order: ambient 0.33, key light (az 73, el -1, 1.11), fill
  (az 180, el -32, 0.79), 4-tap ambient occlusion (strength 2.55), Blinn
  specular (0.95, sharpness 20), rim `pow(1 - n.v, 2.5)` (0.83), base colour
  `(0, 0.9, 0.46)`, then Reinhard `c / (c + 1)`.
- Rendered at low resolution: only one value per cell is ever read.

### 2. Pattern pass (the look)

- Hex lattice, spacing `(1, sqrt 3)` with a half-offset second grid, nearest
  centre wins. Cell size 7 CSS px.
- Each cell samples the shape at its centre. Luminance times brightness (1.6
  to 1.8) is snapped to one of 16 tiers. A per-cell random offset of half a
  tier ("tier dither 0.5") stops whole faces flipping tier in one frame.
- A 16-entry table maps tier to colour AND glyph. Colours run from `#131614`
  to `#d0df67`. The glyph does not grow with brightness: it cycles
  `junction, asterisk, corners, junction, asterisk, split hex, solid hex, ...`
  so every face carries a mix and colour carries the light.
- 34 to 55 percent of cells swap to a random glyph ("glyph variation").
- The tier colour is multiplied by brightness again and renormalised by its
  max channel, so bright tiers stay saturated.
- Glyphs: 9 SVG paths baked into a 128 px per slot atlas, converted to a
  signed distance field so strokes stay crisp at any size (stroke weight 1.15
  at 1x, 2 at 2x). Glyph box is 0.92 of the cell.
- A "spectrum" mode recolours by glyph type: purple junction, orange asterisk,
  cyan corners, pink split hex, yellow solid hex.

### 3. Intro

Cells reveal in order of distance from the centre (radius 0.43 of the short
side), with 0.55 jitter, spread over the first 75 percent of a 1.6 s ease
`(0.22, 1, 0.36, 1)`. Each cell fades over 0.35, scales from 0.1 and flashes
2.2x brighter mid-reveal (`flash = 1 + 2.2 * r * (1 - r) * 4`).

### 4. Post

Dual-kawase bloom: threshold 0.76 with knee 0.37, 6 levels, radius 1.65,
intensity 0.5 to 0.6, then a soft rolloff above 0.22 so highlights never clip.
Optional "ghosts" (faded copies of the figure around it) and particle layers
("energy", "burst", "glitter"), all off in the shipped hero.

## context.dev

A different, simpler technique: 2D canvas, square grid, one dot per cell,
drawn as small circles, rings and squares in one blue (`#4555e4` family) on a
paper ground. The illustrations (a brain, a browser, documents, a funnel) are
flat drawings sampled onto the grid, not 3D. Our `context` palette plus the
`rings` signs and the `square` grid reproduces that look on a real 3D shape.

## What our engine changes

- No three.js. WebGL2, four programs, one file.
- Our own signs (`orbit`: arcs, Truchet tiles, rings, discs with a random
  quarter turn per cell) and colours (`bone` default). Modal's hexagon,
  junction and asterisk signs and its green are deliberately not used.
- Glyph atlas is drawn with canvas 2D (mipmapped bitmap, sampled with
  `textureGrad`) instead of an SDF atlas. Simpler, crisp enough at 6 to 24 px.
- Any word works: known words map to a shape library, anything else becomes
  the word itself, extruded from a text SDF built with a Felzenszwalb
  distance transform.
- Earth uses a 256 x 128 land mask (from the three.js earth specular map, MIT)
  as albedo, so continents are bright and oceans dim.
- "Ink" palettes (paper grounds) invert the brightness so shadows are dense
  and dark, like an engraving. Bloom is skipped on paper.
