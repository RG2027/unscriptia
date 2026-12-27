// The rooms that one can go into, built from their plans without a page: node server/tests/inside.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), out = fs.mkdtempSync(path.join(os.tmpdir(), 'rooms-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }
try {
  await build({ input: web + '/src/scene/inside/shell.ts', output: { file: out + '/shell.mjs', format: 'esm' }, logLevel: 'silent' }); const { mergeRoom } = await import(pathToFileURL(out + '/shell.mjs').href)
  const dir = web + '/public/inside', v = fs.readdirSync(dir); ok('there is one version of the plans', v.length === 1)
  for (const f of fs.readdirSync(`${dir}/${v[0]}`)) {
    const plan = JSON.parse(gunzipSync(fs.readFileSync(`${dir}/${v[0]}/${f}`))), m = mergeRoom(plan), all = [...m.solid, ...m.shade, m.caps, m.glass, m.blade].filter(Boolean), tris = all.reduce((s, g) => s + g.index.count / 3, 0), home = plan.kind === 'home'
    ok(`${plan.name}: every number is a number`, all.every(g => [...g.attributes.position.array, ...g.attributes.aU?.array ?? []].every(Number.isFinite)))
    ok(`${plan.name}: light enough`, tris < (home ? 9000 : 260000) && all.length < (home ? 16 : 90), `${tris} triangles in ${all.length} pieces`)
    ok(`${plan.name}: nothing stands far outside its walls`, all.every(g => { g.computeBoundingBox(); const b = g.boundingBox, x = plan.outline.filter((_, i) => !(i % 2)), z = plan.outline.filter((_, i) => i % 2), far = home ? 3.5 : 17; return g === m.blade || g === m.caps || b.min.x > Math.min(...x) - far && b.max.x < Math.max(...x) + far && b.min.z > Math.min(...z) - far && b.max.z < Math.max(...z) + far && b.min.y > -.1 - (plan.wells?.length ? plan.wells[0][3] * 4.8 : 0) && b.max.y < (home ? 3.4 : 24) }))
    if (process.env.SHOW) for (const g of all) { g.computeBoundingBox(); const b = g.boundingBox; console.log(b.min.toArray().map(q => q.toFixed(1)).join(' '), '|', b.max.toArray().map(q => q.toFixed(1)).join(' ')) }
    ok(`${plan.name}: a board for each open shop`, m.names.length === plan.shops.filter(s => s[0]).length)
  }
} finally { fs.rmSync(out, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
