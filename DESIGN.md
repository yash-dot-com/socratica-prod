# DESIGN.md: Deterministic UI Rules for Core App Screens

**Scope:** the screens users touch daily (lessons, answers, lists, forms, sheets). Not landing pages.
**Audience:** coding agents and humans. Build from scratch using only this file.
**Units:** `px` on web = `dp` on React Native = `pt` on iOS. All values below are in that unit.
**Provenance:** numbers come from Linear (token reduction, quiet chrome), Vercel Web Interface Guidelines (hit targets, loading timing), Apple HIG and WWDC "Designing Fluid Interfaces" (responsiveness, haptics), Emil Kowalski (easing and duration), Refactoring UI (scale, hierarchy), and WCAG (contrast). Where no source gave a number, this file picks one and fixes it so output is consistent.
**What this guarantees:** consistent spacing, clear hierarchy, accessible contrast and targets, designed states, and predictable motion. Brand, content quality, and illustration are outside its scope.

---

## 0. The Laws (read first, never break)

Apply the rules below to every UI change. The adherence target is at least 99.9% of applicable checks. Fix each known failure before shipping. When a review finds a new failure pattern, add the smallest measurable rule and a corresponding verification check.

1. **Tokens only.** Every spacing, size, radius, color, font size, duration, and easing value MUST come from Section 1. No other numeric literal in styles. Allowed raw numbers: `0`, `1` (hairline), `2` (border width).
2. **One primary action per screen.** Exactly one filled primary button visible at a time.
3. **One state, one representation.** Any piece of state (answered, loading, error, selected) is shown by exactly one component. Never a banner plus a color change plus a second button for the same state.
4. **One separator per element.** Use only one of: border, shadow, or background difference. Never combine them.
5. **Content wins.** Navigation and chrome are quieter than content: lower contrast, smaller icons, no colored icon backgrounds.
6. **Proximity rule.** Use the same three spacing levels throughout the app. Keep related details one level closer than independent groups.
7. **Layout never shifts.** A state change may swap content inside a reserved slot. It never moves surrounding elements. Reserve space for errors, helper text, and feedback panels.
8. **No dead ends.** After every action the screen offers exactly one obvious next step or recovery path.
9. **Every interactive element has all states** (default, pressed, focused, disabled, loading). Every data view has all five view states (loading, empty, error, sparse, populated).
10. **Respond within 100ms.** Every tap shows pressed feedback on the tapped element immediately. Never wait on the network to acknowledge input.
11. **Make the core task work with defaults.** A learner can ask a question, get an explanation, and finish a lesson without choosing preferences. For each visible control, name the learner need it serves at that moment. Show required setup only when it blocks the next step. Reveal optional controls when the learner asks for the capability. Omit options that serve no distinct need.

---

## 1. Tokens (copy verbatim, then import everywhere)

