// The playground's QA suite. Run it after ANY change to playground/index.html,
// at 1440 wide and at 375 wide, before saying the UI is done:
//
//   javascript_tool:
//     eval(await (await fetch('/playground/checks/playground-checks.js')).text()); await playgroundChecks()
//
// It clicks through every control and measures, with the consistency skill's
// helpers (state-diff.js, copied next to this file):
//   shifts   every interaction must move nothing in the panel or the prompt
//   insets   opposite gaps equal (grid toggle, panel padding)
//   text     every label fits inside its control with room on both sides
//   centers  icons and labels centred on their control (within 0.5px)
//   radius   no corner over 25% of a side unless it is a pill
//   overflow nothing wider than the window; chips scroll instead of clipping
//   fits     the desktop panel shows everything without its own scrollbar
// Every value must be "ok". Fix, reload, run again until it is.

window.playgroundChecks = async () => {
eval(await (await fetch('/playground/checks/state-diff.js')).text());

const $ = (s) => document.querySelector(s);
const P = $('#panel'), Q = $('#prompt');
const phone = innerWidth <= 760;
const report = {};
// measure end states, not mid-animation (hidden tabs pause transitions)
const still = document.createElement('style');
still.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }';
document.head.append(still);
const shift = async (name, act, root = P) => {
  const d = await stateDiff(root, act, 250);
  report['shift: ' + name] = d.length ? d.slice(0, 5) : 'ok';
};
const input = (el, v) => { el.value = v; el.dispatchEvent(new Event('input')); };

if (phone && !P.classList.contains('open')) { $('#tune').click(); await new Promise((r) => setTimeout(r, 450)); }

await shift('random card', () => $('#signs [data-v="shuffle"]').click());
await shift('new random signs', () => $('#dice').click());
await shift('lock a sign', () => $('#tiles .tile').click());
await shift('preset card', () => $('#signs [data-v="dots"]').click());
await shift('letters card', () => $('#signs [data-v="letters"]').click());
await shift('type letters', () => input($('#letters'), 'RAHA'));
await shift('grid', () => $('#grid button:not([aria-pressed="true"])').click());
await shift('grid radial', () => $('#grid [data-v="radial"]').click());
await shift('grid scatter', () => $('#grid [data-v="scatter"]').click());
await shift('color preset', () => $('#palettes [data-v="context"]').click());
await shift('color dice', () => $('#colorDice').click());
await shift('white background', () => $('#groundPill [data-v="#ffffff"]').click());
const whiteOn = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toLowerCase();
const whitePressed = $('#groundPill [data-v="#ffffff"]').getAttribute('aria-pressed') === 'true';
await shift('dark background', () => $('#groundPill [data-v="#0c0b0a"]').click());
await shift('slider', () => input($('#sliders input'), 14));
await shift('copy', () => $('#copy').click());
if (!phone) await shift('quick chip', () => $('#quick .pill').click(), Q);

