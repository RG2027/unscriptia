// How people carry themselves: every joint stays where a joint can be, nothing jumps, and a sad one walks unlike a proud one. node server/tests/manner.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), { build } = await import(pathToFileURL(createRequire(web + '/package.json').resolve('rolldown')).href), out = fs.mkdtempSync(path.join(os.tmpdir(), 'manner-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok ' : 'BAD', name, note) }
try {
  await build({ input: `${web}/src/scene/manner.ts`, output: { file: `${out}/m.mjs`, format: 'esm' }, logLevel: 'silent' })
  const { manner, small, carry, holds, SMALL } = await import(pathToFileURL(`${out}/m.mjs`).href)
  const plain = () => ({ hipY: 0, hipRoll: 0, spX: 0, spY: 0, spZ: 0, hX: 0, hY: 0, hZ: 0, aLx: 0, aLy: 0, aLz: .1, fL: -.22, aRx: 0, aRy: 0, aRz: -.1, fR: -.22, lL: 0, lR: 0, kL: .03, kR: .03 })
  const LIMIT = { spX: [-.3, .7], hX: [-.6, .8], hY: [-1.7, 1.7], aLx: [-3, .6], aRx: [-3, .6], fL: [-2.7, 0], fR: [-2.7, 0], kL: [0, 1.7], kR: [0, 1.7] }
  let jump = 0, out_ = [], seen = new Set()
  for (const mood of ['calm', 'sad', 'tired', 'worried', 'happy']) for (const kind of ['look', 'wait']) for (const phase of [0, 1.3, 4.1]) {
    let last = null; for (let t = 0; t < 260; t += 1 / 60) {
      const o = { kind, pose: 'stand', anim: null, speaking: false, mood, t, phase, look: null, bend: 0 }, j = plain(); manner(j, o, false, true); const [n, k] = small(o); if (k > .9) seen.add(n)
      for (const q in j) { if (!Number.isFinite(j[q])) out_.push(q); const l = LIMIT[q]; if (l && (j[q] < l[0] || j[q] > l[1])) out_.push(`${q} ${j[q].toFixed(2)}`); if (last) jump = Math.max(jump, q === 'kL' || q === 'kR' || q === 'hipRoll' ? 0 : Math.abs(j[q] - last[q])) }
      last = j } }
  ok('joints stay in reach', !out_.length, [...new Set(out_)].slice(0, 4).join(', ')); ok('nothing jumps from one picture to the next', jump < .14, jump.toFixed(3)); ok('every small thing is done by somebody', Object.keys(SMALL).every(k => seen.has(k)), [...seen].join(' '))
  const sad = carry('sad'), proud = carry('proud'), late = carry('calm', 'hurrying to Dadar'); ok('a sad one and a proud one', sad.arms < proud.arms && sad.chin > 0 && proud.chin < 0 && sad.lean > proud.lean); ok('who is late leans forward', late.lean > carry('calm').lean)
  ok('what the hands hold', holds('reading the newspaper', null) === 'paper' && holds('taking pictures and notes: a fire', 'write') === 'camera' && holds('typing the story into the phone, on the spot', 'write') === 'phone' && holds('on the phone with the family back home', null) === 'phone' && holds('working', 'hammer', true) === 'hammer' && holds('going home', null, true) === 'rain' && !holds('going home', null))
  const j = plain(); manner(j, { kind: 'look', speaking: false, mood: 'calm', t: 1, phase: 0, look: 3 }, false, false); ok('nobody turns the head right round', j.hY < 1.2)
  const t0 = performance.now(); for (let i = 0; i < 200000; i++) manner(plain(), { kind: 'look', speaking: false, mood: 'calm', t: i * .01, phase: 1, look: .5 }, false, true); const us = (performance.now() - t0) / 200; ok('it costs next to nothing', us < 6, us.toFixed(2) + ' millionths of a second for one person')
} finally { fs.rmSync(out, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
