// Every house whose board says that it is a shopping centre, a small mall or a big store: node tools/city/centres.mjs > <file>, which centres.py checks.
// The same rules as in the browser (web/src/scene/venues.ts and civics.ts), run over all tiles.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'centres-'))
try {
  const { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href), get = n => import(pathToFileURL(`${out}/${n}.mjs`).href); for (const [f, n] of [['real/tile.worker', 'worker'], ['units', 'units'], ['civics', 'civics'], ['venues', 'venues'], ['real/landmarks', 'marks']]) await build({ input: `${web}/src/scene/${f}.ts`, output: { file: `${out}/${n}.mjs`, format: 'esm', codeSplitting: false }, logLevel: 'silent' })
  let got = null; globalThis.self = { postMessage: m => { got = m } }; globalThis.fetch = async f => new Response(gunzipSync(fs.readFileSync(f))); await get('worker')
  const { hosts } = await get('units'), { cuts } = await get('marks'), { civics } = await get('civics'), { centreOf, venue } = await get('venues'), dir = web + '/public/city/' + fs.readdirSync(web + '/public/city')[0], list = []
  for (const f of fs.readdirSync(dir).filter(f => /^-?\d+_-?\d+\.bin$/.test(f))) {
    const key = f.slice(0, -4), [X, Z] = key.split('_').map(v => +v * 500 + 250); got = null; await self.onmessage({ data: { key, url: `${dir}/${f}`, cut: cuts(X, Z), holy: [] } }); const boards = got.tile.boards.map(q => ({ x: X + q[0], y: q[1], z: Z + q[2], face: q[3], kind: q[5], name: q[6] })), mine = boards.filter(b => venue(b.name, b.kind) === 'centre'); if (!mine.length) continue
    const houses = [], s = got.tile.sorts; for (let i = 0, k = 0, d = got.tile.solid; i < d.length; k += 4) { const n = d[i + 1]; houses.push({ h: d[i], x0: d[i + 2], z0: d[i + 3], x1: d[i + 4], z1: d[i + 5], r: d.subarray(i + 6, i + 6 + n * 2), sort: s ? s[k] : undefined }); i += 6 + n * 2 }
    const on = hosts(boards, houses, X, Z); for (const b of mine) { const r = civics(boards, houses, X, Z, [], on, [[b.name, b.x, b.z]])[0]; if (!r) continue; const o = r.room.outline; let a = 0; for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) a += o[j] * o[i + 1] - o[i] * o[j + 1]
      list.push({ key, name: b.name, x: b.x, z: b.z, kind: centreOf(b.name), area: Math.round(Math.abs(a / 2)), h: Math.round(r.house.h), sort: r.house.sort, ring: o, beside: boards.filter((c, i) => c !== b && on[i] === r.house).map(c => c.name) }) }
  }
  console.log(JSON.stringify(list))
} finally { fs.rmSync(out, { recursive: true, force: true }) }
process.exit(0)
