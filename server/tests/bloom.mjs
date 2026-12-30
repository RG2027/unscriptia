// The flower market at Dadar and the line before Siddhivinayak (scene/bloom.ts, real/bloom.ts), without a page: python -m pytest runs it.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, { asks, mine } = JSON.parse(fs.readFileSync(0, 'utf8')), l = { startHour: 8, minute: 10 }
try {
  await build({ input: web + '/src/scene/bloom.ts', output: { file: dir + '/t.mjs', format: 'esm' }, logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const H = Array.from({ length: 2400 }, (_, i) => i / 100), D = (p, q) => Math.hypot(p.a - q.a, p.b - q.b), near = (a, b, d) => Math.abs(a - b) <= d
  // the flowers
  ok('the market opens at four, is fullest at dawn and quiet after ten', T.sells(3) === 0 && T.sells(4.3) > .6 && T.sells(6) === 1 && T.sells(10.9) < .5 && T.sells(23) === 0 && T.buys(6) === 1 && T.buys(12) < .2 && T.buys(2) === 0)
  ok('nothing jumps with the hour', H.every((h, i) => !i || [T.sells, T.buys, T.heaps].every(f => Math.abs(f(h) - f(H[i - 1])) < .03)))
  ok('heaps get lower through the morning', T.heaps(6) === 1 && T.heaps(9) < .8 && T.heaps(13) < .35); ok('the lorries are gone before eight', T.loads(5) === 1 && T.loads(7.5) === 0 && T.loads(3) === 0); ok('bulbs burn in the dark only', T.bulbs(4.5) && !T.bulbs(8) && T.bulbs(19) && !T.bulbs(23))
  { const S = T.SELLERS; let d = 99; for (const p of S) for (const q of S) if (p !== q) d = Math.min(d, D(p, q)); ok('each seller has room', S.length > 60 && d > 2.1, `${S.length}, closest ${d.toFixed(2)} m`); ok('all seven kinds are sold', new Set(S.map(q => q.sort)).size === T.SORTS.length)
    ok('they sit under the flyover, clear of its pillars and of both roads', S.every(q => q.a > T.MARKET.from && q.a < T.MARKET.to && Math.abs(q.b + 10.25) > 1.9 && Math.abs(q.b + 10.25) + T.BUYER < 5.2)) }
  { let jump = 0, out = 0; for (let i = 0; i < 40; i++) { let p = null; for (let t = 0; t < 900; t += .25) { const q = T.stroller(i, t); if (p && D(p, q) > .5) jump++; if (q.a < T.MARKET.from || q.a > T.MARKET.to || q.b > -4.2 || q.b < -16.4) out++; p = q } } ok('buyers walk from heap to heap and stay off the road', !jump && !out, `${jump} ${out}`) }
  { let jump = 0, p = null; for (let t = 0; t < 300; t += .1) { const q = T.carrier(t, 20, 1.2, .3); if (p && Math.abs(p.u - q.u) * 20 > .14) jump++; p = q } ok('bundles are carried at a walk', !jump) }
  // the line
  ok('Tuesday is by far the longest, Sunday a little longer than Monday', T.queue(2, 9) === 1 && T.queue(1, 9) < .25 && T.queue(0, 9) > T.queue(1, 9) && T.queue(6, 9) < .4); ok('they come before the door opens, and nobody stands there at night on other days', T.queue(2, 3) > .4 && !T.lets(2, 3) && T.lets(2, 3.5) && T.queue(4, 2) === 0 && T.queue(4, 23) === 0)
  ok('the door is shut for the prayers', !T.lets(2, 5) && !T.lets(2, 21) && T.lets(2, 24.2) && !T.lets(4, 12.4) && T.lets(4, 13) && !T.lets(4, 22)); ok('the length never jumps', [0, 1, 2, 3, 4, 5, 6].every(d => H.every((h, i) => !i || Math.abs(T.queue(d, h) - T.queue(d, H[i - 1])) < .02)))
  { let far = 0, close = 9; for (let i = 0; i < T.MOST; i++) { const p = T.waits(i, 500), q = T.waits(i + 1, 500); far = Math.max(far, D(p, q)); close = Math.min(close, D(p, q)) } ok('one behind the other', far < .8 && close > .5, `${T.MOST} people, ${close.toFixed(2)} to ${far.toFixed(2)} m`) }
  { let back = 0, jump = 0, w = 0; for (const no of [100, 1700, 3000]) { let p = null; for (let h = T.TUESDAY[0][0]; h < 24.5; h += .0002) { const g = T.served(2, h), i = no - Math.floor(g + 1e-6); if (i < 0 || i > T.MOST) { p = null; continue } const q = T.waits(i, g); if (q.who !== no) back++; if (p && D(p, q) > .5) jump++; if (!T.lets(2, h) && q.walks) w++; p = q } } ok('with every ticket one moves up smoothly to the door, and stands still during the prayers', !back && !jump && !w, `${back} ${jump} ${w}`) }
  { const R = T.RAILS; ok('between the rails', T.WAY.slice(1, 1 + 2 * R.rows).every(([a, b], i) => near(b, R.b + Math.floor(i / 2) * R.gap, 1e-9) && (near(a, R.a, 1e-9) || near(a, R.a + R.long, 1e-9)))) }
  { let jump = 0; for (let i = 0; i < 20; i++) { let p = null; for (let t = 0; t < 200; t += .1) { const q = T.leaves(i, 20, t); if (p && p.id === q.id && D(p, q) > 1.3) jump++; p = q } } ok('they come out at a walk', !jump) }
  // the calendar and the server
  { const at = (d, h) => { for (let t = 0; t < 14400 * 8; t += 60) { const q = T.temple(l, t); if (q.day === d && near(q.h, h, .06)) return true } return false }; ok('Tuesday begins at midnight and lasts until half past twelve the next night', at(2, .2) && at(2, 3.3) && at(2, 24.3) && !at(3, .2) && at(3, .8)) }
  { let w = 0; asks.forEach(([d, h, n], i) => { const [gone, many, when] = mine[i]; if (!near(gone, T.served(d, h), 1e-6) || !near(many, T.queue(d, h) * T.MOST, 5) || when !== null && !near(T.served(d, when), gone + n, 1e-4)) w++ }); ok('the server counts the same', !w, `${asks.length} asked, ${w} differ`) }
  { let jump = 0, p = null; const no = 1200; for (let t = 0; t < 14400 * 7; t += .4) { const q = T.temple(l, t); if (q.day !== 2 || q.h < 7 || q.h > 11) { p = null; continue } const o = T.onLine(l, no, t); if (p && Math.hypot(o.x - p.x, o.z - p.z) > .65) jump++; p = o } const [x, z] = T.place(T.TEMPLE, 1.5, 17.2); ok('somebody of the city moves up in the line that one sees', !jump, `${jump} door ${x.toFixed(1)}, ${z.toFixed(1)}`) }
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
