# Playground

An optional page for tuning a look by hand: pick a shape, signs (Random with
locks, or a preset, or your own letters), a grid, colours and the
background, then **Copy** a ready `mount(...)` call to paste into a project.

```bash
python3 playground/serve.py 5177
```

Open `http://127.0.0.1:5177/playground/`. The server turns caching off, and
open tabs reload themselves when an engine or playground file changes. The
look lives in the URL hash, so a link brings it back.

## QA (after any change to `index.html`)

Reload, then run in the browser at 1440 wide and at 390 wide:

```
eval(await (await fetch('/playground/checks/playground-checks.js')).text()); await playgroundChecks()
```

It clicks every control and measures: nothing may move, opposite insets
match, icons sit centred, no corner over 25% of its side, text fits its
control, nothing overflows, the desktop panel fits without scrolling, each
sign card matches the figure, a locked sign survives regenerating. Every
line must say `ok` at both widths, then look at both.

Layout contract, so the suite keeps passing:

- Spacing 4 8 12 16 20 24 (`--s1` to `--s6`), controls 36 tall, corners 8
  (6 on small tiles, 4 inside a padded track, 24 on the panel), type 11, 13
  and 16. In-between values are `calc()` of tokens.
- Every row always exists at a fixed height; states change colour,
  background, shadow, opacity or transform only. Changing text sits in a
  fixed-size box.
- No code on screen. Anything editable looks editable. Presets and dice
  never change the background.