```ts
// tokens.ts: the single source of truth. Web: expose as CSS custom properties with identical names.

export const space = { 4: 4, 8: 8, 16: 16 } as const;

export const size = {
  hit: 48,                       // minimum touch target, every platform
  control: { compact: 40, default: 48, hero: 56 },
  icon: { sm: 16, md: 20, lg: 24 },
  header: 56,
  tabBar: 56,
  progressHeight: 8,
  sheetHandle: { w: 36, h: 4 },
  contentMax: 640,               // max content width at >=600 wide
  avatar: 40,
} as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 } as const;

// Five text styles only. Every line-height is a multiple of 4 (keeps vertical rhythm on the 4pt grid).
export const type = {
  title:   { size: 28, line: 36, weight: '700', tracking: -0.5 },
  heading: { size: 20, line: 28, weight: '600', tracking: -0.2 },
  body:    { size: 16, line: 24, weight: '400', tracking: 0 },    // bodyStrong = same, weight '600'
  label:   { size: 14, line: 20, weight: '600', tracking: 0 },
  caption: { size: 13, line: 20, weight: '400', tracking: 0 },
} as const;
// One font family: system UI font (SF / Roboto), or Inter on web. Numbers that change or align
// (score, timer, XP, counts) use tabular-nums.

export const colors = {
  light: {
    bg: '#F9FAFB', surface: '#FFFFFF', surfaceRaised: '#FFFFFF',
    border: '#E5E7EB',           // decorative separation (cards, dividers)
    borderControl: '#8C93A0',    // boundary of inputs, checkboxes, radios (3:1 on white)
    text: '#111827', textSecondary: '#4B5563', textTertiary: '#6B7280',
    textOnFill: '#FFFFFF',
    accent: '#4F46E5', accentStrong: '#4338CA', accentSubtle: '#EEF2FF',
    success: '#15803D', successStrong: '#166534', successSubtle: '#DCFCE7',
    error: '#DC2626', errorStrong: '#B91C1C', errorSubtle: '#FEE2E2',
    warning: '#B45309', warningStrong: '#92400E', warningSubtle: '#FEF3C7',
    scrim: 'rgba(0,0,0,0.4)',
  },
  dark: {
    bg: '#0B0D10', surface: '#14171C', surfaceRaised: '#1C2027',
    border: '#272C35', borderControl: '#6B7380',
    text: '#F3F4F6', textSecondary: '#A1A8B3', textTertiary: '#8B93A0',
    textOnFill: '#0B0D10',
    accent: '#818CF8', accentStrong: '#818CF8', accentSubtle: '#252A3F',
    success: '#4ADE80', successStrong: '#4ADE80', successSubtle: '#1D372C',
    error: '#F87171', errorStrong: '#F87171', errorSubtle: '#38252A',
    warning: '#FBBF24', warningStrong: '#FBBF24', warningSubtle: '#39321D',
    scrim: 'rgba(0,0,0,0.6)',
  },
} as const;
// To rebrand: change ONLY accent, accentStrong, accentSubtle (both modes), keeping 4.5:1 for textOnFill on accent.

export const state = {
  pressedOverlay: 0.08,          // black (light) or white (dark) at 8% over the element
  pressedScale: 0.97,            // buttons and option cards only
  disabledOpacity: 0.4,
  focusRing: { width: 2, offset: 2, color: 'accent' },
} as const;

export const shadow = {          // ONLY for floating layers: sheet, menu, toast, dialog
  float: '0 1px 2px rgba(0,0,0,0.06), 0 4px 12px rgba(0,0,0,0.08)',
} as const;                      // In dark mode use surfaceRaised and no shadow.

export const motion = {
  duration: { press: 100, fast: 150, base: 200, slow: 300 },     // nothing in UI exceeds 300
  easing: {
    out:   [0.22, 1, 0.36, 1],    // enter, exit, default
    inOut: [0.77, 0, 0.175, 1],   // things moving or morphing on screen
    sheet: [0.32, 0.72, 0, 1],    // sheets, drawers, feedback panel
    color: 'ease',                // hover and color changes
    linear: 'linear',             // constant motion only (skeleton pulse)
  },
  spring: { damping: 26, stiffness: 300, mass: 1 },              // gestures, drag, anything interruptible
  stagger: 40,                    // ms between siblings, max 4 siblings
  enterOffset: 8,                 // translateY for content entrances
  exitFactor: 0.8,                // exit duration = enter duration x 0.8
} as const;

export const timing = {
  ackMax: 100,                    // pressed feedback shown within this
  loaderDelay: 200,               // show spinner/skeleton only if wait exceeds this
  loaderMinVisible: 400,          // once shown, keep at least this long (no flicker)
  toast: 4000,
} as const;
```

---

## 2. Three spacing levels

Use these three levels for every authored layout gap, padding and margin in both themes and at every viewport width. Web values scale with the root font size.

| Level | Web token | Use |
| --- | --- | --- |
| Tight · 4px | `--space-4` | Vertical padding in compact controls and chat bubbles, toolbar padding, list-item details |
| Related · 8px | `--space-8` | Horizontal bubble padding, paragraphs within a reply, attachments, sources, labels and their controls |
| Separate · 16px | `--space-16` | Space between messages, independent groups, panel gutters and screen edges |

- The parent owns each boundary. Use one flex or grid gap between siblings. A flush edge uses zero. Combine horizontal and vertical levels according to the relationship on each axis. Keep the same levels on narrow screens and let text wrap.
- In the transcript, measure from the edge of one message to the edge of the next. Use 16px for consecutive learner bubbles, a learner bubble followed by a tutor reply, and a tutor reply followed by the next bubble. Thinking, reviewing and searching occupy the tutor’s reply position. Attached details sit 8px from their message. Empty content takes up zero space.
- Use the same three levels for dialogs, menus, toolbars, lessons, forms and the composer. Dimensions such as icon size, minimum touch target, safe-area clearance and the measured height of the floating composer have their own geometry. Keep that geometry independent of the spacing scale.
- The drawing toolbar is a capsule in either orientation. Its end radius equals half its rendered thickness. Center the first and last controls with the same 4px inset at both ends.
- In the board style picker, align color, fill, stroke and size choices on four equal columns. Use 4px between choices and 8px around the palette and between sections. Size the opacity row to the same grid. On a short board, scroll the palette within the canvas so every option stays reachable.
- For a toolbar nested into a board corner, inset it equally from both edges. The board radius at that corner equals the toolbar’s outer radius plus the inset. Include the toolbar border and padding when calculating its outer radius.
- Use one 8px gutter around the split workspace and between the board and composer. Measure from visible surface edges. Increase the shared gutter equally when a device safe area requires it. Center the resize handle in the gap. Give the conversation its own 16px inset on both sides. Keep the resizable tutor panel at least 360px wide and stack the panels when the board and chat cannot fit side by side.
- Align the bottom edges of the board and composer. Match their facing bottom corners and let the composer shadow extend into both side and bottom gutters. Keep the composer border neutral while typing. The caret indicates text focus, and each footer button shows its own keyboard focus outline. Align attachments, draft text and footer controls to one 8px inset, with 8px between occupied rows.

