import z from 'zod'

export const FocusedColor = z.enum([
	'red',
	'light-red',
	'pink',
	'light-pink',
	'green',
	'light-green',
	'blue',
	'light-blue',
	'orange',
	'yellow',
	'black',
	'violet',
	'light-violet',
	'grey',
	'white',
])

export type IFocusedColor = z.infer<typeof FocusedColor>

/**
 * Colours a tldraw shape can actually carry. tldraw's default palette has
 * no pink, so `pink` / `light-pink` are accepted in the focused schema
 * (a tutor or student asking for pink should not fail validation) and
 * mapped to the nearest palette colours by `asColor` below: the diagram
 * palette's red is a muted rose with a pale-pink tint, and light-red is
 * its lighter counterpart.
 */
export type ITldrawColor = Exclude<IFocusedColor, 'pink' | 'light-pink'>

export function asColor(color: string): ITldrawColor {
	switch (color) {
		case 'pink': {
			return 'red'
		}
		case 'light-pink': {
			return 'light-red'
		}
	}

	if (FocusedColor.safeParse(color).success) {
		return color as ITldrawColor
	}

	return 'black'
}
