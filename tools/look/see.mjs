// node see.mjs <out> <name|x|y|z|cx|cy|cz|hour> ...   (offsets from the station of the area id in name before '-')
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../web/package.json', import.meta.url))('playwright-core')
const [out, ...shots] = process.argv.slice(2), b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const [W, H] = (process.env.SIZE ?? '1440x860').split('x').map(Number), page = await (await b.newContext({ viewport: { width: W, height: H }, isMobile: W < 700, hasTouch: W < 700, deviceScaleFactor: W < 700 ? 2 : 1 })).newPage(), errs = []
page.on('console', m => ['error', 'warning'].includes(m.type()) && errs.push(m.text().slice(0, 700))); page.on('pageerror', e => errs.push('PAGE ' + String(e.stack).slice(0, 500)))
await page.goto(process.env.URL ?? 'http://localhost:8015/'); await page.waitForFunction(() => window.town?.get().status === 'live', null, { timeout: 30000 }).catch(() => errs.push('not live')); await page.waitForTimeout(1500)
if (process.env.JS) await page.evaluate(process.env.JS)
for (const s of shots) {
  const [name, x, y, z, cx, cy, cz, hour] = s.split('|'); const t0 = Date.now()
  await page.evaluate(([id, x, y, z, cx, cy, cz, hour]) => { const T = window.town, a = T.get().layout.areas.find(q => q.id === id); T.set({ follow: false, sel: null, director: null }); if (hour) T.time(+hour); const oz = a.real ? a.platform.z : 0; T.look(a.x + +cx, +cy, oz + +cz, a.x + +x, +y, oz + +z) }, [name.split('-')[0], x, y, z, cx, cy, cz, hour])
  await page.waitForTimeout(+(process.env.WAIT ?? 6000)); if (hour) await page.evaluate(h => window.town.time(+h), hour); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}.png` })
  console.log(name, await page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t < 1200 ? requestAnimationFrame(f) : r({ fps: Math.round(n / 1.2), level: window.town.get().level, ready: window.town.get().ready, calls: window.town.gl.info.render.calls, tris: window.town.gl.info.render.triangles, geo: window.town.gl.info.memory.geometries, tex: window.town.gl.info.memory.textures }) }; f() })))
}
console.log([...new Set(errs)].slice(0, 8)); await b.close()
