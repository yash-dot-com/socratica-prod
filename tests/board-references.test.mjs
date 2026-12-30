import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
import z from 'zod'

// Same isolated TypeScript transpilation approach as the voice provider tests:
// load the real schema, stub only the editor-facing tldraw helpers.
function load(path, dependencies = {}) {
	const source = readFileSync(new URL(path, import.meta.url), 'utf8')
	const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
	const exports = {}
	new Function('require', 'exports', js)((id) => {
		if (id in dependencies) return dependencies[id]
		throw new Error(`Unexpected dependency ${id}`)
	}, exports)
	return exports
}
const idsSchema = load('../shared/types/ids-schema.ts', { zod: { default: z } })
const boardReference = load('../shared/types/BoardReference.ts', {
	zod: { default: z }, './ids-schema': idsSchema,
})
const { saveBoardReferences } = load('../client/boardReferences.ts', {
	tldraw: { Box: { From: (bounds) => bounds }, createShapeId: (id) => `shape:${id}` },
	'../shared/types/BoardReference': boardReference,
})

const pageId = 'page:main'
function save(references, existingShapeIds = []) {
	const existing = new Set(existingShapeIds)
	const editor = {
		getCurrentPageId: () => pageId,
		isShapeInPage: (id, page) => page === pageId && existing.has(id.replace('shape:', '')),
	}
	const helpers = {
		ensureShapeIdsExist: (ids) => ids.filter((id) => existing.has(id)),
		removeOffsetFromBox: (bounds) => bounds,
	}
	return saveBoardReferences(editor, references, helpers)
}
const area = (label, x = 0) => ({ type: 'area', label, bounds: { x, y: 0, w: 10, h: 10 } })

test('invalid entries do not consume the 8 saved-reference slots', () => {
	const invalid = Array.from({ length: 8 }, () => ({ type: 'area', label: '', bounds: { x: 0, y: 0, w: 1, h: 1 } }))
	const saved = save([...invalid, area('valid one'), area('valid two', 20)])
	assert.deepEqual(saved.map((reference) => reference.label), ['valid one', 'valid two'])
})

test('duplicates do not consume slots; later distinct references are saved', () => {
	const duplicates = Array.from({ length: 8 }, () => area('same'))
	const saved = save([...duplicates, area('distinct', 30)])
	assert.deepEqual(saved.map((reference) => reference.label), ['same', 'distinct'])
})

test('references to missing shapes do not consume slots', () => {
	const missing = Array.from({ length: 8 }, (_, i) => ({ type: 'shapes', label: `gone ${i}`, shapeIds: [`missing-${i}`] }))
	const saved = save([...missing, { type: 'shapes', label: 'present', shapeIds: ['real-1'] }], ['real-1'])
	assert.deepEqual(saved, [{ type: 'shapes', label: 'present', pageId, shapeIds: ['shape:real-1'] }])
})

test('saved references are still capped at 8 valid unique entries', () => {
	const many = Array.from({ length: 12 }, (_, i) => area(`area ${i}`, i * 20))
	const saved = save(many)
	assert.equal(saved.length, 8)
	assert.equal(saved.at(-1).label, 'area 7')
	assert.deepEqual(save('not an array'), [])
	assert.deepEqual(save(undefined), [])
})
