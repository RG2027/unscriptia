// Every house of worship of the map, with the rooms that the browser makes for it: node server/tests/worship.mjs [one tile in how many]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
const web = path.resolve(import.meta.dirname, '../../web')
if (isMainThread) {
  const need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), out = fs.mkdtempSync(path.join(os.tmpdir(), 'halls-')); let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }
  try {
    for (const [f, n] of [['real/tile.worker', 'worker'], ['inside/hall', 'hall'], ['inside/hallshell', 'shell'], ['worship', 'worship'], ['real/landmarks', 'marks']]) await build({ input: `${web}/src/scene/${f}.ts`, output: { file: `${out}/${n}.mjs`, format: 'esm' }, logLevel: 'silent' })
    const { makeHall } = await import(pathToFileURL(out + '/hall.mjs').href), box = (w, d, t) => { const c = Math.cos(t), s = Math.sin(t); return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].flatMap(([a, b]) => [a * c + b * s, b * c - a * s]) }, at = (what, w, d, t, name = 'A house') => makeHall({ name, what, ring: box(w, d, t), h: 7, x: Math.sin(t) * d / 2, z: Math.cos(t) * d / 2, face: t })
    { const a = at('mosque', 14, 20, .4), b = at('mosque', 14, 20, 2.1), dir = Math.atan2(-Math.cos(280.1 * Math.PI / 180), -Math.sin(280.1 * Math.PI / 180)), off = p => Math.max(...p.hall.seats.map(s => Math.abs(Math.atan2(Math.sin(s[2] - dir), Math.cos(s[2] - dir))))); ok('in a mosque everybody looks towards Mecca, wherever the door is', off(a) < .4 && off(b) < .4, `${off(a).toFixed(2)} ${off(b).toFixed(2)}`) }
    { const p = at('temple', 14, 20, .4, 'Shiv Mandir'), q = JSON.stringify; ok('the same house has the same rooms every time', q(p) === q(at('temple', 14, 20, .4, 'Shiv Mandir')) && q(p) !== q(at('temple', 14, 20, .4, 'Ganesh Mandir'))); ok('the shrine follows the name', p.items.some(i => i[0] === 'nandi') && p.items.find(i => i[0] === 'murti')[6] % 10 === 1) }
    { const p = at('gurudwara', 24, 34, 0); ok('a large gurudwara has its kitchen, and all heads are covered', p.items.some(i => i[0] === 'pangat') && p.items.some(i => i[0] === 'degs') && p.hall.seats.every(s => s[3] >= 100)) }
    const v = fs.readdirSync(web + '/public/city')[0], dir = `${web}/public/city/${v}`, every = +(process.argv[2] ?? 6), files = fs.readdirSync(dir).filter(f => /^-?\d+_-?\d+\.bin$/.test(f)).filter((_, i) => i % every === 0), n = Math.max(1, Math.min(4, os.cpus().length)), all = (await Promise.all(Array.from({ length: n }, (_, k) => new Promise((yes, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { out, dir, files: files.filter((_, i) => i % n === k), first: !k } }); w.on('message', yes); w.on('error', no) })))).flat()
    const kinds = {}; for (const r of all) kinds[r.what] = (kinds[r.what] ?? 0) + 1; ok('there are many of them', all.length > 4000 / every * .6, `${all.length} in ${files.length} tiles ${JSON.stringify(kinds)}`)
    for (const [what, f] of Object.entries({ 'every number is a number': r => r.finite, 'one comes from the door to the heart of the house': r => r.reach, 'people sit and stand inside, and not in a wall or a pillar': r => !r.lost, 'no room is heavy': r => r.tris < 70000, 'every house is ready at once': r => r.ms < 250, 'nothing stands far outside its walls': r => r.tidy, 'the shrine, the altar or the niche is there': r => r.heart })) { const no = all.filter(r => !f(r)); ok(what, !no.length, no.length ? `${no.length} not: ` + no.slice(0, 6).map(r => `${r.name} [${r.what}] ${r.x | 0},${r.z | 0} ${r.note}`).join(' | ') : '') }
    const s = all.map(r => r.tris).sort((a, b) => a - b), t = all.map(r => r.ms).sort((a, b) => a - b); console.log(`triangles: middle ${s[s.length >> 1] | 0}, most ${s.at(-1) | 0}; made in ${t[t.length >> 1].toFixed(1)} ms, slowest ${t.at(-1).toFixed(0)} ms`)
    if (process.env.LIST) fs.writeFileSync(process.env.LIST, JSON.stringify(all))
  } finally { fs.rmSync(out, { recursive: true, force: true }) }
  process.exit(bad ? 1 : 0)
} else {
  const { out, dir, files, first } = workerData, get = n => import(pathToFileURL(`${out}/${n}.mjs`).href); let got = null; globalThis.self = { postMessage: m => { got = m } }; globalThis.fetch = async f => new Response(gunzipSync(fs.readFileSync(f))); await get('worker')
  const { makeHall, Ground } = await get('hall'), { mergeHall } = await get('shell'), { famous, worship } = await get('worship'), { cuts } = await get('marks'), list = []
  const look = r => {
    if (r.hall.what === 'agiary') return; const t0 = performance.now(), p = makeHall(r.hall), m = mergeHall(p), ms = performance.now() - t0, all = [...m.solid, ...m.shade, m.caps], g = new Ground(p.outline, .02), xs = p.outline.filter((_, i) => !(i % 2)), zs = p.outline.filter((_, i) => i % 2)
    const big = new Set(['garbha', 'murti', 'column', 'palki', 'altar', 'mazar', 'bimah', 'ark', 'pew', 'shoes', 'coconuts', 'books', 'confess', 'grotto', 'minbar', 'hundi', 'rail', 'balusters', 'nandi', 'deepmal', 'wudu', 'degs', 'stupa', 'tank', 'tulsi', 'sandal', 'organ', 'scarves']); for (const [k, x, z, t, w, d] of p.items) if (big.has(k)) k === 'column' ? g.mark(x, z, t, w, w) : k === 'murti' ? g.mark(x, z, t, w * .6, w * .4) : g.mark(x, z, t, Math.max(.2, w - .1), Math.max(.2, (d || .4) - .1))
    // From the door, step by step over the free floor: how near does one come to the heart?
    const G = .25, seen = new Uint8Array(g.w * g.d), door = p.items.find(i => i[0] === 'portal'), at = (x, z) => [Math.floor((x - g.x0) / G), Math.floor((z - g.z0) / G)], todo = []; for (let k = .3; k < 1.2; k += .2) { const [i, j] = at(door[1] + Math.sin(door[3]) * k, door[2] + Math.cos(door[3]) * k), q = j * g.w + i; if (g.a[q] === 0) { todo.push(q); seen[q] = 1; break } } let near = 1e9; while (todo.length) { const q = todo.pop(), i = q % g.w, j = (q - i) / g.w; near = Math.min(near, Math.hypot(g.x0 + (i + .5) * G - p.hall.heart[0], g.z0 + (j + .5) * G - p.hall.heart[1])); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= g.w || v >= g.d) continue; const w = v * g.w + u; if (!seen[w] && !g.a[w]) { seen[w] = 1; todo.push(w) } } }
    const heart = p.items.find(i => ['garbha', 'palki', 'altar', 'ark', 'mihrab', 'murti', 'pooja'].includes(i[0])), reach = Math.max(heart?.[4] ?? 1, heart?.[5] ?? 1) / 2 + 1.7, solid = p.items.filter(i => big.has(i[0]) && i[0] !== 'murti').map(([k, x, z, t, w, d]) => [x, z, Math.cos(t), Math.sin(t), w / 2, (k === 'column' ? w : d || .3) / 2]), lost = p.hall.seats.filter(([x, z, , pose, y]) => pose % 100 !== 1 && y < .2 && (g.at(x, z) === 1 || solid.some(([a, b, c, s, w, d]) => Math.abs((x - a) * c - (z - b) * s) < w && Math.abs((x - a) * s + (z - b) * c) < d))).length
    list.push({ name: r.name, what: r.hall.what, x: r.x, z: r.z, h: r.hall.h, area: Math.round((Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs))), seats: p.hall.seats.length, items: p.items.length, ms, tris: all.reduce((s, g) => s + g.index.count / 3, 0), finite: all.every(g => g.attributes.position.array.every(Number.isFinite)) && p.items.flat().every(v => typeof v === 'string' || Number.isFinite(v)), reach: near < reach, lost, heart: !!heart, note: `${near.toFixed(1)}/${reach.toFixed(1)} ${lost}`, tidy: all.every(g => { g.computeBoundingBox(); const b = g.boundingBox; return b.min.x > Math.min(...xs) - 3.7 && b.max.x < Math.max(...xs) + 3.7 && b.min.z > Math.min(...zs) - 3.7 && b.max.z < Math.max(...zs) + 3.7 && b.max.y < (r.name.includes('Pagoda') ? 50 : 16) }) })
  }
  if (process.env.TILES) files.splice(0, files.length, ...(first ? process.env.TILES.split(' ') : []))
  for (const f of files) {
    const key = f.slice(0, -4), [X, Z] = key.split('_').map(v => +v * 500 + 250); got = null; await self.onmessage({ data: { key, url: `${dir}/${f}`, cut: cuts(X, Z), holy: [] } }); if (!got?.tile) throw new Error(got?.error)
    const boards = got.tile.boards.map(q => ({ x: X + q[0], z: Z + q[2], face: q[3], kind: q[5], name: q[6] })), houses = []; for (let i = 0, d = got.tile.solid; i < d.length;) { const n = d[i + 1]; houses.push({ h: d[i], x0: d[i + 2], z0: d[i + 3], x1: d[i + 4], z1: d[i + 5], r: d.subarray(i + 6, i + 6 + n * 2) }); i += 6 + n * 2 }
    worship(boards, houses, X, Z).forEach(look)
  }
  if (first) famous.forEach(look)
  parentPort.postMessage(list)
}
