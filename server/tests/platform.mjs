// People at a train that comes in (scene/platform.ts), without a page: python -m pytest runs it with the layout of the server on its input.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'platform-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, l = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/'
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['platform', 'ride', 'aboard', 'rails', 'timetable'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n') : q.endsWith('/src/net.ts') ? 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }' : null }
  await build({ input: all, output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l)
  const lines = l.trains.lines, find = (c, way, fast) => lines.filter(q => (q.corr ?? 'W') === c && q.way === way && /Fast/.test(q.name) === fast).sort((a, b) => b.stops.length - a.stops.length)[0], frames = new Map(T.lines.stations.map(s => T.frameOf(s)).map(f => [f.key, f]))

  // The coaches: counted from Churchgate, whichever way the train goes.
  const up = { way: 1 }, down = { way: -1 }; ok('coach 10 from Churchgate is for women', T.forWhom(up, 9) === 'women' && T.forWhom(down, 2) === 'women' && T.forWhom(up, 10) === 'part' && T.forWhom(down, 1) === 'part' && T.forWhom(up, 6) === 'senior' && T.forWhom(down, 5) === 'senior' && T.forWhom(up, 0) === null)
  ok('every number has a woman of its own', Array.from({ length: 200 }, (_, i) => T.she(T.woman(1000 + i))).every(q => q) && T.woman(1005) === 1005); ok('men go to another door', !T.welcome(up, 9, 0, 1003) && T.welcome(up, 9, 0, 1000) && !T.welcome(up, 6, 0, 1000) && T.welcome(up, 10, 6.9, 1003) !== T.welcome(up, 10, -6.9, 1003))

  // Every stop of the long lines, at nine in the morning.
  let stops = 0, doors = 0, walks = 0, off = 0, high = 0, wrong = 0, men = 0, none = []; const t9 = 60 * 60 * 0; for (const line of [find('W', 1, false), find('W', -1, true), find('C', 1, true), find('C', -1, false), find('H', 1, false), find('T', -1, false)]) for (const s of line.stops.slice(1)) {
    const f = [...frames.values()].find(q => q.area === s[0] && q.tracks.some(r => r.key === T.platform(s[0], line.corr ?? 'W', line.track))); if (!f) continue; const k = T.runFrom(l, line, t9 + 14400 - 60), at = T.startOf(l, line, k) + s[2], h = T.halted(l, f, at + 3).find(q => q.line === line && q.k === k); stops++; if (!h) { none.push(s[0]); continue } doors += h.doors.length
    if (Math.abs(h.at - at) > 1e-6 || Math.abs(h.until - h.at) < 20) wrong++
    const m = h.doors[18] ?? h.doors[0]; for (let t = at + 1; t < at + 168; t += 1) for (const p of T.leaving(f, h, t, m.x, m.z, 60, 400)) { const [a, b] = f.in(p.x, p.z), floors = T.stationFloors(p.x, p.z), street = p.y < .01; walks++; if (T.she(p.id) === false) men++
        if (!street && !(p.y > .8 + f.y && f.s.plats.some(q => T.inside(q, a, b))) && !floors.some(q => Math.abs(q - p.y) < .5)) off++; if (p.y > T.DECK + f.y + .01) high++ } }
  ok('nearly every stop has a platform and doors to it', none.length < stops * .06 && doors > stops * 25, `${stops} stops, ${doors} doors, none at ${none.join(' ')}`); ok('they stop when the timetable says', wrong === 0); ok('people come out', walks > 20000, String(walks)); ok('both men and women', men > walks * .3 && men < walks * .75, (men / walks).toFixed(2)); ok('everybody has a floor under his feet', off < walks * .02 && high === 0, `${off} of ${walks} beside it`)

  // One stop in detail: Andheri or the next big one.
  const line = find('W', 1, false), s = line.stops.find(q => q[0] === 'andheri') ?? line.stops[9], f = [...frames.values()].find(q => q.area === s[0] && q.key[0] === 'W'), k = T.runFrom(l, line, 14400 - 60), at = T.startOf(l, line, k) + s[2], h = T.halted(l, f, at + 1).find(q => q.line === line && q.k === k), d = h.doors[10], see = t => T.leaving(f, h, t, d.x, d.z, 500, 999)
  ok('nobody is out before the doors are there', see(at + .5).length === 0 && see(at + 4).length > 3, `${see(at + 4).length} after 4 s, ${see(at + 20).length} after 20`); ok('and all are gone after a while', see(at + 235).length < see(at + 20).length * .25, String(see(at + 235).length)); ok('the same for everybody', JSON.stringify(see(at + 12)) === JSON.stringify(see(at + 12)))
  { let big = 0; for (let t = at + 2; t < at + 100; t += .5) { const a = see(t), b = see(t + .1); for (const p of a) { const q = b.find(o => o.id === p.id && o.gone > p.gone && o.gone < p.gone + .3); if (q && Math.hypot(p.x - q.x, p.z - q.z) > .25) big++ } } ok('nobody jumps', big === 0, String(big)) }
  ok('the train keeps its people for whoever rides in it', T.leaving(f, h, at + 5, d.x, d.z, 500, 999, d.coach).length < see(at + 5).length)
  // Waiting, getting in, and coming again.
  const [ex, ez] = f.in(d.x, d.z), [wx, wz] = f.out(ex + 1, ez + Math.sign((f.s.plats.flat().filter(q => Math.abs(q[1] - ez) < 12).reduce((a, q) => a + q[1], 0) / f.s.plats.flat().filter(q => Math.abs(q[1] - ez) < 12).length) - ez) * 2.4), w = { x: wx, z: wz, face: 0, track: f.tracks.find(q => q.key === h.key), id: 1003, wish: .5 }
  ok('he waits until the first are out', T.boarding(h, w, at + 1) === null); const m1 = T.boarding(h, w, at + 6.5), m2 = T.boarding(h, w, at + 16); ok('then he walks to the door and is in before it goes', m1 && !m1.in && m2?.in && Math.hypot(m2.x - wx, m2.z - wz) < 9, JSON.stringify([m1, m2])); ok('and all is over when the train has left', T.boarding(h, w, h.until + 3) === null); ok('nobody gets into a train that ends here', T.boarding({ ...h, last: true }, w, at + 9) === null)
  const c = [1, 5, 10, 20, 40, 80, 200].map(q => T.coming(f, w, 60, q)); ok('others come down the stairs to his place', c[0] === null && c[6] > 9 && c.some(q => q && typeof q === 'object'), JSON.stringify(c.map(q => q?.y?.toFixed(1) ?? q))); ok('who does not want this train stays', T.coming(f, w, 0, 1) > 1e6); { let last = null, big = 0; for (let q = 0; q < 200; q += .1) { const p = T.coming(f, w, 60, q); if (p && typeof p === 'object') { if (last && Math.hypot(p.x - last.x, p.z - last.z) > .25) big++; last = p } } ok('on foot, without a jump, and to the right spot', big === 0 && last && Math.hypot(last.x - w.x, last.z - w.z) < .5) }
  const go = T.doorAt([h], at + 5, wx, wz, d.x - wx, d.z - wz), edge = [d.x + (wx - d.x) * .3, d.z + (wz - d.z) * .3]; ok('on foot one walks into the open door', go === null && T.doorAt([h], at + 5, ...edge, d.x - wx, d.z - wz)?.coach === d.coach && T.doorAt([h], at + 5, ...edge, wx - d.x, wz - d.z) === null && T.doorAt([h], h.until + 1, ...edge, d.x - wx, d.z - wz) === null)
  { const n = 300, t0 = performance.now(); for (let i = 0; i < n; i++) for (const q of T.halted(l, f, at + 10 + i * .02)) T.leaving(f, q, at + 10 + i * .02, d.x, d.z, 75, 90); const ms = (performance.now() - t0) / n; ok('light work for one picture', ms < 4, ms.toFixed(2) + ' ms') }
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
