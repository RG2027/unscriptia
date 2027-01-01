import { create } from 'zustand'
import { toast } from '../net'
import { rs } from '../rupees'
import { chime } from '../sound'

// Teams, races, lane cricket and the list of the richest. The server knows the gates and the times, bowls and counts the runs (server/unscriptia/api/contests.py).
export type Gate = { x: number; z: number; name: string }
export type Team = { id: string; name: string; tone: number; pts: number; won: number; boss: boolean; mates: { id: string; name: string; on: boolean }[] }
export type Race = { id: string; way: 'foot' | 'wheels'; fee: number; starts: number; gates: Gate[]; /** How many of them he has behind him. */ at: number; home: Record<string, number>; gone: boolean; who: { id: string; name: string; at: number; secs: number | null }[] }
export type Side = { id: string; name: string; runs: number; balls: number; out: number }
export type Ball = { pace: number; line: -1 | 0 | 1; n: number }
export type Game = { id: string; city: boolean; turn: boolean; sides: Side[]; over: boolean; ball: Ball | null }
export type Last = { runs: number; how: 'runs' | 'bowled' | 'missed' | 'caught'; who?: string }
export type Ended = { won: boolean; even: boolean; left: boolean; sides: Side[] }
export type Course = { way: Race['way']; far: number; gates: number; best: { name: string; secs: number; me: boolean }[] }
export type Races = { start: { name: string; x: number; z: number; far: number }; courses: Course[]; open: { id: string; way: Race['way']; fee: number; who: string[]; starts: number }[] }
export type Rich = { list: { name: string; n: number; firms: number; me: boolean }[]; at: number; of: number; shy: boolean }
export type Ask = { what: 'mate' | 'match'; name: string; team: string }
export type Told = { team?: Team; race?: Race; game?: Game; races?: Races; teams?: { name: string; tone: number; pts: number; n: number }[]; rich?: Rich; ask?: Ask; say?: string; last?: Last; ended?: Ended; result?: { way: string; list: { name: string; secs: number; n: number; me: boolean }[] } }
type State = { team: Team | null; race: (Race & { /** When it starts, on the clock of this page. */ go: number }) | null; game: Game | null; races: Races | null; teams: NonNullable<Told['teams']>; rich: Rich | null; ask: Ask | null; last: Last | null; ended: Ended | null; result: NonNullable<Told['result']> | null }
export const useContest = create<State>(() => ({ team: null, race: null, game: null, races: null, teams: [], rich: null, ask: null, last: null, ended: null, result: null }))
/** The shirts of the teams. */
export const TONES = ['#2f7f94', '#b8641c', '#3f7a3a', '#a33a4e', '#5b4a8f', '#c99a3a', '#23508a', '#2b2a30']
export const WAYS: Record<Race['way'], [name: string, how: string]> = { foot: ['Run', 'On foot, through lanes and streets'], wheels: ['Ride', 'With any vehicle, and the rules of the road hold'] }
export const GATE = 20
export const clock = () => performance.now() / 1000
/** What the server says. */
export function hears(t: Told) {
  const now = clock(); useContest.setState(s => ({ team: t.team ?? null, race: t.race ? { ...t.race, go: now + t.race.starts } : null, game: t.game ?? null, ...(t.races && { races: t.races }), ...(t.teams && { teams: t.teams }), ...(t.rich && { rich: t.rich }), ...(t.ask && { ask: t.ask }), last: t.last ?? s.last, ...(t.ended && { ended: t.ended }) }))
  if (t.say) toast(t.say); if (t.result) { const r = t.result, n = r.list.findIndex(q => q.me), me = r.list[n]; useContest.setState({ result: r }); if (me?.n) chime('paid'); window.setTimeout(() => useContest.getState().result === r && useContest.setState({ result: null }), 15000); if (n >= 0 && r.list.length > 1 && me.n) toast(`${['First', 'Second', 'Third'][n] ?? `Number ${n + 1}`}: ${rs(me.n)} out of the pot.`) }
}
export const secs = (s: number) => s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
/** What is said after a ball. */
export const called = (l: Last) => l.how === 'bowled' ? 'Bowled!' : l.how === 'caught' ? 'Caught on the balcony!' : l.how === 'missed' ? 'Past the bat' : l.runs === 6 ? 'Six, over the roofs!' : l.runs === 4 ? 'Four, down the lane!' : l.runs ? `${l.runs} ${l.runs === 1 ? 'run' : 'runs'}` : 'No run'
/** What one over each has brought. */
export const verdict = (e: Ended) => e.left ? e.won ? 'The other one has left: you win.' : 'You have left the match.' : e.even ? 'Level. Nobody wins, nobody loses.' : e.won ? 'You win!' : 'The others win this one.'
