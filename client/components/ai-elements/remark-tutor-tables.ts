import type { AlignType, Root, RootContent, TableRow } from 'mdast'
import type { Processor } from 'unified'

function splitRow(line: string): string[] {
	const cells = ['']
	for (const [token] of line.trim().matchAll(/\\.|[^\\|]+|\||\\/g)) {
		if (token === '|') cells.push('')
		else cells[cells.length - 1] += token === '\\|' ? '|' : token
	}
	if (cells.length === 1) return []
	if (!cells[0]) cells.shift()
	if (!cells.at(-1)) cells.pop()
	return cells.map(cell => cell.trim())
}

function alignment(delimiter: string): AlignType {
	if (delimiter.startsWith(':')) return delimiter.endsWith(':') ? 'center' : 'left'
	return delimiter.endsWith(':') ? 'right' : null
}

// CommonMark leaves pipe tables in paragraphs. Convert those blocks while letting
// the existing parser handle inline Markdown and the rest of the tutor's reply.
export function remarkTutorTables(this: Processor) {
	const parse = (value: string) => this.parse(value) as Root
	return (tree: Root, file: { toString(): string }) => {
		const source = file.toString()
		const sourceFor = (node: RootContent) => source.slice(node.position?.start.offset, node.position?.end.offset)
		const definitions = tree.children.filter(node => node.type === 'definition').map(sourceFor).join('\n')
		const withDefinitions = (value: string) => parse(`${value}\n\n${definitions}`).children
		tree.children = tree.children.flatMap<RootContent>(node => {
			if (node.type !== 'paragraph' || !node.position) return [node]
			const [headerLine, delimiterLine, ...body] = sourceFor(node).split(/\r?\n/)
			if (!delimiterLine) return [node]
			const header = splitRow(headerLine)
			const delimiters = splitRow(delimiterLine)
			if (!header.length || header.length !== delimiters.length || delimiters.some(cell => !/^:?-+:?$/.test(cell))) return [node]

			const row = (cells: string[]): TableRow => ({
				type: 'tableRow',
				children: header.map((_, index) => {
					// Start with a text character so a cell is parsed as inline content.
					const [paragraph] = withDefinitions(`x ${cells[index] ?? ''}`)
					const children = paragraph?.type === 'paragraph' ? paragraph.children : []
					const first = children[0]
					if (first?.type === 'text') {
						first.value = first.value.slice(2)
						if (!first.value) children.shift()
					}
					return { type: 'tableCell', children }
				}),
			})
			const rows = [row(header)]
			let end = 0
			for (const line of body) {
				const cells = splitRow(line)
				if (!cells.length) break
				rows.push(row(cells))
				end++
			}
			const remainder = end < body.length
				? withDefinitions(body.slice(end).join('\n')).filter(child => child.type !== 'definition')
				: []
			return [{ type: 'table', align: delimiters.map(alignment), children: rows }, ...remainder]
		})
	}
}
