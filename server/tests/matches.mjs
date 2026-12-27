// What the browser makes of the matches of four town days, for test_matches.py: node server/tests/matches.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), out = fs.mkdtempSync(path.join(os.tmpdir(), 'matches-'))
try {
  await build({ input: web + '/src/scene/match.ts', output: { file: out + '/m.mjs', format: 'esm' }, logLevel: 'silent' }); await build({ input: web + '/src/scene/stadium.ts', output: { file: out + '/s.mjs', format: 'esm' }, logLevel: 'silent' }); await build({ input: web + '/src/scene/real/arenalist.ts', output: { file: out + '/a.mjs', format: 'esm' }, logLevel: 'silent' })
  globalThis.window ??= globalThis; const m = await import(out + '/m.mjs'), { ARENAS } = await import(out + '/a.mjs'), { rowAt } = await import(out + '/s.mjs'), l = { minute: 10, startHour: 8 }, list = [], D = 14400
  for (const [i, a] of ARENAS.entries()) for (let t = 0, g; t < D * 4 && (g = m.fixture(l, i, t)); t = g.until + 61) {
    const at = [.2, .55, .9, 1].map(k => { const s = g.at + (g.until - g.at) * k + (k === 1 ? 1 : 0); if (g.cricket) { const s_ = s - g.at; return [s, ...g.cricket.map(I => I.balls.filter(b => b.at + 4.6 < s_).at(-1)?.total ?? 0)] } return [s, ...(k === 1 ? g.steps.at(-1).score : g.steps.filter(q => q.at <= s - g.at).at(-1).score)] })
    list.push({ stadium: a.id, at: g.at, until: g.until, home: g.home.name, away: g.away.name, scores: at, small: m.score(g, g.until + 1).small })
  }
  const seats = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../unscriptia/world/stadiums.json'))).stadiums.map(s => [s.id, s.seats.map(q => rowAt(q[0], q[1]))]); console.log(JSON.stringify({ list, seats, plan: m.PLAN }))
} finally { fs.rmSync(out, { recursive: true, force: true }) }
