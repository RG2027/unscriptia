// The inside of a local train, without a page: python -m pytest runs it with the layout of the server on its input.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'train-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, f = v => v.toFixed(2)
const l = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/'
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['ride', 'grips', 'aboard', 'rails', 'timetable', 'real/busy'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n') : q.endsWith('/src/net.ts') ? 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }' : null }
  await build({ input: all, output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l)

  // --- inside one coach ---
  for (let c = 0; c < 12; c++) {
    const q = T.spotsIn(c), box = T.solids(c), stands = q.filter(s => s.look !== 1), near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); let least = 9, pair = ''; q.forEach((a, i) => q.forEach((b, j) => { if (j > i && near(a, b) < least) { least = near(a, b); pair = `${f(a.x)} ${f(a.z)} / ${f(b.x)} ${f(b.z)}` } }))
    ok(`coach ${c}: nobody stands in somebody else`, least > .3, `${q.length} places, the closest two ${f(least)} m apart at ${pair}`); ok(`coach ${c}: nobody stands in a bench or a wall`, stands.every(s => !box.some(b => s.x > b[0] + .02 && s.x < b[1] - .02 && s.z > b[2] + .02 && s.z < b[3] - .02)), JSON.stringify(stands.find(s => box.some(b => s.x > b[0] + .02 && s.x < b[1] - .02 && s.z > b[2] + .02 && s.z < b[3] - .02)) ?? ''))
    { const S = q.filter(s => s.look > 13), G = [...T.handles(c), ...T.IN.doors.map(z => [0, z])]; ok(`coach ${c}: who holds on has a hand at a handle or a pole`, S.length > 20 && S.every(s => { const [x, z] = T.handOf(s); return G.some(g => Math.hypot(g[0] - x, g[1] - z) < .01) }), `${S.length} people`) }
    ok(`coach ${c}: everybody is inside`, q.every(s => Math.abs(s.x) < 1.5 && Math.abs(s.z) < 10)); ok(`coach ${c}: room for a crowd`, q.length > (T.cabOf(c) ? 85 : 110))
  }
  ok('the first class is only in some coaches', [...T.FORM].filter(k => k === 'A').length === 4 && T.kindOf(T.coachFor('first', 4)) === 'A' && T.kindOf(T.coachFor('door', 5)) !== 'A')
  for (const p of T.PLACES) for (let c = 0; c < 12; c++) { const at = T.coachFor(p.id, c); if (p.high > 1.4) ok(`${p.id} from coach ${c}: one can stand there`, T.free(at, p.x, p.z)) }
  // Whoever walks, walks through no bench, no wall and out of no window.
  let out = 0; for (let c = 0; c < 12; c++) { let x = 1.4, z = T.cabOf(c) ? 0 : 0, a = c; for (let i = 0; i < 6000; i++) { a = (a * 1.7 + .7) % 6.283; const n = T.step(c, x, z, Math.sin(a) * .06, Math.cos(a) * .06); [x, z] = n; if (!T.free(c, x, z)) out++ } } ok('a walk stays inside', out === 0)

  // --- people on the way ---
  const line = (corr, way, fast) => l.trains.lines.filter(q => (q.corr ?? 'W') === corr && q.way === way && /Fast/.test(q.name) === fast).sort((a, b) => b.stops.length - a.stops.length)[0], W = line('W', 1, true), heads = (coach, much, leg) => { const seed = T.seedOf(W, 3, coach); return T.spotsIn(coach).map((s, i) => T.whoIs(s, i, seed, leg, much)) }
  const few = heads(4, .1, 2).filter(v => v >= 0).length, half = heads(4, .5, 2).filter(v => v >= 0).length, full = heads(4, .95, 2).filter(v => v >= 0).length; ok('an empty train, a full one, a packed one', few < 16 && half > 35 && half < 80 && full > 95, `${few} ${half} ${full}`)
  ok('first on the benches', (s => s.filter((v, i) => v >= 0 && T.spotsIn(4)[i].look === 1).length > .6 * s.filter(v => v >= 0).length)(heads(4, .2, 2)))
  const a = heads(4, .7, 2), b = heads(4, .7, 3), stay = a.filter((v, i) => v >= 0 && v === b[i]).length / a.filter(v => v >= 0).length; ok('at a stop some get off and most stay', stay > .4 && stay < .85, f(stay)); ok('the same people for everybody who looks', JSON.stringify(a) === JSON.stringify(heads(4, .7, 2)))
  ok('nobody rides twice in one coach', new Set(a.filter(v => v >= 0)).size > .93 * a.filter(v => v >= 0).length)

  // --- the ride ---
  let jump = 0, lean = 0, runs = 0; for (const [corr, way] of [['W', 1], ['W', -1], ['C', 1], ['C', -1], ['H', 1], ['H', -1]]) { const q = l.trains.lines.filter(q => (q.corr ?? 'W') === corr && q.way === way)[0], t0 = T.startOf(l, q, 2) + q.stops[0][2] + 5, ride = T.trainRide(l, T.seatIn(q.id, 2, 4)); runs++
    let last = null, was = 0; for (let t = t0; t < t0 + 400; t += .05) { const p = ride.pose(t); if (last) { const d = Math.hypot(p.x - last.x, p.z - last.z), v = d / .05; if (was) jump = Math.max(jump, Math.abs(v - was)); was = v } lean = Math.max(lean, Math.abs(p.roll)); last = p } }
  ok('the coach glides: no jump between two pictures', jump < 1.2, `${f(jump)} m/s from one to the next at most on ${runs} lines`); ok('and rolls only a little', lean < .02)
  const [x, z] = T.out({ x: 10, z: 20, turn: .7 }, 1.2, -3), back = T.into({ x: 10, z: 20, turn: .7 }, x, z); ok('from the coach to the map and back', Math.hypot(back[0] - 1.2, back[1] + 3) < 1e-9)
  { const S_ = W.stops, t0 = T.startOf(l, W, 2), r = T.trainRide(l, T.seatIn(W.id, 2, 4)), at = r.news(t0 + S_[1][2] + 2), go = r.news(t0 + S_[1][3] + 5), end = r.news(t0 + S_[S_.length - 1][3]); ok('the board says where one is', /^At .*leaves in/.test(at.text) && /^Next: /.test(go.text) && !at.gone && !!end.gone, `${at.text} | ${go.text} | ${end.gone}`); ok('no train, no ride', T.trainRide(l, T.seatIn('nothing', 1, 4)) === null && r.pose(t0 - 500) === null) }
  for (const h of [3, 9, 13, 19, 23]) { const list = T.choices(l, (h - l.startHour + 24) % 24 * 60 * l.minute), ways = new Set(list.map(q => (q.line.corr ?? 'W') + q.line.way)); ok(`trains to choose from at ${h}`, h === 3 ? list.length < 9 : [...ways].filter(q => 'WCH'.includes(q[0])).length === 6 && list.length <= 17 && list.every(q => q.left >= 150), list.map(q => q.line.name).join(', ')) }
  // At a station the platform is beside the coach, and the train can be found from it.
  let sides = 0, stops = 0, found = 0; for (const q of [line('W', 1, false), line('W', -1, true), line('C', -1, true), line('H', 1, false)]) for (const s of q.stops.slice(1, -1)) { const t = T.startOf(l, q, 2) + s[2] + 6, p = T.trainRide(l, T.seatIn(q.id, 2, 4)).pose(t), side = T.platformSide(p); stops++; if (side) sides++; const [a, b] = T.out(p, (side || 1) * 3, 0), w = T.waiting(l, t, a, b); if (w) found++ }
  ok('a platform beside nearly every stop', sides > .9 * stops, `${sides} of ${stops}`); ok('whoever stands beside a train can get in', found > .95 * stops, `${found} of ${stops}`)
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0)