---

## 3. Typography

| Use | Style |
|---|---|
| Screen title (one per screen) | `title` |
| Section heading, card title, feedback title, dialog title | `heading` |
| Paragraphs, answers, list titles, input text, button text (use `bodyStrong`) | `body` |
| Form labels, chips, tab/segment labels, metadata that must stay prominent | `label` |
| Helper text, timestamps, secondary rows, tab bar labels | `caption` |

Rules:
- Each screen has exactly **one** `title`. It is the focal point. If the header holds the title (compact), content has none.
- Hierarchy comes from size, weight, and text color level (`text`, `textSecondary`, `textTertiary`). It never comes from adding borders, boxes, or color.
- Labels are secondary to values. When a label and its value sit together, label = `caption` or `label` in `textSecondary`, value = `body` in `text`.
- Max 3 distinct text styles visible in any one card or block.
- Body paragraphs: max line width 65 characters (`maxWidth: 65ch` on web; `contentMax` caps it elsewhere). Never center-align a paragraph longer than 2 lines.
- Text color on a colored surface: use `textOnFill` on filled color, `*Strong` on `*Subtle`. Never gray text on a colored background.
- Respect OS font scaling up to 1.3x (`maxFontSizeMultiplier = 1.3` on RN). Layouts MUST grow vertically at 1.3x without clipping.
- In compact controls, give variable-length names one line. Reserve space for the action label, progress, and trailing icon first. Let the name shrink and use an end ellipsis (`…`) only when it overflows its actual container. Reflow the controls onto separate lines when the title would lose its recognizable beginning.
- Keep the full name as the control’s accessible text and reveal it in the expanded outline or detail view for keyboard and touch users. Let questions, instructions, error messages, and expanded titles wrap. Keep action labels and essential values fully readable.
- Input text is never below 16 (prevents iOS zoom).

---

## 4. Color and surface

- Use semantic tokens only. Never hex in components.
- Surfaces by depth: `bg` (screen) < `surface` (cards, rows, inputs) < `surfaceRaised` (sheet, menu, toast, dialog).
- Cards on `bg`: `surface` + 1px `border`. No shadow.
- Floating layers: `surfaceRaised` + `shadow.float` (light) or `surfaceRaised` with no shadow (dark).
- Group related rows with spacing. Add a divider only when it marks a specific boundary a learner needs to see, such as a pinned footer over scrolling content. If needed, use one 1-unit hairline inset to the content edge. Consecutive choices and their related action share a group.
- Accent is used for exactly three things: the primary action, the selected state, and links/active nav. It is never decoration.
- Semantic color (`success`, `error`, `warning`) is only for outcomes and status. Always paired with an icon and text, never color alone.
- Color roles in components: filled button = `accent` or `success`/`error` fill with `textOnFill`; tinted panel = `*Subtle` background with `*Strong` title/icon and `text` body.
- Dark mode is the same semantic tokens with the `dark` values. Never invert by hand.

---

## 5. Layout recipes

All screens are one of four types. Do not invent a fifth.

### 5.1 Screen scaffold (every screen)
```
Screen              bg, flex 1
 ├─ Header          height 56 + top inset, bg (no border; see separator rule), optional
 ├─ Content         scrollable, padding-x 16, paddingTop 16, gap 16
 │                  at >=600: centered, maxWidth 640
 └─ BottomBar       optional, fixed, NEVER inside the scroll view
```
- Respect safe-area insets on all four edges.
- Header: icon buttons are a 48 target placed at x=4 (so the 24 icon visually sits at x=16). Title is `bodyStrong`, left- or center-aligned, 1 line. A header and a content `title` never both show a title.
- BottomBar: padding 16 + bottom inset, `surface` background, top separator is a 1px `border` only when content can scroll beneath it. Contains at most: one primary button, optionally one secondary button above or beside it.
- Keyboard open: BottomBar rides above the keyboard; content scrolls so the focused field is visible with 16 clearance.
- Primary actions live at the bottom (thumb zone). Destructive actions are never adjacent to the primary action; keep at least 16 between them or place them in a menu.

### 5.2 List screen
- Rows are 56 min height (single line) or 72 (two lines). Row padding: x 16, y 8. Leading icon/avatar to text gap 8. Trailing chevron `icon.md`, `textTertiary`.
- Title `body`, subtitle `caption` in `textSecondary`, 4 apart.
- Inside one container (card with `radius.lg`, `surface`, 1px `border`), use the spacing between rows to show list structure. Apply the divider rule in Section 4 at meaningful group boundaries.
- Section headings: `label` in `textSecondary`, 16 above, 8 below.
- Pull-to-refresh and pagination spinners follow Section 8.

