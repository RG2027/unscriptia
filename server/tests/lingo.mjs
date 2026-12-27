// What the people say, in Hindi and Marathi, by the page's own code: takes lines as JSON on the standard input and gives back [[Hindi, Marathi], ...].
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'lingo-'))
try {
  const { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href); await build({ input: web + '/src/lingo/match.ts', output: { file: out + '/match.mjs', format: 'esm' }, logLevel: 'silent' })
  const { tongue } = await import(pathToFileURL(out + '/match.mjs').href), text = fs.readFileSync(web + '/src/lingo/lines.txt', 'utf8'), hi = tongue(text, 1), mr = tongue(text, 2)
  console.log(JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map(s => [hi(s), mr(s)])))
} finally { fs.rmSync(out, { recursive: true, force: true }) }
