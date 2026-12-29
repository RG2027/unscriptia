// People at the open doors of a local train, without a page: python -m pytest runs it with the layout of the server on its input.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hang-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, f = v => v.toFixed(2)
const l = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/', [SUN, WED, SAT] = [0, 3, 6]
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['ride', 'aboard', 'rails', 'timetable', 'real/busy', 'hang', 'platform'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n') : q.endsWith('/src/net.ts') ? 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }' : null }
  await build({ input: all, output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l)

  // --- when ---
  const lines = l.trains.lines, legs = q => q.stops.slice(0, -1).map((_, i) => i), k = (q, i, h, d) => T.crush(.12 + .88 * T.inTrain(l, q, i, h, d)), most = (d, h, way = 0, corr = '') => Math.max(...lines.filter(q => (!way || q.way === way) && (!corr || (q.corr ?? 'W') === corr)).flatMap(q => legs(q).map(i => k(q, i, h, d)))), hours = Array.from({ length: 48 }, (_, i) => i / 2)
  for (const c of 'WCH') { ok(`${c}: people hang out in the morning towards the city, in the evening on the way home`, most(WED, 9, 1, c) > .7 && most(WED, 19, -1, c) > .7 && most(WED, 9, -1, c) < .5 * most(WED, 9, 1, c) && most(WED, 19, 1, c) < .75 * most(WED, 19, -1, c), [most(WED, 9, 1, c), most(WED, 19, -1, c), most(WED, 9, -1, c), most(WED, 19, 1, c)].map(f).join(' ')) }
  ok('nobody at noon, at night and early in the morning', [0, 3, 5, 6, 12, 13, 14, 15, 16, 22, 23].every(h => most(WED, h) === 0)); ok('nobody on a Sunday, and none on a holiday, which has the crowd of a Sunday', hours.every(h => most(SUN, h) === 0)); ok('far fewer on a Saturday', Math.max(...hours.map(h => most(SAT, h))) < .6 * Math.max(...hours.map(h => most(WED, h))), f(Math.max(...hours.map(h => most(SAT, h)))))
  T.jam.lines = 'W'; ok('a failed signal packs every train of its line', most(WED, 13, 0, 'W') > .9 && most(WED, 13, 0, 'C') === 0); T.jam.lines = ''; ok('in the rain some push in', T.crush(1, 1) < .6 * T.crush(1) && T.crush(.7) === 0 && T.crush(1) === 1)
  const run = (corr, way, id) => lines.filter(q => (q.corr ?? 'W') === corr && q.way === way && q.stops.some(s => s[0] === id)).sort((a, b) => b.stops.length - a.stops.length)[0], full = (q, id, h, d = WED) => T.inTrain(l, q, q.stops.findIndex(s => s[0] === id), h, d)
  { const q = run('W', 1, 'virar'), way = ['virar', 'nallasopara', 'bhayander', 'dahisar', 'borivali2', 'andheri'].filter(id => q.stops.some(s => s[0] === id)).map(id => full(q, id, 9)); ok('a train to the city fills from station to station, and empties in town', way.length > 4 && way.every((v, i) => !i || v >= way[i - 1]) && way[0] < .55 * way.at(-1) && full(q, q.stops.at(-2)[0], 9) < .75 * way.at(-1), way.map(f).join(' ')) }
  { const q = run('C', -1, 'dombivli'), way = ['thane', 'dombivli', 'kalyan'].filter(id => q.stops.some(s => s[0] === id)).map(id => full(q, id, 19)); ok('and one that goes home empties on the way', way.length > 1 && way.at(-1) < .85 * way[0], way.map(f).join(' ')) }

  // --- who ---
  let held = 0, feet = 0, free = 0, ids = 0; for (let n = 0; n < 400; n++) for (const z of T.IN.doors) for (const s of [-1, 1]) for (const e of T.EDGES) { const a = T.leans(17, 1, n, z, e), p = T.hanging(z, s, e, a); if (Math.abs(p.x) > 1.53) feet++; if (e && (a < .5 || Math.abs(Math.abs(p.z - z) - .54) > .01 || Math.sign(Math.sin(p.face)) !== s)) held++; if (T.leans(17, 0, n, z, e) || T.leans(0, 1, n, z, e) || T.leans(2, 1, n, z, e)) free++ }
  for (let i = 0; i < 2985; i++) { const a = T.adult(i); if ((a * .618034) % 1 > .905 || a % 5 !== i % 5) ids++ } ok('the feet stay on the floor of the coach', feet === 0); ok('whoever hangs out has the frame of the door beside him and looks out', held === 0, String(held)); ok('nobody leans out of a train that stands, or where there is no room', free === 0); ok('no children, and a man stays a man', ids === 0)
  const count = (k_, few) => { let c = 0; for (let n = 0; n < 500; n++) for (const e of T.EDGES) if (T.outside(n * 71, 0, 1, e, k_, few)) c++; return c / 1500 }; ok('the fuller, the more', count(0) === 0 && count(.3) < count(.6) && count(.6) < count(1) && count(1) > .8, [.3, .6, 1].map(v => f(count(v))).join(' ')); ok('fewer at the doors of the women', count(1, true) < .4 * count(1), f(count(1, true)))
  { const taken = T.PACKED, box = T.solids(4); ok('those who are squeezed in stand on the floor, not in a bench', T.IN.doors.every(d => taken.every(([x, z]) => Math.abs(x) < 1.4 && !box.some(b => x > b[0] + .02 && x < b[1] - .02 && d + z > b[2] + .02 && d + z < b[3] - .02)))) }

  // --- where ---
  let hit = 0, seen = 0, roomy = 0, on = 0; for (const [corr, way, id] of [['W', 1, 'andheri'], ['W', -1, 'dadar2'], ['C', 1, 'thane'], ['C', -1, 'kurla'], ['H', 1, 'vashi'], ['T', -1, 'thane']]) { const q = run(corr, way, id) ?? lines.find(q => q.corr === corr && q.way === way), c = T.corridors.get(corr), A = q.stops[0][1], B = q.stops.at(-1)[1]
    for (let v = Math.min(A, B); v < Math.max(A, B); v += 23) { const p = T.coachAt({ on: c, v, line: q }, 0), stations = T.stationsNear(p.x, p.z, 60); for (const s of [-1, 1]) { const r = T.room(p, s); seen++; if (r > .6) roomy++; if (r > .05) for (const z of T.IN.doors) { const [x, y] = T.out(p, s * 2.3, z); if (stations.some(g => { const [a, b] = g.in(x, y); return g.s.plats.some(w => T.inside(w, a, b)) })) hit++ } } on++ } }
  ok('nobody leans into a platform', hit === 0, `${hit} of ${seen}`); ok('and there is room for it on most of the way', roomy > .8 * seen, f(roomy / seen))
  { const p = { x: 0, z: 0, turn: 0 }, near = d => T.room(p, 1, [{ x: d, z: 0 }], []); ok('while another train comes by they pull in', near(3.7) < .05 && near(4.4) < .7 && near(5.2) === 1 && T.room(p, -1, [{ x: 3.7, z: 0 }], []) === 1 && T.room(p, 1, [{ x: 3.7, z: 60 }], []) === 1, [3.7, 4.4, 5.2].map(d => f(near(d))).join(' ')) }
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0)
