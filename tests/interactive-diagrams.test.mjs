import test from 'node:test'
import assert from 'node:assert/strict'
import { compileExpression, plotSamples, axisTicks } from '../client/labs/graphMath.ts'
import { motionAt, motionDuration } from '../client/labs/motionMath.ts'
import { DEFAULT_GRAPH, DEFAULT_MOTIONS, DEFAULT_SPHERE, InteractiveConfigSchema } from '../shared/types/InteractiveShape.ts'

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`)

test('graphs accept the notation and adjustable parameter taught in the workspace', () => {
	const curve = compileExpression('y = a*x² + 2(x − 1)')
	assert.equal(curve.usesParameter, true)
	close(curve.evaluate(3, 2), 22)
	close(compileExpression('-x^2').evaluate(3, 1), -9)
	close(compileExpression('2^3^2').evaluate(0, 0), 512)
	close(compileExpression('sin(π / 2) + sqrt(9)').evaluate(0, 0), 4)
	close(compileExpression('2x + 1e-2').evaluate(3, 0), 6.01)
})

test('graphs reject unsupported source and keep discontinuous curves separated', () => {
	for (const source of ['x = 3', 'x < 3', 'x ; alert(1)', 'window.location', 'constructor()', 'sin x', '('.repeat(141)]) {
		assert.throws(() => compileExpression(source), source)
	}
	const samples = plotSamples(compileExpression('1/x').evaluate, 1, DEFAULT_GRAPH)
	const center = Math.floor(samples.length / 2)
	assert.equal(samples[center], null)
	assert.ok(samples.some((p) => p?.x < 0))
	assert.ok(samples.some((p) => p?.x > 0))
	assert.deepEqual(axisTicks(-9, 9), [-5, 0, 5])
})

test('interactive configurations enforce bounded axis ranges and classroom model parameters', () => {
	for (const shape of [DEFAULT_GRAPH, DEFAULT_SPHERE, ...Object.values(DEFAULT_MOTIONS)]) assert.equal(InteractiveConfigSchema.safeParse(shape).success, true)
	for (const height of [-1, 0, 1, 1.01, -1.01]) {
		assert.equal(InteractiveConfigSchema.safeParse({ ...DEFAULT_SPHERE, height }).success, Math.abs(height) <= 1)
	}
	assert.equal(InteractiveConfigSchema.safeParse({ ...DEFAULT_GRAPH, xMax: DEFAULT_GRAPH.xMin }).success, false)
	assert.equal(InteractiveConfigSchema.safeParse({ ...DEFAULT_MOTIONS.pendulum, angle: 45 }).success, false)
	assert.equal(InteractiveConfigSchema.safeParse({ ...DEFAULT_MOTIONS.projectile, gravity: 0 }).success, false)
})

test('ideal free fall has the expected impact time and speed', () => {
	const model = { kind: 'free-fall', height: 20, gravity: 10 }
	close(motionDuration(model), 2)
	close(motionAt(model, 1).y, 15)
	close(motionAt(model, 2).speed, 20)
	close(motionAt(model, 10).y, 0)
})

test('projectile returns to ground and pendulum returns to its release position after a period', () => {
	const projectile = { kind: 'projectile', speed: 10, angle: 45, gravity: 10 }
	const duration = motionDuration(projectile)
	close(motionAt(projectile, duration).x, 10)
	close(motionAt(projectile, duration).y, 0)
	close(motionAt(projectile, duration / 2).y, 2.5)
	const pendulum = DEFAULT_MOTIONS.pendulum
	const period = motionDuration(pendulum) / 2
	close(motionAt(pendulum, 0).x, motionAt(pendulum, period).x)
	close(motionAt(pendulum, period / 2).x, -motionAt(pendulum, 0).x)
	close(motionAt(pendulum, period / 4).x, 0)
})
