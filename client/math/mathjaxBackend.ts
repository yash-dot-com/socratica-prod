import { mathjax } from '@mathjax/src/js/mathjax.js'
import { TeX } from '@mathjax/src/js/input/tex.js'
import { SVG } from '@mathjax/src/js/output/svg.js'
import { liteAdaptor } from '@mathjax/src/js/adaptors/liteAdaptor.js'
import { RegisterHTMLHandler } from '@mathjax/src/js/handlers/html.js'
import '@mathjax/src/js/input/tex/base/BaseConfiguration.js'
import '@mathjax/src/js/input/tex/ams/AmsConfiguration.js'
import '@mathjax/src/js/input/tex/mhchem/MhchemConfiguration.js'
import type { TypesetMath } from './typeset'

// Explicit Vite imports keep font extensions local; no CDN or arbitrary module loading.
const fontModules = import.meta.glob('/node_modules/@mathjax/mathjax-newcm-font/mjs/svg/dynamic/*.js', { exhaustive: true })
mathjax.asyncLoad = (name: string) => {
	const filename = name.slice(name.lastIndexOf('/') + 1)
	const loader = fontModules[`/node_modules/@mathjax/mathjax-newcm-font/mjs/svg/dynamic/${filename}`]
	if (!loader) return Promise.reject(new Error('This mathematical font extension is unavailable.'))
	return loader()
}
const adaptor = liteAdaptor()
RegisterHTMLHandler(adaptor)
const document = mathjax.document('', {
	InputJax: new TeX({ packages: ['base', 'ams', 'mhchem'], maxBuffer: 8192, maxMacros: 1000,
		formatError: (_jax: unknown, error: Error) => { throw error } }),
	OutputJax: new SVG({ fontCache: 'none' }),
})

export async function renderMath(latex: string, fontSize: number): Promise<TypesetMath> {
	if (!latex.trim() || latex.length > 4096) throw new Error('Use a complete expression of at most 4096 characters.')
	const node = await document.convertPromise(latex, { display: true, em: fontSize, ex: fontSize / 2, containerWidth: 100000 })
	const markup = adaptor.outerHTML(node)
	const parsed = new DOMParser().parseFromString(markup, 'text/html')
	const svg = parsed.querySelector('svg')
	if (!svg || svg.querySelector('[data-mjx-error], [data-mml-node="merror"]')) throw new Error('Check the LaTeX syntax.')
	const box = (svg.getAttribute('viewBox') ?? '').trim().split(/\s+/).map(Number)
	if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) throw new Error('Could not measure the expression.')
	const padding = 2 * 1000 / fontSize
	const width = (box[2] + 2 * padding) * fontSize / 1000
	const height = (box[3] + 2 * padding) * fontSize / 1000
	svg.setAttribute('viewBox', `${box[0] - padding} ${box[1] - padding} ${box[2] + 2 * padding} ${box[3] + 2 * padding}`)
	svg.setAttribute('width', String(width))
	svg.setAttribute('height', String(height))
	svg.removeAttribute('style')
	// Only renderer-generated vector elements are allowed into the board or its exports.
	const allowed = new Set(['svg', 'g', 'defs', 'path', 'use', 'rect', 'line', 'polyline', 'polygon', 'text', 'title', 'desc'])
	for (const element of [svg, ...svg.querySelectorAll('*')]) {
		if (!allowed.has(element.localName)) { element.remove(); continue }
		for (const attribute of [...element.attributes]) {
			if (/^on/i.test(attribute.name) || /url\s*\(/i.test(attribute.value) ||
				((attribute.localName === 'href') && !attribute.value.startsWith('#'))) element.removeAttribute(attribute.name)
		}
	}
	return { svg: svg.outerHTML, width, height, baseline: (-box[1] + padding) * fontSize / 1000 }
}
