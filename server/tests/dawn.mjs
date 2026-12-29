// The early morning: papers, milk and bread (scene/dawn.ts), without a page: python -m pytest runs it with the layout of the server on its input.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dawn-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, l = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/'
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['dawn', 'platform', 'ride', 'aboard', 'rails', 'timetable'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n') : q.endsWith('/src/net.ts') ? 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }' : null }
  await build({ input: all, output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l)
  const frames = T.lines.stations.map(s => T.frameOf(s)), N = Array.from({ length: 997 }, (_, i) => i)
  ok('every place where papers are sorted is a real station with stairs', T.PAPERS.every(y => frames.some(f => f.area === y.area && f.key[0] === y.corr && f.s.bridge)), T.PAPERS.map(y => y.area).join(' ')); ok('first of all the one that is written down', T.PAPERS[0].area === 'csmt')
  ok('all over by breakfast, nothing at night or noon', [0, 2, 3.9, 9, 12, 18, 23].every(h => T.busy(h) === 0 && !N.some(n => T.rides(n, h))) && T.busy(5.2) === 1 && T.busy(4.3) < .3 && T.busy(6.2) < .3)
  ok('papers, milk and bread, each at its hours', ['paper', 'milk', 'bread'].every(q => N.some(n => T.loadOf(n) === q)) && N.filter(n => T.rides(n, 6.5)).length === N.length && N.every(n => T.rides(n, 5.1) === (T.loadOf(n) === 'milk')))
  ok('the load gets less, never more', N.slice(0, 5).every(n => { let last = 1; for (let h = 5; h < 8.5; h += .05) { const q = T.left(n, h); if (q > last + 1e-9 || q < 0) return false; last = q } return last === 0 }))
  let jump = 0, last = null, with_ = 0, empty = 0; for (let t = 0; t < 44; t += .05) { const c = T.carry(t); if (last && Math.abs(c.u - last.u) > .03) jump++; if (!c.back) with_++; else empty++; last = c } ok('to and fro with the crates, without a jump', jump === 0 && with_ > 200 && empty > 200, `${jump}`)
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
