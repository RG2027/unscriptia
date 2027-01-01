// The great houses, the steps in them, the standing of somebody, and the days of a business, as the page counts them.
import { readFileSync } from 'node:fs'
import * as H from '../../web/src/play/houses.ts'
import * as F from '../../web/src/play/firm.ts'
import { born, tired } from '../../web/src/play/life.ts'
import { offers } from '../../web/src/play/offers.ts'
import { whole } from '../../web/src/me.ts'
let bad = 0, n = 0; const is = (ok, what) => { n++; if (!ok) { bad++; console.log('WRONG', what) } }
const d = JSON.parse(readFileSync(new URL('../../web/src/play/errands.json', import.meta.url)))
for (const q of H.HOUSES) {
  is(d.places.some(p => p[0] === q.at), q.name + ' stands somewhere'); const who = whole({ name: q.owner, look: q.look, gait: H.walks }); is(who && who.name === q.owner && Object.entries(q.look).every(([k, v]) => who.look[k] === v), q.owner + ' can be drawn as written')
  const days = Array.from({ length: 70 }, (_, i) => H.takes(q, i)); is(days.every(v => v > q.day * .4 && v < q.day * 1.4) && new Set(days).size > 30, q.name + ' has good and bad days'); is(H.soFar(q, 5, 5) === 0 && H.soFar(q, 5, 23.9) === H.takes(q, 5), q.name + ' begins at six and ends its day'); let was = 0; for (let h = 0; h < 24; h += .25) { const v = H.soFar(q, 9, h); is(v >= was, 'never less than before'); was = v }
  is(H.takes(q, 41) === H.takes(q, 41), 'the same for everybody')
}
is(new Set(H.HOUSES.map(q => q.at)).size === H.HOUSES.length && new Set(H.HOUSES.map(q => q.owner)).size === H.HOUSES.length, 'each house and owner once')
// One rises by work and by what one has learned, a step at a time
const l = { ...born() }; is(H.rank(l).at === 0 && H.rank(l).shifts === 10 && H.rank(l).course === 'accounts', 'a helper first')
l.certs = ['accounts', 'business', 'law']; is(H.rank(l).at === 0, 'courses alone are not enough'); l.trades = { 'office helper': 10 }; is(H.rank(l).at === 1 && H.rank(l).shifts === 25, 'an officer'); l.trades['junior officer'] = 25; is(H.rank(l).at === 2, 'a manager'); l.trades.manager = 60; is(H.rank(l).at === 2 && H.rank(l).degree, 'a director needs a degree'); l.degrees = ['law']; is(H.rank(l).at === 3 && H.rank(l).shifts === 0 && !H.rank(l).course, 'a director, and nothing above'); l.certs = ['accounts']; is(H.rank(l).at === 1, 'without the course it ends there')
is(H.RANKS.every(r => !r.course || d.courses[r.course]) && H.RANKS.every((r, i) => !i || r.pay > H.RANKS[i - 1].pay), 'courses that exist, and more pay with every step')
// Standing
is(H.standing(-500).at === 0 && H.standing(4000).name === H.STANDING[0][1] && H.standing(25000).at === 2 && H.standing(1e9).k === 1 && !H.standing(1e9).next, 'from day to day up to a crorepati'); let at = 0; for (let v = 0; v < 2e7; v += 7777) { const q = H.standing(v); is(q.at >= at && q.k >= 0 && q.k <= 1, 'standing grows'); at = q.at }
// A business and its days
const raw = { kind: 'chai', name: 'A', level: 0, staff: 1, till: 0, x: 0, z: 0, face: 0, area: '', took: 5, id: 'f1', boss: true, mates: [{ id: 'a', name: 'A', put: 6000, on: true }], today: 12, days: [[11, 40], ['x', 1]], jobs: true, crew: [[3, 'Ravi']] }
let f = F.wholeFirm(raw); is(f && f.days.length === 1 && F.tookOn(f, 11) === 40 && F.tookOn(f, 12) === 0, 'days that make sense'); f = F.trade(f, 60, 8, true); is(Math.abs(F.tookOn(f, 12) - (90 * 1.35 - 7)) < .01 && f.days.length === 2 && Math.abs(f.till - F.tookOn(f, 12)) < .01, 'today counts what came in'); for (let i = 0; i < 9; i++) f = F.trade({ ...f, today: 13 + i }, 60, 8, true); is(f.days.length === 7, 'seven days, not more')
is(F.wholeFirm({ ...raw, days: undefined, crew: null, today: undefined, jobs: undefined })?.jobs === true, 'a business from before is fine'); const two = [f, { ...f, id: 'f2', x: 50 }]; is(F.meant(two, 51, 0)?.id === 'f2' && F.meant(two, 500, 0, 'f2')?.id === 'f2' && F.meant(two, 500, 0)?.id === 'f1' && F.meant([], 0, 0) === null, 'the one that is meant')
// What is offered
const here = { rows: [], kind: '', name: '', hour: 12, bench: false, home: '', own: false }, me = { ...born(), money: 9000 }, ids = h => offers(d, me, { ...here, ...h }).map(o => o.id)
is(ids({ job: { id: 'f9', kind: 'chai', name: 'B', level: 2, n: 15, open: true } }).includes('job') && offers(d, me, { ...here, job: { id: 'f9', kind: 'chai', name: 'B', level: 2, n: 15, open: true } })[0].n === 400, 'work for somebody else, with the better wage'); is(!ids({ job: { id: 'f9', kind: 'chai', name: 'B', level: 2, n: 0, open: false } }).includes('job'), 'where nobody is wanted, nothing is offered')
const o = offers(d, me, { ...here, house: H.HOUSES[0] }); is(o.some(q => q.id === 'house') && o.find(q => q.id === 'work office helper')?.n === 340, 'a helper at the house'); is(ids({ free: true }).includes('open') && offers(d, { ...me, firms: [f], firm: f }, { ...here, free: true, firm: 3 }).filter(q => q.id === 'office').length === 1, 'one more business, and the one that is there')
is(offers(d, me, { ...here, rows: [{ row: d.places.find(q => q[0] === H.HOUSES[0].at), name: 'X' }], house: H.HOUSES[0] }).findIndex(q => q.id === 'work office helper') === 0, 'and it is offered first there')
is(/six/.test(offers(d, me, { ...here, hour: 23.7, job: { id: 'f9', kind: 'chai', name: 'B', level: 2, n: 0, open: true } }).find(q => q.id === 'job').no), 'closed at night, and it says so before the shift')
const t = tired(me, 'shop assistant'); is(t.money === me.money && t.shifts === 1 && t.rest < me.rest && t.trades['shop assistant'] === 1, 'a shift makes tired, the wage comes from the server'); is(JSON.stringify(Object.keys(d.jobs)) && H.RANKS.every(r => r.trade.length < 30), 'names that a life can keep')
console.log(bad ? `${bad} of ${n} WRONG` : `${n} RIGHT`); process.exit(bad ? 1 : 0)
