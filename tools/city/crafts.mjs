// Every house whose board says that something is made there: node tools/city/crafts.mjs > <file>, which crafts.py checks.
// LIST=clubs asks for gyms and sports clubs instead (clubs.ts, clubs.py). With `names <file>` it only answers which letter each name of a list gets.
// The same rules as in the browser (web/src/scene/works.ts and civics.ts), run over all tiles.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const PARTS = 4; if (!process.env.PART && process.argv[2] !== 'names') { // four at a time
  const all = await Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise((yes, no) => execFile(process.execPath, [import.meta.filename], { env: { ...process.env, PART: String(i) }, maxBuffer: 1e9 }, (e, o) => e ? no(e) : yes(JSON.parse(o)))))); await new Promise(done => process.stdout.write(JSON.stringify(all.flat()), done)); process.exit(0)
}
const web = path.resolve(import.meta.dirname, '../../web'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'crafts-'))
try {
  const { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href), get = n => import(pathToFileURL(`${out}/${n}.mjs`).href); for (const [f, n] of [['real/tile.worker', 'worker'], ['units', 'units'], [process.env.LIST ?? 'works', 'works'], ['real/landmarks', 'marks']]) await build({ input: `${web}/src/scene/${f}.ts`, output: { file: `${out}/${n}.mjs`, format: 'esm', codeSplitting: false }, logLevel: 'silent' })
  if (process.argv[2] === 'names') { const { craft: of, club } = await get('works'), craft = of ?? club; const all = JSON.stringify(Object.fromEntries(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).map(n => [n, craft(n, 3)]).filter(q => q[1]))); fs.rmSync(out, { recursive: true, force: true }); await new Promise(done => process.stdout.write(all, done)); process.exit(0) }
  let got = null; globalThis.self = { postMessage: m => { got = m } }; globalThis.fetch = async f => new Response(gunzipSync(fs.readFileSync(f))); await get('worker')
  const { hosts } = await get('units'), { cuts } = await get('marks'), { craft: of, club } = await get('works'), craft = of ?? club, dir = web + '/public/city/' + fs.readdirSync(web + '/public/city')[0], list = [], area = r => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(a / 2) }
  for (const f of fs.readdirSync(dir).filter(f => /^-?\d+_-?\d+\.bin$/.test(f)).filter((_, i) => i % PARTS === +process.env.PART)) {
    const key = f.slice(0, -4), [X, Z] = key.split('_').map(v => +v * 500 + 250); got = null; await self.onmessage({ data: { key, url: `${dir}/${f}`, cut: cuts(X, Z), holy: [] } }); const boards = got.tile.boards.map(q => ({ x: X + q[0], y: q[1], z: Z + q[2], face: q[3], kind: q[5], name: q[6] })); if (!boards.some(b => craft(b.name, b.kind))) continue
    const houses = [], s = got.tile.sorts; for (let i = 0, k = 0, d = got.tile.solid; i < d.length; k += 4) { const n = d[i + 1]; houses.push({ h: d[i], x0: d[i + 2], z0: d[i + 3], x1: d[i + 4], z1: d[i + 5], r: d.subarray(i + 6, i + 6 + n * 2), sort: s ? s[k] : undefined }); i += 6 + n * 2 }
    const on = hosts(boards, houses, X, Z); boards.forEach((b, n) => { const h = on[n], c = craft(b.name, b.kind); if (!h || !c) return; const o = Array.from(h.r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100); list.push({ key, name: b.name, x: b.x, z: b.z, kind: b.kind, craft: c, area: Math.round(area(h.r)), h: Math.round(h.h * 10) / 10, sort: h.sort, ring: o, beside: boards.filter((q, i) => q !== b && on[i] === h).map(q => q.name) }) })
  }
  await new Promise(done => process.stdout.write(JSON.stringify(list), done))
} finally { fs.rmSync(out, { recursive: true, force: true }) }
process.exit(0)
