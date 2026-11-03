# Optional hands-free mode

Start hands-free in the chat panel, allow microphone access, then ask a question. The existing chat composer, pen, native math shapes, board references and manual lesson controls remain available. Starting voice does not automatically replay an existing lesson; ask to continue it. Ending voice pauses the lesson at its current position and releases the microphone. The existing browser Read aloud preference is preserved.

## Server configuration

Set `SARVAM_API_KEY` in `.dev.vars` locally or as a Worker secret in production. The key is never sent to the browser. Restart the development server after changing Worker variables.

Optional Worker variables:

| Variable | Default |
| --- | --- |
| `SARVAM_STT_MODEL` | `saaras:v3-realtime` |
| `SARVAM_TTS_MODEL` | `bulbul:v3` |
| `SARVAM_TTS_SPEAKER` | `shubh` for Bulbul v3; provider default for other models |

An alternate TTS model must accept the streaming PCM configuration and use a compatible speaker ID. The Sarvam account must have access to the configured models. Use localhost or HTTPS for browser microphone access.

## Interaction loop

- Native AudioWorklet capture sends 16 kHz mono PCM16 packets every 50 ms to a same-origin Worker WebSocket relay. Browser echo cancellation and noise suppression are requested.
- Sarvam performs automatic input-language detection, streaming partial transcripts and VAD endpointing. Silence is configured to 800 ms to allow pauses while a child speaks. The language menu selects the spoken response language.
- Partial transcripts appear as captions. Only a final transcript enters the existing agent and chat history. No audio is persisted by the app.
- Short, complete agent messages go to streaming Sarvam TTS as they arrive; reasoning and board actions retain the existing pipeline. The model receives voice-specific instructions only while an unmuted voice session is active.
- The existing lesson player draws each step before narration. Sarvam replaces the optional narrator for the active session. Advancement waits for all scheduled audio to finish, rather than merely waiting for the provider's generation-complete event. Lesson questions wait for a learner answer.
- Local sustained audio and Sarvam speech-start/partial events interrupt playback. The app stops scheduled audio sources, closes obsolete TTS connections, cancels the agent request and pauses the lesson. A final new utterance starts the next turn. The model handles clarification, continuation and answers; there is no transcript keyword router.
- Mute releases the STT connection and disables microphone tracks, while preserving the session UI. Unmute creates a fresh STT connection so old buffered speech cannot become a new question. End, notebook disposal, microphone loss and page exit release audio resources. Errors pause voice and show a restart message.

There are no added dependencies. Every session owns its relay sockets and browser audio resources; keys and transport validation live in the Worker. Sockets have a 30-minute maximum lifetime; restart hands-free after the session ends. Existing authentication/deployment infrastructure is unchanged.

## User testing requested

No build, automated tests, browser tests or live provider calls were run for this change, per the request to leave testing to the user.

1. Confirm ordinary typed chat and manual Next/Read aloud still behave as before with hands-free off.
2. Start hands-free, ask “teach me two x plus three equals eleven,” and listen for each explanation after its board step.
3. Interrupt during narration with “why subtract three?” Confirm audio stops, the board holds its place and the reply addresses the current step. Say “continue.”
4. Answer a lesson question verbally; confirm feedback is spoken and the lesson continues appropriately.
5. Mute/unmute, then End. Confirm no stale audio restarts and the browser microphone indicator switches off after End.
6. Try the chosen language and report transcription errors, echo, false interruptions, clipping, or long pauses. Laptop speakers are the main practical tuning case; headphones can help distinguish echo from other interruption issues.

## Protocol references

- [Sarvam realtime STT](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws)
- [Sarvam streaming TTS](https://docs.sarvam.ai/api-reference/text-to-speech/stream)
- [Cloudflare Worker WebSockets](https://developers.cloudflare.com/workers/examples/websockets/)


## Integrated composer and recovery

Voice and lesson playback now share the existing composer. Starting voice collapses the textarea; Type expands it, retaining any text draft. The compact lesson row opens the collapsible outline in the conversation. Presented steps include explanations and their existing board-reference buttons. Pause/next, restart, browser Read aloud and close remain available without separate pinned cards.

New lessons record operation checkpoints. Restart reuses existing drawing objects and reveals them in sequence; it does not duplicate equation rows. Lessons saved before operation checkpoints existed retain their normal resume/next controls, with restart unavailable. New preparation checkpoints save only whole validated steps, excluding the potentially incomplete final streamed step. If interrupted, the model receives the checkpoint and original goal; completing the plan regenerates the unfinished step rather than attempting to continue broken JSON.

Microphone capture now bounds its pending worklet packets to 200 ms and timestamps them. Old or missing audio triggers a fresh STT connection and a repeat-question notice. It is never flushed as a delayed question. Automatic recovery has a bounded retry count. Voice errors and ending voice release audio resources and hold lesson playback without cancelling model preparation. A finalized utterance waits a further 650 ms for another speech segment before submission. There is no transcript keyword matching.

Browser console `[voice]` events carry a question ID and timestamps for queued questions, agent activity and first audio scheduling. Worker terminal `[voice]` events use the same question ID for model start, first action and stream end/cancellation. The events do not log audio or transcript contents. Inspect both logs when investigating latency; audio scheduled is not proof that sound was heard.

User checks requested (no tests or build were run): expand/collapse the lesson outline; navigate its diagram links; switch between voice and typing; interrupt plan creation then resume preparation; interrupt narration; restart a new checkpointed lesson and check for duplicate drawings; end/reconnect voice while a plan is being prepared.


Partial action snapshots are limited to one per 50 ms on the server; complete actions are still emitted in order, including multiple actions received in one model chunk. While a spoken turn is forming, direct board actions wait for turn commitment. A question with no meaningful progress for 45 seconds exposes Retry while allowing the current request to keep working; retry uses saved lesson preparation. Microphone packets from before a reconnection are ignored.


## Speech-output resilience and spoken controls

Speech output is independent of microphone startup and recovery. A TTS error retains the microphone and saved lesson, so the learner can still ask a question or request continuation. Bulbul v3 documents a 2,500-character WebSocket session limit; spoken segments are now capped at roughly 500 characters and each gets its own socket. The Worker also enforces a cumulative session budget. A transient failure before audio begins gets one reconnect/retry; a segment that may have been heard is not automatically replayed. Provider error codes, HTTP status and request IDs are retained in diagnostics rather than replaced with a generic quota warning. Audio-device suspension and playback completion have bounded failure handling.

After a segment fully plays, its character boundary is checkpointed in lesson state. Continuing retries the unfinished segment and preserves board operations; it is not word-level seeking. The agent can emit lesson-control continue/repeat/restart/pause/next/stop and voice-control end/mute/retry-speech. Continue resumes an interrupted step, advances a step already explained, or resumes saved preparation. Separate request ownership and audio cancellation prevent a brief barge-in from losing a deferred lesson command. Prompt instructions require the action itself, rather than a promise or a request to click Resume. Earlier saved lessons without replay checkpoints still support resume/repeat but cannot safely restart their drawing sequence.

No build, tests or live speech-provider calls were run for this iteration, per the request to leave verification to the user. Please try a multi-step lesson long enough to exceed 2,500 total spoken characters; interrupt with a clarification, then ask to continue, repeat the step, restart a new checkpointed lesson, and end voice verbally. If speech fails, check that the microphone stays available and collect the `[speech-provider]`, `[speech]` and `[voice-output]` diagnostics with request IDs. Composer layout and attachment-button changes are deferred.
