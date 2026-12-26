// Makes the small textures of the site from the downloaded Poly Haven files (CC0, see docs/ASSETS.md).
// Run: node tools/textures.mjs <folder with the 1k JPG files>
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const { chromium } = createRequire(new URL('../web/package.json', import.meta.url))('playwright-core')
const NAMES = { wall: 'blue_plaster_weathered', road: 'asphalt_01', pave: 'concrete_pavement_02', metal: 'rusty_corrugated_iron', earth: 'grass_ground' }
const dir = process.argv[2], b = await chromium.launch({ channel: 'msedge' }), p = await b.newPage(); let sum = 0
for (const [to, from] of Object.entries(NAMES)) for (const [kind, map, size, q] of [['', 'diff', 1024, .8], ['-n', 'nor_gl', 1024, .82]]) {
  const url = 'data:image/jpeg;base64,' + readFileSync(join(dir, `${from}_${map}_1k.jpg`)).toString('base64')
  const out = await p.evaluate(async ([url, size, q]) => { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(i, 0, 0, size, size); return c.toDataURL('image/webp', q).split(',') }, [url, size, q])
  if (!out[0].includes('webp')) throw new Error('this browser cannot write WebP')
  const data = Buffer.from(out[1], 'base64'); sum += data.length; writeFileSync(new URL(`../web/public/tex/${to}${kind}.webp`, import.meta.url), data); console.log(to + kind, Math.round(data.length / 1024) + ' kB')
}
console.log('together', (sum / 1048576).toFixed(2) + ' MB'); await b.close()
