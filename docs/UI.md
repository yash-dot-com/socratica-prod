# Stock UI foundation

The app shell uses stock shadcn/ui New York components with Radix primitives and neutral colours. The tldraw canvas and agent pipeline retain their native behavior.

- `client/components/ui/`: official component source downloaded through the shadcn CLI.
- `client/shadcn.css`: semantic theme tokens, Tailwind utilities, and a reset scoped to `.app-ui` (including portalled menus).
- `client/index.css`: canvas layout, Markdown typography, and original tldraw diff-preview styles.
- `components.json`: shadcn registry and path configuration.

Reuse the existing components before adding custom controls. Add new stock components with `npx shadcn@latest add <component>`. Wrap portalled app content with the `app-ui` class; avoid applying a global reset to the canvas.

Checks: `npm run build` and `npx tsc --noEmit --incremental false --composite false`.

## Notebooks

The left sidebar uses the stock shadcn Sidebar, Collapsible, Dialog and DropdownMenu components. Each notebook has one conversation and multiple native tldraw pages. Creating a notebook never resets the previous conversation.

`client/notebooks/library.ts` owns versioned notebook metadata in localStorage. Conversation state uses a separate localStorage prefix per notebook; drawings, pages, viewport state and uploaded assets use tldraw’s native IndexedDB persistence. The first notebook retains the original demo storage keys, preserving existing work. Active generation is cancelled and chat state saved synchronously before navigation. tldraw flushes its queued document writes when the editor closes. Save failures are reported; malformed catalog/history data is not overwritten.

Storage is local to this browser and origin. Cloudflare account-based persistence and cross-device sync are not implemented yet. Keep local data until that migration is ready. Conversations opened in multiple tabs are not collaboratively synchronized.

Run catalog regression tests with `node --test tests/notebook-*.test.mjs` (Node 24), and run the normal typecheck/build after persistence changes.
