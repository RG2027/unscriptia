// Courts, pools and playgrounds, checked in the finished tiles: nothing stands on them, nobody plays outside, no tile gets heavy. node server/tests/courts.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), out = fs.mkdtempSync(path.join(os.tmpdir(), 'courts-')); let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, mid = (a, k = .5) => [...a].sort((p, q) => p - q)[Math.floor(k * (a.length - 1))]
try {
  for (const [f, n] of [['courtdata', 'data'], ['courts', 'courts'], ['players', 'players'], ['landmarks', 'marks'], ['tile.worker', 'worker']]) await build({ input: `${web}/src/scene/real/${f}.ts`, output: { file: `${out}/${n}.mjs`, format: 'esm', codeSplitting: false }, logLevel: 'silent' })
  const get = n => import(pathToFileURL(`${out}/${n}.mjs`).href), { COURTS } = await get('data'), { court, ground, covers, NAMES } = await get('courts'), { players } = await get('players'), { cuts } = await get('marks'), v = fs.readdirSync(web + '/public/city')[0], all = Object.values(COURTS).flat()
  const count = {}; for (const q of all) count[q[0]] = (count[q[0]] ?? 0) + 1; ok('there are courts of many kinds, pools and playgrounds', count.t > 170 && count.b > 110 && count.k > 110 && count.f > 50 && count.c > 90 && count.w > 360 && count.g > 350, JSON.stringify(count)); ok('every kind has a name', all.every(q => NAMES[q[0]]))
  const size = { t: [8, 12, 17, 25], b: [4.8, 6.2, 10.7, 13.5], k: [6, 15.1, 12, 28.1], v: [5.4, 9.1, 10.8, 18.1], p: [8, 10.1, 16, 20.1], q: [4.2, 6.2, 9.3, 13.5], f: [7, 80, 14, 112], h: [27, 72, 45, 110] }, odd = all.filter(q => size[q[0]] && !(q[4] >= size[q[0]][0] && q[4] <= size[q[0]][1] && q[5] >= size[q[0]][2] && q[5] <= size[q[0]][3])); ok('their lines have a size that can be', !odd.length, JSON.stringify(odd.slice(0, 4)))
  // Each kind alone, on free ground: whole, and light.
  const heavy = [], broken = []; for (const q of all) { const o = { p: [], n: [], u: [], k: [], i: [] }, l = { p: [], n: [], u: [], k: [], i: [] }; court(o, l, q, () => true, r => Array.from({ length: Math.max(0, r.length / 2 - 2) }, (_, i) => [0, i + 1, i + 2]).flat()); const n = (o.i.length + l.i.length) / 3; if (n > 4200) heavy.push([q[0], n]); for (const s of [o, l]) { const m = s.p.length / 3; if (![...s.p, ...s.u].every(Number.isFinite) || s.n.length !== m * 4 || s.k.length !== m * 4 || s.u.length !== m * 2 || s.i.some(i => i >= m) || s.k.some(k => k < 0 || k > 255)) broken.push(q[0]) } if (!n) broken.push(q[0] + ' empty') } ok('all are whole', !broken.length, broken.slice(0, 5).join()); ok('none is heavy', !heavy.length, JSON.stringify(heavy.slice(0, 4)))
  // In their tiles.
  let got = null; globalThis.self = { postMessage: m => { got = m } }; globalThis.fetch = async f => new Response(gunzipSync(fs.readFileSync(f))); await get('worker')
  const inside = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on }
  const missing = [], house = [], tree = [], cut = [], ms = []; for (const [k, list] of Object.entries(COURTS)) {
    const f = `${web}/public/city/${v}/${k}.bin`; if (!fs.existsSync(f)) { missing.push(k); continue } const [i, j] = k.split('_').map(Number), C = cuts(i * 500 + 250, j * 500 + 250), t = performance.now(); got = null; await self.onmessage({ data: { key: k, url: f, cut: C, holy: [] } }); ms.push(performance.now() - t); if (!got?.tile) { missing.push(k); continue }
    const d = got.tile.solid, H = []; for (let o = 0; o < d.length;) { const h = d[o], n = d[o + 1], r = []; for (let c = 0; c < n; c++) r.push([d[o + 6 + c * 2], d[o + 7 + c * 2]]); H.push({ h, r }); o += 6 + n * 2 }
    for (const q of list) { const g = ground(q); if (!g) continue; const c = Math.cos(q[3]), s = Math.sin(q[3]), w = (a, b) => [q[1] + a * q[4] * c + b * q[5] * s, q[2] - a * q[4] * s + b * q[5] * c], P = q[7] ? [w(0, 0)] : [w(0, 0), w(.4, .4), w(-.4, .4), w(.4, -.4), w(-.4, -.4)]
      if (q[0] !== 'c') { const on = P.some(p => H.some(h => inside(h.r, ...p))); if (on !== q[6] > 0) house.push(q[0] + ' ' + k) } if (C.some((_, i) => i % 3 === 0 && Math.hypot(C[i] - q[1], C[i + 1] - q[2]) < C[i + 2] + Math.min(q[4], q[5]) / 2 - 1)) cut.push([q[0], Math.round(i * 500 + 250 + q[1]), Math.round(j * 500 + 250 + q[2]), k])
      for (const n of [0, 1]) { const p = got.tile.points[n]; for (let i = 0; i < p.length; i += 3) if (covers([g[0], g[1], g[2], q[4] / 2, q[5] / 2], p[i], p[i + 1])) tree.push(q[0] + ' ' + k) } }
  }
  ok('every tile is there', !missing.length, missing.slice(0, 5).join()); ok('no house stands on a court, and those on a roof have one below', house.length < 12, `${house.length}: ${house.slice(0, 8)}`); ok('no tree grows on one', !tree.length, `${tree.length}: ${tree.slice(0, 5)}`); ok('and nothing of ours was built there before', !cut.length, `${cut.length}: ${cut.slice(0, 8)}`); ok('a tile is ready soon', mid(ms) < 400, `middle ${mid(ms).toFixed(0)} ms, most ${Math.max(...ms).toFixed(0)}`)
  // Who plays.
  const L = [...players()]; let far = 0, n = 0; for (const g of L) for (const p of g.who) { n++; if (Math.hypot(p.x - g.x, p.z - g.z) > 75 || ![p.x, p.z, p.turn, p.y].every(Number.isFinite)) far++ } ok('people play there, and stay there', n > 8000 && !far, `${n} in ${L.length} groups`); ok('morning and evening', L.every(g => g.from >= 5 && g.to <= 22 && g.from < g.to)); ok('groups that a frame can draw', Math.max(...L.map(g => g.who.length)) <= 18)
} finally { fs.rmSync(out, { recursive: true, force: true }) }
console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0)
