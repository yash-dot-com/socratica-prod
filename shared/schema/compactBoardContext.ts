import type { ChatHistoryItem } from '../types/ChatHistoryItem'

// Only the model's input uses rows. Keep the editor, saved records and the
// response schema unchanged. Never conflate a missing field with an empty one.
const minimumRows = 8

export function boardRows(records: readonly object[]): string | undefined {
	if (records.length < minimumRows) return
	const fields = Object.keys(records[0])
	const rows = []
	for (const record of records) {
		if (Object.keys(record).length !== fields.length || fields.some(key => !Object.hasOwn(record, key))) return
		const row = fields.map(key => record[key as keyof typeof record])
		if (row.some(value => value === undefined)) return
		rows.push(row)
	}
	return JSON.stringify({ fields, rows })
}

// A long uniform run is smallest without a layout ID. For interleaved
// shapes, share field names per layout and keep the original drawing order.
export function createGroup(history: ChatHistoryItem[], start: number) {
	const rows: unknown[][] = []
	const fieldsByLayout: Record<string, string[]> = {}
	const layouts = new Map<string, string>()
	for (let i = start; i < history.length; i++) {
		const item = history[i]
		if (item.type !== 'action' || !item.action.complete || item.action._type !== 'create') break
		const { _type, complete, time, shape, intent, ...extra } = item.action
		if (!shape || typeof shape !== 'object' || typeof intent !== 'string' || 'intent' in shape || Object.keys(extra).length) break
		const keys = Object.keys(shape)
		const signature = JSON.stringify([...keys].sort())
		let layout = layouts.get(signature)
		if (!layout) {
			if (layouts.size === 1 && rows.length >= minimumRows) break
			layout = 'L' + layouts.size
			layouts.set(signature, layout)
			fieldsByLayout[layout] = [...keys, 'intent']
		}
		const values = fieldsByLayout[layout].map(key => key === 'intent' ? intent : shape[key as keyof typeof shape])
		if (values.some(value => value === undefined)) break
		rows.push([layout, ...values])
	}
	if (rows.length < minimumRows) return
	const mixed = layouts.size > 1
	const table = mixed ? { fieldsByLayout, rows } : { fields: fieldsByLayout.L0, rows: rows.map(row => row.slice(1)) }
	const guide = mixed ? ' First value selects fieldsByLayout for the remaining values.' : ''
	return {
		count: rows.length,
		text: '[PAST CREATE ACTIONS in order, one per row.' + guide +
			' Last field is action intent, all other fields belong to shape]: ' + JSON.stringify(table),
	}
}
