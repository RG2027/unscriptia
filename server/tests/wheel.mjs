// The vehicle that somebody hires: how it drives, what it drinks, and what the rules cost. Run by test_wheel.py.
import { born, whole as life } from '../../web/src/play/life.ts'
import { CAN, caught, drinks, drove, fareFor, fill, hire, LASTS, limit, MAKES, needs, noHire, paid, roll, RULES, TONES, whole, within } from '../../web/src/play/wheel.ts'
let n = 0; const ok = (b, what) => { n++; if (!b) { console.log('WRONG:', what); process.exitCode = 1 } }
const free = { gas: 1, left: 0, stop: false, road: true, wet: 0, fuel: true, most: 99 }, kinds = Object.keys(MAKES), start = (v = 0) => ({ x: 0, z: 0, turn: 0, v, bend: 0 })
const go = (w, k, f, s, dt = 1 / 60) => { let m = 0; for (let i = 0; i < s / dt; i++) m += roll(w, k, f, dt); return m }

for (const k of kinds) {
  const q = MAKES[k]; let w = start(); go(w, k, free, 40); ok(w.v <= q.top + 1e-6 && w.v > q.top * .75, `${k} reaches its speed and no more: ${w.v}`); ok(w.x === 0 && w.z > 100, `${k} goes straight on`)
  const fast = w.v; w = start(fast); const far = go(w, k, { ...free, gas: -1 }, 1 / 60); ok(far > 0, `${k} does not stop at once`); let s = 0, m = far; while (w.v > 0 && s++ < 900) m += roll(w, k, { ...free, gas: 0, stop: true }, 1 / 60); ok(m < needs(fast, 0) + 3, `${k} stands within the way that it needs: ${m} of ${needs(fast, 0)}`)
  w = start(fast); let dry = 0, wet = 0; while (w.v > 0) dry += roll(w, k, { ...free, stop: true }, 1 / 60); w = start(fast); while (w.v > 0) wet += roll(w, k, { ...free, stop: true, wet: 1 }, 1 / 60); ok(wet > dry * 1.3, `${k} needs longer in the rain: ${dry} and ${wet}`)
  w = start(); go(w, k, { ...free, gas: -1 }, 5); ok(w.v < 0 && w.v >= -2.3 && w.z < -3, `${k} goes backwards, slowly`)
  w = start(3); go(w, k, { ...free, gas: .3, left: 1 }, 2); ok(w.turn > .5 && w.x > 0, `${k} turns to the left for the left`); w = start(3); go(w, k, { ...free, gas: .3, left: -1 }, 2); ok(w.turn < -.5 && w.x < 0, `${k} turns to the right for the right`)
  w = start(fast); let hard = 0; for (let i = 0; i < 120; i++) { roll(w, k, { ...free, left: 1 }, 1 / 60); hard = Math.max(hard, Math.abs(w.bend) * w.v * w.v) } ok(hard < 5.2, `${k} does not turn over: ${hard}`)
  w = start(); go(w, k, { ...free, fuel: false }, 20); ok(w.v <= 1.11 && w.v > .5, `${k} is pushed when it is empty`); w = start(fast); go(w, k, { ...free, road: false }, 6); ok(w.v <= 4.21, `${k} is slow off the road`)
  w = start(fast); go(w, k, { ...free, most: 0 }, 4); ok(w.v === 0, `${k} stands before people`)
  let a = start(), b = start(); go(a, k, { ...free, left: .4 }, 8, 1 / 120); go(b, k, { ...free, left: .4 }, 8, 1 / 20); ok(Math.hypot(a.x - b.x, a.z - b.z) < 4, `${k} drives the same on a slow computer: ${Math.hypot(a.x - b.x, a.z - b.z)}`)
}
for (const v of [3, 8, 14, 22]) for (const wet of [0, 1]) ok(within(needs(v, wet) * 1.3, wet) > v * .8, 'whoever has room may drive on'); ok(within(0, 0) === 0 && within(-3, 1) === 0, 'no room, no speed')

