// Looks at the running town in a real browser. Usage: node shots.mjs <url> <out folder> <name:w:h:touch:js> ...
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright-core')
const [url, out, ...shots] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
for (const s of shots) {
  const [name, w, h, touch, ...js] = s.split(':'), ctx = await browser.newContext({ viewport: { width: +w, height: +h }, isMobile: touch === '1', hasTouch: touch === '1', deviceScaleFactor: touch === '1' ? 2 : 1 }), page = await ctx.newPage(), errors = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 300))); page.on('pageerror', e => errors.push(String(e).slice(0, 300)))
  await page.goto(url); await page.waitForFunction(() => window.town?.get().status === 'live', null, { timeout: 25000 }).catch(e => errors.push('not live')); await page.waitForTimeout(1500)
  if (js.join(':')) await page.evaluate(js.join(':')).catch(e => errors.push(String(e).slice(0, 300)))
  await page.waitForTimeout(2600); const clock = js.join(':').match(/town\.time\([^)]*\)/)?.[0]; if (clock) { await page.evaluate(clock); await page.waitForTimeout(700) } await page.screenshot({ path: `${out}/${name}.png` })
  const fps = await page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 1500 ? requestAnimationFrame(f) : r(Math.round(n / 1.5)) }; f() }))
  console.log(name, 'fps', fps, await page.evaluate(() => window.town?.get().level), errors.length ? errors : 'no errors'); await ctx.close()
}
await browser.close()
