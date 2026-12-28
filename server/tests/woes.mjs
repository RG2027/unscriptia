// Water and fire in the streets (web/src/scene/shut.ts): where nothing drives, and how the water comes and goes.
import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'woes-'))
try {
  const { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href); await build({ input: web + '/src/scene/shut.ts', output: { file: out + '/s.mjs', format: 'esm' }, logLevel: 'silent' })
  const { shut, closed, swell } = await import(pathToFileURL(out + '/s.mjs').href), road = (...p) => ({ p: Float32Array.from(p) })
  assert(!closed(road(0, 0, 100, 0), 0, 0), 'every street is open on a normal day')
  shut.list = [{ x: 1050, z: 2030, r: 40 }] // a street is written from the middle of its tile
  assert(closed(road(0, 0, 100, 0), 1000, 2000), 'a long street through the water, both ends of which are dry'); assert(!closed(road(0, -20, 100, -20), 1000, 2000)); assert(!closed(road(0, 0, 100, 0), 0, 0)); assert(closed(road(0, 100, 50, 60, 200, 60), 1000, 2000))
  assert.equal(swell(100, 100, 500), 0); assert.equal(swell(500, 100, 500), 0); assert.equal(swell(300, 100, 500), 1); assert(swell(130, 100, 500) > .1 && swell(130, 100, 500) < .9)
  let last = 0; for (let t = 100; t <= 500; t++) { const k = swell(t, 100, 500); assert(k >= 0 && k <= 1 && Math.abs(k - last) < .04, 'no jump'); last = k }
  console.log('all good')
} finally { fs.rmSync(out, { recursive: true, force: true }) }
