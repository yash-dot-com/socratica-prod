import { PencilEdit02Icon } from '@hugeicons/core-free-icons'
import { memo, useDeferredValue, useLayoutEffect, useMemo, useRef } from 'react'
import { isRecordsDiffEmpty, squashRecordDiffs, type RecordsDiff, type TLRecord } from 'tldraw'
import type { ChatHistoryActionItem } from '../../../shared/types/ChatHistoryItem'
import type { SavedLesson, TeachingOperationFrame } from '../../../shared/types/Teaching'
import { useAgent } from '../../agent/TldrawAgentAppProvider'
import { Activity, QueueStep } from '../ai-elements/activity'
import { Trace } from '../ui/trace'
import { TldrawDiffViewer } from './TldrawDiffViewer'
import { getActionInfo } from './getActionInfo'

const drawingTools = new Set(['create', 'update', 'move', 'pen', 'label', 'delete', 'resize',
	'align', 'distribute', 'stack', 'rotate', 'place', 'sendToBack', 'bringToFront', 'clear'])

export function isDrawingStep({ action, diff }: ChatHistoryActionItem) {
	return action._type === 'review' || (drawingTools.has(action._type ?? '') &&
		(!action.complete || (diff && !isRecordsDiffEmpty(diff))))
}

type Step = { title: string; complete: boolean; diff?: RecordsDiff<TLRecord>; frame?: TeachingOperationFrame }

export const ChatHistoryGroupWithDiff = memo(function ChatHistoryGroupWithDiff({ items, loading }: {
	items: ChatHistoryActionItem[]
	loading: boolean
}) {
	const agent = useAgent()
	const steps = items.map(({ action, diff }) => {
		const title = action._type === 'review' ? action.intent || 'Review the board'
			: getActionInfo(action, agent).description || action._type || 'Draw'
		return { title, complete: action.complete, diff }
	})
	return <DrawingSteps steps={steps} running={loading} />
}, (a, b) => a.loading === b.loading && a.items.length === b.items.length && a.items.every((item, i) => item === b.items[i]))

// Lesson playback bypasses chat actions. Use recorded operations, never future plan steps.
export const LessonDrawingSteps = memo(function LessonDrawingSteps({ record }: { record: SavedLesson }) {
	const state = record.replayState ?? record.state
	const steps: Step[] = []
	for (const step of state.plan.steps) {
		step.operations.forEach((operation, index) => {
			if (state.sourceLessonId && (state.plan.steps[state.stepIndex] === step
				? index >= state.operationIndex : !state.presentedSteps.includes(step.id))) return
			const frame = state.operationFrames?.[`${step.id}:${index}`]
			if (!frame?.addedIds.length) return
			const count = frame.addedIds.length
			const title = operation.type === 'draw' ? `Draw ${count} ${count === 1 ? 'shape' : 'shapes'}`
				: operation.type === 'balance-equation' ? 'Balance equation' : 'Write equation'
			steps.push({ title: `${title} · ${step.intent}`, complete: true, frame })
		})
	}
	return steps.length ? <DrawingSteps steps={steps} record={record}
		running={state.status === 'playing' && state.phase === 'board'} /> : null
})

function DrawingSteps({ steps, running, record }: { steps: Step[]; running: boolean; record?: SavedLesson }) {
	const last = steps.at(-1)!
	return <div className="drawing-steps">
		<Activity icon={PencilEdit02Icon} title={running ? last.title : 'Drawing steps'}
			description={String(steps.length)} status={running ? 'running' : undefined}>
			<DrawingDetails steps={steps} running={running} record={record} />
		</Activity>
	</div>
}

// Activity mounts its contents only when expanded. No editor or shape snapshots for closed turns.
function DrawingDetails({ steps, running, record }: { steps: Step[]; running: boolean; record?: SavedLesson }) {
	const { editor } = useAgent()
	const list = useRef<HTMLDivElement>(null)
	const following = useRef(true)
	// The list opens at the end. Paint the latest rows before mounting older ones.
	const firstRow = useDeferredValue(0, Math.max(0, steps.length - 8))
	useLayoutEffect(() => {
		const element = list.current
		if (element && following.current) element.scrollTop = element.scrollHeight
	}, [steps, firstRow])
	const diff = useMemo(() => {
		if (!record) return squashRecordDiffs(steps.flatMap(step => step.complete && step.diff ? [step.diff] : []))
		const board = record.replayState ? undefined : record.board
		const saved = new Map(board?.shapes.map(shape => [shape.id, shape]))
		const result: RecordsDiff<TLRecord> = { added: {}, updated: {}, removed: {} }
		for (const step of steps) {
			for (const id of step.frame?.addedIds ?? []) {
				const shape = saved.get(id) ?? editor.getShape(id)
				if (shape) result.added[id] = shape
				if (!board && shape?.type === 'arrow') {
					for (const binding of editor.getBindingsFromShape(id, 'arrow')) result.added[binding.id] = binding
				}
			}
		}
		for (const binding of board?.bindings ?? []) result.added[binding.id] = binding
		return result
	}, [steps, record, editor])
	return <div className="drawing-details">
		{!isRecordsDiffEmpty(diff) && <TldrawDiffViewer diff={diff} />}
		<div className="drawing-step-list" ref={list} onScroll={({ currentTarget: el }) => {
			following.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 2
		}}>
			<Trace>{steps.slice(firstRow).map((step, index) => <QueueStep key={firstRow + index} title={step.title}
				status={step.complete ? 'done' : running ? 'running' : 'pending'} />)}</Trace>
		</div>
	</div>
}
