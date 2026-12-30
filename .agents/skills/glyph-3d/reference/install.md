# Install

Copy the whole `engine/` folder into the project (for example
`lib/glyph3d/` or `public/glyph3d/`). The five files import each other; keep
them together. No packages to install.

## Plain HTML

```html
<div style="position: relative; height: 560px">
  <canvas id="figure" style="position: absolute; inset: 0; width: 100%; height: 100%" aria-hidden="true"></canvas>
</div>
<script type="module">
  import { mount } from './glyph3d/glyph3d.js';
  mount(document.getElementById('figure'), {
    shape: 'Golden Gate',
    ground: '#0c0b0a',
    palette: 'riso',
  });
</script>
```

## React and Next.js

Copy `reference/GlyphFigure.tsx` next to the engine and fix its import
path. It is a client component: it mounts once, sends prop changes through
`set`, destroys the figure on unmount, and leaves an empty canvas if WebGL2
is missing.

```tsx
<div style={{ height: 560 }}>
  <GlyphFigure shape="Mount Fuji" ground="#f4f1ea" palette="paper" label="Mount Fuji drawn in dots" />
</div>
```

In the Next.js App Router the component needs `'use client'` (it has it) and
must not render on the server; import it with `dynamic(..., { ssr: false })`
if the page is a server component that would otherwise import it directly.

## Sizing

The canvas fills its parent, so the parent sets the size. For a hero beside
copy, about 560 tall at desktop and 360 to 420 on phones. The figure fits
itself inside with some air; `zoom` changes that.

## What the engine already does

Device pixel ratio up to 2, resizing with its box, pausing when off screen or
in a hidden tab, `prefers-reduced-motion` (no spin, no pop-in, a still
frame), pointer tilt with a spring, no tilt on touch, morphing between shapes
when `shape` changes. Call `destroy()` when the canvas leaves the page.

## Accessibility

Decorative figures get `aria-hidden="true"`. If the figure carries meaning
(the product is the globe), give the canvas `role="img"` and an
`aria-label` that says what it shows.
