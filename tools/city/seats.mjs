// Writes server/unscriptia/world/stadiums.json: what the server has to know of the stadiums, so that the people of the city can go to a match. After it: python tools/city/gates.py
// node tools/city/seats.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const root = path.resolve(import.meta.dirname, '../..'), web = root + '/web', need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), out = fs.mkdtempSync(path.join(os.tmpdir(), 'seats-')), n = v => +v.toFixed(2)
try {
  const all = 'virtual:all', stub = { name: 'all', resolveId: q => q === all ? all : null, load: q => q === all ? ['match', 'stadium', 'real/arenalist', 'real/stands'].map(f => `export * from ${JSON.stringify(web + '/src/scene/' + f + '.ts')}`).join('\n') : null }
  await build({ input: all, plugins: [stub], output: { file: out + '/all.mjs', format: 'esm' }, logLevel: 'silent' }); globalThis.window ??= globalThis; const m = await import(out + '/all.mjs')
  const list = m.ARENAS.map((a, i) => {
    // The seats round the one that a visitor of the page gets, so that friends sit together and one finds them there.
    const own = m.stadiumRide({ minute: 10, startHour: 8 }, { kind: 'stadium', id: a.id, part: 0 }).places[0], seats = m.chairs(a, own.x, own.high, own.z, 8).filter(q => Math.hypot(q.x - own.x, q.z - own.z) > .9 && q.y <= own.high - 1.1).slice(0, 40)
    return { id: a.id, name: a.name, i, sport: a.sport, x: a.x, z: a.z, r: n(Math.max(...a.stands.flatMap(s => m.points(s.b).map(p => Math.hypot(...p))), a.long / 2)), half: a.sport === 'cricket' ? null : m.half(a).map(n), overs: ['wankhede', 'dypatil'].includes(a.id) ? 20 : 15, ...m.PLAN[a.id], seats: seats.map(s => [n(a.x + s.x), n(a.z + s.z), n(s.face)]) }
  })
  fs.writeFileSync(root + '/server/unscriptia/world/stadiums.json', JSON.stringify({ sides: m.SIDES.map(s => s.name), stadiums: list })); for (const s of list) console.log(s.id, s.r, s.seats.length, s.seats[0])
} finally { fs.rmSync(out, { recursive: true, force: true }) }
