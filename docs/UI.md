# Stock UI foundation

The app shell uses shadcn/ui preset `b1D0eCDC`: Base Mira, neutral colors, Inter, and Hugeicons. The tldraw canvas and agent pipeline retain their native behavior.

- `client/components/ui/`: official Base Mira registry components, adapted where the app needs a different layout or accessibility prop.
- `client/shadcn.css`: semantic theme tokens, Tailwind utilities, and a reset scoped to `.app-ui` (including portalled menus).
- `client/index.css`: canvas layout, Markdown typography, and original tldraw diff-preview styles.
- `components.json`: shadcn registry and path configuration.

Reuse the existing components before adding custom controls. Add new stock components with `npx shadcn@latest add <component>`. Wrap portalled app content with the `app-ui` class; avoid applying a global reset to the canvas.

Checks: `npm run desktop:build`, `node --test tests/*.test.mjs`, and `npx tsc --noEmit --incremental false --composite false --declaration false --declarationMap false --emitDeclarationOnly false`.

## Onboarding preview

Append `#onboarding` to the running development URL to open the animated Socratica splash. **Get started** walks through learning level, explanation style, tutor connection and voice provider setup, one choice per screen. Use **Back** to revisit a choice or **Skip setup** to return to the notebook. After closing or completing it, choose **Preview onboarding** to start again with default choices. Learning choices last only for that preview run. Tutor setup uses the workspace’s actual connection settings. Use the desktop development server for local CLIs. API keys in development come from `.dev.vars`. To inspect the native key-entry flow in a desktop test build, set `VITE_PREVIEW_ONBOARDING=1` when building and open `#onboarding`. Remove the fragment to leave preview mode. Release builds open directly to the notebook.

## Workspace storage

The app opens the last active board and its most recent conversation. `client/notebooks/library.ts` and `client/notebooks/sessions.ts` read the existing localStorage metadata to resolve their original storage keys. Drawings, pages, viewport state, and uploaded assets use native tldraw IndexedDB persistence. The app reports storage errors and preserves malformed data for recovery.

Storage is local to this browser and origin. Cloudflare account-based persistence and cross-device sync are not implemented yet. Keep local data until that migration is ready. Conversations opened in multiple tabs are not collaboratively synchronized.

Run catalog regression tests with `node --test tests/notebook-*.test.mjs` (Node 24), and run the normal typecheck/build after persistence changes.

## Surface and control styling

`client/shadcn.css` holds the workspace's neutral light and dark tokens. The app loads the saved appearance on startup and defaults to dark.

The composer uses the shadcn AI Elements Prompt Input with direct Talk and Send controls. Tools and the model picker open matching floating menus above their triggers. Tools contains board attachments, web search, lesson planning, spoken language, and desktop connections. Selecting a language saves it immediately. The model picker lists available tutors under **Select model**. On Mac, **Local connections** opens a dedicated dialog over the workspace for CLI setup, API keys, voice, and MCP. Tools opens the same dialog directly to MCP. The composer retains its draft while the dialog is open.

Turns use Base Mira Message and Bubble. A shimmer marks pending replies and running lesson steps. Trace renders attached context, sources, lesson plans, and queues. Inline citations use Hover Card previews for URLs returned by search. The checkpoint question appears in the tutor’s message. The composer accepts the answer.

Chat keeps separate type sizes for learner-facing messages and secondary details. Markdown inherits the surrounding line height so expanded details stay consistent.

## Applying the design rules to Socratica

Use the supplied [core screen design rules](../DESIGN.md) for changes to the board, conversation, composer, and settings. Socratica uses the conversational lesson flow below for free-text and spoken answers.

| Moment | Visible in chat | Learner action |
| --- | --- | --- |
| Preparing a plan | One shimmering planning label. Validated steps live in the collapsed outline. | Open the outline to inspect or discard the plan. |
| At a checkpoint | The original question in the transcript and an answer prompt in the composer. | Type or dictate, then send. Skip sits in the outline. |
| Waiting for feedback | The submitted answer and one reply indicator until text arrives. | Stop the reply or wait for feedback. |
| After tutor feedback | The tutor’s response, followed by Next step or Finish lesson. | Continue, finish, or ask a follow-up. |
| After finishing | The full transcript. The collapsed lesson outline stays with its original turn. | Ask another question or expand the outline to replay. |

- **State ownership.** Match a learner turn and its completed feedback to the current lesson, step, and most recent presentation. Reopening a conversation restores that decision. A cancelled turn with no feedback leaves the question available.
- **Hierarchy.** Use body text for the question and feedback. Reserve secondary text for the outline, source counts, and controls. Planning a step gives it an upcoming state. Completion requires playback or review.
- **Spacing.** Use the same 16 px reading inset for the transcript and composer, 8 px within a turn, and 16 px between turns. Constrain transcript content to 640 px. Long lesson names use a single-line ellipsis in the control and wrap in the expanded outline. The composer stays anchored while history scrolls.
- **Progressive disclosure.** Keep the outline closed until the learner asks for it. Put restart, read aloud, skip, and end inside it. Drawing styles open on request and keep the native palette and keyboard controls.
- **Acceptance check.** Submit an answer by keyboard, inspect the pending state, receive feedback, continue, and finish. Repeat with a cancelled response, a restored checkpoint, and a narrow viewport. Verify that a replay asks the question again.
