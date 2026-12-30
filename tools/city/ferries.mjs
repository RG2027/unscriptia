// The timetable of the ferries and the ways on foot at their far ends, for the server: node tools/city/ferries.mjs [--check]
// Everything follows from web/src/scene/ferry.ts, which draws the boats, so that whoever waits on a landing stage gets into the boat that one sees. server/tests/ferry.mjs compares the two.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const root = path.resolve(import.meta.dirname, '../..'), web = root + '/web', need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'un-')), v = x => Math.round(x * 100) / 100
/** Fares there and back again as printed in December 2026, in rupees, and whether one pays for both ways at once. Where people go from the far landing: points with their heights, and what they do there. */
const MORE = {
  elephanta: { fare: 260, both: true, sees: 'the great cave with the three faces', eats: 'corn from a coal fire' },
  mandwa: { fare: 185, both: false, sees: 'the beach of Mandwa', eats: 'fried fish at the jetty' },
}
try {
  for (const [n, p] of [['f', 'ferry'], ['i', 'real/isle']]) await build({ input: `${web}/src/scene/${p}.ts`, output: { file: `${dir}/${n}.mjs`, format: 'esm' }, logLevel: 'silent' })
  globalThis.document ??= { createElement: () => ({ getContext: () => null }) }; const F = await import(pathToFileURL(dir + '/f.mjs').href), I = await import(pathToFileURL(dir + '/i.mjs').href)
  const out = F.ROUTES.filter(r => MORE[r.id]).map(r => {
    const o = F.loop(r), stage = i => { const q = o.stages[i], s = Math.sin(q.turn), c = Math.cos(q.turn), at = (x, z) => [v(q.x + x * c + z * s), v(q.z - x * s + z * c)]; return { x: v(q.x), z: v(q.z), face: v(q.turn), shore: r.shore[i], foot: at(0, -1.9), spots: [-4.8, -3.6, -2.4, -1.2, 1.2, 2.4, 3.6, 4.8].flatMap(x => [at(x, .5), at(x + .5, -.7)]) } }
    const walk = r.id === 'elephanta' ? Array.from({ length: 41 }, (_, i) => { const q = I.visit(I.LONG * i / 40, .7); return [v(q.x), v(q.z), v(q.y)] }) : I.QUAY
    return { id: r.id, name: r.name, ends: r.ends, ...(r.at ? { at: r.at } : { hours: r.hours, every: r.every }), ...(r.shut !== undefined ? { shut: r.shut } : {}), ...(r.rests ? { rests: r.rests } : {}), rest: r.rest, over: v(o.over), back: v(o.back), stages: [stage(0), stage(1)], walk, ...MORE[r.id] }
  }), file = root + '/server/unscriptia/world/ferries.json', text = JSON.stringify(out) + '\n'
  if (process.argv.includes('--check')) { const same = fs.readFileSync(file, 'utf8') === text; console.log(same ? 'the server has the same timetable' : 'BAD: run node tools/city/ferries.mjs'); process.exitCode = same ? 0 : 1 } else { fs.writeFileSync(file, text); console.log(out.map(r => `${r.id}: ${r.over} s over, ${r.back} s back`).join('\n')) }
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
