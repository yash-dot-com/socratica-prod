import { useId } from 'react'

export function LabRange({ label, unit = '', value, min, max, step, onChange, onCommit }: {
	label: string; unit?: string; value: number; min: number; max: number; step: number | 'any'
	onChange(value: number): void; onCommit?(): void
}) {
	const id = useId()
	return <label className="lab-range" htmlFor={id}>
		<span>{label}</span>
		<input id={id} type="range" min={min} max={max} step={step} value={value}
			onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
			onPointerUp={onCommit} onKeyUp={onCommit} onBlur={onCommit} />
		<span className="lab-value">{Number(value.toFixed(2))}{unit ? ` ${unit}` : ''}</span>
	</label>
}
