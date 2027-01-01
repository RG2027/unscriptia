// The life of the viewer's own character, by numbers: hunger, sleep, work, courses, hospital, death, and what is offered where. node --experimental-strip-types server/tests/life.mjs
import fs from 'node:fs'
import path from 'node:path'
const web = path.resolve(import.meta.dirname, '../../web/src/play'), L = await import(web + '/life.ts'), O = await import(web + '/offers.ts'), d = JSON.parse(fs.readFileSync(web + '/errands.json', 'utf8'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }
const run = (l, s, ...a) => { for (let i = 0; i < s * 2; i++) l = L.live(l, .5, ...a); return l }, near = (a, b, e = 1) => Math.abs(a - b) < e

// hunger and sleep
let l = L.born(); ok('begins with 4,000 rupees', l.money === 4000 && l.day === 1 && !l.over)
ok('a day of play without food goes well for a while', run(l, 1500).health === 100 && near(run(l, 1500).food, 12.5))
const starved = run(l, 2400); ok('then health goes down', starved.food === 0 && starved.health < 100 && starved.health > 40, starved.health.toFixed(0)); ok('weak on an empty stomach', L.weak(starved) && !L.weak(l))
let s = starved, t = 2400; while (s.health > 0 && t < 9000) { s = run(s, 10); t += 10 } ok('and whoever never eats is at the end within the hour', s.health === 0 && t > 2700 && t < 4000, t + ' s')
ok('running makes hungry sooner', run(l, 600, true).food < run(l, 600).food - 8); ok('a bench rests', run({ ...l, rest: 30 }, 300, false, true).rest > 45)
ok('warned in time, each thing by its own name', [[{ food: 15 }, 'hungry'], [{ food: 0 }, 'empty'], [{ rest: 10 }, 'sleepy'], [{ rest: 0 }, 'tired'], [{ health: 20 }, 'weak'], [{ health: 9 }, 'dying'], [{ health: 0 }, 'end'], [{}, '']].every(([x, w]) => L.warning({ ...l, ...x })[0] === w))
ok('well again with food and sleep', run({ ...l, health: 50, food: 90, rest: 90 }, 600).health > 60)
// the end
const rich = L.collapse({ ...l, health: 0, food: 0 }), poor = L.collapse({ ...l, health: 0, food: 0, money: 900 }); ok('the hospital takes its bill', rich.money === 2800 && rich.health > 30 && rich.food >= 45 && !rich.over); ok('without money it is over', !!poor.over && /hunger/.test(poor.over) && L.live(poor, 60) === poor)
// money
ok('nobody pays what he does not have', L.eat({ ...l, money: 10 }, 'chai', 12, 14, 'x') === null && L.eat(l, 'chai', 12, 14, 'x').money === 3988); const owes = L.owe({ ...l, money: 100 }, 500, 'Fine.'); ok('what is missing is owed', owes.money === 0 && owes.debt === 400); const back = L.earn(owes, 300, 'Work.'); ok('and half of a wage pays it back', back.money === 150 && back.debt === 250 && back.earned === 300)
// work
const j = { trade: 'cook', course: 'cooking', needed: false, does: '' }, doc = { trade: 'doctor', course: 'medicine', needed: true, does: '' }; ok('the wage of the city', O.pays(d, l, j) === 300 && O.pays(d, { ...l, certs: ['cooking'] }, j) === 450 && O.pays(d, { ...l, trades: { cook: 15 } }, j) === 350 && O.pays(d, { ...l, trades: { cook: 40 } }, j) === 400 && O.pays(d, { ...l, certs: ['medicine'] }, doc) === 1350)
let w = l, n = 0; while (!L.unfit(w)) { w = L.work(w, 'cook', 300, 'x'); n++ } ok('a day has six shifts, and then one is tired', n === 6 && /Too tired/.test(L.unfit(w)), n); ok('too hungry to work', /hungry/.test(L.unfit({ ...l, food: 3 })))
// a week of an ordinary life: work, eat, sleep in a rented room. One must be able to live, and to save a little
let p = { ...l, room: { x: 0, z: 0, area: '', name: '' } }; for (let day = 0; day < 7; day++) { for (let k = 0; k < 5 && !L.unfit(p); k++) { p = run(L.work(p, 'cook', O.pays(d, p, j), ''), 90); if (p.food < 50) p = L.eat(p, 'thali', 150, 70, '') } p = L.sleep(p, 'room') } ok('honest work feeds and houses somebody, and something is left', p.health > 90 && p.money > 7000 && p.money < 14000 && p.day === 8, p.money)
// nights
ok('home, hotel, bench', L.sleep({ ...l, rest: 5 }, 'room').money === 3600 && L.sleep({ ...l, rest: 5 }, 'hotel').money === 2500 && L.sleep({ ...l, rest: 5 }, 'bench').money === 4000 && L.sleep({ ...l, rest: 5 }, 'bench').rest < 70 && L.sleep({ ...l, rest: 5 }, 'bench').health < 100 && L.sleep({ ...l, money: 399 }, 'room') === null && L.sleep({ ...l, health: 2 }, 'bench').health >= 1)
// courses
let c = l; for (let i = 0; i < 3; i++) c = L.learn(c, 'cooking', 'Cooking', 3, 400); ok('three lessons make a cook', c.certs[0] === 'cooking' && c.money === 2800 && L.learn(c, 'cooking', 'Cooking', 3, 400) === null)
// what is offered
const here = (x = {}) => ({ rows: [], kind: '', name: '', hour: 12, bench: false, home: '', own: false, ...x }), chai = d.places.find(r => r[0] === 'andheri_chai'), at = { rows: [{ row: chai, name: 'Chai' }] }, ids = (x, y = l) => O.offers(d, y, here(x)).map(o => o.id)
ok('a stall: to eat and to work', ids(at).includes('eat chai') && ids(at).includes('work chaiwala')); ok('hungry: food comes first', O.offers(d, { ...l, food: 20 }, here(at))[0].kind === 'eat'); ok('at three in the night it is shut', O.offers(d, l, here({ ...at, hour: 3 })).every(o => o.no))
ok('a restaurant behind any board', O.offers(d, l, here({ kind: 'r', name: 'X' })).filter(o => o.kind === 'eat').length === 3 && ids({ kind: 'r' }).includes('work waiter')); ok('a doctor only when one is not well', !ids({ kind: 'hospital' }).includes('doctor') && ids({ kind: 'hospital' }, { ...l, health: 60 }).includes('doctor'))
ok('the wards need a nurse who has learned it', O.offers(d, l, here({ kind: 'hospital' })).find(o => o.id === 'work nurse').no.includes('Nursing') && !O.offers(d, { ...l, certs: ['nursing'] }, here({ kind: 'hospital' }))[0].no && O.offers(d, { ...l, certs: ['nursing'] }, here({ kind: 'hospital' }))[0].id === 'work nurse'); ok('a room to rent, and then a bed', ids({ home: 'Andheri' }).includes('rent') && ids({ own: true }, { ...l, rest: 20 })[0] === 'sleep' && !ids({ own: true }).includes('rent'))
const temple = d.places.find(r => /_temple$/.test(r[0])), broke = { ...l, money: 5, food: 10 }; ok('whoever has nothing gets a free plate, once a day', O.offers(d, broke, here({ rows: [{ row: temple, name: 'T' }] }))[0].id === 'plate' && !ids({ rows: [{ row: temple, name: 'T' }] }).includes('plate') && L.plate(broke, 'T').food === 55 && ids({ rows: [{ row: temple, name: 'T' }] }, L.plate(broke, 'T')).every(x => x !== 'plate') && ids({ kind: 'gurudwara' }, broke).includes('plate')); ok('nothing in the middle of a street', ids({}).length === 0); ok('a course at a school', ids({ kind: 'school' }).includes('learn') && ids({ kind: 'college' }).includes('learn'))
for (const k of Object.keys(O.POSTS)) for (const o of O.POSTS[k]) if (o.course && !d.courses[o.course]) ok('a course that exists', false, o.trade)
for (const k of 'food work doctor school'.split(' ')) for (const [x, z] of [[-27452, -2006], [0, 0], [-60000, -2000], [-40000, -20000]]) if (!O.nearest(d, x, z, k)) ok('something near', false, k)
ok('a and an', O.some('vada pav') === 'a vada pav' && O.some('chai') === 'chai' && O.some('appam') === 'an appam' && O.some('biryani') === 'a biryani')
// fares
const meter = (k, m) => Math.round((k === 'auto' ? 26 : 31) + Math.max(0, m / 1000 - 1.5) * (k === 'auto' ? 17.14 : 20.66)), f = (k, km) => O.ticket(k, km * 1000, meter); ok('fares', f('train', 9) === 5 && f('train', 57) === 15 && f('metro', 2) === 10 && f('metro', 11) === 20 && f('bus', 3) === 10 && f('auto', 1) === 26 && f('taxi', 1) === 31 && f('scooter', 1) === 15 && f('train', .02) === 0 && f('plane', 20) === 0)
// what a browser gives back
ok('a kept life is the same again', JSON.stringify(L.whole(JSON.parse(JSON.stringify(p)))) === JSON.stringify(L.whole(p)) && L.whole(p).money === p.money && L.whole(p).lines.length <= L.LINES); for (const x of [null, 3, 'x', [], {}, { money: 'x' }, { money: NaN, lines: 5, trades: [1], study: 'q', certs: [3, null], room: { x: 'a' } }, { money: 1e99, health: -5, day: -3 }]) { const q = L.whole(x); if (q && !(Number.isFinite(q.money) && q.money >= 0 && q.health >= 0 && q.health <= 100 && q.day >= 1 && Array.isArray(q.lines) && Array.isArray(q.certs) && (q.room === null))) ok('a broken life is mended', false, JSON.stringify(x)) }
console.log(bad ? `${bad} BAD` : 'all good'); process.exit(bad ? 1 : 0)
