// Trains, metro, buses and aircraft in the browser, without a page: python -m pytest runs it with the layout of the server on its input.
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../..', import.meta.url)), src = f => import(new URL(`../../web/src/${f}.ts`, import.meta.url).href), json = f => JSON.parse(gunzipSync(fs.readFileSync(f)))
const table = await src('scene/timetable'), metros = await src('scene/metros'), rail = await src('find/rail'), ways = await src('scene/real/busways'), sky = await src('scene/real/skyway')
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }

// --- trains: the browser finds the same ones as the server ---
const { layout: l, asked, area } = JSON.parse(fs.readFileSync(0, 'utf8')); table.unpack(l); table.unpack(l)
const by = new Map(l.trains.lines.map(q => [q.id, q]))
ok('every line has its stops', l.trains.lines.every(q => q.stops.length > 1 && q.track >= 0 && q.runs.length))
ok('a train is where the server says', asked.every(([line, k, from, to, opens, leaves, arrives]) => { const q = by.get(line), s = table.startOf(l, q, k), at = a => q.stops.find(p => p[0] === a); return Math.abs(s + at(from)[2] - opens) < .2 && Math.abs(s + at(from)[3] - leaves) < .2 && Math.abs(s + at(to)[2] - arrives) < .2 }), asked.length + ' rides')
ok('the next run after a second', l.trains.lines.every(q => [-20000, -1, 0, 500.5, 14399, 14400, 99999].every(t => { const k = table.runFrom(l, q, t); return table.startOf(l, q, k) >= t && table.startOf(l, q, k - 1) < t })))
const old = { trains: { period: 300 } }, line = { off: 40, stops: [] }; ok('lines at even times still work', table.startOf(old, line, 3) === 940 && table.runFrom(old, line, 341) === 2 && table.runFrom(old, line, 340) === 1)

// --- finding the way with it ---
const city = json(`${root}web/public/city/${l.city.v}/lines.json`), viaducts = metros.tidy(city.metro), halts = metros.halts(city, viaducts)
const net = rail.network(l, { stations: [], frame: () => null, corridors: new Map(), lines: {}, halts, metro: metros.metroLineOf, ride: metros.metroRide, rest: 18, every: 480 })
const go = (a, b) => rail.plan(net, new Map([[a, 60]]), new Map([[b, 60]]))
const fast = go('churchgate', 'virar'); ok('Churchgate to Virar without a change', fast?.rides.length === 1 && /Virar/.test(fast.rides[0].train.to) && fast.rides[0].train.kind === 'Fast', fast && `${(fast.time / 60).toFixed(0)} min, every ${(fast.rides[0].train.every / 60).toFixed(1)} min`)
const far = go('marinelines', 'C:asangaon'); ok('Marine Lines to Asangaon', far?.rides.length >= 2, far && far.rides.map(r => r.train.to).join(', '))
const due = rail.due(fast.rides[0].train, fast.rides[0].a, 1000), next = Math.min(...l.trains.lines.filter(q => q.id.startsWith('WDF') && q.stops[0][0] === 'churchgate' && q.stops.at(-1)[0] === 'virar').map(q => table.startOf(l, q, table.runFrom(l, q, 1000 - q.stops[0][3] + 3)) + q.stops[0][3] - 3 - 1000)); ok('the next train to Virar', Math.abs(due - next) < .5, due.toFixed(0) + ' s')
ok('a train that does not go there is not offered', rail.part(net.trains.find(t => t.id === 'R0'), 5, 2) === null)
const m1 = halts.filter(h => h.line === '1'), under = go(m1.at(-1).id, m1[0].id); ok('Versova to Ghatkopar by metro', under?.rides.length === 1 && under.time / 60 > 18 && under.time / 60 < 32, under && (under.time / 60).toFixed(0) + ' min')

