type Evaluate = (x: number, a: number) => number
const functions = {
	sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs,
	exp: Math.exp, ln: Math.log, log: Math.log10,
} as const
const unsupported = 'Use functions of x, like x^2 or sin(x).'

/** Parse a small arithmetic language. Equations never become executable JavaScript. */
export function compileExpression(input: string): { evaluate: Evaluate; usesParameter: boolean } {
	if (input.length > 140) throw new Error('Use an equation with at most 140 characters.')
	const source = input.trim().toLowerCase().replace(/^y\s*=\s*/, '')
		.replaceAll('−', '-').replaceAll('×', '*').replaceAll('÷', '/').replaceAll('²', '^2').replaceAll('³', '^3')
	const tokens = source.match(/\d+(?:\.\d*)?(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[a-z]+|π|\S/g) ?? []
	if (!tokens.length || tokens.length > 100) throw new Error(unsupported)
	let index = 0
	let usesParameter = false
	const peek = () => tokens[index]
	const take = (token: string) => { if (peek() !== token) return false; index++; return true }

	function primary(): Evaluate {
		if (take('(')) {
			const expression = sum()
			if (!take(')')) throw new Error('Close the parentheses.')
			return expression
		}
		const token = tokens[index++]
		if (token === 'x') return (x) => x
		if (token === 'a') { usesParameter = true; return (_x, a) => a }
		if (token === 'pi' || token === 'π') return () => Math.PI
		if (token === 'e') return () => Math.E
		if (token && /^\.?\d/.test(token)) {
			const value = Number(token)
			if (!Number.isFinite(value)) throw new Error('Use a smaller number.')
			return () => value
		}
		if (token && Object.hasOwn(functions, token)) {
			const fn = functions[token as keyof typeof functions]
			if (!take('(')) throw new Error(`Use parentheses after ${token}.`)
			const arg = sum()
			if (!take(')')) throw new Error('Close the parentheses.')
			return (x, a) => fn(arg(x, a))
		}
		throw new Error(unsupported)
	}

	function unary(): Evaluate {
		if (take('+')) return unary()
		if (take('-')) { const next = unary(); return (x, a) => -next(x, a) }
		const base = primary()
		if (!take('^')) return base
		const exponent = unary()
		return (x, a) => base(x, a) ** exponent(x, a)
	}

	function product(): Evaluate {
		let result = unary()
		while (peek() === '*' || peek() === '/' || peek() === '(' || /^[a-zπ]/.test(peek() ?? '')) {
			const divide = take('/')
			if (!divide) take('*')
			const left = result
			const right = unary()
			result = (x, a) => divide ? left(x, a) / right(x, a) : left(x, a) * right(x, a)
		}
		return result
	}

	function sum(): Evaluate {
		let result = product()
		while (peek() === '+' || peek() === '-') {
			const subtract = take('-')
			if (!subtract) take('+')
			const left = result
			const right = product()
			result = (x, a) => subtract ? left(x, a) - right(x, a) : left(x, a) + right(x, a)
		}
		return result
	}

	const evaluate = sum()
	if (index !== tokens.length) throw new Error(unsupported)
	return { evaluate, usesParameter }
}

export function plotSamples(evaluate: Evaluate, a: number, domain: { xMin: number; xMax: number; yMin: number; yMax: number }) {
	const span = domain.yMax - domain.yMin
	const count = 360
	const samples: ({ x: number; y: number } | null)[] = []
	let previous: { x: number; y: number } | null = null
	for (let i = 0; i <= count; i++) {
		const x = domain.xMin + (domain.xMax - domain.xMin) * i / count
		const y = evaluate(x, a)
		if (!Number.isFinite(y) || y > domain.yMax + span * 4 || y < domain.yMin - span * 4) {
			samples.push(null)
			previous = null
			continue
		}
		if (previous && Math.abs(y - previous.y) > span * 0.02 && isJumpDiscontinuity(evaluate, a, previous, { x, y }, span)) {
			samples.push(null)
		}
		previous = { x, y }
		samples.push(previous)
	}
	return samples
}

/**
 * Tell a jump discontinuity apart from a steep but continuous curve.
 *
 * Bisect the interval between the two samples, always following the half
 * with the larger change in y. On a continuous curve that change shrinks
 * towards zero as the interval narrows, however steep the curve is. At a
 * jump it stays at the size of the jump, because one half always straddles
 * the discontinuity. A non-finite midpoint (for example exactly on the
 * jump) also counts as a discontinuity.
 */
function isJumpDiscontinuity(
	evaluate: Evaluate,
	a: number,
	left: { x: number; y: number },
	right: { x: number; y: number },
	span: number
) {
	let start = left
	let end = right
	for (let i = 0; i < 10; i++) {
		const middleX = (start.x + end.x) / 2
		const middleY = evaluate(middleX, a)
		if (!Number.isFinite(middleY)) return true
		const middle = { x: middleX, y: middleY }
		if (Math.abs(middleY - start.y) >= Math.abs(end.y - middleY)) {
			end = middle
		} else {
			start = middle
		}
	}
	return Math.abs(end.y - start.y) > span * 0.02
}

export function axisTicks(min: number, max: number, count = 7) {
	const rough = (max - min) / count
	const power = 10 ** Math.floor(Math.log10(rough))
	const step = ([1, 2, 5, 10].find((multiplier) => multiplier * power >= rough) ?? 10) * power
	const first = Math.ceil(min / step)
	const last = Math.floor(max / step)
	return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(8)))
}