### 5.3 Form screen
- Single column. Label (`label`) above field, 8 gap. Fields 16 apart. Helper/error slot reserved under each field (`caption`, 4 gap, one-line height 20 reserved so errors cause no shift).
- Never use a placeholder as a label. Placeholders use `textTertiary`.
- Validate on blur and on submit, not on every keystroke. Errors state the fix: "Enter a valid email" not "Invalid".
- Submit button in BottomBar. It is enabled unless a required field is empty. On failed submit, focus the first invalid field.

### 5.4 Flow screen (lesson, onboarding, checkout: one task per screen)
```
Header (56): [close 48] [progress bar flex 1, height 8] [optional counter, label]
Content: padding-x 16, paddingTop 16, gap 16
  Prompt (heading or title)
  Interactive area (options / input), gap 8
BottomBar: padding 16 + inset, holds FeedbackPanel slot (reserved) + primary button (hero, 56)
```
- Exactly one primary button, bound to the single next step. Its label and color change with state; its position never changes.
- No back/skip clutter: at most one tertiary text action (e.g., "Skip") above the primary in `label`.
- Exit/close asks for confirmation only if progress would be lost (irreversible).
- On the final lesson step, **Finish lesson** completes the task directly. Omit **End lesson** in that state. Keep restarting available on request and keep read-aloud settings with the voice controls.

---

## 6. Component specs

### Button

A learner must be able to identify an action in a still screenshot, before hovering or touching it. Give standalone actions a persistent shape. Let the verb describe the result of activating the control.

| Role | Resting appearance | Use in Socratica |
| --- | --- | --- |
| Primary | Solid high-contrast fill with contrasting text | The next step in a flow, such as Send, Start lesson, or Save key. |
| Secondary | Quiet filled pill with a visible edge | Supporting tools, such as Talk and the model selector. |
| Outline | Neutral control border and a verb label | Alternatives, such as Skip question, Pause, or Use defaults. |
| Ghost | Icon in a recognizable toolbar, or a row inside an open menu | Back, close, model choices, and disclosures. Give an expandable row a persistent chevron. Standalone text actions use outline. |
| Link | Underline visible at rest | Navigation and low-cost text actions such as Hide examples. |
| Destructive entry | Warning-colored outline with a verb naming the affected item | Discard plan…, Remove key…, Start over…. An ellipsis signals a further decision. |
| Destructive confirmation | Solid danger fill, contrasting text, explicit verb and object | Discard plan, Remove key. Place the safe choice first. |

**Protect work already in progress.** When an action drops generated work, resets meaningful progress, or removes a saved credential, the first activation opens a confirmation. State what will be lost. Keep the original trigger in place and put confirmation on a separate target so a double click cannot commit it. For lesson restarts, center a compact dialog over the chat sidebar. Confine the backdrop to that panel and keep the transcript and lesson controls in place. For draft and credential removal, use an inline confirmation beside the action. Focus the safe choice on open. Escape and the safe choice dismiss and restore focus. If the target changes while the confirmation is open, dismiss the old confirmation.

**Distinguish pausing from discarding.** Pause planning retains the draft for Resume planning. Discard plan explicitly drops the draft. Work continues while the learner considers the choice.

**Keep ordinary actions quick.** A reversible canvas edit can use the board’s existing Undo. Toggles expose their pressed state, rows expose expansion or selection, and icon-only controls have a visible conventional glyph and an accessible name.

Use the compact control radius and existing spacing tokens across the workspace. On touch screens, provide 48-unit targets with room between them. Give keyboard focus a visible 2-unit outline with offset. Pressed feedback respects reduced motion. Disabled controls expose their disabled state and ignore activation. A hover effect, tooltip, pointer cursor, or color alone cannot be the only cue that a control is actionable.

### Floating menus

- **Match the trigger’s scale.** A compact desktop toolbar opens single-line choices at the toolbar’s control height, label size, icon scale, and corner radius. Use the shared tokens. Size a short menu to its labels, insets, and trailing controls. Cap the width for long names and keep action labels readable. Allow extra height for wrapping, touch targets, and drag interaction where needed.
- Leave 4 units between the page switcher and its trigger, including when the menu opens above it. Use a 4-unit block inset and an 8-unit inline inset. Give text rows 8 units of inline padding so their labels begin 16 units inside the surface. Apply the same text edge to the first row, selected row, inline rename field, and final action.
- In the board page switcher, page choices and **Create new page** use the same desktop height as the trigger (currently 26 units). Use a 4-unit gap before the footer. Preserve the space needed to reorder multiple pages. Center each trailing glyph vertically in its row and align its center with the glyphs above and below it. Reserve that space before truncating long names so hover and selection never move text.
- A page list and **Create new page** are one group. Separate them with the normal row gap. A resize handle may show its position on hover or while dragging. A fully labeled row needs no tooltip repeating its action over the next row.

### Composer menus and helper text