// --- metro ---
const S = metros.shuttles(halts), ends = id => { const s = S.find(q => q.line === id); return s && s.ends.join(' - ') + ' ' + s.at.length }
ok('the real lines', ends('1') === 'Ghatkopar - Versova 12' && ends('2A') === 'Andheri (West) - Dahisar (East) 17' && ends('7') === 'Dahisar (East) - Gundavali 14' && ends('2B') === 'Mandale - Chembur 6' && /Kashigaon 3$/.test(ends('9')), S.map(s => s.line + ': ' + ends(s.line)).join('; '))
ok('line 3 below the ground', halts.filter(h => h.line === '3').length === 27 && halts.filter(h => h.line === '3').every(h => h.way < 0))
const starts = metros.metroStarts('1', 'Versova', 8), clock = s => (s / 600 + 8) % 24, day = starts.map(clock).sort((a, b) => a - b); ok('line 1 runs from 5:30 to 23:25', Math.abs(day[0] - 5.5) < .01 && day.at(-1) < 23.42 && day.at(-1) > 22.6 && starts.length === 34, starts.length + ' a day')
const gap = h => { const q = day.filter(c => c >= h && c < h + 2); return (q[1] - q[0]) * 600 }; ok('every 3.5 minutes when busy, every 7 when calm', Math.abs(gap(9) - 210) < 1 && Math.abs(gap(12) - 420) < 1)

// --- buses ---
const busmap = fs.readFileSync(root + 'web/src/scene/real/busmap.ts', 'utf8'), v = /v: '(\w+)'/.exec(busmap)[1], cells = /has: '([^']+)'/.exec(busmap)[1].split(' '), dir = `${root}web/public/bus/${v}/`, files = fs.readdirSync(dir)
ok('the list of the files is right', files.length === cells.length && cells.every(c => files.includes(c + '.json'))); const size = files.map(f => fs.statSync(dir + f).size), sum = size.reduce((a, b) => a + b); ok('small files', sum < 1.5e6 && Math.max(...size) < 40000, `${files.length} files, ${(sum / 1e3).toFixed(0)} kB, the biggest ${(Math.max(...size) / 1e3).toFixed(0)} kB`)
const W = new ways.Ways(2000), X = area.x, Z = area.z; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = (Math.floor(X / 2000) + a) + '_' + (Math.floor(Z / 2000) + b); if (files.includes(k + '.json')) W.put(k, json(dir + k + '.json')) }
const near = [...W.all.values()].map(w => ({ w, on: w.near(X, Z, 330) })).filter(q => q.on.length); ok('buses at Andheri', near.length > 8 && near.some(q => q.w.ref === '308'), [...new Set(near.map(q => q.w.ref))].join(' '))
const p = { x: 0, z: 0, dx: 0, dz: 0, half: 0 }; let jump = 0, holes = 0, off = 0
for (const { w } of near) for (const q of w.parts) { let was = null; for (let s = q.s; s < q.end; s += 5) { if (!w.point(s, p)) { holes++; continue } if (was) jump = Math.max(jump, Math.hypot(p.x - was[0], p.z - was[1])); was = [p.x, p.z]; if (!(p.half > .5 && p.half < 9)) off++ } }
ok('a bus drives on without a jump', jump < 5.2 && !holes && !off, `${jump.toFixed(2)} m in a step of 5, ${holes} holes, ${off} odd widths`); const seam = near.some(({ w }) => w.parts.some((q, i) => i && Math.abs(q.s - w.parts[i - 1].end) < .6 && Math.hypot(q.x[0] - w.parts[i - 1].x.at(-1), q.z[0] - w.parts[i - 1].z.at(-1)) < .6)); ok('a route goes on in the next file', seam)
const one = new ways.Way('a', '1', '', 600, 0, 330, 30); ok('hours over midnight', one.open(330) && one.open(1439) && one.open(10) && !one.open(31) && !one.open(200)); const n = W.all.size; for (const k of W.keys()) W.drop(k); ok('what is dropped is gone', n > 20 && W.all.size === 0)
ok('our older lines work the same way', (o => o.length === 2 && o[0].halts.join() === '30' && o[1].halts.join() === '70' && o[1].point(0, p) && p.x === 100)(ways.olden([{ at: 0, side: 1, ref: 'A', to: 'B', real: false, path: [[0, 0], [100, 0]], half: 4, halts: [30] }])))

