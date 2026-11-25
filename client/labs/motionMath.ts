import type { MotionConfig } from '../../shared/types/InteractiveShape'

const radians = (degrees: number) => degrees * Math.PI / 180

export function motionDuration(config: MotionConfig) {
	switch (config.kind) {
		case 'projectile': return 2 * config.speed * Math.sin(radians(config.angle)) / config.gravity
		case 'free-fall': return Math.sqrt(2 * config.height / config.gravity)
		case 'pendulum': return 4 * Math.PI * Math.sqrt(config.length / config.gravity)
	}
}

/** x, y in metres and time in seconds. A pendulum's y is relative to its pivot. */
export function motionAt(config: MotionConfig, time: number) {
	const t = Math.max(0, Math.min(time, motionDuration(config)))
	if (config.kind === 'pendulum') {
		const omega = Math.sqrt(config.gravity / config.length)
		const angle = radians(config.angle) * Math.cos(omega * t)
		const angularSpeed = -radians(config.angle) * omega * Math.sin(omega * t)
		return { x: config.length * Math.sin(angle), y: -config.length * Math.cos(angle),
			speed: config.length * Math.abs(angularSpeed), t }
	}
	const vx = config.kind === 'projectile' ? config.speed * Math.cos(radians(config.angle)) : 0
	const vy = (config.kind === 'projectile' ? config.speed * Math.sin(radians(config.angle)) : 0) - config.gravity * t
	const y = config.kind === 'projectile'
		? (config.speed * Math.sin(radians(config.angle)) - 0.5 * config.gravity * t) * t
		: config.height - 0.5 * config.gravity * t * t
	return { x: vx * t, y: Math.max(0, y), speed: Math.hypot(vx, vy), t }
}
