# Board teaching engine

The existing action registry now supports `teach` and `lesson-control`. A teaching plan is validated once, then performed locally in short steps. Both writing and walkthrough patterns use the same engine. The model chooses the pattern; no subject or phrase classifier is used.

## What is implemented

- Equation rows made from separately addressable tokens, aligned at the equals sign. Each new row retains the previous work.
- Explicit numeric operations applied to both sides before a later simplified row. Division and multiplication by zero are rejected. General symbolic equivalence is not checked.
- Diagram construction through existing shape utilities, highlighting of named parts, and hide/reveal operations.
- Board completion and paint acknowledgement before narration. Next step is manual by default; optional browser read-aloud advances on speech completion. A question always waits.
- Pause/resume, new-chat-message interruption, generation guards for obsolete playback callbacks, per-operation progress, and persistence with the notebook conversation. Reload restores a paused lesson rather than starting audio or redrawing it.
- A prompt part describing actual lesson progress and resolved equation targets, so future turns can answer interruptions without assuming the entire prepared plan has been taught.

## Try it manually

1. In a free board area, ask: “Teach me how to solve 2x + 3 = 11 step by step on the board.” The lesson player should appear, show one equation step and wait. Use Next step and check that the equals signs line up and prior rows stay visible.
2. Enable Read aloud. The current narration should play, then later steps should advance on speech completion. Pause while speaking; resume should retain the board and repeat the current narration without creating duplicate shapes.
3. Ask: “Why did you subtract three?” Playback should pause. The response should discuss the current step. Ask to continue, or use the player controls.
4. Reload partway through. Playback should return paused, at the same step.
5. Ask for an animal-cell diagram followed by a walkthrough of its parts. The complete diagram should be built first, then the relevant parts highlighted for each explanation. Its question should stop playback.
6. Ask a normal factual question or request a drawing without a lesson. Existing chat and drawing actions should remain available.

## Voice integration boundary

This does not implement microphone capture, STT, a realtime voice session or production TTS. Browser speech is an opt-in preview. A future narrator adapter must report actual playback completion and cancellation; the engine must not advance based on estimated speech duration. Word-level synchronization, animated term movement, path tracing and general symbolic verification are subsequent capabilities.

No automated or browser verification was run for this change, following the user's request to test manually and provide feedback.

## Native LaTeX notation

Equation tokens now accept an optional `latex` source alongside readable `text`. New math tokens become native `math` board shapes. Existing text tokens and saved text lessons continue to work without conversion.

MathJax is loaded locally and lazily, with complete-expression caching and local font extensions. No CDN is needed. The engine awaits typesetting, uses mathematical baselines and measured dimensions for row placement, and waits for final measurements before presenting narration. Explicit balanced operations retain LaTeX when composing both sides.

Math shapes store source, alternate text, font size, color, measured bounds and autosizing preference. Double-click a shape to edit its source; Enter saves, Shift+Enter adds a line, and Escape cancels. Resizing preserves the aspect ratio. Source is included in model context. Vector export supports the board's screenshot pipeline and math shapes are registered in history previews.

Try a new lesson: “Teach me the integral of x squared from negative one to five using proper LaTeX fractions and limits.” Inspect integral limits, stacked fractions and evaluation brackets; click the references, pause/resume, reload, and double-click a formula to edit it. Also try a prior text-only lesson. Invalid notation displays a readable fallback rather than disappearing.

Subexpression targeting within a single LaTeX token, animated symbolic transitions, and a general algebra checker remain future work. No automated tests, build or browser checks were run for this addition, per the user's preference.
