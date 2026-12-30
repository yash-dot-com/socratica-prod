# Socratica in your browser

Use Node.js 22.12 or newer with npm and a modern browser. No native Socratica app or Rust toolchain is needed. The first launch downloads the web workspace and the platform-specific workerd runtime through npm.

## Quick start

Install Socratica in your project and open the whiteboard.

```sh
npm install socratica
npx socratica
```

For a one-time launch, run `npx --yes socratica`. If you prefer a global command, run `npm install -g socratica`, then `socratica`. The website also serves a standalone package at `/socratica.tgz`.

The first launch may take a few minutes. The launcher opens your default browser after the server is ready. If no tab opens, use the printed URL. Keep the terminal open and press Ctrl+C to stop. To return, rerun the command in the same browser profile. By default the launcher tries 127.0.0.1 ports 17438 through 17448 in order. If it chooses another port, append `--port` and that number next time to reopen the same chats.

## Options for agents and terminals

Choose **Copy prompt** on the site for a local coding agent, or read the site’s `/llms.txt`. Add these flags after `npx socratica`.

| Option | Behavior |
| --- | --- |
| `--no-open` | Print the address and leave the browser closed. |
| `--json` | Keep serving and print one ready event on stdout, for example `{"status":"ready","url":"http://127.0.0.1:17438/"}`. No browser opens. |
| `--port 17439` | Require that exact port. Fail if it is already in use. |
| `--help` | Print available options and exit. |

Run the launcher in a persistent terminal. Wait for the ready event before opening its loopback URL on the same computer. Keep sign-in and API keys out of agent prompts.

## Storage and tutors

Chats and boards are saved in your browser profile for that exact address and port. They stay separate from the installed app and other browsers. Clearing site data removes them. Local settings and saved API keys are stored in files under `~/.socratica/browser`. Keep these files private. The server listens on loopback only.

Open Settings in the Chats sidebar to connect a tutor, then choose it in the model menu. You only need the provider you plan to use.

- Codex uses the local Codex CLI. Sign in using `codex login`.
- Claude Code uses the local Claude CLI with an Anthropic API key.
- Antigravity uses the local `agy` CLI with ACP and image support. Run `agy` to sign in, then connect Antigravity in Socratica. Web search is unavailable with this adapter.
- OpenAI, Anthropic and Google API keys can also be configured directly.

Local CLIs must be executable on your PATH. On Windows use native executables. Tutor requests, including relevant chat and board context, go to your selected provider. A local launcher does not make inference offline.

This distribution includes the tldraw SDK. See the included license files.
