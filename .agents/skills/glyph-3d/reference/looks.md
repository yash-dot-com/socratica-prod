# Looks

Everything is an option on `mount(canvas, options)` or `fig.set(options)`.

## Options

| Option | Values | Notes |
|---|---|---|
| `shape` | any word | A library shape, or the word in 3D letters. |
| `ground` | hex | The page background. Always set it. Palettes then recolour only the figure, and a light ground switches to ink mode (dense, dark shadows, no glow) by itself. |
| `palette` | `bone` (default), `ember`, `chroma`, `riso`, `nature`, `violet`, `context`, `paper`, `custom` | `chroma`, `riso`, `nature` and `violet` give each sign its own hue, which makes the figure shimmer. `context` and `paper` are made for light pages. |
| `colors` | `'shadow,light'` or five hex | With `palette: 'custom'`. Two colours shade one hue. Five (body, body, vivid, highlight, brightest) colour each sign its own hue. |
| `signs` | `orbit` (default), `dots`, `rings`, `squares`, `binary`, `letters`, `shuffle` | `orbit`: arcs, rings and discs that turn per cell and link into paths. `dots`, `rings`, `squares`: halftone. `letters` uses `letters`. `shuffle` uses `recipe`. |
| `letters` | string | Up to 12 characters, faint to dense: `.:-+*=#%@` for ASCII, or a name. |
| `recipe` | string | A random sign set from `shuffleRecipe()`. Keep the ones you like with `shuffleRecipe(recipe, kept)`. |
| `grid` | `hex` (default), `square`, `brick`, `diamond`, `triangle`, `radial`, `scatter` | `radial` wraps cells in rings around the centre; `scatter` is organic. |
| `cell` | 5 to 24 (CSS px) | Sign size. 7 to 10 for a hero, 12 to 16 for a small card. |
| `zoom` | 0.4 to 1.6 | Figure size inside its box. |
| `spin` | 0 to 2 | 0 stops it. 0.35 is calm. |
| `glow` | 0 to 2 | Bloom, dark grounds only. |
| `bright` | 0.4 to 3 | Light before the signs are chosen. |
| `variation` | 0 to 1 | Share of cells that take a random sign. |
| `levels` | 2 to 16 | Brightness steps. 2 to 4 reads flat and graphic. |
| `hover`, `intro`, `seed` | | Pointer tilt, the centre-out pop-in, the random pattern. |

## Matching a page

- **Dark page.** `ground` = its background. `bone` for quiet, `riso` or
  `chroma` for energy, `ember` for warm, `nature` or `violet` for a theme.
- **Light page.** `ground` = its background, `paper` or `context`, or a
  custom five-colour set; glow is off by itself.
- **A brand.** `palette: 'custom'` with five colours taken from its tokens,
  darkest body first, brightest last. `randomColors(ground)` returns a set
  with contrast to start from.
- **A name or wordmark.** `signs: 'letters'` with the brand name, or a
  `shape` that is the name itself.

## Steering words

| They say | Change |
|---|---|
| denser, more detail | lower `cell` |
| bolder, more graphic | raise `cell`, lower `levels` |
| calmer | lower `spin` and `variation` |
| glowier | raise `glow` |
| like a terminal, ASCII | `signs: 'letters'`, `letters: '.:-+*=#%@'`, `palette: 'mono'`-like custom greys |
| like context.dev | `signs: 'rings'`, `grid: 'square'`, `palette: 'context'` on white |
| more alive | `grid: 'radial'` or `'scatter'`, `palette: 'riso'` |
| bigger | raise `zoom` |
