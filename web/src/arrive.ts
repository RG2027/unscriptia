// The first thing a visitor sees: a local train on its way from Churchgate to Virar while the city loads. The page itself brings the picture (web/arrive.html, drawn by tools/page/arrive.py), so it is there before any of our code.
// This tells it how far the city really is, which sky to show, and when to make room. No three.js and no React here.
export const STOPS = ['Churchgate', 'Marine Lines', 'Charni Road', 'Grant Road', 'Mumbai Central', 'Mahalaxmi', 'Lower Parel', 'Prabhadevi', 'Dadar', 'Matunga Road', 'Mahim', 'Bandra', 'Khar Road', 'Santacruz', 'Vile Parle', 'Andheri', 'Jogeshwari', 'Ram Mandir', 'Goregaon', 'Malad', 'Kandivali', 'Borivali', 'Dahisar', 'Mira Road', 'Bhayandar', 'Naigaon', 'Vasai Road', 'Nallasopara', 'Virar']
/** What has to come before the city stands, and how much of the way each of it is: about what it takes on a common computer. */
const WAY = { page: .04, map: .07, code: .33, letters: .04, live: .08, streets: .34, paint: .1 }
export type Part = keyof typeof WAY
const done = new Map<Part, number>()
/** All that is there, 0 to 1. */
export const far = () => { let s = 0; for (const [k, v] of done) s += WAY[k] * v; return Math.min(1, s) }
/** The station that comes next: the train has left the one before. */
export const next = (p: number) => STOPS[Math.min(STOPS.length - 1, Math.floor(p * (STOPS.length - 1) + 1e-6) + 1)]
export type Sky = 'night' | 'dawn' | 'day' | 'dusk'
/** The sky over the train at an hour of the city, as in scene/Sky.tsx. */
export const skyAt = (hour: number): Sky => hour < 5.4 || hour >= 19.6 ? 'night' : hour < 7.6 ? 'dawn' : hour < 16.8 ? 'day' : 'dusk'

const KEY = 'clock', el = (id = 'arrive') => (typeof document === 'undefined' ? null : document.getElementById(id)), put = (id: string, text: string) => { const e = el(id); if (e && e.textContent !== text) e.textContent = text }
let shown = 0, moved = 0, leaving = false, asked = false, show: number | null = null
function draw(p: number) {
  const e = el(); if (!e || leaving) return
  shown = p; moved = performance.now(); e.style.setProperty('--p', p.toFixed(3)); const n = String(Math.floor(p * 100 + 1e-6)); e.setAttribute('aria-valuenow', n); put('arrive-much', n); put('arrive-where', next(p))
}
/** So much of this part is there now, 0 to 1. It never goes back. */
export function part(k: Part, share = 1) {
  const v = Math.min(1, Math.max(0, share || 0)); if (v <= (done.get(k) ?? -1)) return
  done.set(k, v); const p = far(); if (show === null && p > shown + .002) draw(p)
}
/** Milliseconds since the train last came further. */
export const still = () => performance.now() - moved

const two = (n: number) => String(n).padStart(2, '0'), DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
function paint(sky: Sky) { const e = el(); if (e && !leaving) { e.classList.remove('night', 'dawn', 'day', 'dusk'); e.classList.add(sky) } }
/** The time of the city, in its own minutes since its first morning, and how many seconds one of them lasts. It is kept, so that the next visit has the right sky from the start. */
export function clock(minutes: number, minute: number) {
  tell(minutes); try { localStorage.setItem(KEY, JSON.stringify([Date.now() - minutes * minute * 1000, minute])) } catch { /* no storage: then the next visit begins at dusk */ }
}
function tell(minutes: number) { if (asked) return; const m = Math.floor(minutes); put('arrive-time', `${DAYS[(Math.floor(m / 1440) + 1) % 7]} ${two(Math.floor(m / 60) % 24)}:${two(m % 60)}`); paint(skyAt((minutes / 60) % 24)) }

/** The code has begun to run. The address ?loader shows the whole way slowly, and ?loader=night, dawn, day or dusk under that sky. */
export function board() {
  const e = el(); if (!e) return; e.classList.add('on'); part('page')
  const want = new URLSearchParams(location.search).get('loader') as Sky | '' | null
  if (want) { paint(want); asked = ['night', 'dawn', 'day', 'dusk'].includes(want) }
  if (!asked) try { const [zero, minute] = JSON.parse(localStorage.getItem(KEY) ?? '') as number[]; if (minute > 0 && zero > 0) tell((Date.now() - zero) / 1000 / minute) } catch { /* the first visit */ }
  if (want !== null) { show = 0; const go = () => { show = Math.min(1, show! + .02); draw(show); if (show < 1) setTimeout(go, 240); else setTimeout(() => { show = null; if (wish) leave() }, 1500) }; go() }
}
/** The code did not come: the page says so, and how to try again. */
export const stuck = () => { if (!leaving) el()?.classList.add('stuck') }
let wish = false
/** The city stands: the train leaves, and the city is there behind it. Once it is away nothing of it stays in the page. */
export function leave() {
  const e = el(); if (!e || leaving) return; if (show !== null) { wish = true; return }
  put('arrive-much', '100'); put('arrive-where', STOPS[STOPS.length - 1]); (e.querySelector('.route') as HTMLElement | null)?.style.setProperty('--p', '1'); leaving = true; e.classList.remove('stuck'); e.classList.add('go'); e.removeAttribute('role'); e.setAttribute('aria-hidden', 'true')
  setTimeout(() => e.remove(), 1300)
}
/** Pages that need no city go without it. */
export const skip = () => { leaving = true; el()?.remove() }
