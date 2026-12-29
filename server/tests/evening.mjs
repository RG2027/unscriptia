// The evening: the crowd at the beaches and the stalls for vada pav (scene/evening.ts), without a page: python -m pytest runs it with the layout of the server on its input.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evening-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, l = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/'
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['evening', 'platform', 'ride', 'aboard', 'rails', 'timetable'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n') : q.endsWith('/src/net.ts') ? 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }' : null }
  await build({ input: all, output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l)
  const sea = () => 75, crowd = (b, much, some = 1, more = true) => T.groups(b, much, more, some, sea).flatMap(g => g.folk)
  ok('four beaches', T.BEACHES.length === 4 && T.BEACHES.every(b => b.n > 40 && b.stalls > 3)); for (const b of T.BEACHES) {
    const n = [0, .1, .3, .6, 1].map(q => crowd(b, q).length); ok(`${b.id}: fuller step by step, empty at zero`, n[0] === 0 && n.every((q, i) => !i || q >= n[i - 1]) && n[4] > b.n * .5 && n[4] < b.n * .8, n.join(' '))
    const g = T.groups(b, 1, true, 1, sea), dry = g.every(q => q.folk.every(p => p.z < b.z + 75 && p.z > b.z + 2 && Math.abs(p.x - b.x) < b.half + 4)); ok(`${b.id}: nobody sits in the water or beyond the sand`, dry); ok(`${b.id}: the same for everybody`, JSON.stringify(g) === JSON.stringify(T.groups(b, 1, true, 1, sea))) }
  { const b = T.BEACHES[0]; let far = 0, before = null; for (let q = .3; q < .6; q += .0004) { const G = T.groups(b, q, true, 1, sea); if (before) G.forEach((g, i) => { const o = before[i]; if (o && Math.hypot(o.x - g.x, o.z - g.z) > 2) far++ }); before = G } ok('they come walking, nobody appears in the middle', far === 0, String(far)); ok('on Low about half', crowd(b, 1, .45).length < crowd(b, 1).length * .55) }
  { const b = T.BEACHES[1]; let jump = 0, last = null; for (let t = 0; t < 240; t += .1) { const o = T.others(b, .8, 1, t, sea); if (last) o.forEach((p, i) => { if (Math.hypot(p.x - last[i].x, p.z - last[i].z) > .6) jump++ }); last = o } ok('walkers and children go smoothly', jump === 0, String(jump)); ok('and stay dry', last.every(p => p.z < b.z + 75)) }
  ok('children, men and women', Array.from({ length: 200 }, (_, i) => T.who(i, 'child')).every(q => q * .618034 % 1 >= .93) && Array.from({ length: 200 }, (_, i) => T.who(i, 'woman')).every(q => q % 5 < 2) && Array.from({ length: 200 }, (_, i) => T.who(i, 'man')).every(q => q % 5 > 1))
  ok('many stalls, each with a name, a place and hours', T.VADA.length > 60 && T.VADA.every(([x, z, n, a, b, s]) => Number.isFinite(x + z) && n.length > 3 && a >= 6 && b > a && b <= 24 && s >= -1 && s < 7), String(T.VADA.length)); const i = T.VADA.findIndex(q => q[2] === 'Aram Vada Pav'); ok('Aram is shut on Sundays and at night', i >= 0 && T.open(i, 12, 1) && !T.open(i, 12, 0) && !T.open(i, 23, 1)); ok('nobody eats vada pav at four in the morning, most at half past six in the evening', T.hungry(4) < .15 && T.hungry(18.6) > .95 && T.hungry(13) > T.hungry(15))
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
