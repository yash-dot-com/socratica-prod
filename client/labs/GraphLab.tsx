import { Minus, Plus, X } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import type { GraphConfig } from '../../shared/types/InteractiveShape'
import { axisTicks, compileExpression, plotSamples } from './graphMath'
import { LabRange } from './LabRange'

const colors = ['#3157a1', '#087264', '#964918']
const linePatterns = [undefined, '8 4', '2 5']
type Curve = { formula: string; graph?: ReturnType<typeof compileExpression>; error?: string }
const W = 468, H = 224
const left = 38, right = W - 17, top = 10, bottom = H - 24
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
const format = (n: number) => Number.isFinite(n) ? Number(n.toPrecision(4)).toString() : 'undefined'

function compileCurves(formulas: string[]): Curve[] {
	return formulas.map((formula) => {
		try { return { formula, graph: compileExpression(formula) } }
		catch (error) { return { formula, error: error instanceof Error ? error.message : 'Check the equation.' } }
	})
}

export function GraphPlot({ config, curves, a, trace }: { config: GraphConfig; curves?: Curve[]; a?: number; trace?: number }) {
	const clip = useId()
	const parameter = a ?? config.a
	const { xMin, xMax, yMin, yMax } = config
	const { getX, getY } = useMemo(() => ({
		getX: (x: number) => left + (x - xMin) / (xMax - xMin) * (right - left),
		getY: (y: number) => bottom - (y - yMin) / (yMax - yMin) * (bottom - top),
	}), [xMin, xMax, yMin, yMax])
	const xs = axisTicks(config.xMin, config.xMax)
	const ys = axisTicks(config.yMin, config.yMax)
	const plots = useMemo(() => (curves ?? compileCurves(config.expressions)).map((curve) => {
		if (!curve.graph) return null
		let started = false
		const path = plotSamples(curve.graph.evaluate, parameter, config).map((sample) => {
			if (!sample) { started = false; return '' }
			const command = started ? 'L' : 'M'
			started = true
			return `${command}${getX(sample.x).toFixed(1)},${getY(sample.y).toFixed(1)}`
		}).join(' ')
		return { path, evaluate: curve.graph.evaluate }
	}), [config, curves, parameter, getX, getY])
	return <svg className="lab-drawing" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img"
		aria-label={`Coordinate graph of ${config.expressions.join(', ')}`}>
		<defs><clipPath id={clip}><rect x={left} y={top} width={right - left} height={bottom - top} /></clipPath></defs>
		<rect x={left} y={top} width={right - left} height={bottom - top} fill="#fcfcfb" stroke="#dce2e8" />
		<g stroke="#e5e9ee" fill="#4c5868" fontSize={10} fontFamily="system-ui">
			{xs.map((x) => <g key={x}><path d={`M${getX(x)} ${top}V${bottom}`} /><text stroke="none" x={getX(x)} y={bottom + 14} textAnchor="middle">{x}</text></g>)}
			{ys.map((y) => <g key={y}><path d={`M${left} ${getY(y)}H${right}`} /><text stroke="none" x={left - 5} y={getY(y) + 3} textAnchor="end">{y}</text></g>)}
		</g>
		<g clipPath={`url(#${clip})`}>
			<path d={`M${left} ${getY(0)}H${right}M${getX(0)} ${top}V${bottom}`} fill="none" stroke="#667587" strokeWidth={1.2} />
			{trace !== undefined && <path d={`M${getX(trace)} ${top}V${bottom}`} stroke="#778495" strokeDasharray="4 4" />}
			{plots.map((plot, index) => {
				if (!plot) return null
				const atTrace = trace === undefined ? NaN : plot.evaluate(trace, parameter)
				return <g key={index}>
					<path d={plot.path} stroke={colors[index]} strokeDasharray={linePatterns[index]} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
					{trace !== undefined && Number.isFinite(atTrace) && <circle cx={getX(trace)} cy={getY(atTrace)} r={4} stroke="#fff" fill={colors[index]} />}
				</g>
			})}
		</g>
		<text x={right + 7} y={bottom + 13} fontSize={11} fill="#4e4560">x</text>
		<text x={left - 5} y={8} fontSize={11} fill="#4e4560">y</text>
	</svg>
}

