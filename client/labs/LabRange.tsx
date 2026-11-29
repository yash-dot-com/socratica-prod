import { Slider } from '../components/ui/slider'

export function LabRange({ label, unit = '', value, min, max, step, onChange, onCommit }: {
	label: string; unit?: string; value: number; min: number; max: number; step: number | 'any'
	onChange(value: number): void; onCommit?(value: number): void
}) {
	return <div className="lab-range">
		<span>{label}</span>
		<Slider min={min} max={max} step={step === 'any' ? (max - min) / 1000 : step}
			largeStep={step === 'any' ? (max - min) / 10 : step * 10} value={value}
			getAriaLabel={() => label} onValueChange={(next) => { if (typeof next === 'number') onChange(next) }}
			onValueCommitted={(next) => { if (typeof next === 'number') onCommit?.(next) }} />
		<span className="lab-value">{Number(value.toFixed(2))}{unit ? ` ${unit}` : ''}</span>
	</div>
}
