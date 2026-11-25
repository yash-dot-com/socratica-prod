import { createInterface } from 'node:readline'

let initialized = false
for await (const line of createInterface({ input: process.stdin })) {
	const message = JSON.parse(line)
	const respond = result => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }) + '\n')
	switch (message.method) {
		case 'initialize':
			respond({ protocolVersion: message.params.protocolVersion, capabilities: { tools: {} } })
			break
		case 'notifications/initialized':
			initialized = true
			break
		case 'tools/list':
			if (initialized) respond({ tools: [{ name: 'echo', inputSchema: { type: 'object' } }] })
			break
		case 'tools/call':
			if (initialized) respond({ content: [{ type: 'text', text: message.params.arguments.text }],
				providerKeyInherited: Object.hasOwn(process.env, 'ANTHROPIC_API_KEY') })
			break
	}
}
