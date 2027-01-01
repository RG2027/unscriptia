// The body over the years: fitness, a fever, slow ageing and the insurance, as the page counts them.
import * as B from '../../web/src/play/body.ts'
import * as L from '../../web/src/play/life.ts'
import { offers } from '../../web/src/play/offers.ts'
import { readFileSync } from 'node:fs'
let bad = 0, n = 0; const is = (ok, what, more = '') => { n++; if (!ok) { bad++; console.log('WRONG', what, more) } }
const well = { ...L.born(), money: 9000, food: 90, rest: 90 }, room = { x: 0, z: 0, area: '', name: '' }
/** Plays for some seconds, and never lets him go hungry or tired. */
const plays = (l, s, run = false, step = 1, cares = true) => { for (let i = 0; i < s; i += step) { l = B.grows(L.live(l, step, run), step, run); if (cares) l = { ...l, food: Math.max(l.food, 80), rest: Math.max(l.rest, 80) } } return l }
// Years
is(B.years(well) === 22 && B.years({ age: 7200 * 10 + 5 }) === 32, 'a year for two hours of play'); const two = plays(well, 7201, false, 5); is(B.years(two) === 23 && two.lines.some(q => /A year older: 23/.test(q.text)), 'and it is said')
is(JSON.stringify(L.whole(JSON.parse(JSON.stringify(well)))) === JSON.stringify(L.whole(well)) && B.years(L.whole(well)) === 22, 'nobody ages while he is away: only play counts')
is([22, 59, 60].every(y => B.fullest({ age: (y - 22) * 7200 }) === 100) && B.fullest({ age: 48 * 7200 }) === 90 && B.fullest({ age: 500 * 7200 }) === 70, 'health fills up less far with the years, and never below seventy')
let old = { ...well, age: 90 * 7200, health: 100 }; old = plays(old, 6000, false, 5); is(!old.over && old.health >= 60, 'nobody dies of age', old.health)
// Fitness
const fit = plays(well, 600, true), lazy = plays(well, 6000, false, 5); is(fit.fit > 60 && lazy.fit < 40 && lazy.fit >= 0, 'running keeps fit, sitting does not', [fit.fit, lazy.fit]); is(B.lasts({ fit: 100 }) < 1 && B.lasts({ fit: 0 }) > 1 && B.lasts({ fit: 50 }) === 1, 'who is fit lasts longer, and everybody begins as before')
is(L.live({ ...well, fit: 100 }, 600).rest > L.live(well, 600).rest && L.live(well, 600).rest > L.live({ ...well, ill: 2 }, 600).rest, 'less tired if fit, more with a fever'); const g = B.trains(well); is(g.fit === 59 && g.money === 8950 && g.rest < well.rest && !B.trains({ ...well, money: 10 }) && !B.trains({ ...well, rest: 5 }), 'the gym')
// A fever
is(B.risk({ ...well, fit: 90 }) < B.risk({ ...well, fit: 10 }) && B.risk({ ...well, food: 10 }) > B.risk(well) && B.risk({ ...well, age: 60 * 7200 }) > B.risk(well) && B.risk({ ...well, fit: 0, food: 0, rest: 0, soak: 100, age: 1e9 }) <= .25, 'who takes care is seldom ill')
let times = 0; for (let l = { ...well, fit: 60 }, i = 0; i < 400; i++) { l = plays({ ...l, ill: 0, fit: 60 }, 600, false, 20); if (l.ill) times++ } is(times > 2 && times < 40, 'a fever now and then', times)
const ill = { ...well, ill: 2, room, home: { next: 1e9, units: 0, cooler: false, auto: false } }; is(L.sleep(ill, 'room').ill === 1 && L.sleep(L.sleep(ill, 'room'), 'room').ill === 0 && L.sleep(ill, 'bench').ill === 2 && L.doctor(ill).ill === 0 && L.doctor(ill).money === 8700, 'a doctor or two nights')
// The insurance
const safe = B.insures(well); is(safe.money === 8850 && safe.cover === 2400 && L.doctor({ ...safe, ill: 2 }).money === 8850 && L.doctor({ ...safe, ill: 2 }).ill === 0, 'it pays the doctor'); is(B.insures(ill) === null && B.insures({ ...well, cold: true }) === null && B.insures({ ...well, money: 100 }) === null && B.insures(safe).cover === 0, 'not for who is ill already, and it can be ended')
is(L.collapse({ ...safe, health: 0, money: 500 }).money === 380 && !L.collapse({ ...safe, health: 0, money: 500 }).over && L.collapse({ ...well, health: 0, money: 500 }).over, 'a hospital that one can pay'); const on = plays(safe, 2500, false, 5); is(on.cover > 2400 && on.money === 8700, 'the next month is paid by itself', on.money)
const broke = plays({ ...safe, money: 20 }, 2500, false, 5); is(broke.cover === 0 && broke.money === 20 && broke.debt === 0, 'without money it ends, and nothing is owed')
// What was kept, and nonsense
is([['fit', 'x', 50], ['fit', 900, 100], ['ill', -4, 0], ['ill', 9, 2], ['cover', 1e12, 2400], ['cover', null, 0]].every(([k, v, w]) => L.whole({ ...well, [k]: v })[k] === w) && L.whole({ money: 5 }).fit === 50, 'nonsense does no harm, and an old life is well')
// What is offered
const d = JSON.parse(readFileSync(new URL('../../web/src/play/errands.json', import.meta.url))), here = { rows: [], kind: '', name: '', hour: 12, bench: false, home: '', own: false }, at = (l, kind) => offers(d, l, { ...here, kind })
is(at(well, 'club').some(o => o.id === 'gym' && !o.no) && at(ill, 'club').find(o => o.id === 'gym').no && !at(well, 'd').some(o => o.id === 'doctor') && at(ill, 'd').some(o => o.id === 'doctor' && o.n === -300) && at({ ...ill, cover: 100 }, 'd').find(o => o.id === 'doctor').n === undefined, 'the gym and the doctor')
is(!at({ ...well, age: 70 * 7200, health: 70 }, 'd').some(o => o.id === 'doctor'), 'who is as well as his years allow needs no doctor'); is(B.sheet(well).length >= 3 && B.sheet({ ...ill, age: 60 * 7200 }).some(t => /fever/.test(t)), 'the sheet of it')
for (let i = 0; i < 300; i++) { const r = Math.random, q = plays({ ...well, fit: r() * 100, ill: Math.floor(r() * 3), cover: r() < .5 ? 0 : r() * 2400, age: r() * 1e6, money: r() * 500, food: r() * 100, rest: r() * 100 }, 60, r() < .5, 1, false); is(q.fit >= 0 && q.fit <= 100 && q.health >= 0 && q.health <= 100 && q.money >= 0 && Number.isFinite(q.age + q.cover + q.ill), 'whole', JSON.stringify([q.fit, q.health, q.money])) }
console.log(bad ? `${bad} of ${n} WRONG` : `${n} RIGHT`); process.exit(bad ? 1 : 0)
