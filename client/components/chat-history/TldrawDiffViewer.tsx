import { useMemo } from 'react'
import type { RecordsDiff, TLBinding, TLRecord, TLShape } from 'tldraw'
import { TldrawViewer } from './TldrawViewer'

export function TldrawDiffViewer({ diff }: { diff: RecordsDiff<TLRecord> }) {
	const { shapes, bindings } = useMemo(() => {
		const shapes: TLShape[] = []
		const bindings: TLBinding[] = []
		for (const record of [...Object.values(diff.added), ...Object.values(diff.updated).map(pair => pair[1])]) {
			if (record.typeName === 'shape') shapes.push(record)
			if (record.typeName === 'binding') bindings.push(record)
		}
		for (const record of Object.values(diff.removed)) {
			if (record.typeName === 'shape') shapes.push({ ...record, opacity: record.opacity / 2 })
		}
		return { shapes, bindings }
	}, [diff])
	return shapes.length ? <TldrawViewer shapes={shapes} bindings={bindings} /> : null
}
