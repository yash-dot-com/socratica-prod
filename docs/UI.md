# Stock UI foundation

The app shell uses stock shadcn/ui New York components with Radix primitives and neutral colours. The tldraw canvas and agent pipeline retain their native behavior.

- `client/components/ui/`: official component source downloaded through the shadcn CLI.
- `client/shadcn.css`: semantic theme tokens, Tailwind utilities, and a reset scoped to `.app-ui` (including portalled menus).
- `client/index.css`: canvas layout, Markdown typography, and original tldraw diff-preview styles.
- `components.json`: shadcn registry and path configuration.

Reuse the existing components before adding custom controls. Add new stock components with `npx shadcn@latest add <component>`. Wrap portalled app content with the `app-ui` class; avoid applying a global reset to the canvas.

Checks: `npm run build` and `npx tsc --noEmit --incremental false --composite false`.
