#!/usr/bin/env node
// Films a glyph figure in place and checks it.
//
//   node snap.mjs <url> [--select '#figure'] [--out snap] [--wait 2600]
//
// Captures the figure at 1440 and 390 wide after the pop-in has settled, and
// once more at 1440 with reduced motion (it must still show a finished
// frame). Fails on console errors, page errors and a blank canvas. Saves
// desktop.png, phone.png and still.png in --out. Look at them: passing is
// necessary, not sufficient.
//
// Needs playwright-core and a Chromium:
//   npm i -D playwright-core && npx playwright-core install chromium
// (an installed Google Chrome is used first when there is one).

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'));
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const select = opt('select', 'canvas');
const out = opt('out', 'snap');
const wait = Number(opt('wait', 2600));

if (!url) {
  console.error("usage: node snap.mjs <url> [--select '#figure'] [--out snap] [--wait 2600]");
  process.exit(2);
}

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.error('playwright-core is missing: npm i -D playwright-core && npx playwright-core install chromium');
  process.exit(2);
}

async function launch() {
  try { return await chromium.launch({ channel: 'chrome' }); } catch { return chromium.launch(); }
}

const RUNS = [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  { name: 'still', viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' },
];

await mkdir(out, { recursive: true });
const browser = await launch();
let failed = false;

for (const run of RUNS) {
  const context = await browser.newContext({
    viewport: run.viewport,
    isMobile: run.isMobile,
    hasTouch: run.hasTouch,
    deviceScaleFactor: run.deviceScaleFactor || 1,
    reducedMotion: run.reducedMotion || 'no-preference',
  });
  const page = await context.newPage();
  const errors = [];
  // failed requests are reported by URL (a missing favicon is not the figure's problem)
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });

  await page.goto(url, { waitUntil: 'load' });
  const el = page.locator(select).first();
  try {
    await el.waitFor({ state: 'visible', timeout: 8000 });
  } catch {
    console.log(`${run.name}: FAIL, nothing matches ${select}`);
    failed = true;
    await context.close();
    continue;
  }
  await el.scrollIntoViewIfNeeded();
  await page.waitForTimeout(wait);
  const png = await el.screenshot();
  await writeFile(join(out, `${run.name}.png`), png);

  // share of pixels that differ from the corner: a blank canvas is ~0
  const ink_ = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const [r0, g0, b0] = [d[0], d[1], d[2]];
    let n = 0, x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) > 36) {
        n++;
        const p = i / 4, x = p % c.width, y = (p / c.width) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    // how much of the box the figure spans, across and down
    return { ink: n / (d.length / 4), across: n ? (x1 - x0) / c.width : 0, down: n ? (y1 - y0) / c.height : 0 };
  }, png.toString('base64'));
  const { ink, across, down } = ink_;

  const box = await el.boundingBox();
  const problems = [];
  if (errors.length) problems.push(`console: ${errors.slice(0, 3).join(' | ')}`);
  if (ink < 0.005) problems.push('the figure is blank');
  else if (Math.max(across, down) < 0.6) problems.push(`the figure is small in its box (${Math.round(across * 100)}% across, ${Math.round(down * 100)}% down): raise zoom or lower the swing`);
  if (box && box.width > run.viewport.width + 1) problems.push(`wider than the screen (${Math.round(box.width)}px)`);
  console.log(`${run.name}: ${problems.length ? 'FAIL, ' + problems.join('; ') : 'ok'}  (figure spans ${Math.round(across * 100)}% across, ${Math.round(down * 100)}% down; saved ${join(out, run.name + '.png')})`);
  if (problems.length) failed = true;
  await context.close();
}

await browser.close();
console.log(failed ? 'snap failed: fix the lines above, then look at the images' : 'snap passed: now look at the images');
process.exit(failed ? 1 : 0);
