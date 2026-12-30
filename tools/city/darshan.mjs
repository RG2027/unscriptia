// The line before Siddhivinayak, for the server: node tools/city/darshan.mjs [--check]
// Hours, length and way of the line follow from web/src/scene/bloom.ts, which draws it, so that whoever joins it stands behind the last one that one sees. server/tests/bloom.mjs compares the two.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const root = path.resolve(import.meta.dirname, '../..'), web = root + '/web', need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'un-')), v = (x, n = 100) => Math.round(x * n) / n
try {
  await build({ input: web + '/src/scene/bloom.ts', output: { file: dir + '/b.mjs', format: 'esm' }, logLevel: 'silent' }); const B = await import(pathToFileURL(dir + '/b.mjs').href), at = ([a, b]) => B.place(B.TEMPLE, a, b).map(q => v(q))
  /** How long the line is: every quarter of an hour of a Tuesday until half past midnight, of a weekend day, and of any other. */
  const day = d => Array.from({ length: 99 }, (_, i) => v(B.queue(d, i / 4) * B.MOST, 1))
  const out = { rate: B.RATE, open: { tuesday: B.TUESDAY, other: B.OTHER }, line: { tuesday: day(2), weekend: day(6), other: day(4) }, way: Array.from({ length: Math.ceil(B.FAR / .78) + 1 }, (_, i) => { const p = B.spot(i * .78 + .3); return at([p.a, p.b]) }), out: B.OUT.map(at), face: v(B.TEMPLE.turn + Math.PI, 1000) }
  const file = root + '/server/unscriptia/world/darshan.json', text = JSON.stringify(out) + '\n'
  if (process.argv.includes('--check')) { const same = fs.readFileSync(file, 'utf8') === text; console.log(same ? 'the server has the same line' : 'BAD: run node tools/city/darshan.mjs'); process.exitCode = same ? 0 : 1 } else { fs.writeFileSync(file, text); console.log(`${out.way.length} places, ${text.length} bytes, longest ${Math.max(...out.line.tuesday)} on Tuesdays, ${Math.max(...out.line.other)} on other days`) }
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
