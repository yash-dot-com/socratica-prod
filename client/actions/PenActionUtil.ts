import { b64Vecs, TLDrawShapeSegment, TLShapeId, Vec, VecModel } from 'tldraw'
import { asColor } from '../../shared/format/FocusedColor'
import { convertFocusedFillToTldrawFill } from '../../shared/format/FocusedFill'
import { PenAction } from '../../shared/schema/AgentActionSchemas'
import { Streaming } from '../../shared/types/Streaming'
import { getDiagramDrawingStyle } from '../../shared/types/StudyPreferences'
import { AgentHelpers } from '../AgentHelpers'
import { readStudyPreferences } from '../notebooks/studyPreferences'
import { AgentActionUtil, registerActionUtil } from './AgentActionUtil'

export const PenActionUtil = registerActionUtil(
	class PenActionUtil extends AgentActionUtil<PenAction> {
		static override type = 'pen' as const

		override getInfo(action: Streaming<PenAction>) {
			return {
				icon: 'pencil' as const,
				description: action.intent ?? '',
			}
		}

		override sanitizeAction(action: Streaming<PenAction>, helpers: AgentHelpers) {
			if (!action.points) return action

			// Ensure the shape has a unique ID
			action.shapeId = helpers.ensureShapeIdIsUnique(action.shapeId)

			// Don't include the final point if we're still streaming.
			// Its numbers might be incomplete.
			const points = action.complete ? action.points : action.points.slice(0, -1)

			// This is a complex action for the model, so validate the data it gives us
			const validPoints = points
				.map((point) => helpers.ensureValueIsVec(point))
				.filter((v) => v !== null)

			action.points = validPoints
			action.closed = helpers.ensureValueIsBoolean(action.closed) ?? false
			action.fill = helpers.ensureValueIsFocusedFill(action.fill) ?? 'none'

			return action
		}

		override applyAction(action: Streaming<PenAction>, helpers: AgentHelpers) {
			if (!action.points) return
			if (action.points.length === 0) return

			if (!action.shapeId) return
			if (action.points.length > 4096) throw new Error('This pen stroke has too many source points. Draw it in smaller strokes.')
			const shapeId = `shape:${action.shapeId}` as TLShapeId

			action.points = action.points.map((point) => helpers.removeOffsetFromVec(point))

			if (action.closed) {
				const firstPoint = action.points[0]
				action.points.push(firstPoint)
			}

			const minX = action.points.reduce((min, point) => Math.min(min, point.x), Infinity)
			const minY = action.points.reduce((min, point) => Math.min(min, point.y), Infinity)
			const distances = action.points.slice(1).map((point, index) => Vec.Dist(action.points![index], point))
			const totalDistance = distances.reduce((sum, distance) => sum + distance, 0)
			if (!Number.isFinite(totalDistance)) throw new Error('This pen stroke has invalid coordinates.')

			const points: VecModel[] = []
			// Preserve source points and endpoints; adapt only collinear interpolation density.
			// A malformed long segment must not allocate millions of intermediate points.
			const interpolationBudget = 8192 - action.points.length
			const maxDistanceBetweenPoints = Math.max(action.style === 'smooth' ? 10 : 2,
				totalDistance / interpolationBudget)
			let remaining = interpolationBudget
			for (let i = 0; i < action.points.length - 1; i++) {
				const point = action.points[i]
				const nextPoint = action.points[i + 1]
				points.push(point)
				const numPointsToAdd = Math.min(remaining, Math.floor(distances[i] / maxDistanceBetweenPoints))
				remaining -= numPointsToAdd
				for (let j = 0; j < numPointsToAdd; j++) {
					points.push(Vec.Lrp(point, nextPoint, (j + 1) / (numPointsToAdd + 1)))
				}
			}
			points.push(action.points[action.points.length - 1])

			// Require at least 2 points to draw a line
			if (points.length <= 1) {
				return
			}

			const diagrams = readStudyPreferences()?.diagrams
			const dash = action.dash ?? getDiagramDrawingStyle(diagrams).dash
			const taper = dash === 'draw' && action.style === 'smooth' && !action.closed
			let distance = 0
			const segmentPoints = points.map((point, index) => {
				if (index > 0) distance += Vec.Dist(points[index - 1], point)
				// A marker touches down and lifts lightly. Keep the model's path and endpoints exact.
				const pressure = taper ? .45 + .3 * Math.max(0, Math.min(1, distance / 14, (totalDistance - distance) / 14)) : .75
				return { x: point.x - minX, y: point.y - minY, z: pressure }
			})
			const base64Points = b64Vecs.encodePoints(segmentPoints)

			const segments: TLDrawShapeSegment[] = [
				{
					type: 'free',
					path: base64Points,
				},
			]

			this.editor.createShape({
				id: shapeId,
				type: 'draw',
				x: minX,
				y: minY,
				isLocked: !action.complete,
				meta: diagrams === 'clean' ? {} : { tutorInk: true },
				props: {
					color: asColor(action.color ?? (diagrams === 'clean' ? 'black' : 'blue')),
					fill: convertFocusedFillToTldrawFill(action.fill ?? 'none'),
					dash,
					size: 's',
					segments,
					isComplete: action.complete,
					isClosed: action.closed,
					isPen: true,
				},
			})
		}
	}
)
