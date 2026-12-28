// Where the page fetches the heavy files from (web/src/files.ts), and what happens when the bucket does not give them.
import assert from 'node:assert'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'files-'))
try {
  const { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href); await build({ input: web + '/src/files.ts', output: { file: out + '/f.mjs', format: 'esm' }, logLevel: 'silent' })
  const { filesFrom, away, grab, either } = await import(pathToFileURL(out + '/f.mjs').href)
  let asked = [], up = true
  globalThis.fetch = async (u, o) => { asked.push([u, o?.credentials]); if (u.startsWith('https://') && !up) throw new TypeError('no way there'); return new Response(u, { status: u.includes('gone') && u.startsWith('https://') ? 404 : 200 }) }
  const last = async p => { asked = []; return (await grab(p)).text() }
  assert.equal(await last('/city/a1/3_4.bin'), '/city/a1/3_4.bin'); assert.equal(asked.length, 1)
  filesFrom({ '/city/a1': 'https://f.example/city/a1', '/tex': 'https://f.example/tex/99' })
  assert.equal(away('/tex/skyday.webp'), 'https://f.example/tex/99/skyday.webp'); assert.equal(away('/city/a2/3_4.bin'), ''); assert.equal(away('/texture'), ''); assert.equal(away('/city/a1/'), 'https://f.example/city/a1/')
  assert.equal(await last('/city/a1/3_4.bin'), 'https://f.example/city/a1/3_4.bin'); assert.deepEqual(asked, [['https://f.example/city/a1/3_4.bin', 'omit']])
  assert.equal(await last('/city/a1/gone.bin'), '/city/a1/gone.bin'); assert.equal(asked.length, 2)
  up = false; for (let i = 0; i < 4; i++) assert.equal(await last('/tex/a.webp'), '/tex/a.webp')
  assert.equal(asked.length, 1, 'after three failures the bucket is left alone')
  filesFrom({ '/tex': 'https://f.example/tex/99' }); up = true; assert.equal(await last('/tex/a.webp'), 'https://f.example/tex/99/a.webp')
  assert.equal(await (await either('', '/x')).text(), '/x')
  console.log('all good')
} finally { fs.rmSync(out, { recursive: true, force: true }) }
