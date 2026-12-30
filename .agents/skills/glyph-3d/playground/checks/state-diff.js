// Paste into the page with the browser javascript tool. Defines measurement
// helpers on window. All of them read layout boxes (offset*), so transforms
// like a press scale are ignored on purpose: a press is not a layout shift.

// Every element in `root` whose layout box, font weight or letter spacing
// changes when `act` runs. Should return [].
window.stateDiff = async (root, act, settle = 400) => {
  const els = [...root.querySelectorAll("*")].filter((e) => e.offsetParent !== null)
  const box = (e) => {
    const cs = getComputedStyle(e)
    return { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight, fw: cs.fontWeight, ls: cs.letterSpacing, fs: cs.fontSize }
  }
  const before = new Map(els.map((e) => [e, box(e)]))
  await act()
  await new Promise((r) => setTimeout(r, settle))
  const out = []
  for (const [e, b] of before) {
    if (!e.isConnected) continue
    const a = box(e)
    const d = []
    if (Math.abs(a.w - b.w) > 0.5) d.push(`width ${b.w}->${a.w}`)
    if (Math.abs(a.h - b.h) > 0.5) d.push(`height ${b.h}->${a.h}`)
    if (Math.abs(a.x - b.x) > 0.5 || Math.abs(a.y - b.y) > 0.5) d.push(`moved ${b.x},${b.y}->${a.x},${a.y}`)
    if (a.fw !== b.fw) d.push(`weight ${b.fw}->${a.fw}`)
    if (a.ls !== b.ls) d.push(`tracking ${b.ls}->${a.ls}`)
    if (a.fs !== b.fs) d.push(`size ${b.fs}->${a.fs}`)
    if (d.length) {
      const name = e.tagName.toLowerCase() + (e.dataset.slot ? `[${e.dataset.slot}]` : "")
      out.push(`${name} "${(e.textContent || "").trim().slice(0, 24)}": ${d.join(", ")}`)
    }
  }
  return out
}

// Gaps between an inner element (thumb, option, icon) and its outer box.
// Opposite sides should match, in every state.
window.insetCheck = (outer, inner) => {
  const o = outer.getBoundingClientRect()
  const i = inner.getBoundingClientRect()
  const r = (n) => +n.toFixed(2)
  return { left: r(i.left - o.left), right: r(o.right - i.right), top: r(i.top - o.top), bottom: r(o.bottom - i.bottom) }
}

// Vertical (and horizontal) offset between two centers. Should be 0 within 0.5.
window.centerCheck = (a, b) => {
  const x = a.getBoundingClientRect()
  const y = b.getBoundingClientRect()
  return { dy: +((x.top + x.height / 2) - (y.top + y.height / 2)).toFixed(2), dx: +((x.left + x.width / 2) - (y.left + y.width / 2)).toFixed(2) }
}

// What an opening overlay animates from. Only one of scale or translate should be set.
window.motionCheck = (el) => {
  const cs = getComputedStyle(el)
  const scale = cs.getPropertyValue("--tw-enter-scale").trim() || "1"
  const tx = cs.getPropertyValue("--tw-enter-translate-x").trim() || "0"
  const ty = cs.getPropertyValue("--tw-enter-translate-y").trim() || "0"
  const moves = (scale !== "1" ? 1 : 0) + (tx !== "0" || ty !== "0" ? 1 : 0)
  return { animation: `${cs.animationName} ${cs.animationDuration} ${cs.animationTimingFunction}`, scale, tx, ty, origin: cs.transformOrigin, doubleMotion: moves > 1 }
}

// Corners too big for the element: over 25% of the shortest side but not a pill.
window.radiusCheck = (root = document.body) =>
  [...root.querySelectorAll("*")]
    .filter((e) => e.offsetParent !== null)
    .map((e) => {
      const r = parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0
      const side = Math.min(e.offsetWidth, e.offsetHeight)
      return { e, r, side }
    })
    .filter(({ r, side }) => side > 0 && r > side * 0.25 && r < side / 2 - 0.5)
    .slice(0, 20)
    .map(({ e, r, side }) => `${e.tagName.toLowerCase()}${e.dataset.slot ? "[" + e.dataset.slot + "]" : ""} radius ${r} on ${side}px (${Math.round((r / side) * 100)}%)`)

// Horizontal overflow on the page, and the elements that cause it.
window.overflowCheck = () => {
  const vw = innerWidth
  const culprits = [...document.querySelectorAll("body *")]
    .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().right > vw + 1 && !e.closest("[class*=overflow-x-auto],[class*=overflow-auto]"))
    .slice(0, 10)
    .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 50)}`)
  return { overflow: document.documentElement.scrollWidth - vw, culprits }
}

"consistency helpers ready: stateDiff, insetCheck, centerCheck, motionCheck, radiusCheck, overflowCheck"
