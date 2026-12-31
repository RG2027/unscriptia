// Can one go into nearly every house of the city, and into every shop that has a board? Asked of the doors just as the page asks them: node server/tests/ways.mjs [how many places]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), S = web + '/src/scene/', { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href), out = fs.mkdtempSync(path.join(os.tmpdir(), 'ways-')); let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }
try {
  const says = { '\0net': 'export const get = () => ({}); export const now = () => 0; export const rank = () => "low"; export const set = () => {}', '\0tiles': 'export const tiles = globalThis.TILES; export const mapped = k => globalThis.HAVE.has(k)', '\0files': 'export const grab = () => new Promise(() => {}); export const away = x => x' }
  const stub = { name: 'stub', resolveId: (q, by) => q === '../net' && /scene\/[a-z]+\.ts$/.test(by ?? '') || q === '../../net' ? '\0net' : q === './real/tiles' && /doors\.ts$/.test(by ?? '') ? '\0tiles' : q === '../files' ? '\0files' : null, load: q => says[q] ?? null }
  for (const [f, n] of [['real/tile.worker', 'worker'], ['real/landmarks', 'marks']]) await build({ input: `${S}${f}.ts`, output: { file: `${out}/${n}.mjs`, format: 'esm' }, logLevel: 'silent' })
  fs.writeFileSync(out + '/all.ts', [['doors', '*'], ['rooms', '{ byDoor, within }'], ['units', '{ hosts, spell }'], ['booking', '{ booked }'], ['craftdata', '{ CRAFTS }'], ['clubdata', '{ CLUBS }'], ['tradedata', '{ TRADES }']].map(([f, w]) => `export ${w} from ${JSON.stringify(`${S}${f}.ts`)}`).join('\n')); await build({ input: out + '/all.ts', output: { dir: out + '/d', format: 'esm', entryFileNames: 'doors.mjs' }, logLevel: 'silent', plugins: [stub] })
  const v = fs.readdirSync(web + '/public/city')[0], dir = `${web}/public/city/${v}`, files = fs.readdirSync(dir).filter(f => /^-?\d+_-?\d+\.bin$/.test(f)), many = +(process.argv[2] ?? 8), size = f => fs.statSync(`${dir}/${f}`).size, big = files.filter(f => size(f) > 25000)
  globalThis.HAVE = new Set(files.map(f => f.slice(0, -4))); globalThis.TILES = new Map(); let got = null; globalThis.self = { postMessage: m => { got = m } }; const real = globalThis.fetch; globalThis.fetch = async f => String(f).startsWith(dir) ? new Response(gunzipSync(fs.readFileSync(f))) : real(f)
  await import(pathToFileURL(out + '/worker.mjs').href); const D = await import(pathToFileURL(out + '/d/doors.mjs').href), { cuts } = await import(pathToFileURL(out + '/marks.mjs').href); await new Promise(r => setTimeout(r, 800))
  const load = async key => { const f = key + '.bin', [x, z] = key.split('_').map(v => +v * 500 + 250); await self.onmessage({ data: { key: f, url: `${dir}/${f}`, cut: cuts(x, z), holy: [] } }); const q = got.tile, d = q.solid, s = q.sorts, hs = []
    for (let i = 0, j = 0; i < d.length; j += 4) { const n = d[i + 1]; hs.push({ sort: s[j], seed: s[j + 1], wall: s[j + 2], col: s[j + 3], h: d[i], x0: d[i + 2], z0: d[i + 3], x1: d[i + 4], z1: d[i + 5], r: d.subarray(i + 6, i + 6 + n * 2) }); i += 6 + n * 2 } for (let i = 0, d = q.cores; i < d.length; i += 3 + d[i + 2]) hs[d[i]].core = { sort: d[i + 1], r: d.subarray(i + 3, i + 3 + d[i + 2]) }
    const t = { key, x, z, houses: hs, boards: q.boards.filter(q => q[5] >= 10 || q[1] > 5 || !D.booked(x + q[0], z + q[2])).map(b => ({ x: b[0] + x, y: b[1], z: b[2] + z, face: b[3], w: b[4], kind: b[5], name: b[6], i: b[7] })) }; for (const [name, X, Z, , , y, face, w] of [...D.CRAFTS[key] ?? [], ...D.CLUBS[key] ?? []]) if (y) t.boards.push({ x: X, y, z: Z, face, w, kind: 4, name, i: 1e6 }); TILES.set(key, t) }
  const gap = (r, x, z) => { let d = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * bx + (z - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))); d = Math.min(d, Math.hypot(x - r[j] - bx * t, z - r[j + 1] - bz * t)) } return d }
  let houses = 0, open = 0, sites = 0, boards = 0, mine = 0, through = 0, lost = 0, most = 0, slow = 0; const shut = [], gone = [], ids = []
  for (let n = 0; n < many; n++) {
    const key = big[Math.floor((n + .5) / many * big.length)].slice(0, -4), [I, J] = key.split('_').map(Number); TILES.clear(); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (HAVE.has(`${I + a}_${J + b}`)) await load(`${I + a}_${J + b}`)
    const t = TILES.get(key), { x, z } = t, said = D.spell(D.TRADES[key]); let t0 = performance.now(); const rooms = D.shopsOf(t, true); slow = Math.max(slow, performance.now() - t0); ids.push(rooms.length - new Set(rooms.map(r => r.id)).size)
    for (const h of t.houses) { // a spot well inside this house and in no other
      let best = null, m = .25; const w = h.x1 - h.x0, q = h.z1 - h.z0, by = t.houses.filter(o => o !== h && o.x1 > h.x0 && o.x0 < h.x1 && o.z1 > h.z0 && o.z0 < h.z1); if (w * q < 8) continue; for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const X = h.x0 + w * i / 8, Z = h.z0 + q * j / 8; if (!D.within(h.r, X, Z) || by.some(o => D.within(o.r, X, Z))) continue; const g = gap(h.r, X, Z); if (g > m) { m = g; best = [X + x, Z + z] } } if (!best) continue
      houses++; if (h.sort === 7) sites++; const all = D.byDoor.all(...best, .5); most = Math.max(most, all.length); if (all.length) open++; else shut.push(`${best.map(Math.round)} s${h.sort}`) }
    t.boards.forEach(b => { if ('.?'.includes(said[b.i] ?? '.')) return; boards++; const r = rooms.find(r => r.name === b.name && Math.hypot(r.x - b.x, r.z - b.z) < 60); if (r || rooms.some(r => Math.hypot(r.x - b.x, r.z - b.z) < 12) || D.byDoor.home(b.x - Math.sin(b.face) * .4, b.z - Math.cos(b.face) * .4, 1)) mine++; else gone.push(b.name) })
    for (const r of rooms) if (r.hall.hid) { through++; if (!D.byDoor.all(r.x - Math.sin(r.face) * .4, r.z - Math.cos(r.face) * .4, 6).some(q => q.id === r.id)) lost++ }
  }
  // The fire temples stay shut: nothing else may open in their houses but a shop with a board of its own.
  const holy = files.filter(f => { const b = gunzipSync(fs.readFileSync(`${dir}/${f}`)); return /agiary|agiyari|atash|fire temple/i.test(b.toString('latin1')) }); let fires = 0, fail = []
  for (const f of holy) { const [I, J] = f.slice(0, -4).split('_').map(Number); TILES.clear(); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (HAVE.has(`${I + a}_${J + b}`)) await load(`${I + a}_${J + b}`); const t = TILES.get(f.slice(0, -4)), { x, z } = t
    for (const r of D.shopsOf(t, true)) if (r.hall.what === 'agiary') { fires++; for (const h of t.houses) if (gap(h.r, r.x - x, r.z - z) < .9) for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const X = h.x0 + (h.x1 - h.x0) * i / 8, Z = h.z0 + (h.z1 - h.z0) * j / 8; if (!D.within(h.r, X, Z) || t.houses.some(o => o !== h && D.within(o.r, X, Z))) continue; for (const q of D.byDoor.all(X + x, Z + z, .5)) if (!['agiary', 'shop'].includes(q.hall.what)) fail.push(`${r.name}: ${q.name} ${q.hall.what} ${q.id}`) } } }
  ok('no way leads into a fire temple by another name', fires > 20 && !fail.length, `${fires} of them; ${[...new Set(fail)].slice(0, 6).join(' | ')}`)
  ok('nearly every house can be gone into', open >= houses * .99, `${open} of ${houses} (${(open / houses * 100).toFixed(2)}%), ${sites} of them still being built; shut: ${shut.slice(0, 6).join(' | ')}`)
  ok('so can nearly every shop with a board', mine >= boards * .99, `${mine} of ${boards}; not: ${gone.slice(0, 6).join(' | ')}`)
  ok('what has no front of its own is on the list of its house', lost <= through * .02, `${lost} of ${through} are not; the longest list has ${most}`)
  ok('no two rooms go by the same name inside', ids.every(n => !n), ids.join()); ok('the doors of a part of the city are found at once', slow < 400, `${slow.toFixed(0)} ms`)
} finally { fs.rmSync(out, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
