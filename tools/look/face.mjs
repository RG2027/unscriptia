// the character preview, several looks: is the figure there, and is it inside the frame?
import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
const { chromium } = createRequire(new URL('../web/package.json', import.meta.url))('playwright-core')
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 1200, height: 760 } })).newPage(), errs = []
p.on('pageerror', e => errs.push(String(e).slice(0, 300))); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 300)))
await p.goto(process.env.URL ?? 'http://localhost:8015/'); await p.waitForFunction(() => window.town?.get().status === 'live')
await p.evaluate(async ([n, w]) => { await fetch('/api/signup', { method: 'POST', headers: { 'content-type': 'application/json', 'x-unscriptia': '1' }, body: JSON.stringify({ name: n, password: w }) }) }, ['test' + randomBytes(4).toString('hex'), randomBytes(12).toString('hex')])
await p.reload(); await p.waitForFunction(() => window.town?.get().status === 'live' && window.town.get().me, null, { timeout: 20000 }).catch(() => errs.push('no account')); await p.waitForTimeout(1200)
await p.evaluate(() => window.town.set({ dialog: 'add' })); await p.getByLabel('Name', { exact: true }).fill('Asha Rao')
const list = ['A curious tailor with a green hat who collects train tickets.', 'A grandmother in a red saree with grey hair in a bun and glasses.', 'A tall old Sikh taxi driver with a turban and a full beard.', 'A young student in a hoodie with curly hair and a backpack.', 'A cook in a kurta with a moustache.', 'A schoolgirl with braids in a dress.']
for (let i = 0; i < list.length; i++) { await p.getByLabel(/Who are they/).fill(list[i]); await p.getByRole('button', { name: 'Meet them' }).click(); const t = Date.now(); await p.locator('.stage canvas').waitFor(); await p.waitForTimeout(i ? 2600 : 300); if (!i) { await p.locator('.stage').screenshot({ path: '.cache/look2/f-early.png' }); await p.waitForTimeout(2500) } await p.locator('.stage').screenshot({ path: `.cache/look2/f-${i}.png` }) }
console.log(errs); await b.close()
