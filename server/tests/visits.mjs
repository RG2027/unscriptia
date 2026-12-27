// 340 searches as visitors type them, against the raw map: node server/tests/visits.mjs [another tree] [--list]. The list is made by tools/city/visits.py.
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fileURLToPath, pathToFileURL } from 'node:url'
const here = fileURLToPath(new URL('../..', import.meta.url)), root = process.argv.slice(2).find(a => !a.startsWith('--')) ?? here, src = f => import(pathToFileURL(`${root}/web/src/${f}.ts`).href), json = f => JSON.parse(gunzipSync(fs.readFileSync(f)))
const { Finder } = await src('find/search'), { PINS } = await src('find/pins'), tracks = await src('scene/tracks')
const city = JSON.parse(fs.readFileSync(root + '/server/unscriptia/world/suburbs.json')), dir = `${root}/web/public/city/${city.city.v}/`; tracks.setLines(json(dir + 'lines.json'))
const t = performance.now(), F = new Finder(json(dir + 'find.json'), city.areas.map(a => a.name), PINS, tracks.sideOf), made = performance.now() - t
const at = (la, lo) => [-1000 - (la - 18.88) * 110690, -2494.4 - (lo - 72.85) * 111320 * Math.cos(19.28 * Math.PI / 180)], easy = s => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\b(shree|shri|sri|temple|mandir|the|chs|society|apartments?)\b/g, '')
/** The names are the same thing when most of their letters stand in the same order. */
const alike = (a, b) => { a = easy(a).replace(/ /g, ''); b = easy(b).replace(/ /g, ''); if (!a || !b) return a === b; const p = Array(b.length + 1).fill(0); for (const c of a) { let d = 0; for (let j = 1; j <= b.length; j++) { const o = p[j]; p[j] = b[j - 1] === c ? d + 1 : Math.max(p[j], p[j - 1]); d = o } } return p[b.length] / Math.min(a.length, b.length) > .84 && Math.min(a.length, b.length) / Math.max(a.length, b.length) > .3 }
const sum = {}, times = [], lost = []
for (const [q, kind, la, lo, reach, name, vla, vlo] of JSON.parse(fs.readFileSync(here + '/server/tests/visits.json'))) {
  const [x, z] = at(la, lo), [vx, vz] = at(vla, vlo), t0 = performance.now(), r = F.search(q, vx, vz, 12); times.push(performance.now() - t0)
  const good = p => Math.hypot(p.x - x, p.z - z) < reach + (p.kind === 'area' || p.kind === 'road' ? 500 : 0) && (kind === 'famous' ? new RegExp(name, 'i').test(p.name + ' ' + (p.also ?? '')) : alike(p.name, name) || !!p.also && alike(p.also, name)), i = r.findIndex(good), s = sum[kind] ??= [0, 0, 0]
  s[2]++; if (!i) s[0]++; if (i >= 0 && i < 5) s[1]++; if (i) lost.push(`${kind}: "${q}" (${name}) at ${i < 0 ? '-' : i + 1}: ${r.slice(0, 3).map(p => `${p.name} [${p.kind}, ${p.area}, ${Math.hypot(p.x - x, p.z - z).toFixed(0)} m]`).join('; ')}`)
}
times.sort((a, b) => a - b); const all = Object.values(sum).reduce((a, s) => a.map((v, i) => v + s[i]), [0, 0, 0]), pc = (a, b) => (100 * a / b).toFixed(0) + ' %'
if (process.argv.includes('--list')) console.log(lost.join('\n'))
for (const [k, s] of [...Object.entries(sum), ['all', all]]) console.log(k.padEnd(10), 'first', pc(s[0], s[2]).padStart(6), ' in five', pc(s[1], s[2]).padStart(6), ' of', s[2])
console.log(`${F.places.length} places, ready in ${made.toFixed(0)} ms; a search takes ${times[times.length >> 1].toFixed(1)} ms, one in twenty over ${times[Math.floor(times.length * .95)].toFixed(1)} ms, the longest ${times[times.length - 1].toFixed(0)} ms`)
if (process.argv.includes('--test') && (all[0] / all[2] < .8 || all[1] / all[2] < .9)) { console.log('BAD  too many searches miss'); process.exit(1) }
