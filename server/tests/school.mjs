// Interviews, exams and degrees: the questions themselves, how they are mixed, and what comes of them.
import { readFileSync } from 'node:fs'
import { QUESTIONS, papers } from '../../web/src/play/questions.ts'
import * as S from '../../web/src/play/school.ts'
import { born, whole } from '../../web/src/play/life.ts'
import { offers, POSTS } from '../../web/src/play/offers.ts'
import { HOUSES, RANKS, trades } from '../../web/src/play/houses.ts'
let bad = 0, n = 0; const is = (ok, what) => { n++; if (!ok) { bad++; console.log('WRONG', what) } }
const d = JSON.parse(readFileSync(new URL('../../web/src/play/errands.json', import.meta.url))), dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647
const all = Object.values(QUESTIONS).flat(); is(all.length >= 75 && new Set(all.map(q => q[0])).size === all.length, 'every question once')
for (const q of all) is(q.length === 4 && new Set(q.slice(1)).size === 3 && q.every(s => s.length > 0 && s.length < 110 && !/[—–]/.test(s)), q[0])
for (const c of Object.keys(QUESTIONS)) is(c === 'work' || d.courses[c], c + ' is a course')
for (const [t, c, needed] of [...d.jobs, ...Object.values(POSTS).flat().map(p => [p.trade, p.course, p.needed]), ...RANKS.slice(1).map(r => [r.trade, r.course, true])]) if (needed) is(QUESTIONS[c]?.length >= 5, `${t}: enough to ask about ${c}`)
for (const c of new Set([...RANKS.slice(1).map(r => r.course), ...Object.values(S.DEGREES).flatMap(g => g.needs), ...d.jobs.map(j => j[1])])) is(d.courses[c] && trades(d, c).length, c + ' can be learned at a school')
// Every paper: as many questions as it should have, none twice, the right answer among three, and not always in the same place
const where = [0, 0, 0]; for (let i = 1; i < 400; i++) for (const c of [...Object.keys(QUESTIONS), 'tailoring']) { const p = papers(c, 5, dice(i * 77)); is(p.length === 5 && new Set(p.map(q => q.ask)).size === 5, c + ' five questions'); for (const q of p) { const src = all.find(s => s[0] === q.ask); is(q.say.length === 3 && q.say[q.right] === src[1], 'the right one is right'); where[q.right]++ } }
is(Math.max(...where) / Math.min(...where) < 1.1, 'the right answer is anywhere ' + where)
for (const [k, g] of Object.entries(S.DEGREES)) { is(g.needs.every(c => d.courses[c] && QUESTIONS[c].length >= 5) && g.fee > 0, g.name); for (let i = 1; i < 60; i++) { const p = S.paper('exam ' + k, '', '', dice(i * 31)); is(p.list.length === S.EXAM.ask && new Set(p.list.map(q => q.ask)).size === S.EXAM.ask, k + ' an exam of eight') } }
// An interview: three of five are enough, two are not, and one may come again
const at = (p, right) => ({ ...p, said: p.list.map((q, i) => i < right ? q.right : (q.right + 1) % 3) }), l = { ...born(), certs: ['computers'], age: 100 }, p = S.paper('talk programmer', 'computers', 'X', dice(5))
is(S.mustTalk(l, 'programmer', true) && !S.mustTalk(l, 'clerk', false) && !S.mustTalk({ ...l, trades: { programmer: 1 } }, 'programmer', true), 'only for the better work, and nobody who has done it is asked'); let q = S.result(l, at(p, 2)); is(!q.hired.length && S.waits(q, 'talk programmer') === 300 && S.waits({ ...q, age: 400 }, 'talk programmer') === 0, 'not this time'); q = S.result(l, at(p, 3)); is(q.hired[0] === 'programmer' && !S.mustTalk(q, 'programmer', true) && S.result(q, at(p, 5)).hired.length === 1, 'the job'); is(S.passed({ ...p, said: [] }) === false, 'who leaves has not passed')
const o = (m, h = {}) => offers(d, m, { rows: [], kind: 'office', name: 'X', hour: 12, bench: false, home: '', own: false, ...h }); is(o(l).some(x => x.id === 'talk programmer' && !x.no) && !o(l).some(x => x.id === 'work programmer'), 'first an interview'); is(/Come again in 5 minutes/.test(o(S.result(l, at(p, 0))).find(x => x.id === 'talk programmer').no), 'then a while'); is(o(q).some(x => x.id === 'work programmer' && !x.no), 'then the work'); is(/Needs a course/.test(o({ ...l, certs: [] }).find(x => x.id === 'work programmer').no), 'and a course before all that')
// Rising in a house: while the talk for the next step is open, the old work goes on
const up = { ...born(), trades: { 'office helper': 12 }, certs: ['accounts'] }, h = o(up, { kind: '', house: HOUSES[0] }).map(x => x.id); is(h.includes('talk junior officer') && h.includes('work office helper'), 'a talk for the next step, and the old work'); is(o({ ...up, hired: ['junior officer'] }, { kind: '', house: HOUSES[0] }).some(x => x.id === 'work junior officer' && x.n === 560), 'an officer')
// A degree: two courses, a fee, and then more for each shift
const m = { ...born(), money: 5000, certs: ['accounts', 'business'] }; is(!S.missing(m, 'commerce').length && S.missing(m, 'medicine').length === 2, 'what is missing'); is(S.enrols(m, 'commerce').money === 2000 && S.enrols({ ...m, money: 10 }, 'commerce') === null, 'the fee'); const e = S.paper('exam commerce', '', '', dice(9)), b = S.result(m, at(e, 5)); is(b.degrees[0] === 'commerce' && S.result(m, at(e, 4)).degrees.length === 0, 'five of eight'); const pay = (x, t) => o(x).find(y => y.id === 'work ' + t)?.n; is(pay(b, 'clerk') === pay({ ...b, degrees: [] }, 'clerk') + S.EXTRA && Number.isInteger(pay(b, 'clerk')), 'more for each shift')
// What is kept comes back, and nonsense does not
const k = whole(JSON.parse(JSON.stringify({ ...b, hired: ['nurse'], tried: { 'talk nurse': 700 } }))); is(k.degrees[0] === 'commerce' && k.hired[0] === 'nurse' && k.tried['talk nurse'] === 700, 'kept'); const w = whole({ money: 5, degrees: 'x', hired: [3, null], tried: [1] }); is(!w.degrees.length && !w.hired.length && typeof w.tried === 'object', 'a life from before')
console.log(bad ? `${bad} of ${n} WRONG` : `${n} RIGHT`); process.exit(bad ? 1 : 0)
