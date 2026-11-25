# Optional hands-free mode

Start hands-free in the chat panel, allow microphone access, then ask a question. The existing chat composer, pen, native math shapes, board references and manual lesson controls remain available. Starting voice does not automatically replay an existing lesson; ask to continue it. Ending voice pauses the lesson at its current position and releases the microphone. The existing browser Read aloud preference is preserved.

## Server configuration

Set `SARVAM_API_KEY` in `.dev.vars` locally or as a Worker secret in production. The key is never sent to the browser. Restart the development server after changing Worker variables.

Sarvam remains the default for both channels. Copy `.dev.vars.example` for a speech configuration example. Set `VOICE_STT_PROVIDER` and `VOICE_TTS_PROVIDER` independently to `sarvam` or `gnani`. Mixed configurations are supported. Only the selected provider's key is required for each channel; both selected channels must be configured to start hands-free mode. Invalid provider/model settings fail explicitly instead of silently selecting another provider.

For Gnani, set `GNANI_API_KEY` as a Worker secret (`npx wrangler secret put GNANI_API_KEY`) or in the ignored `.dev.vars` for local development. Provider switches and non-secret model/voice settings can go in `.dev.vars` locally or `[vars]` in `wrangler.toml` for deployment. Keep the existing Sarvam secret when a Sarvam channel is selected. Never use `VITE_` variables for speech keys. No provider credentials are included in `/api/voice/config`, browser URLs, or audio/transcript events.

Optional Worker variables:

| Variable | Default |
| --- | --- |
| `VOICE_STT_PROVIDER` | `sarvam` |
| `VOICE_TTS_PROVIDER` | `sarvam` |
| `SARVAM_STT_MODEL` | `saaras:v3-realtime` |
| `SARVAM_TTS_MODEL` | `bulbul:v3` |
| `SARVAM_TTS_SPEAKER` | `shubh` for Bulbul v3; provider default for other models |
| `GNANI_STT_MODEL` | `prisma-v2.5`; also accepts `prisma-v3.0` |
| `GNANI_TTS_VOICE` | A Timbre v2.5 voice matched to the selected UI language |

An alternate TTS model must accept the streaming PCM configuration and use a compatible speaker ID. The Sarvam account must have access to the configured models. Use localhost or HTTPS for browser microphone access.

### Gnani adapter behavior and limits

All Gnani protocol translation lives in `worker/voice/gnani.ts`; provider validation lives in `worker/voice/provider.ts`. The Sarvam route retains its existing WebSocket relay, models, settings, packets and events. No browser, reasoning, agent, drawing or canvas changes are needed.

- Prisma v2.5/v3.0 use the official `wss://api.vachana.ai/stt/v3/stream` API with `x-api-key-id`, model and language headers. Gnani uses the selected UI language for recognition, unlike Sarvam's automatic input-language detection. The Worker waits for `connected`, translates `speech_start` to `vad.speech_start` and `transcript` to `transcript.final`. The documented API does not emit partial transcripts; Gnani captions therefore show completed segments. `processing` is an end-of-speech acknowledgment, not a partial transcript.
- Browser capture remains 16 kHz mono PCM16 in 50 ms / 1,600-byte packets. Only Gnani's Worker adapter reframes these into binary 32 ms / 1,024-byte frames, paced by a timer rather than sent in bursts. The queue is bounded to 200 ms and stale/backlogged audio fails the socket so the existing microphone recovery can reconnect. Reframing adds buffering latency; timer delivery depends on Worker scheduling. Closing or reconnecting discards the old queue.
- Timbre v2.5 uses `wss://api.vachana.ai/api/v1/tts`. Each flushed text segment becomes one synthesis request, requesting raw 24 kHz mono PCM16. Ordered chunks are aggregated into a single valid WAV, followed by the existing playback-complete protocol event. This checkout's playback implementation is named `SarvamSpeaker`, rather than `AudioPlayback`; it already supports WAV and remains unchanged. Its segment ordering, cancellation, retries, language selection and actual playback-drain checks still apply. Closing during synthesis discards buffered audio and prevents late playback.
- Default voices: English Kaveri, Hindi Nalini, Marathi Zahira, Tamil Asmita, Telugu Suhana, Kannada Saanvi, Malayalam Reshma, Bengali Kirra, Gujarati Falak, Punjabi Mehuli. `GNANI_TTS_VOICE` overrides all languages; choose a compatible Timbre v2.5 voice for the language you use. Timbre v3.0 is outside this adapter's scope.
- WAV aggregation delays first audio until that segment finishes generating. The existing browser's 30-second generation timeout still applies. PCM buffering is limited to 120 seconds per segment and text to the existing 2,000-character socket budget. No word-level synchronization is added.
- Gnani STT sessions have a provider limit of 15 minutes and use a 900-second idle timeout. Socket termination follows the existing bounded recovery flow; provider error events can require restarting hands-free mode. No undocumented JSON ping/end messages are forwarded to Gnani. The browser's heartbeat is consumed locally and does not extend Gnani's idle/session limits.