const eq = (o) => Math.abs(o.top - o.bottom) <= 0.5;
// the track's padding: first option's left gap, last option's right gap, top and bottom of all
const segFirst = insetCheck($('#grid'), $('#grid button:first-child'));
const segLast = insetCheck($('#grid'), $('#grid button:last-child'));
const pad = segFirst.top;
const near = (a, b) => Math.abs(a - b) <= 0.5;
report['inset: grid toggle'] = eq(segFirst) && near(segFirst.left, pad) && near(segLast.right, pad) ? 'ok' : { first: segFirst, last: segLast };
if (!phone) {
  const pr = P.getBoundingClientRect(), f = P.firstElementChild.getBoundingClientRect(), l = P.lastElementChild.getBoundingClientRect();
  const pad = [f.top - pr.top, f.left - pr.left, pr.right - f.right, pr.bottom - l.bottom].map(Math.round);
  report['inset: panel padding'] = pad.every((v) => v === pad[0]) ? 'ok' : pad;
  report['fits: panel without scrolling'] = P.scrollHeight <= P.clientHeight ? 'ok' : `${P.scrollHeight}/${P.clientHeight}`;
}
const off = [
  ['tile icon', centerCheck($('#tiles .tile'), $('#tiles .tile canvas'))],
  ['style card icon', { dx: centerCheck($('#signs [data-v="dots"]'), $('#signs [data-v="dots"] canvas')).dx, dy: 0 }],
  ['well dot', { dy: centerCheck($('.well .dot'), $('.well span:last-child')).dy, dx: 0 }],
  ['regenerate icon', centerCheck($('#dice'), $('#dice svg'))],
].filter(([, c]) => Math.abs(c.dy) > 0.5 || Math.abs(c.dx) > 0.5);
report['centers'] = off.length ? off : 'ok';
const trayIn = insetCheck($('#tiles'), $('#tiles .tile'));
report['your signs tray: 4px inset'] = [trayIn.left, trayIn.top, trayIn.bottom].every((v) => Math.abs(v - 4) <= 0.5) ? 'ok' : trayIn;
const pillIn = insetCheck($('#groundPill'), $('#groundPill button'));
report['background pill: halves inset 4px'] = [pillIn.left, pillIn.top, pillIn.bottom].every((v) => Math.abs(v - 4) <= 0.5) ? 'ok' : pillIn;
report['background pill: white really turns the page white'] = whiteOn === '#ffffff' && whitePressed ? 'ok' : { whiteOn, whitePressed };
// one rule: the tiles are the figure's signs, whatever filled them
const mismatch = [];
// every card: the figure uses it, the card is the selected one, the detail row shows its kind
for (const [v, mode] of [['shuffle', 'random'], ['orbit', 'preset'], ['dots', 'preset'], ['letters', 'letters']]) {
  $(`#signs [data-v="${v}"]`).click();
  const pressed = $(`#signs [data-v="${v}"]`).getAttribute('aria-pressed') === 'true';
  if (window.fig.config.signs !== v || !pressed || $('#detail').dataset.mode !== mode) mismatch.push(`${v}: figure ${window.fig.config.signs}, detail ${$('#detail').dataset.mode}`);
}
report['cards match the figure'] = mismatch.length ? mismatch : 'ok';
// a locked sign survives regenerating, and Random comes back as you left it
$('#signs [data-v="shuffle"]').click();
const tile = $('#tiles .tile:not([aria-pressed="true"])');
tile.click();
const token = tile.dataset.token;
const has = () => window.fig.config.recipe.split('-')[1].split('.').includes(token);
$('#dice').click(); const afterRoll = has();
const recipe = window.fig.config.recipe;
$('#signs [data-v="rings"]').click(); $('#signs [data-v="shuffle"]').click();
const back = window.fig.config.recipe === recipe && $(`#tiles [data-token="${token}"]`)?.getAttribute('aria-pressed') === 'true';
report['locked sign survives, Random comes back as left'] = afterRoll && back ? 'ok' : { afterRoll, back };
// every label inside a control fits with at least 4px of air on each side
const tight = [...document.querySelectorAll('.ctl, .pill, .primary, .well')].filter((el) => el.offsetParent !== null).flatMap((el) => {
  const box = el.getBoundingClientRect();
  return [...el.querySelectorAll('span, output')].filter((t) => t.textContent.trim() && t.offsetParent !== null).map((t) => {
    const r = document.createRange(); r.selectNodeContents(t);
    const ink = r.getBoundingClientRect();
    return { text: t.textContent.trim(), left: +(ink.left - box.left).toFixed(1), right: +(box.right - ink.right).toFixed(1) };
  }).concat(el.matches('.pill, .ctl') && !el.querySelector('span') && el.textContent.trim() ? [(() => {
    const r = document.createRange(); r.selectNodeContents(el); const ink = r.getBoundingClientRect();
    return { text: el.textContent.trim(), left: +(ink.left - box.left).toFixed(1), right: +(box.right - ink.right).toFixed(1) };
  })()] : []);
}).filter((t) => t.left < 4 || t.right < 4);
report['text fits'] = tight.length ? tight.slice(0, 6) : 'ok';
const rad = radiusCheck(document.body);
report['radius'] = rad.length ? rad : 'ok';
const ov = overflowCheck();
report['overflow'] = ov.overflow === 0 ? 'ok' : ov;
const quick = $('#quick');
const clipped = [...quick.children].some((c) => c.getBoundingClientRect().left < quick.getBoundingClientRect().left - 0.5);
report['chips start visible'] = clipped ? 'first chip is cut off' : 'ok';

still.remove();
if (phone) $('#tune').click();
return report;
};
'playgroundChecks ready';
