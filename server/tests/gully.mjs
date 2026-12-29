// Cricket in the lanes and on the maidans (scene/gully.ts, real/maidan.ts), without a page: python -m pytest runs it with the layout of the server on its input.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gully-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, l = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/'
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['gully', 'platform', 'ride', 'aboard', 'rails', 'timetable'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n') : q.endsWith('/src/net.ts') ? 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }' : null }
  await build({ input: all, output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l)
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let outs = 0, kinds = new Set()
  for (const seed of [3, 71, 40412]) for (const R of [1.55, 2.4]) {
    let last = null, far = 0, fast = 0, wide = 0, apart = 0, bats = new Set(), jump = 0, worst = 0; for (let t = 0; t < 560; t += .05) {
      const y = T.lane(seed, t, R); bats.add(y.bat); if (y.out) outs++; if (y.kids.length !== T.MEN) far++; for (const k of y.kids) { if (Math.abs(k.v) > R + .01 || k.u < -16 || k.u > 12) wide++; if (!Number.isFinite(k.face)) far++ }
      if (last) { y.kids.forEach((k, i) => { const v = D([k.u, k.v], [last.kids[i].u, last.kids[i].v]) / .05; worst = Math.max(worst, v); if (v > 6) fast++; if (v > 60) apart++ }); if (Math.hypot(y.ball[0] - last.ball[0], y.ball[1] - last.ball[1], y.ball[2] - last.ball[2]) > 1.9) jump++ } last = y }
    ok(`lane ${seed}, ${R} m: seven children who stay between the walls`, !far && !wide, `${far} ${wide}`); ok(`lane ${seed}, ${R} m: nobody jumps or flies`, !fast && !apart, worst.toFixed(1) + ' m/s'); ok(`lane ${seed}, ${R} m: the ball never jumps`, !jump, String(jump)); ok(`lane ${seed}, ${R} m: everybody gets the bat`, bats.size === T.MEN, String(bats.size)) }
  ok('some are out', outs > 0); ok('the same for everybody', JSON.stringify(T.lane(9, 1234.5, 2)) === JSON.stringify(T.lane(9, 1234.5, 2)))
  { const h = Array.from({ length: 240 }, (_, i) => i / 10), sum = (f, d) => h.reduce((s, q) => s + f(q, d), 0); ok('Sundays are fullest', sum(T.kids, 0) > sum(T.kids, 3) * 1.4 && sum(T.maidan, 0) > sum(T.maidan, 3) * 1.4); ok('no child in the lane while school is on, or at night', [1, 2, 3, 4, 5].every(d => h.every(q => q > 7.6 && q < 15.5 || q > 21.3 || q < 6 ? T.kids(q, d) === 0 : true))); ok('no match on a maidan in the dark', [0, 3, 6].every(d => h.every(q => q > 19 || q < 6.2 ? T.maidan(q, d) === 0 : true))); ok('all pitches on a Sunday morning', T.maidan(9, 0) === 1); ok('shares only', h.every(q => [0, 1, 6].every(d => [T.kids, T.youths, T.maidan].every(f => f(q, d) >= 0 && f(q, d) <= 1)))) }
  for (const f of [{ x: 0, z: 0, turn: 1.5, r: 30, seed: 12, white: true }, { x: 0, z: 0, turn: .3, r: 58, seed: 901, white: false }]) {
    let last = null, worst = 0, bad_ = 0, out = 0, plays = 0, sits = 0, n = 0, at = T.matchOn(f, 5000).at; for (let t = at - 30; t < at + T.SLOT + 30; t += .1) { const y = T.on(f, t); n++; if (y.men.length !== 15 + T.SEATED) bad_++; if (y.ball) plays++; if (y.men.every(q => q.sits)) sits++; for (const q of y.men) { if (!Number.isFinite(q.x + q.z + q.face)) bad_++; if (!q.sits && Math.hypot(q.x, q.z) > f.r + 12) out++ }
      if (last) y.men.forEach((q, i) => { const v = D([q.x, q.z], [last.men[i].x, last.men[i].z]) / .1; if (v > worst) worst = v }); last = y }
    ok(`maidan of ${f.r} m: always the same people, on the field or beside it`, !bad_ && !out, `${bad_} ${out}`); ok(`maidan of ${f.r} m: nobody jumps`, worst < 12, worst.toFixed(1) + ' m/s'); ok(`maidan of ${f.r} m: mostly play, some rest`, plays / n > .55 && sits > 0, (plays / n).toFixed(2)); const m = T.matchOn(f, 5000); ok(`maidan of ${f.r} m: the match ends before the next begins`, m.until + T.WALK <= m.at + T.SLOT, String(Math.round(m.until - m.at))) }
  ok('many real pitches', T.FIELDS.length > 90, String(T.FIELDS.length)); const near = (x, z, r) => T.FIELDS.filter(f => D([f.x, f.z], [x, z]) < r).length; ok('twenty matches fit on Azad Maidan', near(-7600, -530, 180) === 20, String(near(-7600, -530, 180))); ok('eight on the Oval, seven in Shivaji Park', near(-6480, -280, 330) >= 7 && near(-17280, -1260, 160) >= 7, near(-6480, -280, 330) + ' ' + near(-17280, -1260, 160)); ok('none in a stadium', near(-7523, 54, 40) === 0 && near(-6781, 151, 40) === 0)
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