// --- aircraft ---
const LAT = 19.0895, place = (la, lo) => [-24190.5 - (la - LAT) * 110700, -4175.7 - (lo - 72.866) * 105200], RUN = [[-23188, -5309, -25187, -3252], [-24121, -5717, -24070, -2253]], all = sky.ways(RUN)
const air = (...q) => ({ t: 1000, ac: [q] }), jet = (...q) => sky.jets(air(...q), place)[0]
const [ta, tb] = [-24121, -5717], lon = 72.866 + (-4175.7 - (tb - 9000)) / 105200, lat = LAT + (-24190.5 - ta) / 110700
{ const j = jet('a', 'AIC101', 'A20N', lat, lon, 520, 70, 270, -3.6, 0); let was = sky.fly(j, 1000, all), step = 0, up = 0, down = 0, last = was; ok('it starts where it was seen', Math.abs(was.x - j.x) < 60 && Math.abs(was.z - j.z) < 60 && Math.abs(was.y - 520) < 1)
  for (let t = 1000.25; t < 1300; t += .25) { const q = sky.fly(j, t, all); if (!q) break; step = Math.max(step, Math.hypot(q.x - was.x, q.y - was.y, q.z - was.z)); if (q.y > was.y + .001) up++; if (q.y === 0 && !down) down = q.z; was = last = q }
  ok('it lands on the runway and rolls out', up === 0 && step < 25 && down > tb && down < tb + 900 && last.y === 0 && last.z < -2253 && Math.abs(last.x - ta) < 40, `touches ${(down - tb).toFixed(0)} m behind the threshold, longest step ${step.toFixed(1)} m`) }
{ const j = jet('b', 'IGO5', 'A21N', LAT + (-24190.5 + 24110) / 110700, 72.866 + (-4175.7 + 5000) / 105200, 0, 45, 270, 0, 0), a = sky.fly(j, 1001, all), b = sky.fly(j, 1060, all), c = sky.fly(j, 1150, all); ok('it takes off', a.y === 0 && b.y > 50 && c.y > b.y + 500 && c.z > b.z, `${b.y.toFixed(0)} m after a minute`) }
{ const j = jet('c', '', '', 19.3, 72.95, 900, 120, 200, -10, 0), low = Math.min(...[0, 60, 200, 500].map(s => sky.fly(j, 1000 + s, all).y)); ok('nobody comes down on the houses', low >= 400, low + ' m'); ok('an old answer is not used', sky.fly(j, 1000 + sky.GOOD + 1, all) === null) }
{ const s = new sky.Skyway(RUN, place), A = air('d', 'X', '', 19.2, 72.9, 3000, 200, 90, 0, 0), B = { t: 1216, ac: [['d', 'X', '', 19.2004, 73.31, 3100, 200, 90, 0, 0], ['e', 'Y', '', 19.1, 72.87, 3000, 200, 90, 0, 0]] }; let was = null, step = 0
  for (let t = 1000; t < 1400; t += .5) { const now = t < 1216 ? A : B, q = s.update(now, t, () => false).find(p => p.id === 'd'); if (was) step = Math.max(step, Math.hypot(q.x - was.x, q.z - was.z)); was = { ...q } } ok('a new answer moves nobody with a jump', step < 230, step.toFixed(0) + ' m in half a second'); ok('nobody appears in the middle of the picture', !s.update(B, 1401, () => false).some(p => p.id === 'e') && s.update(B, 1402, () => true).some(p => p.id === 'e')); ok('no news, no aircraft', !s.live(null, 5) && !s.live(B, 1216 + sky.GOOD) && s.live(B, 1300)) }
console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0)