export function GraphLab({ config, onSave }: { config: GraphConfig; onSave(config: GraphConfig): void }) {
	const [formulas, setFormulas] = useState(config.expressions)
	const [a, setA] = useState(config.a)
	const [trace, setTrace] = useState<number>(() => clamp(0, config.xMin, config.xMax))
	useEffect(() => setFormulas(config.expressions), [config.expressions])
	useEffect(() => setA(config.a), [config.a])
	const curves = useMemo(() => compileCurves(formulas), [formulas])
	const x = clamp(trace, config.xMin, config.xMax)
	const save = (expressions: string[]) => {
		if (expressions.some((expression) => !expression.trim())) return
		if (compileCurves(expressions).some((curve) => curve.error)) return
		onSave({ ...config, expressions, a })
	}
	const zoom = (scale: number) => {
		const xMid = (config.xMin + config.xMax) / 2
		const yMid = (config.yMin + config.yMax) / 2
		const xRadius = Math.max(.06, (config.xMax - config.xMin) * scale / 2)
		const yRadius = Math.max(.06, (config.yMax - config.yMin) * scale / 2)
		onSave({ ...config, xMin: Math.max(-1000, xMid - xRadius), xMax: Math.min(1000, xMid + xRadius),
			yMin: Math.max(-1000, yMid - yRadius), yMax: Math.min(1000, yMid + yRadius) })
	}

	return <>
		<GraphPlot config={config} curves={curves} a={a} trace={x} />
		<div className="lab-controls">
			<div className="lab-equations">
				{curves.map(({ formula, error }, index) => <div className="lab-equation" key={index}>
					<span className="lab-equation-key" aria-hidden="true" style={{ color: colors[index] }}>
						<svg width="17" height="5" viewBox="0 0 17 5"><path d="M1 2.5H16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray={linePatterns[index]} /></svg>y =
					</span>
					<input type="text" spellCheck={false} autoComplete="off" maxLength={140} aria-label={`Equation ${index + 1}`} aria-invalid={!!error}
						value={formula} onChange={(event) => setFormulas(formulas.map((value, i) => i === index ? event.target.value : value))}
						onBlur={() => save(formulas)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
					{formulas.length > 1 && <button type="button" aria-label={`Remove equation ${index + 1}`} onClick={() => {
						const next = formulas.filter((_, i) => index !== i)
						setFormulas(next); save(next)
					}}><X /></button>}
				</div>)}
			</div>
			<div className="lab-graph-actions">
				<button type="button" aria-disabled={formulas.length >= 3} onClick={() => {
					if (formulas.length >= 3) return
					const next = [...formulas, 'x']
					setFormulas(next); save(next)
				}}><Plus /> Equation</button>
				<span className="lab-zoom">
					<button type="button" aria-label="Zoom graph out" onClick={() => zoom(1.5)}><Minus /></button>
					<button type="button" aria-label="Zoom graph in" onClick={() => zoom(2 / 3)}><Plus /></button>
				</span>
			</div>
			{curves.some((curve) => curve.graph?.usesParameter) && <LabRange label="Change a" min={-10} max={10} step={.1} value={a} onChange={setA} onCommit={() => save(formulas)} />}
			<LabRange label="Trace x" min={config.xMin} max={config.xMax} step={(config.xMax - config.xMin) / 200} value={x} onChange={setTrace} />
			<p className="lab-graph-value">{curves.find((curve) => curve.error)?.error
				?? curves.map((curve, i) => curve.graph && <span key={i} style={{ color: colors[i] }}>y = {format(curve.graph.evaluate(x, a))}</span>)}</p>
		</div>
	</>
}
