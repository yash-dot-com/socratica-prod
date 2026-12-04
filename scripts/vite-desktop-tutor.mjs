import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createCliConnectionStore } from './desktop-settings.mjs'
import { tmpdir } from 'node:os'
import { createDesktopClaude } from './desktop-claude.mjs'
import { createDesktopCodex } from './desktop-codex.mjs'
import { createDesktopTutorHandler } from './desktop-tutor.mjs'
import { localConnections, readDevKeys } from './vite-local-connections.mjs'

export function desktopTutorDev() {
	const token = randomBytes(32).toString('hex')
	const vars = { DESKTOP_TUTOR_TOKEN: token }
	const cliConnections = createCliConnectionStore(fileURLToPath(new URL('../.wrangler/state/socratica/', import.meta.url)))
	const tutors = {
		codex: createDesktopCodex(tmpdir()),
		claude: createDesktopClaude(async () => (await readDevKeys()).ANTHROPIC_API_KEY),
	}
	return {
		plugin: localConnections({
			...tutors, cliConnections, tutor: createDesktopTutorHandler(token, tutors, cliConnections),
			setDevOrigin(origin) { vars.DESKTOP_TUTOR_DEV_ORIGIN = origin },
		}),
		vars,
	}
}