Regression checks: `npx tsc --noEmit`, `node --test tests/*.test.mjs`, and `npm run build`. Voice tests exercise both relays with mocked WebSockets, provider selection, protocol conversion, frame cadence, WAV headers, interruption cleanup and credential redaction. Live provider calls, account/model access, pronunciation, actual audio devices and Cloudflare network timing still need verification with configured credentials. Historical testing notes below refer to earlier iterations.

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
- [Gnani documentation index](https://docs.gnani.ai/llms.txt)
- [Gnani realtime STT](https://docs.gnani.ai/api/STT/stt-websocket)
- [Gnani realtime TTS](https://docs.gnani.ai/api/TTS/tts-websocket)
- [Gnani voice catalog](https://docs.gnani.ai/api/TTS/available-voices)
- [Cloudflare Worker WebSockets](https://developers.cloudflare.com/workers/examples/websockets/)


## Integrated composer and recovery

Voice and lesson playback share the existing composer. Start voice to speak or type in the same conversation. Mute and end controls stay beside the composer. The lesson row opens its outline and shows the current question when a lesson waits for an answer. Open Lessons in the conversation header for saved progress, notes and replay.

New lessons record operation checkpoints. Restart reuses existing drawing objects and reveals them in sequence; it does not duplicate equation rows. Lessons saved before operation checkpoints existed retain their normal resume/next controls, with restart unavailable. New preparation checkpoints save only whole validated steps, excluding the potentially incomplete final streamed step. If interrupted, the model receives the checkpoint and original goal; completing the plan regenerates the unfinished step rather than attempting to continue broken JSON.

Microphone capture now bounds its pending worklet packets to 200 ms and timestamps them. Old or missing audio triggers a fresh STT connection and a repeat-question notice. It is never flushed as a delayed question. Automatic recovery has a bounded retry count. Voice errors and ending voice release audio resources and hold lesson playback without cancelling model preparation. A finalized utterance waits 400 ms for another speech segment before submission. Local audio onset can extend that window before the speech provider reports a new segment. There is no transcript keyword matching.

Browser console `[voice]` events carry a question ID and timestamps for queued questions, agent activity and first audio scheduling. Worker terminal `[voice]` events use the same question ID for model start, first action and stream end/cancellation. The events do not log audio or transcript contents. Inspect both logs when investigating latency; audio scheduled is not proof that sound was heard.

User checks requested (no tests or build were run): expand/collapse the lesson outline; navigate its diagram links; switch between voice and typing; interrupt plan creation then resume preparation; interrupt narration; restart a new checkpointed lesson and check for duplicate drawings; end/reconnect voice while a plan is being prepared.


Partial action snapshots are limited to one per 50 ms on the server; complete actions are still emitted in order, including multiple actions received in one model chunk. While a spoken turn is forming, direct board actions wait for turn commitment. A question with no meaningful progress for 45 seconds exposes Retry while allowing the current request to keep working; retry uses saved lesson preparation. Microphone packets from before a reconnection are ignored.


## Speech-output resilience and spoken controls

Speech output is independent of microphone startup and recovery. A TTS error retains the microphone and saved lesson, so the learner can still ask a question or request continuation. Bulbul v3 documents a 2,500-character WebSocket session limit; spoken segments are now capped at roughly 500 characters and each gets its own socket. The Worker also enforces a cumulative session budget. A transient failure before audio begins gets one reconnect/retry; a segment that may have been heard is not automatically replayed. Provider error codes, HTTP status and request IDs are retained in diagnostics rather than replaced with a generic quota warning. Audio-device suspension and playback completion have bounded failure handling.

After a segment fully plays, its character boundary is checkpointed in lesson state. Continuing retries the unfinished segment and preserves board operations; it is not word-level seeking. The agent can emit lesson-control continue/repeat/restart/pause/next/stop and voice-control end/mute/retry-speech. Continue resumes an interrupted step, advances a step already explained, or resumes saved preparation. Separate request ownership and audio cancellation prevent a brief barge-in from losing a deferred lesson command. Prompt instructions require the action itself, rather than a promise or a request to click Resume. Earlier saved lessons without replay checkpoints still support resume/repeat but cannot safely restart their drawing sequence.

No build, tests or live speech-provider calls were run for this iteration, per the request to leave verification to the user. Please try a multi-step lesson long enough to exceed 2,500 total spoken characters; interrupt with a clarification, then ask to continue, repeat the step, restart a new checkpointed lesson, and end voice verbally. If speech fails, check that the microphone stays available and collect the `[speech-provider]`, `[speech]` and `[voice-output]` diagnostics with request IDs. Composer layout and attachment-button changes are deferred.
