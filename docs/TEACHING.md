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
