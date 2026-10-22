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

## Surface and control styling

`client/shadcn.css` defines shared surface, primary-blue gradient and elevation tokens. Cards use a 24px radius; labeled buttons and icon buttons have fully rounded edges. Primary actions use a blue fill with a lighter top edge and a darker lower edge. White controls use a restrained gradient and layered shadows, with subtle hover shading and inset pressed feedback. Buttons stay in the same position and keep the same size in every interaction state. Ghost buttons stay flat until hover. Focus rings and disabled states remain in the shared shadcn primitives. The composer has a slightly stronger surface shadow.

The top chat edge uses an 8px blur over 112px with a gradual falloff, shown only when messages extend above the viewport. The lower chat edge stays plain. These styles apply to the app shell and shadcn controls; tldraw retains its native canvas styling.

Composer content has a 16px inset, a further 4px text inset and a 12px gap above its toolbar. The plain textarea starts compact, grows with its content up to 192px, and has no inner border, shadow, focus glow or resize grip. The bottom composer retains a soft outer shadow and only a slight gradient tint on hover. Model labels shrink within narrow panels. Dialogs share the 24px surface radius, 24–28px padding, 44px fields and actions, and the dialog elevation token. Dialog and sheet overlays dim the workspace by 20% with a 6px backdrop blur; foreground surfaces stay sharp.

Chat typography uses two shared levels: learner-facing messages and user prompts are 14px/24px; thoughts, reviews, board-change descriptions, plans and status text are 12px/20px. Disclosure labels use the secondary size at medium weight. Markdown inherits the surrounding line height, so expanded detail panels stay consistent. Icons align to the first text line.