- Keep the fields, actions, and feedback needed to complete the current task in the menu. When optional guidance would crowd a field, place a single circled **i** beside its label. Give the button a specific accessible name. Click, tap, or keyboard activation opens a small help popover. Escape dismisses it and returns focus to the button. Opening help preserves the form and its draft.
- In **Local connections → API keys**, show the provider, key field, and **Save key** action. Put the storage note and the selected provider’s **Get an API key** link behind the key field’s info button. For a configured key, show **Replace key** and **Delete key**. Reveal the input on replacement and confirm deletion inline. Apply the same pattern to voice keys. Show save errors and recovery instructions beside the field so the user can act immediately.
- The desktop model picker opens with the full **API models** list followed by **Local connections**. Place a compact **Settings** button beneath the CLI rows. Choosing an unconfigured model opens its provider setup. Local connections opens one workspace dialog with a subtly blurred backdrop. Codex CLI, Claude Code, API keys, voice, and MCP share its title, navigation rail, content inset, and control sizes. Keep the dialog square across sections, fit it to smaller windows, and separate the left navigation from the scrolling settings with one vertical rule. Inset the dialog contents 16px on all four edges. Leave 16px on each side of the divider, 8px between category buttons, and 16px below the header. Start the navigation and settings columns level. Align field labels and compact action buttons to the same leading edge. Shortcuts from Tools and missing-credential prompts open the relevant section directly and preserve the composer draft.
- Give each settings dialog one outer surface. Group its contents with headings, a shared left edge, 8px within groups and 16px between them. Avoid nested cards around forms, disclosures and button groups. In MCP tools, **Local MCP servers** and **Manual MCP setup** are sibling sections on the same surface. The settings pane owns vertical scrolling. Hide its scrollbar and the navigation rail’s scrollbar while preserving wheel, touch and keyboard scrolling.
- In Local connections, detect installed Codex and Claude Code CLIs and check their sign-in state automatically. For a signed-in CLI, **Connect** makes it available for tutoring in one activation. If sign-in is needed, offer **Sign in** in the same row and refresh status on return. Show **Disconnect** on a connected row. Disconnecting stops Socratica from using that CLI and preserves the learner’s CLI login.
- Keep section titles on a transparent background through hover, press, and expansion. Use a chevron for navigation or expansion and a single text-colored checkmark for selection. Align both to the trailing edge and reserve the icon space so labels stay in place. Keyboard focus uses the standard focus outline.
- Put helper, availability, loading, and empty-state text inside the group it explains. Use the caption style. Start each wrapped line on the same vertical line as the group label.
- Use an 8-unit menu body inset and 8 units of horizontal padding on rows and notes. This gives text 16 units on each side, measured from the inside of the menu border. Give each note 8 units of vertical padding. A final note has 16 units below its last line box, including the body inset.
- Reuse the menu note style. Measure the first and last line boxes with the group expanded at desktop and narrow widths.

### Text input
- Height 48 (multiline min 96). Padding-x 16. Radius `md`. Background `surface`. Border 1px `borderControl`. Text `body`.
- Focus: border becomes `accent`, drawn as a 2px ring that does not change layout size (use outline, or always reserve 2px border). Error: ring `error`, helper text `caption` in `errorStrong` with an `icon.sm` alert icon. Disabled: opacity 0.4.
- Clear button (when non-empty): 48 hit area at trailing edge.

### Option card (choice answers, selectable list)
- Min height 56. Padding 16. Radius `md`. Background `surface`. Border is **always 2px** (so selection never shifts layout): `border` color by default, `accent` when selected.
- Selected: border `accent`, background `accentSubtle`. Pressed: overlay + scale 0.97.
- Leading marker (optional radio/checkbox) `icon.md`, 8 gap to text, `borderControl` when off.
- After answer check, states are locked (not pressable): see Section 12.

### Card
- `surface`, 1px `border`, radius `lg`, padding 16, internal gap 8. No shadow. No card inside a card. Whole-card pressable gets pressed overlay (no scale).

### Chip / tag
- Height 32 (visual) with 48 hit area, padding-x 8, radius `full`, text `label`. Default: `surface` + 1px `border`. Selected: `accentSubtle` + `accentStrong` text.

### Progress bar
- Height 8, radius `full`, track `border`, fill `accent`. Animate with `scaleX` (origin left), 300ms `inOut`.

### Bottom sheet
- Radius `xl` on top corners, `surfaceRaised`, handle 36x4 centered 8 from top (`border` color), padding 16 (+16 below handle before first content), max height 90% of screen, scrim token behind. Dismiss by swipe down or scrim tap (disabled during a blocking operation).
- Enter 300ms `sheet`, exit 240ms `sheet`.

### Dialog (blocking, rare)
- Only for irreversible actions or required decisions. Width `min(100% - 48, 400)`, radius `lg`, padding 16, `surfaceRaised`.
- Title `heading`, body `body` in `textSecondary`, 8 apart. Buttons stacked full width on phones (primary on top), 8 gap, 16 above them. Max 2 buttons. Never open a dialog from a dialog or sheet.

