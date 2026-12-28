// The words and the table of the log, by the page's own code: takes [[entries, coins now], ...] as JSON on the standard input and gives back, for each, what a line says and the file.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'log-'))
try {
  const { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href); await build({ input: web + '/src/panels/logwords.ts', output: { file: out + '/w.mjs', format: 'esm' }, logLevel: 'silent' })
  const { tell, meanwhile, purse, table } = await import(pathToFileURL(out + '/w.mjs').href)
  console.log(JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map(([rows, coins]) => { const left = purse(rows, coins); return { lines: rows.map(e => { const w = tell(e); return w && { ...w, seq: e.seq, left: left.get(e.seq) ?? null, meanwhile: e.type === 'money' ? meanwhile(e.data) : '' } }), file: table(rows, coins, t => Math.floor(t / 1440) + 1, t => `${Math.floor(t / 60) % 24}:00`) } })))
} finally { fs.rmSync(out, { recursive: true, force: true }) }
