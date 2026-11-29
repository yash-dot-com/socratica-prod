# Socratica

A visual AI tutor with an editable whiteboard. Ask a question, watch the tutor draw out the answer, and keep exploring on the same board.

**Powered by the tldraw SDK.** This project is available for local development. Production use requires a valid tldraw SDK license and an active key. [tldraw SDK license](https://tldraw.dev/community/license)

![Socratica on macOS with an editable AWS VPC diagram beside the tutor conversation](public/post1.jpeg)

*An AWS networking walkthrough on the board, with the explanation beside it.*

[Run locally](#run-locally) · [Build for macOS](#macos) · [License](#license)

## Learn on the board

- **Draw as you talk.** Ask the tutor to diagram a concept, or select part of the board and ask about it. Shapes stay editable and board references in chat take you back to the drawing.
- **Work through a lesson.** Follow a step-by-step explanation with highlighted diagrams, typeset equations, and questions that pause the lesson for your answer.
- **Try the model yourself.** Open **Explore** to add an interactive graph, projectile, free-fall, or pendulum simulation. Change a parameter or scrub time to see what happens.
- **Pick up where you left off.** Reopen your board and conversation together, or choose **Talk** to work through a lesson hands-free after configuring voice.

### A lesson in progress

| At a checkpoint | After the learner answers |
| --- | --- |
| ![Kubernetes lesson with a highlighted board diagram and a question awaiting an answer](public/post4.jpeg) | ![Kubernetes lesson with tutor feedback and a completed lesson outline](public/post5.jpeg) |

<details>
<summary>See the workspace loading screen</summary>

![Socratica’s loading skeleton for the board and conversation](public/post2.jpeg)

</details>

## Run locally

Use Node.js 22.12 or later and npm. Run these commands from a fresh clone.

```sh
npm ci
cp .dev.vars.example .dev.vars
npm run dev
```

Open [Socratica on localhost](http://localhost:5173/). You can draw right away. To use the tutor, add an Anthropic, Google, or OpenAI API key to `.dev.vars`, restart the dev server, and select the model in the composer. For the onboarding preview, open [localhost with the onboarding fragment](http://localhost:5173/#onboarding).

### macOS

Run `npm run desktop:dev` to try the desktop workspace at [127.0.0.1:17437](http://127.0.0.1:17437/). Use **Local connections** in the composer to configure a provider or connect an installed Codex or Claude Code CLI.

With Rust and the Tauri v2 CLI installed, use this command to build an unsigned macOS app for local testing.

```sh
npm run desktop:app -- --no-sign -- --locked
```

Open `src-tauri/target/release/bundle/macos/Socratica.app`. Stop any development server on port `17437` first. The bundle runs its own local Node and Cloudflare Worker processes and shuts them down when you quit. The desktop workspace and web preview store notebooks separately.

Open **Tools → Local MCP tools** to inspect and run tools from configured local servers. Choose **Attach result** to add a result to your draft. The result goes to the selected tutor provider when you send that draft.

## Developer notes

| Area | Code |
| --- | --- |
| Workspace, canvas, and lesson playback | [`client/`](client/) |
| Tutor streaming and system prompts | [`worker/`](worker/) |
| Shared actions and data schemas | [`shared/`](shared/) |
| macOS window and local runtime | [`src-tauri/`](src-tauri/) |

See [lesson playback](docs/TEACHING.md), [hands-free setup](docs/HANDS_FREE.md), and [workspace UI](docs/UI.md) for more detail. The agent extension guide is in the [upstream tldraw starter README](https://github.com/tldraw/agent-template/blob/96859d4ed25eb762ed398cd669fffdcad1a88114/README.md).

## License

Socratica is based on the tldraw agent starter. See the [Socratica repository license](LICENSE) and the [original starter license](LICENSE.md). The tldraw SDK is governed by its own license.

The SDK can run in local development without a production key. To deploy Socratica in production, obtain a tldraw license that covers your use and set `VITE_TLDRAW_LICENSE_KEY` before building. [tldraw license terms](https://tldraw.dev/community/license) · [Key setup](https://tldraw.dev/sdk-features/license-key)
