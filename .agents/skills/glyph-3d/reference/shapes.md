# Writing a shape

A shape is a signed distance function in GLSL: the body of `float SD(vec3 p)`
that returns how far `p` is from the surface (negative inside). The engine
raymarches it, lights it, and cuts it into signs. Add it to `SHAPES` in
`engine/shapes.js`.

```js
rocket: {
  words: ['rocket', 'launch', 'spaceship'],
  sd: `float body = sdCapsule(p, 0.7, 0.38);
float nose = sdCone(p - vec3(0.0, 1.05, 0.0), 0.38, 0.35);
vec3 q = p; q.xz = abs(q.xz);
float fins = sdRoundBox(q - vec3(0.35, -0.75, 0.0), vec3(0.22, 0.25, 0.04), 0.02);
return min(min(body, nose), fins);`,
  albedo: 'return p.y > 0.6 ? 1.0 : 0.7;',
  bound: 1.6, view: [30, 15], tilt: 0.0, motion: 'spin',
},
```

## Fields

| Field | What it does |
|---|---|
| `words` | What a person might type for it. Lower case. Phrases allowed (`'golden gate'`). |
| `sd` | The distance body. Keep the shape inside a sphere of radius about 1.3 to 1.9 around the origin. |
| `albedo` | Optional. 0 to 1 surface brightness at `p`: land and sea, snow, stripes, a lit crown. Patterns go here, not in the distance. |
| `bound` | Radius of the sphere that contains the whole shape at any rotation. Too small clips it. |
| `extent` | Optional `[halfWidth, halfHeight]` the camera frames. Use it for wide or tall shapes (a bridge is `[1.8, 1.0]`). Defaults to `[bound, bound]`. |
| `view` | `[azimuth, elevation]` in degrees. `[45, 35.26]` is isometric. Flat things face the camera: `[0, 8]`. Landmarks read best low: `[10, 3]` to `[30, 10]`. |
| `tilt` | Axis tilt in radians. Earth uses 0.41. |
| `motion` | `spin` (full turn), `sway` (rock side to side, for flat or front-facing things), `still`. |
| `swing` | How far `sway` turns, in radians (default 0.5). Long shapes need less (the Golden Gate uses 0.22): turning a long thing shortens it on screen. |

## Helpers

`sdSphere`, `sdBox`, `sdRoundBox`, `sdBoxFrame`, `sdTorus`, `sdCylinder`,
`sdCapsule`, `sdCone`, `sdOctahedron`, `sdPyramid`, `sdHeart2` (2D),
`sdStar2` (2D), `extrude(d2, z, halfDepth)` (2D to 3D), `smin` (smooth
union), `rot2` (2D rotation), `hash3`, `noise3`, `landAt(p)` (Earth's land
mask), and the uniform `uTime`. Combine with `min` (union), `max` (intersect)
and `max(a, -b)` (subtract). Repeat with `mod` or `floor` on a coordinate.

Build a landmark from its few defining parts, not its detail: the Golden Gate
is two towers with three beams each, a deck, two sagging cables and a row of
hangers. At glyph resolution anything thinner than about 0.03 units vanishes.

## Mistakes that shipped and came back

- **A round shape looks frozen when it spins.** A revolved profile (a
  mountain, a vase, a planet with no surface) looks the same at every angle,
  so the spin is invisible, or one band moves and the shape reads as two
  pieces. Give it detail that changes with the angle around its axis:
  `float a = atan(p.z, p.x);` then ridges in the distance
  (`- 0.035 * sin(a * 16.0)`) and streaks in the albedo. Mount Fuji's
  gullies and snow tongues are the worked example.
- **Clipped edges.** The raymarch stops at `bound`. Measure the farthest
  corner (a box of half size `h` needs `bound >= length(h)`), add 0.05.
- **Holes and smears.** Scaling `p` without scaling the result back makes
  the distance lie. `sd(p / k) * k`, never `sd(p / k)` alone. Non-uniform
  stretching or a displacement larger than the shape's thickness also lies:
  multiply the final distance by 0.75 to 0.85 to stay safe.
- **Too wide for a phone.** A long shape fitted to a narrow screen is tiny.
  Give it an `extent`, and on phones raise `zoom` in the host page.
- **Text where an object was asked for.** If you cannot build it, say so and
  build the closest simple object, never the word.

## Test before adding

Pass the body as `formula` and look at it:

```js
fig.set({ formula: 'return sdTorus(p, vec2(1.0, 0.4));' });
```

A formula that does not compile calls `fig.onError(err)` and keeps the last
good shape, so a typo never blanks the page.
