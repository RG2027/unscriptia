// node tools/city/metroride.mjs: what the server has to know of metro line 1, so that the people of the city can take it: its stops, their stairs and platforms, its timetable. Writes server/unscriptia/world/metro.json from the map of the page, by the page's own code. Run it again after a new build of the city.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const root = path.resolve(import.meta.dirname, '../..'), web = root + '/web', { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'metro-'))
const all = 'virtual:all', stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? ['tube', 'metros'].map(n => `export * from ${JSON.stringify(web + '/src/scene/' + n)}`).join('\n') : null }
await build({ input: all, output: { file: dir + '/a.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/a.mjs').href); fs.rmSync(dir, { recursive: true })
const city = `${web}/public/city/${fs.readdirSync(web + '/public/city')[0]}/`, raw = fs.readFileSync(city + 'lines.json'), d = JSON.parse(raw[0] === 31 ? zlib.gunzipSync(raw) : raw), tidy = T.tidy(d.metro), [ways, halts] = T.served(tidy, T.halts(d, tidy)), s = T.shuttles(halts).find(q => q.line === '1')
const own = halts.filter(h => h.line === '1' && h.way === s.way).sort((a, b) => a.at - b.at), p = ways[s.way], r = v => Math.round(v * 100) / 100, cars = T.carsOf('1')
const stops = own.map(h => {
  const top = (h.y ?? T.METRO) + 1.14, hall = top - 6.94, on = (x, z) => [r(h.x + x * Math.cos(h.turn) + z * Math.sin(h.turn)), r(h.z - x * Math.sin(h.turn) + z * Math.cos(h.turn))]
  // Per way: marks on the platform before the doors of the two cars in the middle, with the car and the door, and the two flights of stairs from the footpath to the hall, with the lift at their end.
  const side = way => { const face = r(Math.atan2(-way * Math.cos(h.turn), way * Math.sin(h.turn))), far = Math.max(9.3, (h.stairs?.[way > 0 ? 0 : 1] ?? 0) + 2.4); return { face, marks: [1, 2].flatMap(c => [-7.8, -2.6, 2.6, 7.8].map(z => [...on(way * 5.1, way * (z - (c - (cars - 1) / 2) * T.CAR)), c, z])), stairs: [-1, 1].map(e => [on(way * far, e * (12 + hall * 2 + 1)), on(way * far, e * 12), on(way * 7.05, e * 10)]) } }
  return { name: h.name, at: r(h.at), top: r(top), hall: r(hall), 1: side(1), '-1': side(-1) }
})
fs.writeFileSync(root + '/server/unscriptia/world/metro.json', JSON.stringify({ line: '1', name: T.metroLineOf('1').name, total: r(p.reduce((q, b, i) => i ? q + Math.hypot(b[0] - p[i - 1][0], b[1] - p[i - 1][1]) : 0, 0)), rest: T.METRO_REST, speed: T.METRO_V, ...T.hoursOf('1', s.ends), stops }) + '\n'); console.log(stops.map(q => q.name + ' ' + q.at).join(', '))
