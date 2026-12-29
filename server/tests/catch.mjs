// The fish that comes ashore at dawn (scene/catch.ts, real/harbour.ts), without a page: python -m pytest runs it.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catch-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, l = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/'
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['catch', 'platform', 'ride', 'aboard', 'rails', 'timetable'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n') : q.endsWith('/src/net.ts') ? 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }' : null }
  await build({ input: all, output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l)
  const H = Array.from({ length: 2400 }, (_, i) => i / 100), D = (a, b) => Math.hypot(a.a - b.a, a.b - b.b)
  ok('one dock and two villages', T.SITES.length === 3 && T.SITES.filter(s => s.kind === 'dock').length === 1)
  { let jump = 0, ground = 0, close = 0, worst = 0; const last = []; for (let h = 3; h < 11; h += .001) { const all = T.BOATS.map((_, i) => T.trawler(i, h)); all.forEach((p, i) => { if (p) { if (p.b > -2.6) ground++; if (last[i]) { const v = D(p, last[i]) / .6; worst = Math.max(worst, v); if (v > 4.5) jump++ } } last[i] = p }); for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) if (all[i] && all[j] && D(all[i], all[j]) < 13.5 && all[i].b > -4 && all[j].b > -4) close++ } ok('trawlers sail in and out without a jump', !jump, worst.toFixed(1) + ' m/s'); ok('none runs onto the quay', !ground, String(ground)); ok('no two lie in one place', !close, String(close)) }
  ok('six boats land before the forenoon is over', T.BOATS.every(q => q.from > 3.5 && q.from < 8 && q.to < 10 && q.to > q.from + 1.4)); ok('all is ashore before a boat leaves', T.BOATS.every((q, i) => T.ashore(i, q.to) === 1 && T.ashore(i, q.from) === 0)); ok('baskets pile up and are gone later', T.BOATS.every((q, i) => H.some(h => T.heap(i, h) > 5) && T.heap(i, q.from) === 0 && T.heap(i, q.from + 2) === 0))
  ok('the auction is held at dawn and lasts about an hour', [0, 1, 2].every(i => { const n = H.filter(h => h < 6.6 && T.auction(i, h) > .5).length / 100; return n > .7 && n < 1.3 }) && T.auction(0, 12) === 0 && T.auction(1, 20) === 0); ok('nobody works there in the evening', [13, 18, 23, 1].every(h => T.work(h) === 0 && T.sorting(h) === 0)); ok('nets are mended by day', T.mending(12) === 1 && T.mending(3) === 0)
  { let jump = 0, both = 0; for (const k of [0, 1]) { let l = null; for (let t = 0; t < 40; t += .02) { const u = T.toss(t, k); if (l !== null && u >= 0 && l >= 0 && Math.abs(u - l) > .06) jump++; l = u } } for (let t = 0; t < 40; t += .02) if (T.toss(t, 0) >= 0 && T.toss(t, 1) >= 0) both++; ok('baskets fly one after another', !jump && !both, `${jump} ${both}`) }
  { let jump = 0, l = null; for (let t = 0; t < 200; t += .05) { const q = T.ferry(t, 20, 1, 5, .3); if (l && Math.abs(q.u - l.u) * 20 / .05 > 1.05) jump++; if (q.u < 0 || q.u > 1) jump++; l = q } ok('carts go back and forth at a walk', !jump) }
  for (const half of [30, 26]) { let jump = 0, worst = 0; const last = []; for (let h = 0; h < 48; h += .0005) for (let i = 0; i < T.HULLS; i++) { const p = T.hull(i, h, half); if (p && last[i]) { const v = D(p, last[i]) / .3; worst = Math.max(worst, v); if (v > 4.6) jump++ } last[i] = p } ok(`the small boats of a village (${half}) sail smoothly`, !jump, worst.toFixed(1) + ' m/s'); ok(`they lie on the sand by day and are out before dawn (${half})`, [0, 1, 2, 3, 4].every(i => T.hull(i, 12, half).b > 0 && T.hull(i, 4, half) === null)) }
  const d = m => new Date(Date.UTC(2026, m, 15)); ok('no fishing in June and July', [0, 1, 2, 3, 4, 7, 8, 9, 10, 11].every(m => T.season(d(m))) && !T.season(d(5)) && !T.season(d(6))); ok('fish dries only in the dry months', T.drying(d(0)) && !T.drying(d(7)))
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
