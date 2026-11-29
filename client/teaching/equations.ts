import { createShapeId, toRichText, type Editor, type TLShapeId } from 'tldraw'
import type { EquationToken, TeachingEquation } from '../../shared/types/Teaching'

import type { MathShape } from '../../shared/types/MathShape'
import { typesetMath, type TypesetMath } from '../math/typeset'

import { clearLessonText, visibleLabelBounds } from './placement'

export type PreparedEquationRow = ReadonlyMap<string, TypesetMath>

export async function prepareEquationRow(left: EquationToken[], right: EquationToken[]): Promise<PreparedEquationRow> {
	const math = [...left, ...right].some((token) => !!token.latex)
	const equals: EquationToken = { id: 'equals', text: '=', ...(math ? { latex: '=' } : {}) }
	const tokens = [...left, equals, ...right].filter((token) => !!token.latex)
	return new Map(await Promise.all(tokens.map(async (token) =>
		[token.id, await typesetMath(token.latex!, 28, token.text)] as const)))
}

/** Keep semantic IDs and align typeset tokens on their mathematical baseline. */
export function writeEquationRow(
	editor: Editor, lessonId: string, equationId: string,
	left: EquationToken[], right: EquationToken[], x: number, y: number,
	prepared: PreparedEquationRow = new Map()
): TeachingEquation {
	const ids = [...left, ...right].map((token) => token.id)
	if (new Set(ids).size !== ids.length || ids.includes('equals')) {
		throw new Error('Equation token IDs must be unique; "equals" is reserved.')
	}
	const targets: Record<string, TLShapeId> = {}
	function create(token: EquationToken) {
		const id = createShapeId()
		const meta = { lessonId, equationId, tokenId: token.id, note: token.text }
		let baseline: number
		if (token.latex) {
			const math = prepared.get(token.id)
			if (!math) throw new Error('The equation must finish typesetting before it is placed.')
			editor.createShape<MathShape>({ id, type: 'math', x, y, meta,
				props: { latex: token.latex, text: token.text, fontSize: 28, color: 'black',
					w: math.width, h: math.height, autoSize: true } })
			baseline = math.baseline
		} else {
			editor.createShape({ id, type: 'text', x, y, meta,
				props: { font: 'mono', size: 'm', autoSize: true, richText: toRichText(token.text) } })
			baseline = (editor.getShapePageBounds(id)?.h ?? 32) * 0.75
		}
		targets[token.id] = id
		return { id, width: editor.getShapePageBounds(id)?.w ?? 32, baseline }
	}
	const lhs = left.map(create)
	const equals = create({ id: 'equals', text: '=', ...(prepared.has('equals') ? { latex: '=' } : {}) })
	const rhs = right.map(create)
	const rowBaseline = Math.max(...[...lhs, equals, ...rhs].map((token) => token.baseline))
	const gap = 10
	function position(token: { id: TLShapeId; baseline: number }, atX: number) {
		const shape = editor.getShape(token.id)!
		editor.updateShape({ id: token.id, type: shape.type, x: atX, y: y + rowBaseline - token.baseline })
	}
	let cursor = x - equals.width / 2 - 24 - lhs.reduce((sum, token) => sum + token.width + gap, 0)
	for (const token of lhs) {
		position(token, cursor)
		cursor += token.width + gap
	}
	position(equals, x - equals.width / 2)
	cursor = x + equals.width / 2 + 24
	for (const token of rhs) {
		position(token, cursor)
		cursor += token.width + gap
	}
	const rowIds = Object.values(targets)
	y += clearLessonText(editor, rowIds, visibleLabelBounds(editor, new Set(rowIds)))
	const bounds = editor.getShapesPageBounds(rowIds)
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
	const math = [...equation.left, ...equation.right].some((token) => !!token.latex)
	const latexOperand = operand < 0 ? `\\left(${operand}\\right)` : String(operand)
	const latexSymbol = { add: '+', subtract: '-', multiply: '\\times', divide: '\\div' }[operation]
	const latexSuffix = `${latexSymbol} ${latexOperand}`
	const escapeText = (text: string) => text.replace(/[\\{}%$&#_^~]/g, (character) => `\\${character}`)
	const asLatex = (token: EquationToken) => token.latex ?? `\\text{${escapeText(token.text)}}`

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
			return [...previous, { id: `${name}-operation`, text: suffix, ...(math ? { latex: latexSuffix } : {}) }]
		}
		return [{ id: `${name}-expression`, text: `(${tokens.map((token) => token.text).join(' ')})`,
			...(math ? { latex: `\\left(${tokens.map(asLatex).join(' ')}\\right)` } : {}) },
			{ id: `${name}-operation`, text: suffix, ...(math ? { latex: latexSuffix } : {}) }]
	}
	return { left: side(equation.left, 'left'), right: side(equation.right, 'right') }
}
