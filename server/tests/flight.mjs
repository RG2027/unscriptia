// A flight from inside, without a page: python -m pytest runs it.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'un-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, f = v => v.toFixed(2)
try {
  const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['air', 'real/skyway', 'real/abovelist'].map(n => `export * from ${JSON.stringify(web + '/src/scene/' + n)}`).join('\n') : null }
  await build({ input: all, output: { file: dir + '/a.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/a.mjs').href), S = T.JET_SPOTS, MAIN = [-23188, -5309, -25187, -3252]

  // --- the cabin ---
  let least = 9; S.forEach((a, i) => S.forEach((b, j) => { if (j > i) least = Math.min(least, Math.hypot(a.x - b.x, a.z - b.z)) })); ok('nobody sits in somebody else', least > .45, `${S.length} seats, the closest ${f(least)} m apart`)
  ok('everybody is inside, and the aisle is free', S.every(s => Math.abs(s.x) < T.JET.half - .3 && Math.abs(s.x) > .4 && s.z < 10 && s.z > -10.5)); ok('some seats stay empty', (n => n > S.length * .7 && n < S.length * .97)(S.filter(s => s.much < T.FULL).length))
  const R = T.planeRide(null, { kind: 'plane', id: 'x', part: 0 }); ok('places to look from: windows, the aisle, the cockpit', R.places.length === 5 && R.places.every(p => Math.abs(p.x) < T.JET.half - .2 && p.z < T.JET.nose - 1.5 && p.high > 1 && p.high < 1.8))

  // --- our own aircraft: always one to get in, no jump, gently down, wheels on the runway ---
  let none = 0, jump = 0, sink = 0, drop = 0, off = 0, hard = 0, nod = ''; const seen = new Map(), L = Math.hypot(MAIN[2] - MAIN[0], MAIN[3] - MAIN[1]), dx = (MAIN[2] - MAIN[0]) / L, dz = (MAIN[3] - MAIN[1]) / L
  for (let t = 1e5; t < 1e5 + 600; t += .1) {
    const l = T.modelled(MAIN, t); if (!l.some(o => o.go === 'in' && o.left > 12 && o.y < T.TOP)) none++
    for (const o of l) {
      const was = seen.get(o.id); if (was) { const v = Math.hypot(o.x - was.x, o.z - was.z) / .1; jump = Math.max(jump, v); const c = (o.y - was.y) / .1; sink = Math.min(sink, c); if (Math.abs(c - (was.c ?? c)) > hard) hard = Math.abs(c - was.c); o.c = c; { const e = Math.abs(o.pitch - was.pitch); if (e > drop) { drop = e; nod = o.id + ' ' + f(t % 150) } } } seen.set(o.id, o)
      if (o.y < .01 && o.v > 20) { const along = (o.x - MAIN[0]) * dx + (o.z - MAIN[1]) * dz, side = Math.abs((o.x - MAIN[0]) * dz - (o.z - MAIN[1]) * dx); if (along < 0 || along > L || side > 20) off++ }
    }
  }
  ok('there is one to get in, nearly always', none < 6000 * .45, `${none} of 6000 looks without`); ok('no jump and no sudden nod', jump < 90 && drop < .012, `${f(jump)} m/s, ${f(drop)} rad ${nod}`); ok('it comes down gently', sink > -4.5 && hard < 4.5, `${f(sink)} m/s, ${f(hard)}`); ok('fast wheels only on the runway', off === 0)

  // --- the ride tells what happens ---
  T.air.plane = (id, t) => { const o = T.modelled(MAIN, t).find(o => o.id === id); return o ? { ...o, name: 'Test', left: o.left ?? 0 } : null }; const n = 700, ride = T.planeRide(null, { kind: 'plane', id: 'in' + n, part: 0 }), at = s => n * T.EVERY + 34 - s, texts = []; let end = null, last = null, shake = 0
  for (let t = at(100); t < at(-90); t += .05) { const p = ride.pose(t), w = ride.news(t); if (w.gone) { end = w.gone; break } if (!p) { end = 'none'; break } if (last) shake = Math.max(shake, Math.abs(p.y - last.y) / .05); last = p; texts.push(w.text) }
  ok('height, speed and the time to land', /^\d+ m high, \d+ km\/h, lands in 1 min 40 s$/.test(texts[0]), texts[0]); ok('on the ground it says so', texts.at(-1).startsWith('On the runway')); ok('at the end one has landed', end === 'You have landed in Mumbai.', end); ok('the seat shakes only a little', shake < 6, `${f(shake)} m/s`)
  const up = T.planeRide(null, { kind: 'plane', id: 'out' + n, part: 0 }); let gone = null; for (let t = n * T.EVERY + 90; !gone && t < n * T.EVERY + 400; t += .2) { up.pose(t); gone = up.news(t).gone } ok('after a start one is back at the airport', /back at the airport/.test(gone ?? ''), gone)

  // --- a real one: it says that it lands, and when ---
  const place = (lat, lon) => [-1000 - (lat - 18.88) * 110690, -2494.4 - (lon - 72.85) * 111320 * Math.cos(19.28 * Math.PI / 180)], all_ = T.ways([MAIN]), jet = { id: 'r', name: 'R', kind: 'A320', x: MAIN[0] - dx * 7000, z: MAIN[1] - dz * 7000, y: 380, vx: dx * 70, vz: dz * 70, v: 70, climb: -3.6, at: 0 }, a = T.fly(jet, 0, all_), b = T.fly(jet, 50, all_)
  ok('a real one on its way in is known as one that lands', a.go === 'in' && Math.abs(a.left - b.left - 50) < .01 && a.left > 90 && a.left < 120, `${f(a.left)} s`); void place

  // --- the pictures from above ---
  const folder = web + '/public' + T.PICTURES, files = fs.readdirSync(folder); ok('every picture is there, and none too many', T.SHEETS.every(k => files.includes(k + '.webp')) && files.length === T.SHEETS.length, `${files.length} pictures`); const bytes = files.map(q => fs.statSync(folder + '/' + q).size); ok('they are light', Math.max(...bytes) < 2.5e5, `${(bytes.reduce((x, y) => x + y) / 1e6).toFixed(1)} MB in all, the largest ${(Math.max(...bytes) / 1e3).toFixed(0)} KB`)
  let bare = 0; for (let d = 0; d < 11000; d += 100) { const k = Math.floor((MAIN[0] - dx * d) / 4000) + '_' + Math.floor((MAIN[1] - dz * d) / 4000); if (!T.SHEETS.includes(k)) bare++ } ok('the way in has pictures all along', bare === 0)
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
console.log(bad ? `${bad} bad` : 'all good'); process.exit(bad ? 1 : 0)