### Toast
- `surfaceRaised`, radius `md`, padding 8 16, icon `md` + `label` text, 8 gap. 16 from the screen edge, above BottomBar. One visible at a time, 4000ms, swipe to dismiss. Optional single `ghost` action ("Undo").
- Toasts confirm or report transient results. They never carry errors that need the user to act.

### Icons
- In a labeled action, put the verb first and its action icon at the inline end. Use a completion check for **Finish lesson** and a forward icon for **Next step**. Center each icon with its label and align adjacent controls on the same centerline.
- Put a disclosure chevron after its title and compact metadata. Use a leading icon only when it conveys a distinct identity, warning, or status. A compact lesson title needs only the trailing chevron. Back navigation keeps its leading arrow.
- One icon set, one stroke weight (1.5 or 2, pick once). Sizes `16` inline, `20` in rows and buttons, `24` in headers and tab bars.
- Color: `textSecondary` by default, `accent` when active, `*Strong` for status. No colored circles behind icons.
- Icon-only buttons are allowed only for close, back, search, more, and share, and need an accessibility label.

### Tab bar
- Height 56 + bottom inset, max 5 tabs, icon `lg` + `caption` label. Active = `accent`, inactive = `textTertiary`. Switching tabs is instant (no animation).

---

## 7. Feedback channels: pick one per event

| Event | Channel |
|---|---|
| Field validation | Inline helper text under the field |
| Correct/incorrect answer, step outcome in a flow | Feedback panel in the BottomBar slot (Section 12) |
| Transient confirmation ("Saved", "Copied") | Toast |
| Reversible destructive action | Action runs immediately and shows a toast with Undo |
| Restarting a lesson | Sidebar dialog with **Keep progress** focused |
| Destructive action affecting a draft or saved key | Inline confirmation with the safe choice focused |
| Other irreversible destructive action | Confirmation dialog |
| Connection lost / system-wide status | One persistent banner below the header (caption text, `warningSubtle`), removed automatically when resolved |
| Long operation (>3s) | Determinate progress if measurable, otherwise a spinner plus a status text line |

Never show the same event through two channels. A color change on the control itself is allowed only as the one state indicator for that control (e.g., a selected option).

---

## 8. Loading, empty, error, and timing

- **Acknowledge** inputs within 100ms (pressed state). Update optimistically when the server will almost certainly succeed; roll back with a toast on failure.
- **Loaders:** show nothing under 200ms. If still waiting, show a skeleton (when the layout is known) or a centered 24 spinner (unknown layout). Once shown, keep it visible at least 400ms. Skeletons mirror the final layout 1:1 (same heights and spacing), use `border` color blocks with radius `sm`, and pulse opacity 1 to 0.6 over 1200ms `linear`.
- **Buttons while loading:** spinner appears, label stays (Section 6).
- **Empty state** (centered, padding 16, gap 8): optional illustration (max 96), `heading`, `body` in `textSecondary` (max 2 lines), then one primary or secondary button that creates the first item. An empty state always has a next action.
- **Actionable errors.** Explain what failed and the cause when known. Put one action that advances recovery beside the message and label it with what it does. Use **Try again** when repeating the operation can succeed. Keep partial failures inline and reserve full-screen errors for an unusable screen. Use plain language, omit raw codes and “Oops,” preserve the learner’s work, and clear the error when the task resumes.
- **Microphone access.** If Talk can request permission, offer **Request microphone access** beside the error and start listening once permission is granted. If access is blocked in settings, open the relevant settings when the platform supports it. Otherwise give the shortest path to the microphone setting and offer **Retry microphone** on return. Keep the typed draft available throughout.
- **Sparse state** (1 to 2 items): normal layout, no stretched elements, optional hint row below.
- **Offline:** show the banner (Section 7), keep cached content, queue writes.

---

## 9. Motion

Only animate `transform` and `opacity` (and color for state changes). Never animate layout properties. Never use `transition: all`.

| Element | What | Duration | Easing |
|---|---|---|---|
| Button / option press | scale to 0.97 + overlay | 100ms in, 150ms out | `out` |
| Color or border change (selected, hover) | color | 150ms | `color` |
| Feedback panel enter | translateY 100% to 0 + opacity | 250ms | `sheet` |
| Feedback panel exit | reverse | 200ms | `sheet` |
| Bottom sheet enter / exit | translateY | 300 / 240ms | `sheet` |
| Dialog enter / exit | scale 0.95 to 1 + opacity, origin center | 200 / 150ms | `out` |
| Menu / popover | scale 0.95 to 1 + opacity, origin at trigger | 150ms | `out` |
| Toast enter / exit | translateY 16 to 0 + opacity | 200 / 150ms | `out` |
| Content swap (next step) | old: opacity to 0 (120ms). new: opacity 0 to 1 + translateY 8 to 0 (200ms) | as listed | `out` |
| List/option entrance | same as above, stagger 40ms, max 4 items | 200ms each | `out` |
| Progress bar | scaleX | 300ms | `inOut` |
| Skeleton | opacity pulse | 1200ms loop | `linear` |

