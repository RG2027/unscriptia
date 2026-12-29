// Trains that run late in the rain (scene/timetable.ts), beside what the server says of them (test_late.py), without a page: python -m pytest runs it with the layout of the server on its input.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'late-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, { layout: l, late: list, asks } = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/'
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['platform', 'ride', 'aboard', 'rails', 'timetable'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n') : q.endsWith('/src/net.ts') ? 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }' : null }
  await build({ input: all, output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l)
  const by = new Map(l.trains.lines.map(q => [q.id, q])); T.late.set(list)
  // The same second for every train, here and on the server.
  let far = 0, first = 0; for (const [id, k, at] of asks) { const q = by.get(id); if (Math.abs(T.startOf(l, q, k) - at) > .11) far++; if (T.runFrom(l, q, at - .5) !== k && Math.abs(T.startOf(l, q, T.runFrom(l, q, at - .5)) - at) > 1) first++ }
  ok('page and server agree about every train', asks.length > 500 && far === 0, `${far} of ${asks.length}`); ok('and find the same one', first === 0, String(first))
  let over = 0, jump = 0; for (const q of l.trains.lines) { let last = -1e9; for (let k = T.runFrom(l, q, 20000), e = k + 60; k < e; k++) { const at = T.startOf(l, q, k); if (at <= last) over++; last = at } } ok('no train overtakes the one before it', over === 0, String(over))
  for (const q of l.trains.lines.slice(0, 40)) { const k = T.runFrom(l, q, 30500); let last = null; for (let t = T.startOf(l, q, k) + q.stops[0][3]; t < T.startOf(l, q, k) + q.stops.at(-1)[2]; t += .5) { const p = T.trainAt(l, q, k, t); if (p && last && Math.abs(p.v - last.v) > 20) jump++; last = p } } ok('they move as smoothly as ever', jump === 0, String(jump))
  T.late.set([]); ok('and on time when nothing is wrong', asks.every(([id, k]) => { const q = by.get(id), d = Math.floor(k / q.runs.length); return T.startOf(l, q, k) === d * l.trains.period + q.runs[k - d * q.runs.length] }))
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
