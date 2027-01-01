// The prices of today, as the page counts them: usual where the server says nothing sensible, and everything follows that should.
import { counts, dear, earns, says, tax, today, TAX } from '../../web/src/play/prices.ts'
import { born, sleep, doctor } from '../../web/src/play/life.ts'
import { moves, month } from '../../web/src/play/bills.ts'
import { wageAt } from '../../web/src/play/firm.ts'
import { fill, hire } from '../../web/src/play/wheel.ts'
let n = 0; const ok = (a, what, more = '') => { n++; if (!a) { console.log('WRONG', what, more); process.exit(1) } }
if (process.argv[2] === 'numbers') {
  counts(JSON.parse(process.argv[3])); console.log(JSON.stringify({ TAX, tax: [[0, 40000], [0, 60000], [49999, 2], [0, 600000], [450000, 3000000], [3000000, 1000]].map(q => tax(...q)), wage: [0, 1, 2, 3, 4].flatMap(l => [0, 15, 40].map(k => wageAt(l, k))) })); process.exit(0)
}
ok(dear(80, 'food') === 80 && earns(300) === 300 && dear(0, 'food') === 0 && dear(1, 'food') === 1, 'the usual')
for (const bad of [{}, { level: 'x', wage: NaN, price: null }, { level: 9, wage: -1, price: { food: 1e9, fuel: null, rooms: 0 } }, { price: { food: '1.1' } }]) { counts(bad); ok(Object.values(today).every(v => v === 1), 'nonsense', JSON.stringify(bad)) }
const rich = { ...born(), money: 100000, rest: 20 }, was = { hotel: rich.money - sleep(rich, 'hotel').money, rent: rich.money - moves(rich, { x: 0, z: 0, area: '', name: '' }).money, wage: wageAt(0, 0) }
counts({ level: 1.1, wage: 1.05, price: { food: 1.2, fuel: 1.1, rooms: 1.1 } })
ok(dear(80, 'food') === 96 && earns(300) === 315 && dear(1, 'food') === 1, 'dearer'); ok(rich.money - sleep(rich, 'hotel').money === Math.round(was.hotel * 1.1), 'the hotel'); ok(wageAt(0, 0) === Math.round(was.wage * 1.05), 'the wage')
const in_ = moves(rich, { x: 0, z: 0, area: '', name: '' }); ok(rich.money - in_.money === Math.round(was.rent * 1.1), 'the first rent'); ok(month({ ...in_, age: in_.age + 2401 }).bills.find(b => b.k === 'rent').n === Math.round(was.rent * 1.1), 'the rent'); ok(rich.money - doctor(rich).money === 300, 'the doctor costs the same')
const r = hire(rich, 'scooter', '#c8432f', 0, 0, 0); ok(r, 'hired'); const dry = { ...r, ride: { ...r.ride, fuel: 1 } }; { const a = dry.money - fill(dry).money; counts({}); ok(a === Math.ceil((dry.money - fill(dry).money) * 1.1) , 'petrol', String(a)) }
counts({ price: { food: .9 } }); ok(dear(80, 'food') === 72, 'cheaper'); counts({})
ok(says([]) === 'Prices are as always.' && says([[1, 1, 1, 1, 1, 1]]) === 'Prices are as always.', 'nothing to say'); const d = (k, f) => [k, 1, 1, f, 1, 1]; ok(says([d(1, 1), d(2, 1.05)]) === 'Against a week ago: food 5% dearer.', 'dearer in words', says([d(1, 1), d(2, 1.05)])); ok(says([[1, 1, 1, 1, 1, 1], [2, 1, 1.02, .97, 1.04, 1]]) === 'Against a week ago: petrol and CNG 4% dearer, food 3% cheaper and wages 2% higher.', 'all of it', says([[1, 1, 1, 1, 1, 1], [2, 1, 1.02, .97, 1.04, 1]]))
for (let i = 0; i < 300; i++) { const a = Math.floor(Math.random() * 3e6), b = Math.floor(Math.random() * 2e6), c = Math.floor(Math.random() * 2e6); ok(Math.abs(tax(a, b) + tax(a + b, c) - tax(a, b + c)) <= 2, 'in parts as at once'); ok(tax(a, b) <= b * .2 + 1 && tax(a, b) >= 0, 'never more than a fifth') }
console.log(n, 'RIGHT')
