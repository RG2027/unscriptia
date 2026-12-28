// When places are open, by the page's own code: takes [[room, hour, day], ...] as JSON on the standard input and gives back [{ open, left, says, hours }, ...]. Then two flags of a school yard are checked.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'hours-'))
globalThis.window ??= globalThis; globalThis.localStorage ??= { getItem: () => null, setItem() {} }; globalThis.location ??= { search: '', href: 'http://localhost/' }; globalThis.addEventListener ??= () => {}
try {
  const { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href)
  for (const [f, n] of [['hours', 'hours'], ['real/flag', 'flag']]) await build({ input: `${web}/src/scene/${f}.ts`, output: { file: `${out}/${n}.mjs`, format: 'esm', codeSplitting: false }, logLevel: 'silent' })
  const { openNow, hoursOf } = await import(pathToFileURL(out + '/hours.mjs').href), { hoist } = await import(pathToFileURL(out + '/flag.mjs').href), o = { p: [], n: [], u: [], i: [], k: [] }; hoist(o, 10, 8.5, 20, 1.2)
  console.log(JSON.stringify({ rooms: JSON.parse(fs.readFileSync(0, 'utf8')).map(([r, h, d]) => ({ ...openNow(r, h, d), hours: hoursOf(r) })), flag: { ...o, kinds: [...new Set(o.k.filter((_, i) => i % 4 === 3))] } }))
} finally { fs.rmSync(out, { recursive: true, force: true }) }
