// Writes down the rooms behind the shop boards, the hospitals (H), the courts (J), police stations (P), cinemas (C), markets (M), museums (U), libraries (B), hotels (L) and the offices with a name (O) near given points, for tools/city/eating.py: node tools/city/rooms.mjs <points.json: [[x, z, metres], ...]> <out.json>
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), [, , from, to] = process.argv, points = JSON.parse(fs.readFileSync(from, 'utf8')), out = fs.mkdtempSync(path.join(os.tmpdir(), 'rooms-'))
try {
  const { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href)
  for (const [f, n] of [['real/tile.worker', 'worker'], ['worship', 'worship'], ['civics', 'civics'], ['inns', 'inns'], ['units', 'units'], ['tradedata', 'trades'], ['real/landmarks', 'marks']]) await build({ input: `${web}/src/scene/${f}.ts`, output: { file: `${out}/${n}.mjs`, format: 'esm' }, logLevel: 'silent' })
  let got = null; globalThis.self = { postMessage: m => { got = m } }; globalThis.fetch = async f => new Response(gunzipSync(fs.readFileSync(f)))
  const get = n => import(pathToFileURL(`${out}/${n}.mjs`).href); await get('worker'); const { hallRoom, worship, officeOf } = await get('worship'), { civics } = await get('civics'), { inns } = await get('inns'), { units, hosts } = await get('units'), { TRADES } = await get('trades'), { cuts } = await get('marks'), v = fs.readdirSync(web + '/public/city')[0], dir = `${web}/public/city/${v}`, keys = new Set(), list = []
  for (const [x, z, r] of points) for (let i = Math.floor((x - r) / 500); i <= Math.floor((x + r) / 500); i++) for (let j = Math.floor((z - r) / 500); j <= Math.floor((z + r) / 500); j++) keys.add(i + '_' + j)
  for (const key of keys) {
    if (!fs.existsSync(`${dir}/${key}.bin`)) continue
    const [X, Z] = key.split('_').map(q => +q * 500 + 250); got = null; await self.onmessage({ data: { key, url: `${dir}/${key}.bin`, cut: cuts(X, Z), holy: [] } }); if (!got?.tile) throw new Error(got?.error)
    const boards = got.tile.boards.map(q => ({ x: X + q[0], y: q[1], z: Z + q[2], face: q[3], w: q[4], kind: q[5], name: q[6], i: q[7] })), houses = []; for (let i = 0, d = got.tile.solid; i < d.length;) { const n = d[i + 1]; houses.push({ h: d[i], x0: d[i + 2], z0: d[i + 3], x1: d[i + 4], z1: d[i + 5], r: d.subarray(i + 6, i + 6 + n * 2) }); i += 6 + n * 2 } houses.forEach((h, k) => { [h.sort, h.seed, h.wall, h.col] = got.tile.sorts.subarray(k * 4, k * 4 + 4) })
    const on = hosts(boards, houses, X, Z), size = r => { const xs = r.outline.filter((_, i) => !(i % 2)), zs = r.outline.filter((_, i) => i % 2); return [Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)] }
    for (const [r, k] of [...worship(boards, houses, X, Z, on).filter(r => r.hall.what === 'hospital').map(r => [r, 'H']), ...houses.filter(h => h.sort === 3).map(h => [officeOf(h, boards.filter((_, n) => on[n] === h), X, Z), 'O']).filter(([r]) => r && r.name !== 'Office building')]) list.push([r.name, k, Math.round(r.x * 100) / 100, Math.round(r.z * 100) / 100, Math.round(r.face * 1000) / 1000, +size(r)[0].toFixed(1), +size(r)[1].toFixed(1)])
    const city = civics(boards, houses, X, Z, [], on), CODE = { court: 'J', police: 'P', cinema: 'C', market: 'M', museum: 'U', library: 'B' }
    for (const [r, k] of [...city.map(q => [q.room, CODE[q.room.hall.civic]]), ...inns(boards, TRADES[key] ?? '', houses, X, Z, city.map(q => q.room), on).map(q => [q.room, 'L'])]) if (k) list.push([r.name, k, Math.round(r.x * 100) / 100, Math.round(r.z * 100) / 100, Math.round(r.face * 1000) / 1000, ...size(r).map(v => +v.toFixed(1))])
    for (const r of units(boards, TRADES[key] ?? '', houses, X, Z, hallRoom)) { const o = r.outline; list.push([r.name, r.hall.trade, Math.round(r.x * 100) / 100, Math.round(r.z * 100) / 100, Math.round(r.face * 1000) / 1000, +Math.hypot(o[2] - o[0], o[3] - o[1]).toFixed(1), +Math.hypot(o[4] - o[2], o[5] - o[3]).toFixed(1)]) }
  }
  fs.writeFileSync(to, JSON.stringify(list)); console.log(keys.size, 'tiles,', list.length, 'rooms')
} finally { fs.rmSync(out, { recursive: true, force: true }) }
process.exit(0)
