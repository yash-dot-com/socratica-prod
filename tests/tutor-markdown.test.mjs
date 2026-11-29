import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import { remarkTutorTables } from '../client/components/ai-elements/remark-tutor-tables.ts'

function render(markdown) {
	return renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkTutorTables] }, markdown))
}

test('tutor pipe tables preserve inline Markdown, alignment, and cells with escaped pipes', () => {
	const html = render([
		'## Comparison', '',
		'| Topic | Details |',
		'| :--- | ---: |',
		'| _Emphasis_ | `a\\|b` and [source][docs] |',
		'| **Missing detail** |',
		'', '[docs]: https://example.org/docs',
	].join('\n'))
	assert.match(html, /<h2>Comparison<\/h2>/)
	assert.match(html, /<table>[\s\S]*<thead>[\s\S]*Topic[\s\S]*<tbody>/)
	assert.match(html, /<td[^>]*><em>Emphasis<\/em><\/td>/)
	assert.match(html, /<td style="text-align:right"><code>a\|b<\/code> and <a href="https:\/\/example.org\/docs">source<\/a><\/td>/)
	assert.match(html, /<td style="text-align:right"><\/td>/)
})

test('fenced code and incomplete or invalid table delimiters stay plain Markdown', () => {
	const html = render(['```md', '| A | B |', '| --- | --- |', '```', '', '| C | D |', '| --- | pending', '', 'Still a paragraph.'].join('\n'))
	assert.doesNotMatch(html, /<table>/)
	assert.match(html, /<pre><code class="language-md">\| A \| B \|/)
	assert.match(html, /<p>Still a paragraph\.<\/p>/)
})
