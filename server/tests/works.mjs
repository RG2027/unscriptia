// The petrol pumps, checked where they stand on the map: node server/tests/works.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), out = fs.mkdtempSync(path.join(os.tmpdir(), 'works-')); let bad = 0
const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, mid = (a, k = .5) => [...a].sort((p, q) => p - q)[Math.floor(k * (a.length - 1))]
try {
  for (const [f, n] of [['forge.work', 'forge'], ['real/pumps', 'pumps'], ['real/landmarks', 'marks'], ['real/tile.worker', 'worker']]) await build({ input: `${web}/src/scene/${f}.ts`, output: { file: `${out}/${n}.mjs`, format: 'esm', codeSplitting: false }, logLevel: 'silent' })
  const get = n => import(pathToFileURL(`${out}/${n}.mjs`).href), { work } = await get('forge'), { PUMPS, isles } = await get('pumps'), { cuts, taken } = await get('marks')
  const v = fs.readdirSync(web + '/public/city')[0], tiles = new Map(), T = 500
  let got = null; globalThis.self = { postMessage: m => { got = m } }; globalThis.fetch = async f => new Response(gunzipSync(fs.readFileSync(f))); await get('worker')
  /** The houses that the page draws in a tile: outlines in world metres. */
  const houses = async (i, j) => { const k = i + '_' + j; if (tiles.has(k)) return tiles.get(k); const f = `${web}/public/city/${v}/${k}.bin`, X = i * T + T / 2, Z = j * T + T / 2; let l = []; if (fs.existsSync(f)) { got = null; await self.onmessage({ data: { key: k, url: f, cut: cuts(X, Z), holy: [] } }); const d = got?.tile?.solid ?? []; for (let p = 0; p < d.length;) { const n = d[p + 1], r = []; for (let q = 0; q < n; q++) r.push([d[p + 6 + q * 2] + X, d[p + 7 + q * 2] + Z]); l.push({ h: d[p], r }); p += 6 + n * 2 } } tiles.set(k, l); return l }
  const inside = (r, x, z) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on }
  const at = async (x, z) => { const l = []; for (const a of new Set([-1, 1].map(e => Math.floor((x + e * 60) / T)))) for (const b of new Set([-1, 1].map(e => Math.floor((z + e * 60) / T)))) l.push(...await houses(a, b)); return l.some(h => inside(h.r, x, z)) }
  // --- the pumps ---
  ok('there are pumps', PUMPS.length > 225, PUMPS.length); ok('each has islands with dispensers, or is a tiny one', PUMPS.filter(p => !isles(p).length).every(p => p.w * p.d < 90), PUMPS.filter(p => !isles(p).length).length + ' without')
  let under = [], office = [], tris = [], ms = [], rough = 0; for (const [i, p] of PUMPS.entries()) {
    const c = Math.cos(p.turn), s = Math.sin(p.turn), w = (a, b) => [p.x + a * c + b * s, p.z - a * s + b * c]; let hit = 0; for (const a of [-.4, 0, .4]) for (const b of [-.4, 0, .4]) if (await at(...w(a * p.w, b * p.d))) hit++; if (hit) under.push(p.name + ' ' + i); if (p.own) { let h = 0; for (const a of [-3, 0, 3]) for (const b of [-1.8, 1.8]) if (await at(...w(p.own[0] + a, p.own[1] + b))) h++; if (h) office.push(p.name + ' ' + i) }
    if (!taken(p.x, p.z)) rough++; const t = performance.now(), m = work({ mark: 'pump', seed: i, more: true, arg: i }); ms.push(performance.now() - t); const pos = m.solid.at.find(q => q[0] === 'position')[1]; tris.push(pos.length / 9); if (pos.some(q => !Number.isFinite(q))) rough++; if (m.signs.length < 1) rough++
  }
  ok('no house stands under a roof', under.length === 0, `${under.length}: ${under.slice(0, 6)}`); ok('or in an office', office.length === 0, office.slice(0, 6).join(', ')); ok('all are whole and nothing is parked in them', !rough, rough); ok('none is heavy', Math.max(...tris) < 90000, `middle ${mid(tris)}, most ${Math.max(...tris)}`); ok('each is ready soon', mid(ms, .9) < 120, `middle ${mid(ms).toFixed(0)} ms, most ${Math.max(...ms).toFixed(0)}`)
} finally { fs.rmSync(out, { recursive: true, force: true }) }
console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0)
