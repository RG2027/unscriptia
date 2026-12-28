export const JOB: Record<string, string> = {
  chaiwala: 'Chaiwala', cook: 'Café cook', 'street cook': 'Vada pav cook', 'bhel seller': 'Bhel seller', 'fruit seller': 'Fruit seller', carpenter: 'Carpenter', 'hotel keeper': 'Hotel keeper', bookseller: 'Bookseller',
  clerk: 'Ward Office clerk', gardener: 'Gardener', fisher: 'Fisher', sweeper: 'Street sweeper', porter: 'Station porter', projectionist: 'Projectionist', 'taxi driver': 'Taxi driver',
  boatman: 'Boatman', dabbawala: 'Dabbawala', 'street painter': 'Street painter', 'film extra': 'Film extra',
  teacher: 'Teacher', doctor: 'Doctor', lawyer: 'Lawyer', judge: 'Judge', actor: 'Actor', director: 'Film director', reporter: 'Reporter', editor: 'Editor', 'paper seller': 'Paper seller', nurse: 'Nurse', student: 'Student', programmer: 'Programmer', writer: 'Writer', singer: 'Singer', tailor: 'Tailor', 'traffic police': 'Traffic police', watchman: 'Watchman',
}

const PLAIN = new Set('old young tall small short big shy proud quiet calm kind warm loud slow fast strong wise brave rude blunt gentle clever bitter eager former sober tender poor rich junior senior elder super minor strange sharp sweet mild cold hot bold great good bad best new very quite rather little retired famous secret female male local humble simple noble fierce serious nice cute sad'.split(' '))
const NOUN_Y = new Set('story fairy pottery jewelry toy baby party history city army navy bakery library comedy beauty family'.split(' '))
const describes = (w: string) => PLAIN.has(w) || /-/.test(w) || (/(y|ful|ous|ive|less|ed|ing|ish|al|ic|ent|ant|id|ian|ese)$/.test(w) && !NOUN_Y.has(w))
/** What somebody is in the words of whoever brought them: "A curious bird watcher with a green hat" is a bird watcher. Otherwise the trade they work in. */
export function calling(a: { sentence: string; job: string; title?: string }) {
  if (a.title) return a.title[0].toUpperCase() + a.title.slice(1)
  const m = a.sentence.trim().toLowerCase().match(/^(?:an?|the)\s+([^,.;:!?]+?)(?=[,.;:!?]|\s(?:who|with|that|and|from|in|of|on|at|for|but|whose|without)\b|$)/), w = m?.[1].split(/\s+/) ?? [], last = w.at(-1) ?? '', prev = w.at(-2) ?? ''
  if (last.length > 3 && last.length < 18 && !PLAIN.has(last) && !/^(man|woman|gentleman|human|teenager|character)$/.test(last) && /(er|or|ist|ian|man|woman|smith|eer|wala|wali|poet|chef|nurse|monk|pilot|clown|coach|guard|spy|thief|guide|cook|captain|astronaut)$/.test(last)) {
    const t = prev && !describes(prev) && prev.length < 14 ? `${prev} ${last}` : last; return t[0].toUpperCase() + t.slice(1)
  }
  return JOB[a.job] ?? a.job
}