Rules:
- Entrances start from scale 0.95 or translateY 8, never from scale 0 or from nothing.
- Exits are 20% faster than entrances (`exitFactor`).
- High-frequency actions get no animation: tab switches, keyboard shortcuts, typing, scrolling reveals.
- Everything is interruptible. Taps and gestures are accepted mid-animation. Use `spring` for drag, swipe, and any gesture-driven motion; content stays attached to the finger.
- Reduced motion (OS setting): remove translate and scale; keep opacity fades at 150ms max. Never remove state feedback.
- Motion explains a change (something appeared, moved, completed). If it explains nothing, delete it.

---

## 10. Haptics (mobile)

| Trigger | Haptic |
|---|---|
| Selection changes (option picked, toggle, picker tick) | selection |
| Positive outcome (correct answer, completion) | notification success |
| Negative outcome (incorrect answer, failed action) | notification error |
| Warning before irreversible action | notification warning |
| Long-press activation | impact light |

Rules: no haptic on ordinary button taps. Never the only feedback channel (always paired with visible change). One haptic per event. Never repeat the same haptic more than once per second.

---

## 11. Copy

- Sentence case everywhere. Button labels: verb first, 1 to 3 words ("Check", "Continue", "Save changes").
- No exclamation marks except in celebration moments (lesson complete). No "Oops", "Whoops", "Uh-oh".
- Errors: what happened + what to do. Incorrect-answer copy is supportive and informative, never judgmental.
- Loading and in-progress text ends with an ellipsis character: "Saving…".
- Dates, numbers, and units use locale formatting. Keep a number and its unit on one line.

---

## 12. Reference spec: Astra lesson and answer flow

One layout. Only the feedback slot and the primary button change.

```
Header 56      [close 48]  [ProgressBar]  
Content        padding-x 16, top 16, gap 16
               Prompt (heading; or title if it is the screen's only title)
               Options (OptionCard x N, gap 8)  or  TextInput
BottomBar      padding 16 + inset
               FeedbackPanel slot (height 0 until shown)
               PrimaryButton (hero, 56)
```

**States of the single primary button**
| Phase | Label | Fill | Enabled |
|---|---|---|---|
| Nothing selected | Check | accent | disabled (opacity 0.4) |
| Option selected | Check | accent | yes |
| Checked, correct | Continue | success | yes |
| Checked, incorrect | Continue | error | yes |
| Submitting (only if network needed) | Check | accent | loading |

**Option card states**
| Phase | Treatment |
|---|---|
| Default | `surface`, 2px `border` |
| Selected | 2px `accent`, `accentSubtle` |
| Correct (after check) | 2px `success`, `successSubtle`, check icon `md` trailing |
| Incorrect pick (after check) | 2px `error`, `errorSubtle`, x icon `md` trailing |
| Other options (after check) | locked, no press, opacity unchanged unless dimmed to 0.6 |

**FeedbackPanel** (appears in the reserved slot above the button, enter 250ms `sheet`)
- Container: `successSubtle` or `errorSubtle`, radius `lg`, padding 16, gap 8, 16 above the button. Row: icon `lg` in `successStrong`/`errorStrong`, title `heading` in `successStrong`/`errorStrong` ("Correct" / "Not quite"), 8 gap. Below: `body` in `text`: the explanation or the correct answer. Max 3 lines, then it scrolls inside a max-height of 40% of the screen.
- No other correctness indicator on screen besides the option card states and this panel. No toast, no banner, no modal.

**Sequence on Check tap**
1. t=0: pressed feedback. Evaluate locally; lock options.
2. t≤100ms: option card states update (150ms color), panel enters, button becomes Continue and changes fill (150ms color).
3. Haptic: success or error notification. One haptic only.
4. Continue tap: panel exits (200ms); content swaps (120ms out, 200ms in with stagger 40); progress bar advances (300ms `inOut`). Selection resets, button returns to Check/disabled.
5. Last step: replace content with a completion screen (type 5.4). Primary button "Done".

The screen can never be stuck: after Check there is always exactly one enabled button, Continue.

---

## 13. Accessibility floor (non-negotiable)

- Contrast: all `text*` tokens meet 4.5:1 on `bg`, `surface`, and `surfaceRaised`; `textOnFill` meets 4.5:1 on every fill. Controls whose only boundary is the border (inputs, checkboxes, radios) use `borderControl` (3:1).
- Touch targets: 48 minimum, never overlapping, at least 8 apart. Visual size smaller than 48 requires an extended hit area.
- Every pressable has an accessibility role and label. Status is never conveyed by color alone (always icon + text).
- Focus is visible (2px ring) and moves logically. Sheets and dialogs trap focus and return it on close.
- All text scales to 1.3x without clipping. Reduced-motion is honored.

---

## 14. Banned list (any one of these fails review)

