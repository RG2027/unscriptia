import { aim, lens } from '../camera/Rig'
import { get, player, say, set, toast } from '../net'
import { aboard } from '../scene/aboard'
import { wheel } from '../scene/drive'
import { foot } from '../scene/foot'
import { seat } from '../scene/play'
import { shown } from '../scene/shown'
import { TONES } from './wheel'
import { differs, hear, list, others, wordFor, type Row } from './others'

// What goes to and fro between those who play: where the viewer's own character is, and where the others are. The server is asked as little as it can be: whoever stands still says nothing, whom nobody sees says it
// every four seconds, and whoever only looks around tells the part of the city that he looks at, if anybody plays at all.
export const mine = { /** Plays he here? Then the key that the server gave him, and the name under which the others know him. */ key: '', id: '', /** Does anybody see him? */ near: false }
/** What else comes over this line: his own business, a question, or that he plays on another device now. */
export const news = { me: null as ((x: any) => void) | null, off: null as (() => void) | null }
const two = (n: number) => Math.round(n * 100) / 100
/** Where he is and what he does, in one row. */
export function row(): Row | null {
  const s = get(), what = foot.act?.what ?? '', R = aboard.on, at = aboard.at
  if (R && at) { const m = aboard.me, sits = !!R.seated || m.high < 1.36; return [mine.id, two(at.x), two(at.z), two(at.y + R.floor), two(at.turn), R.driven ? `drive ${'abcdefghijkl'[Math.max(0, TONES[wheel.kind].indexOf(wheel.tone))]}${wheel.guest ? ' g' : ''}` : what.startsWith('job') ? '' : what, wordFor(R.seat.kind, R.seat.part, R.seat.id, mine.id), two(m.x), two(m.z), two(m.yaw), sits ? two(m.high) : 0] }
  if (s.aboard) return null // he is just getting in
  if (s.room) { const eye = shown.where === 'room'; return [mine.id, two(eye ? shown.x : aim.x), two(eye ? shown.z : aim.z), .02, two(eye ? shown.turn : foot.yaw), what, 'r:' + s.room] }
  if (!foot.on) return null; const bench = what === 'sit' && seat.on
  return [mine.id, two(bench ? seat.x : foot.x), two(bench ? seat.z : foot.z), two(bench ? .05 + seat.high : foot.y), two(foot.turn), bench ? 'bench' : foot.up > .15 ? 'hop' : what, '']
}
let last: Row | null = null, said = 0, looked: [number, number] | null = null, when = 0
/** Twice a second. */
export function speak() {
  const t = performance.now(), s = get(); if (document.hidden) return
  if (mine.key) { const r = row(); if (!r || !differs(last, r) || !mine.near && t - said < 4000) return; if (say({ p: r.slice(1) })) { last = r; said = t } return }
  if (t - when < 1500) return; when = t; const close = s.players > 0 && !s.replay && lens.far < 220
  if (!close) { if (looked && say({ at: null })) looked = null; return } if (!looked || Math.hypot(looked[0] - aim.x, looked[1] - aim.z) > 35) { const now: [number, number] = [Math.round(aim.x), Math.round(aim.z)]; if (say({ at: now })) looked = now }
}
/** He begins to play here, or comes back after the connection was lost. */
export function enter() { last = null; looked = null; if (mine.key) say({ play: mine.key }) }
export function quit() { if (mine.key) { mine.key = ''; mine.near = false; last = null; looked = null; others.clear(); list.n++; say({ stop: 1 }) } }
player.hears = x => {
  const t = performance.now() / 1000
  if (x.hello) { others.clear(); list.n++; mine.near = false; enter() }
  if (x.w) hear(x, t)
  if (x.near !== undefined) { mine.near = !!x.near; if (x.near) last = null }
  if (x.me) news.me?.(x.me)
  if (x.off && mine.key) { quit(); news.off?.(); set({ walk: false, dialog: null }); toast('Your character is being played on another device now.') }
}
setInterval(speak, 500)
