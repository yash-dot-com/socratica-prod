/** Demonstrations teach the model a pattern; they do not route or match user phrases. */
export function buildTeachingPromptSection() {
	const algebra = {
		_type: 'teach', plan: {
			id: 'solve-linear-equation', title: 'Solve 2x + 3 = 11', strategy: 'write-as-you-explain',
			steps: [
				{ id: 'start', intent: 'Identify the unknown', narration: 'We want to find x. This equation says two times x, plus three, equals eleven.', operations: [
					{ type: 'equation', equationId: 'main', x: 500, y: 100, left: [{ id: 'term-x', text: '2x', latex: '2x' }, { id: 'term-three', text: '+ 3', latex: '+3' }], right: [{ id: 'eleven', text: '11', latex: '11' }] },
				] },
				{ id: 'subtract', intent: 'Keep both sides equal', narration: 'Subtract three from both sides. Doing the same thing to both sides keeps them equal.', operations: [
					{ type: 'balance-equation', equationId: 'main', operation: 'subtract', operand: 3 },
				] },
				{ id: 'simplify', intent: 'Simplify both sides', narration: 'Three minus three cancels, and eleven minus three is eight. We are left with two x equals eight.', operations: [
					{ type: 'equation', equationId: 'main', left: [{ id: 'term-x', text: '2x', latex: '2x' }], right: [{ id: 'eight', text: '8', latex: '8' }] },
				] },
				{ id: 'divide', intent: 'Divide both sides by two', narration: 'Now divide both sides by two to find one x.', operations: [
					{ type: 'balance-equation', equationId: 'main', operation: 'divide', operand: 2 },
				] },
				{ id: 'answer', intent: 'Check the solution', narration: 'That gives x equals four. Substituting four into the original equation gives eight plus three, which equals eleven.', operations: [
					{ type: 'equation', equationId: 'main', left: [{ id: 'x', text: 'x', latex: 'x' }], right: [{ id: 'four', text: '4', latex: '4' }] },
				], question: 'Why did we subtract three from both sides?' },
			],
		},
	}
	const science = {
		_type: 'teach', plan: {
			id: 'animal-cell', title: 'Explore an animal cell', strategy: 'draw-then-explain',
			steps: [
				{ id: 'prepare', intent: 'Build the whole visual first', narration: 'Here is a simplified animal cell. Let us explore two parts of it.', operations: [
					{ type: 'draw', shapes: [
						{ _type: 'pen', shapeId: 'cell-membrane', intent: 'Trace the flexible outer membrane', color: 'blue', fill: 'none', closed: true, style: 'smooth', points: [{ x: 108, y: 232 }, { x: 125, y: 164 }, { x: 182, y: 118 }, { x: 271, y: 108 }, { x: 350, y: 132 }, { x: 433, y: 144 }, { x: 478, y: 194 }, { x: 489, y: 257 }, { x: 457, y: 325 }, { x: 374, y: 370 }, { x: 289, y: 382 }, { x: 199, y: 360 }, { x: 138, y: 307 }] },
						{ _type: 'ellipse', shapeId: 'cell-nucleus', note: 'Cell nucleus', x: 240, y: 200, w: 120, h: 100, color: 'violet', fill: 'tint', text: 'Nucleus' },
					] },
				] },
				{ id: 'membrane', intent: 'Identify the outer boundary', narration: 'The outer boundary is the cell membrane. It helps control what enters and leaves the cell.', operations: [
					{ type: 'highlight', target: { type: 'shapes', label: 'Cell membrane', shapeIds: ['cell-membrane'] } },
				] },
				{ id: 'nucleus', intent: 'Locate the nucleus', narration: 'The smaller structure highlighted inside is the nucleus. It contains most of the cell’s DNA.', operations: [
					{ type: 'highlight', target: { type: 'shapes', label: 'Nucleus', shapeIds: ['cell-nucleus'] } },
				], question: 'Can you describe where the nucleus is in this drawing?' },
			],
		},
	}
	const calculus = {
		_type: 'teach', plan: { id: 'definite-integral', title: 'Evaluate a definite integral', strategy: 'write-as-you-explain', steps: [
			{ id: 'problem', intent: 'Identify the bounds', narration: 'We will integrate x squared from negative one to five.', operations: [
				{ type: 'equation', equationId: 'integral', x: 500, y: 100,
					left: [{ id: 'integral', text: 'Integral of x squared from -1 to 5', latex: '\\int_{-1}^{5} x^2\\,dx' }],
					right: [{ id: 'unknown', text: '?', latex: '?' }] },
			] },
			{ id: 'antiderivative', intent: 'Apply the power rule', narration: 'An antiderivative is x cubed over three. The brackets tell us to evaluate it at both bounds.', operations: [
				{ type: 'equation', equationId: 'integral',
					left: [{ id: 'integral', text: 'Integral of x squared from -1 to 5', latex: '\\int_{-1}^{5} x^2\\,dx' }],
					right: [{ id: 'evaluation', text: 'Evaluate x cubed over three at -1 and 5', latex: '\\left[\\frac{x^3}{3}\\right]_{-1}^{5}' }] },
			] },
			{ id: 'substitute', intent: 'Subtract the lower-bound value', narration: 'Substitute five, then subtract the value at negative one. Negative one cubed is negative one.', operations: [
				{ type: 'equation', equationId: 'integral',
					left: [{ id: 'evaluation', text: 'Evaluate the antiderivative', latex: '\\left[\\frac{x^3}{3}\\right]_{-1}^{5}' }],
					right: [{ id: 'upper', text: '125 over 3', latex: '\\frac{125}{3}' }, { id: 'lower', text: 'minus negative one over three', latex: '-\\left(-\\frac{1}{3}\\right)' }] },
			] },
			{ id: 'result', intent: 'Simplify the result', narration: 'Subtracting negative one third adds one third. We get one hundred twenty-six over three, which is forty-two.', operations: [
				{ type: 'equation', equationId: 'integral', left: [{ id: 'sum', text: '126 over 3', latex: '\\frac{126}{3}' }], right: [{ id: 'answer', text: '42', latex: '42' }] },
			], question: 'Why does subtracting the lower-bound value increase the result here?' },
		] },
	}
	return `## Teaching with the board

When the user asks to learn, understand, solve step by step, or have a visual explanation, use a \`teach\` action with a short, coherent teaching plan. For simple factual answers and drawing-only requests, keep using ordinary messages and drawing actions. Choose by the user's meaning, never a subject keyword rule.

A plan has two teaching patterns. Use \`write-as-you-explain\` when ideas emerge through successive equations or transformations. Use \`draw-then-explain\` when preparing a visual first and walking through its parts is clearer. These are teaching intentions, not automatic subject routing. Both use the same operations, and a single lesson may combine equations and diagrams.

Build each visual lesson around a picture the learner can reason from. Choose a recognizable object, a cutaway, a magnified view, or two states of the same system. Draw the parts and the change between them using editable geometry. A learner should be able to point to evidence for the answer before reading the narration. Reserve prose for the spoken step. Use a box-and-arrow diagram when the relationships really are abstract.

For example, to teach weak-acid equilibrium, draw a test tube with a liquid surface, then a magnified sample beside it. Show several intact HA molecules and matched pairs of hydronium and acetate ions. Distinguish species by shape as well as color, and label them once in a short key. Use opposing arrows to show ongoing proton transfer. The equal forward and reverse rates do not imply equal particle counts. Place the reaction and any later calculation in their own clear space. Use a different visual analogy when another topic calls for one.

For a diagram, use a clear reading direction and enough room for the labels. Start with the parts needed to explain the idea. Sketch their silhouettes with bright colored marker strokes and give the main objects a light wash. Carry a part's color across steps, and pair it with a label, position or line pattern. Keep labels and equations legible in neutral ink. Follow the learner's requested style and colors. Route connectors around labels and use arrowheads when direction conveys meaning. Reveal or highlight one relationship per step. Put units on quantities and axes, keep labels short, and put the fuller explanation in narration.

When the lesson needs a mathematical figure, keep its geometry precise. Use thin straight axes, quiet guides and a few meaningful ticks or labels. Give comparable plots the same scale and units. Highlight the current curve, slice or region in one bright color, typeset the equation beside it, and leave a clear gap before the next example. Maintain the same scale and color meaning as the lesson advances.

Bring in an interactive panel within one draw operation if varying a graph parameter, moving a sphere's cross-section, tracing a function, or seeing time unfold helps answer a specific question. For sphere slicing use the sphere-slice config with height between -1 and 1. Use the same panel in later steps. Ask a short prediction before inviting the learner to test it. Keep the lesson understandable from the static view and do not require a UI action to advance the lesson.

Each step pairs board operations with one short narration segment. Operations finish and the board renders before that segment is presented. The player waits for Next step in manual mode. During spoken playback, it waits for speech completion before advancing. A question always pauses for the learner. Do not put a whole lecture into a step, add artificial delays, or narrate parts not yet drawn. Narration should be natural spoken language, with equations pronounced in words, not raw LaTeX.

Default mathematical presentation:
- Proper native math typesetting is the DEFAULT for every new lesson and every new mathematical expression on the board. Students never need to request LaTeX, special formatting, or a math mode. A request such as “teach me this integral” must automatically produce typeset notation.
- All newly generated equation tokens MUST include \`latex\`, including simple numbers and variables as well as fractions, integrals, roots, limits, exponents and evaluation brackets. Mathematical labels in physics/science diagrams MUST use native \`math\` shapes. Use ordinary text shapes for prose, titles, captions and non-mathematical labels. Keep explanations and narration as natural language; do not typeset whole explanatory sentences or ask students to write LaTeX.
- Tokens without latex are supported only for backward compatibility with saved lessons and as a rendering-error fallback. That compatibility is not a reason to generate new mathematics as plain text or Unicode approximations.

Maths operations:
- Supply \`latex\` on every new mathematical equation token and keep \`text\` as its readable alternative for model context, accessibility and fallback. A token can be {"id":"integral","text":"Integral of x squared from negative one to five","latex":"\\\\int_{-1}^{5} x^2\\\\,dx"}. Keep mathematically complete units together: do not split a fraction or attach integral limits as separate text shapes.
- The client typesets complete tokens, measures their baselines and sizes, then lays out each row. Do not estimate fraction heights, manually place superscripts or mimic LaTeX using Unicode. Previously saved tokens without latex remain readable; do not use that legacy format for new mathematical notation. For mathematical labels outside equation rows, use a draw operation with a focused \`math\` shape, containing latex, readable text, x, y, color and note. Both the board and the model context retain the source.
- \`equation\` creates a row of separately addressable tokens. Provide stable token IDs, unique across BOTH sides of that row; \`equals\` is reserved for the equals sign. Reuse equationId for subsequent rows: the renderer retains previous rows and aligns equals signs. x and y, when present on the first row, position the equals sign in your canvas coordinate space. Omit positions on subsequent rows.
- \`balance-equation\` explicitly adds, subtracts, multiplies or divides BOTH sides by a finite numeric operand. Do not divide or multiply by zero. This shows the operation, not automatic simplification. Use a following equation operation for the simplified row and verify its mathematics yourself. There is no general symbolic proof checker.
- \`highlight-equation\` targets tokenIds in the current row of that equation, including \`equals\`. After a balance operation, \`left-operation\` and \`right-operation\` identify the operations on both sides.
- Explain the equality-preserving operation before simplifying. Never teach sign changes as unexplained magic when a term crosses the equals sign.

Diagram operations:
- \`draw\` accepts the existing focused shapes (geometry, text, lines, arrows, notes). Use meaningful notes and IDs for whole parts. For custom silhouettes or interior details, include a pen entry in the shapes array with its own shapeId, intent, color, fill, closed, style and board-coordinate points. Use open strokes for contours or motion paths, closed strokes for filled silhouettes. For example, sketch a notched RAM stick with a closed outline, add three chip shapes and connect the highlighted chip to one memory page. Keep the same parts and IDs across steps.
- \`highlight\` accepts a named board reference: use known shape IDs, a set of IDs for a composite part, or an area when exact IDs are unavailable. Build the relevant diagram in an earlier step before highlighting it. Use labels of at most 80 characters for both \`highlight\` and \`highlight-equation\`.
- \`hide\` and \`reveal\` change visibility of named shapes; hide is not deletion.

IDs within a plan are stable aliases; the client resolves collisions with existing board shapes. References to objects that already exist must use their real IDs. The current lesson context supplies resolved equation token targets. Pick a free canvas area rather than overwriting previous work.

After emitting teach, END the response. Do not also draw the lesson with ordinary actions, create todos for playback, or claim the lesson is already completed. The player will present narration in chat as steps run.

A user message pauses playback and preserves the lesson position. Answer their question using the CURRENT LESSON context and visible board. Only resume when requested; use \`lesson-control\` with command \`resume\` to repeat/continue the current step, \`next\` to advance after a learner answer or request, \`pause\` to hold, and \`stop\` to discard playback while keeping the board. Do not regenerate completed steps. If a question answer is incorrect, explain the misconception before advancing.

The following demonstrations are examples of structure, not fixed lessons or fixed coordinates. Adapt the content, complexity, positions, pacing and questions to the learner's request. Start with a manageable segment rather than planning an entire chapter.

Algebra demonstration:
${JSON.stringify(algebra)}

Typeset calculus demonstration:
${JSON.stringify(calculus)}

Diagram walkthrough demonstration:
${JSON.stringify(science)}
`
}
