import { createShapeId, toRichText, type Editor, type TLShapeId } from 'tldraw'
import type { EquationToken, TeachingEquation } from '../../shared/types/Teaching'

/** Keep each term addressable, and align every row at the equals sign. */
export function writeEquationRow(
	editor: Editor, lessonId: string, equationId: string,
	left: EquationToken[], right: EquationToken[], x: number, y: number
): TeachingEquation {
	const ids = [...left, ...right].map((token) => token.id)
	if (new Set(ids).size !== ids.length || ids.includes('equals')) {
		throw new Error('Equation token IDs must be unique; "equals" is reserved.')
	}
	const targets: Record<string, TLShapeId> = {}
	function create(token: EquationToken) {
		const id = createShapeId()
		editor.createShape({ id, type: 'text', x, y,
			props: { font: 'mono', size: 'm', autoSize: true, richText: toRichText(token.text) },
			meta: { lessonId, equationId, tokenId: token.id },
		})
		targets[token.id] = id
		return { id, width: editor.getShapePageBounds(id)?.w ?? 32 }
	}
	const lhs = left.map(create)
	const equals = create({ id: 'equals', text: '=' })
	const rhs = right.map(create)
	const gap = 10
	let cursor = x - 24 - lhs.reduce((sum, token) => sum + token.width + gap, 0)
	for (const token of lhs) {
		editor.updateShape({ id: token.id, type: 'text', x: cursor })
		cursor += token.width + gap
	}
	editor.updateShape({ id: equals.id, type: 'text', x: x - equals.width / 2 })
	cursor = x + equals.width / 2 + 24
	for (const token of rhs) {
		editor.updateShape({ id: token.id, type: 'text', x: cursor })
		cursor += token.width + gap
	}
	const bounds = editor.getShapesPageBounds(Object.values(targets))
	return { x, nextY: y + Math.max(76, (bounds?.h ?? 32) + 32), left, right, targets }
}

/** Explicitly apply a valid numeric operation to both sides; never move a term by magic. */
export function balancedTokens(
	equation: TeachingEquation, operation: 'add' | 'subtract' | 'multiply' | 'divide', operand: number
) {
	if (operation === 'divide' && operand === 0) throw new Error('Cannot divide both sides by zero.')
	if (operation === 'multiply' && operand === 0) throw new Error('Multiplication by zero loses the original equation.')
	const symbol = { add: '+', subtract: '−', multiply: '×', divide: '÷' }[operation]
	const suffix = `${symbol} ${operand < 0 ? `(${operand})` : operand}`
	function side(tokens: EquationToken[], name: string): EquationToken[] {
		if (operation === 'add' || operation === 'subtract') {
			const used = new Set([...equation.left, ...equation.right].map((token) => token.id))
			const previous = tokens.map((token) => {
				if (token.id !== `${name}-operation`) return token
				let id = `${name}-previous-operation`
				while (used.has(id)) id += '-previous'
				used.add(id)
				return { ...token, id }
			})
			return [...previous, { id: `${name}-operation`, text: suffix }]
		}
		return [{ id: `${name}-expression`, text: `(${tokens.map((token) => token.text).join(' ')})` },
			{ id: `${name}-operation`, text: suffix }]
	}
	return { left: side(equation.left, 'left'), right: side(equation.right, 'right') }
}
