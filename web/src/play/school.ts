// What one needs before the better work: an interview for every trade that not everybody can do, and a degree for a better wage. The questions are written beforehand (questions.ts). Only numbers and words, so that the tests read it too.
import { note, pay, type Life } from './life.ts'
import { papers } from './questions.ts'

/** The university of the city. It exists nowhere else. */
export const UNIVERSITY = 'Seven Islands University'
export type Degree = { name: string; short: string; needs: string[]; fee: number; trades: string[] }
export const DEGREES: Record<string, Degree> = {
  commerce: { name: 'Bachelor of Commerce', short: 'B.Com.', needs: ['accounts', 'business'], fee: 3000, trades: ['clerk', 'shop assistant', 'ticket clerk', 'bookseller', 'junior officer', 'manager', 'director'] },
  science: { name: 'Bachelor of Computer Science', short: 'B.Sc.', needs: ['computers', 'accounts'], fee: 3500, trades: ['programmer', 'projectionist', 'junior officer'] },
  arts: { name: 'Bachelor of Arts', short: 'B.A.', needs: ['arts', 'teaching'], fee: 2500, trades: ['teacher', 'writer', 'reporter', 'singer', 'street painter', 'film extra', 'student'] },
  law: { name: 'Bachelor of Laws', short: 'LL.B.', needs: ['law', 'business'], fee: 4000, trades: ['lawyer', 'director'] },
  medicine: { name: 'Bachelor of Medicine', short: 'M.B.B.S.', needs: ['medicine', 'nursing'], fee: 6000, trades: ['doctor', 'nurse'] },
}
/** How many questions there are and how many have to be right, and the seconds of play until one may come again. */
export const TALK = { ask: 5, right: 3, again: 300 }, EXAM = { ask: 8, right: 5, again: 600 }, EXTRA = 100
/** What a degree adds to every shift of a trade. */
export const extra = (l: Pick<Life, 'degrees'>, trade: string) => l.degrees.some(d => DEGREES[d]?.trades.includes(trade)) ? EXTRA : 0
/** Has he still to talk to somebody before he gets this work? Whoever did it before there were interviews goes on. */
export const mustTalk = (l: Pick<Life, 'trades' | 'hired'>, trade: string, needed: boolean) => needed && !l.hired.includes(trade) && !(l.trades[trade] > 0)
/** Seconds of play until he may try again, or 0. */
export const waits = (l: Pick<Life, 'tried' | 'age'>, what: string) => Math.max(0, Math.ceil((l.tried[what] ?? 0) - l.age))
/** What is missing before the exam of a degree. */
export const missing = (l: Pick<Life, 'certs'>, d: string) => DEGREES[d].needs.filter(c => !l.certs.includes(c))

export type Paper = { /** 'talk ' and the trade, or 'exam ' and the degree. */ what: string; at: string; list: ReturnType<typeof papers>; /** What he said to each question so far. */ said: number[] }
export const isTalk = (p: Pick<Paper, 'what'>) => p.what.startsWith('talk ')
export const about = (p: Pick<Paper, 'what'>) => p.what.slice(5)
/** A paper to begin with. An exam asks about both of its courses. */
export function paper(what: string, course: string, at: string, r: () => number = Math.random): Paper {
  const q = what.slice(5); if (what.startsWith('talk ')) return { what, at, list: papers(course, TALK.ask, r), said: [] }
  const [a, b] = DEGREES[q].needs, half = EXAM.ask / 2, own = (c: string, n: number) => papers(c, n, r, false); return { what, at, list: [...own(a, half), ...own(b, EXAM.ask - half)], said: [] }
}
export const score = (p: Paper) => p.said.filter((s, i) => s === p.list[i].right).length
export const passed = (p: Paper) => score(p) >= (isTalk(p) ? TALK : EXAM).right
/** The fee of an exam, paid when it begins. */
export const enrols = (l: Life, d: string): Life | null => pay(l, DEGREES[d].fee, `The exam for the ${DEGREES[d].name}.`)
/** It is over: what it has changed. */
export function result(l: Life, p: Paper): Life {
  const k = about(p), n = `${score(p)} of ${p.list.length} right`
  if (isTalk(p)) return passed(p) ? note({ ...l, hired: [...new Set([...l.hired, k])] }, `Interview as a ${k}: ${n}. You have the job.`) : note({ ...l, tried: { ...l.tried, [p.what]: l.age + TALK.again } }, `Interview as a ${k}: ${n}. Not this time.`)
  return passed(p) ? note({ ...l, degrees: [...new Set([...l.degrees, k])] }, `${DEGREES[k].name}: passed with ${n}.`) : note({ ...l, tried: { ...l.tried, [p.what]: l.age + EXAM.again } }, `${DEGREES[k].name}: ${n}, not enough yet.`)
}