// hiring
let l = { ...born(), money: 1000 }; ok(!noHire(l, 'scooter') && noHire(l, 'car').includes('licence') && noHire(l, 'auto').includes('licence'), 'a scooter without the licence, a car with it'); ok(hire(l, 'car', '', 0, 0, 0) === null, 'no car without the licence')
let h = hire(l, 'scooter', TONES.scooter[1], 10, 20, 1); ok(h.money === 1000 - MAKES.scooter.price && h.ride.tone === TONES.scooter[1] && h.ride.until === l.age + LASTS && h.ride.fuel === MAKES.scooter.gives, 'he pays and has it'); ok(h.lines.at(-1).n === -MAKES.scooter.price, 'it stands in his life'); ok(hire({ ...l, money: 100 }, 'scooter', '', 0, 0, 0) === null, 'not without the money')
ok(hire({ ...l, certs: ['driving'] }, 'car', 'pink', 0, 0, 0).ride.tone === TONES.car[0], 'only colours that there are')
ok(JSON.stringify(life(JSON.parse(JSON.stringify(h))).ride) === JSON.stringify(h.ride), 'it is kept as it is'); ok(life({ ...h, ride: { kind: 'tank' } }).ride === null && whole({ kind: 'car', x: 1 }) === null && whole({ kind: 'constructor', x: 0, z: 0, until: 1 }) === null && whole(null) === null, 'nonsense is no vehicle'); ok(life({ ...h, ride: { ...h.ride, fuel: 1e9, said: 'rrxx<b>' } }).ride.fuel === MAKES.scooter.tank, 'no more in the tank than goes in')
// fuel
ok(Math.abs(drinks({ kind: 'scooter', tone: '' }, MAKES.scooter.per * 1000) - 1) < 1e-9, 'a litre takes it as far as it says'); let f = fill(h); ok(Math.abs(f.ride.fuel - MAKES.scooter.tank) < .02 && f.money === h.money - Math.ceil((5 - 1.5) * 105), 'full, and paid'); f = fill({ ...h, money: 105 }); ok(f.money === 0 && Math.abs(f.ride.fuel - 2.5) < .01, 'as much as the money is enough for'); ok(fill({ ...h, money: 5 }) === null && fill({ ...h, ride: null }) === null && fill({ ...h, ride: { ...h.ride, fuel: 5 } }) === null, 'nothing goes in')
f = fill({ ...h, ride: { ...h.ride, fuel: 0 } }, true); ok(f.ride.fuel === CAN.litres && f.money === h.money - CAN.cost, 'a can of fuel'); ok(fill({ ...h, money: 10 }, true) === null, 'nobody brings it for nothing')
// rules
for (const r of Object.keys(RULES)) { const [a, t] = caught(h, r); ok(a.money === h.money && a.debt === h.debt && t.includes('Next time'), `${r}: a warning first`); const [b, u] = caught(a, r); ok(b.money === h.money - RULES[r].fine && u.includes('₹'), `${r}: then the fine`); const [c] = caught({ ...a, money: 100 }, r); ok(c.money === 0 && c.debt === RULES[r].fine - 100, `${r}: what is missing is owed`) }
ok(caught(l, 'r')[0] === l, 'no fine for whoever goes on foot'); ok(limit(0) > limit(3) && limit(3) > limit(5), 'slower in the lanes')
// passengers
const g = { to: 'Dadar', x: 0, z: 0, pay: fareFor(1000), mood: 1 }; ok(g.pay > 300 && g.pay < 800, 'a ride pays like the other work: ' + g.pay); ok(paid({ ...g, mood: 0 }) < paid(g) && paid({ ...g, mood: 0 }) >= g.pay * .65, 'a rough ride pays less, never nothing'); const d = drove(h, g); ok(d.money === h.money + paid(g) && d.trades['rickshaw driver'] === 1 && d.rest < h.rest, 'paid, and a little tired'); const e = drove({ ...h, debt: 100 }, g); ok(e.debt === 0 && e.money === h.money + paid(g) - 100, 'debts first')
console.log(process.exitCode ? 'NOT RIGHT' : `RIGHT ${n}`)
