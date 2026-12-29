// The dabbawalas: hours, trains and bicycles (scene/dabba.ts), without a page: python -m pytest runs it with the layout of the server on its input.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dabba-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, l = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/'
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['dabba', 'platform', 'ride', 'aboard', 'rails', 'timetable'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n') : q.endsWith('/src/net.ts') ? 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }' : null }
  await build({ input: all, output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l)
  const frames = T.lines.stations.map(s => T.frameOf(s)), hourOf = s => ((l.startHour + s / l.minute / 60) % 24 + 24) % 24, at = h => ((24 + h - l.startHour) * 60) * l.minute

  // The day of the boxes.
  ok('six days a week, not on a holiday', [1, 2, 3, 4, 5, 6].every(d => T.works(d, false)) && !T.works(0, false) && !T.works(3, true)); ok('five stations, each with a frame', T.YARDS.length === 5 && T.YARDS.every(y => frames.some(f => f.area === y.area && f.key[0] === y.corr)), T.YARDS.map(y => y.area).join(' '))
  const y = a => T.YARDS.find(q => q.area.startsWith(a)); ok('fetched at nine, brought by one, taken home by evening', T.roundOf(y('boriv'), 9) === 'fetch' && T.roundOf(y('church'), 12.8) === 'bring' && T.roundOf(y('church'), 14) === 'empty' && T.roundOf(y('boriv'), 17) === 'home' && T.YARDS.every(q => T.roundOf(q, 7) === null && T.roundOf(q, 19) === null))
  // Crates in and out of the trains.
  let bad1 = 0, high = 0, seen = 0, jump = 0; for (const j of T.JOBS) {
    const f = frames.find(q => q.area === j.area && q.key[0] === j.corr); let men = 0, heads = 0, most = 0, before = []; for (let t = at(j.from) - 10; t < at(j.to) + 60; t += .5) { const b = T.bearers(l, f, t, hourOf); most = Math.max(most, b.length); for (const p of b) { men++; seen++; if (![p.x, p.y, p.z, p.turn, p.crate.x, p.crate.y].every(Number.isFinite)) bad1++; if (p.crate.y > p.y + 1.5) heads++; if (p.y > T.DECK + f.y + .2 || p.y < -.3) high++; const q = before.find(o => o.n === p.n && Math.hypot(o.x - p.x, o.z - p.z) < 4); if (q && Math.hypot(q.x - p.x, q.z - p.z) > 1.3) jump++ } before = b }
    ok(`${j.load ? 'into' : 'out of'} the trains at ${j.area} ${j.from}`, men > 60 && heads > 20 && most <= 24, `${men} looks, ${most} at once`) }
  ok('nobody floats, sinks or jumps', bad1 === 0 && high === 0 && jump < seen * .004, `${bad1} ${high} ${jump} of ${seen}`); ok('no crates at night', T.JOBS.every(j => T.bearers(l, frames.find(q => q.area === j.area && q.key[0] === j.corr), at(3), hourOf).length === 0)); ok('the same coach, whichever way the train goes', T.luggage(1) + T.luggage(-1) === 11)
  // The bicycle.
  { let big = 0, last = null, stood = 0, doors = 0; const L = 300, n = T.lap(L); for (let s = 0; s < n; s += .1) { const p = T.pedal(s / n, L); if (last && Math.abs(p.d - last.d) > T.RIDE * .1 * 1.6) big++; if (p.stands) stood++; if (p.door === 1) doors++; last = p } ok('he rides, stops at a door and rides on', big === 0 && stood > 0 && doors > 0 && last.d > L * .95 && last.d <= L, `${big} jumps, at ${last.d.toFixed(0)} m`) }
  { const f = frames.find(q => q.area === 'andheri' && q.key[0] === 'W'), t0 = performance.now(); for (let i = 0; i < 300; i++) T.bearers(l, f, at(11.3) + i * .05, hourOf); const ms = (performance.now() - t0) / 300; ok('light work for one picture', ms < 3, ms.toFixed(2) + ' ms') }
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
