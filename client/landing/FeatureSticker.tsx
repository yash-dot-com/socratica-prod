type StickerKind = 'microphone' | 'pencil' | 'pyramid' | 'notebook'

export function FeatureSticker({ kind }: { kind: StickerKind }) {
	return <svg className="feature-sticker" viewBox="0 0 96 96" aria-hidden="true" focusable="false"
		fill="#5586fa" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
		{kind === 'microphone' && <g>
			<path fill="#4275ee" d="M23 46h8a17 17 0 0 0 34 0h8a25 25 0 0 1-20 24.5V84H43V70.5A25 25 0 0 1 23 46Z"/>
			<rect x="36" y="10" width="24" height="50" rx="12"/>
			<path d="M41 33V23a7 7 0 0 1 6-7" fill="none" stroke="#bad8ff" strokeWidth="3.2"/>
		</g>}
		{kind === 'pencil' && <g transform="rotate(34 48 48)">
			<path fill="#6999ff" d="M37 20a11 11 0 0 1 22 0v46L48 86 37 66Z"/>
			<path fill="#9cc3ff" d="M37 22v-3a11 11 0 0 1 22 0v3Z"/>
			<path fill="#b1ceff" d="M37 22h22v7H37Z"/>
			<path fill="#94baff" d="M37 66h22L48 86Z"/>
			<path fill="#254fbf" d="m44 78 4 8 4-8Z"/>
			<path fill="none" d="M43 34v27m10-27v27" strokeWidth="2.2"/>
		</g>}
		{kind === 'pyramid' && <g>
			<path fill="#82adff" d="m48 9 39 58-40 19L9 66Z"/>
			<path fill="#396de5" d="m48 9 39 58-40 19Z"/>
			<path fill="#6390ff" d="M48 9 47 86 9 66Z"/>
			<path fill="none" stroke="#a8caff" strokeWidth="2" d="m18 61 25-38"/>
		</g>}
		{kind === 'notebook' && <g transform="rotate(7 48 48)">
			<rect fill="#3667da" x="24" y="15" width="51" height="66" rx="6"/>
			<path fill="#c0d9ff" d="M25 70h43l6-5v10q0 5-5 5H27q-5 0-5-5t3-5Z"/>
			<rect x="21" y="11" width="50" height="63" rx="5"/>
			<rect fill="#abccff" x="34" y="27" width="28" height="15" rx="2.5" strokeWidth="1.8"/>
			<path d="M40 34h16" stroke="#527dd0" strokeWidth="1.8"/>
			{[23,36,49,62].map(y => <g key={y}>
				<circle cx="26" cy={y} r="2.7" fill="#274eb1" strokeWidth="1.5"/>
				<path d={`M26 ${y}c-3-5-13-5-13 1 0 3 3 5 7 5`} fill="none" strokeWidth="5.4"/>
				<path d={`M26 ${y}c-3-5-13-5-13 1 0 3 3 5 7 5`} fill="none" stroke="#96bfff" strokeWidth="2.5"/>
			</g>)}
		</g>}
	</svg>
}