- Spacing, size, radius, or font values not in Section 1.
- More than one primary button visible; two primaries in one flow step.
- Border + shadow + background difference on the same element; card inside card.
- Layout shift on state change (unreserved error text, feedback that pushes content).
- Same state shown in two places (banner + color + button + toast).
- Text under 13, text contrast under 4.5:1, gray text on colored backgrounds, color-only status.
- Placeholder used as a label. Icon-only controls outside the allowed list.
- Spinner shown without delay (flicker), skeleton that does not match the final layout, infinite spinner with no error path.
- Modal on modal; dialogs for reversible actions; toasts for errors that need action.
- Decorative gradients, glows, or colored icon backgrounds in functional screens.
- Animations over 300ms, `ease-in` on UI motion, `scale(0)` entrances, `transition: all`, animation on high-frequency actions.
- Gesture-only actions with no visible alternative.
- Nested scroll views in the same direction. Full-width paragraphs on wide screens.

---

## 15. Build procedure (from scratch, in this order)

1. Create `tokens.ts` exactly as in Section 1. Wire light/dark by OS setting.
2. Build primitives against Section 6, each with all states: `Text` (5 styles), `Button`, `TextInput`, `OptionCard`, `Card`, `Chip`, `ProgressBar`, `Icon`, `Sheet`, `Dialog`, `Toast`, `Skeleton`, `EmptyState`, `ErrorState`, `FeedbackPanel`.
3. Build layout primitives: `Screen`, `Header`, `Content` (padding, gap, max width), `BottomBar`, `Stack` (gap from tokens only), `Row`.
4. Build every screen by composing these only. No raw container with custom padding. Pick the screen type from Section 5.
5. For every data view, implement all five view states (Section 8) before wiring real data.
6. Run the checklist below. Fix every failure. Do not argue with a rule; if a screen seems to need an exception, restructure the screen.

## 16. Verification checklist (machine- and review-checkable)

- [ ] Compare the open board page switcher and its trigger side by side. Measure matching desktop control heights and label sizes. A one-page menu should fit its short labels. Add a long name and verify that the menu grows to its width cap, the name truncates, and **Create new page** stays readable. Check the 16-unit label inset through rename and selection, the 4-unit footer gap, trailing icon alignment, hover, keyboard focus, and reordering.
- [ ] Walk through a first question and a lesson with default preferences. Count required preference choices and visits to optional menus. Both counts must be zero. At the final step, verify that the learner can finish in one activation without choosing between competing exit actions.
- [ ] Test Talk with a dismissed permission prompt and with microphone access blocked in settings. Follow the inline recovery in each case and verify that listening starts, the error clears, and the typed draft survives.
- [ ] In the desktop picker, test each supported CLI while signed out and already signed in. Verify detection, sign-in when needed, one-click connection and disconnection, and that disconnecting leaves the CLI signed in and available to reconnect.
- [ ] Test a short and a long lesson title at desktop width and 320 units wide. Check that only the overflowing name shows an ellipsis, the progress and action stay readable, and opening the outline reveals the full name. Verify text precedes the action icon in reading order.

- [ ] At desktop width and 320 units wide, both model-picker triggers fill the menu body and their chevrons align. Opening either group collapses the other.
- [ ] The wrapped availability note shares the group label’s 16-unit inset, clears its trigger by 8 units, and leaves 16 units below its last line box when it ends the menu.

- [ ] No numeric style literal outside `0`, `1`, `2` and token imports (grep styles and stylesheets).
- [ ] No hex or rgb color outside `tokens.ts`.
- [ ] Each screen type matches a Section 5 recipe; exactly one `title`.
- [ ] Exactly one primary button visible per state; flow primary is `hero` (56).
- [ ] At desktop and narrow widths, measure the gaps for consecutive prompts, a pending reply, a rendered reply and the next turn. Each is 16 units. Paragraphs and sources are 8 units apart. Empty turns add zero space. Verify equal cap radii and 4-unit end insets in both toolbar orientations.
- [ ] In a still screenshot, standalone buttons have a visible shape or underline, disclosures have chevrons, and passive labels read as text.
- [ ] Test destructive entries by pointer and keyboard. Opening, double-clicking the entry, choosing Keep, and pressing Escape preserve the work. Only explicit confirmation commits the action.
- [ ] All interactive components implement default, pressed, focused, disabled, loading.
- [ ] All data views implement loading, empty, error, sparse, populated; no dead ends.
- [ ] Every error/helper slot is reserved; toggling states causes no layout shift (verify by toggling every state).
- [ ] Hit targets >= 48 and >= 8 apart; text scales to 1.3x without clipping.
- [ ] Animations use only `transform`/`opacity`/color, durations from tokens, entrances use `out`, none above 300ms, reduced-motion variant exists.
- [ ] Haptics follow Section 10; each event uses exactly one feedback channel (Section 7).
- [ ] Light and dark modes both reviewed on a real device at 1x and 1.3x font scale.
