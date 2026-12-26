// residents walking, sitting and working, seen close
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../web/package.json', import.meta.url))('playwright-core')
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 700, height: 520 } })).newPage(), errs = []
p.on('pageerror', e => errs.push(String(e).slice(0, 300))); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 600)))
await p.goto(process.env.URL ?? 'http://localhost:8015/'); await p.waitForFunction(() => window.town?.get().status === 'live'); await p.addStyleTag({ content: '#root > *:not(:has(canvas)) { opacity: 0 }' })
await p.evaluate(() => { const T = window.town; setInterval(() => { T.time(11); T.set({ weather: 'clear' }) }, 250) })
const used = []
for (const want of ['sit', 'saree', 'auto', 'talk', 'work', 'walk']) {
  const r = await p.evaluate(([w, used]) => { const T = window.town, a = [...T.world.agents.values()].filter(q => !used.includes(q.id) && q.act.kind !== 'sleep' && !q.act.ride && (w === 'auto' || !q.act.by)), f = a.find(q => w === 'sit' ? q.act.pose === 'sit' : w === 'saree' ? q.look.top === 'saree' : w === 'auto' ? q.act.by === 'auto' : q.act.kind === w); if (!f) return null; T.set({ sel: f.id, follow: true }); return [f.id, w, f.act.kind, f.act.pose, f.look.top] }, [want, used])
  if (!r) { console.log('nobody for', want); continue } used.push(r[0]); if (want === 'auto') await p.waitForTimeout(1); await p.waitForTimeout(5200)
  await p.mouse.move(350, 260); for (let i = 0; i < 7; i++) { await p.mouse.wheel(0, -240); await p.waitForTimeout(60) } await p.waitForTimeout(900); await p.screenshot({ path: `.cache/look2/q-${want}.png` }); console.log(r.slice(1).join(' '))
}
console.log(errs); await b.close()
