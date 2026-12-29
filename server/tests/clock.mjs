// The day and the time on the page, and the day by which shops and offices go: node server/tests/clock.mjs <start hour> <seconds a minute> <seconds> ...
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), S = web + '/src/', src = fs.readFileSync(S + 'net.ts', 'utf8'), { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href), out = fs.mkdtempSync(path.join(os.tmpdir(), 'clock-')), all = 'virtual:all'
try {
  const code = src.match(/export const dayName = .*\n/)[0] + src.match(/export function clockText[\s\S]*?\}` \} \}\n/)[0] + `export const get = () => ({}), now = () => 0, world = {}, set = () => {}, useStore = () => null\n`
  await build({ input: all, output: { file: out + '/t.mjs', format: 'esm' }, logLevel: 'silent', plugins: [{ name: 'stub', resolveId: q => q === all ? all : /\/net$/.test(q) ? '\0net' : null, load: q => q === all ? `export { dayName, clockText } from '../net'\nexport { weekday } from ${JSON.stringify(S + 'scene/real/busy.ts')}` : q === '\0net' ? { code, moduleType: 'ts' } : null }] })
  const { dayName, clockText, weekday } = await import(pathToFileURL(out + '/t.mjs').href), [, , start, minute, ...times] = process.argv, l = { startHour: +start, minute: +minute }
  console.log(JSON.stringify(times.map(t => { const c = clockText(l.startHour * 60 + t / l.minute); return { ...c, shops: dayName(weekday(l, +t)) } })))
} finally { fs.rmSync(out, { recursive: true, force: true }) }
