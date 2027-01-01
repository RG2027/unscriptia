import { create } from 'zustand'
import { get, toast } from '../net'
import { chime } from '../sound'
import { foot } from '../scene/foot'
import { indoors, open, type Room } from '../scene/rooms'
import { hallRoom } from '../scene/worship'

// The law of this city for whoever plays: a hand in a pocket, the police, the court, the jail. The server does all of it (server/unscriptia/api/law.py); here it is shown, and the gate is kept shut.
export type Case = { who: string; n: number; /** How many have seen it. */ seen: number; fine: number; secs: number }
export type Verdict = { free: boolean; fine?: number; secs?: number }
export type Inmate = { id: string; name: string; left: number; bail: number; at: string }
export type Told = { calm?: boolean; record?: number; jail?: { left: number; bail: number; at: string }; case?: Case; wanted?: { left: number; police?: number; x?: number; z?: number }; say?: string; theft?: { n: number; secs: number }; felt?: string; verdict?: Verdict; inside?: Inmate[] }
type State = { calm: boolean; record: number; /** He sits until then. */ jail: { until: number; bail: number; at: string } | null; case: Case | null; wanted: { until: number; /** When the police are there, and where they look for him. */ police: number; x: number; z: number } | null; /** Somebody had a hand in his pocket: what is gone, and until when he can report it. */ robbed: { n: number; until: number } | null; verdict: Verdict | null; inside: Inmate[] }
export const useLaw = create<State>(() => ({ calm: false, record: 0, jail: null, case: null, wanted: null, robbed: null, verdict: null, inside: [] }))
export const clock = () => performance.now() / 1000
/** What he can do of it, as the server has it: milder for whoever owns up, dearer for whoever denies it and is not believed. */
export const MILD = .6, HARD = 1.25, LONG = 600, AWAY = 140
export const ten = (n: number) => Math.floor(n / 10) * 10
/** What the server says. True if the judge waits for him now. */
export function hears(t: Told): boolean {
  const was = useLaw.getState(), now = clock(); if (t.calm !== undefined) useLaw.setState({ calm: t.calm, record: t.record ?? 0, jail: t.jail ? { ...t.jail, until: now + t.jail.left } : null, case: t.case ?? null, wanted: t.wanted ? { until: now + t.wanted.left, police: t.wanted.police ? now + t.wanted.police : 0, x: t.wanted.x ?? 0, z: t.wanted.z ?? 0 } : null })
  if (t.theft) { useLaw.setState({ robbed: { n: t.theft.n, until: now + t.theft.secs } }); chime('ring') } if (t.felt) useLaw.setState({ robbed: { n: 0, until: now + 600 } })
  if (t.verdict) useLaw.setState({ verdict: t.verdict }); if (t.inside) useLaw.setState({ inside: t.inside }); if (t.say) toast(t.say); return !!t.case && !was.case
}
/** Seconds that are left to sit. */
export const sits = () => { const j = useLaw.getState().jail; return j ? Math.max(0, j.until - clock()) : 0 }
/** The jail behind a police post: made for this city and after no real one. Only its inside exists, and its gate lies where the post stands. */
export function jail(id: string): Room | null {
  const p = get().layout?.places[id]; if (!p) return null; const W = 17, D = 15, s = Math.sin(p.face), c = Math.cos(p.face), x = p.x + s * ((p.d ?? 2.4) / 2 + .6), z = p.z + c * ((p.d ?? 2.4) / 2 + .6), at = (a: number, b: number) => [Math.round((x + c * a - s * b) * 100) / 100, Math.round((z - s * a - c * b) * 100) / 100]
  const ring = [at(W, 0), at(W, D), at(-W, D), at(-W, 0)].flat(), r = hallRoom('House of Correction', 'civic', ring, 4.2, x, z, p.face); r.id = r.base = 'jail:' + id; r.area = p.area ?? ''; r.tall = 1; Object.assign(r.hall!, { civic: 'jail', wide: 2.4, front: 2.6, tall: 1, trade: 'a' }); return r
}
/** Opens its door for the camera and puts him inside. */
export function into(id: string): Room | null { const r = jail(id); if (r) { open(r); if (foot.on) indoors.shot = { id: r.id, eye: true } } return r }
export const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
