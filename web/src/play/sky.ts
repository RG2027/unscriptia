// What the weather and the hour do to somebody who plays, to the roads and to business. Only numbers and words, so that the tests read it too. The weather itself is the real one of Mumbai (server/unscriptia/world/outside.py).
import { note, type Life } from './life.ts'

/** wet: 0 dry to 1 a cloudburst. fog: 0 to 1. night: 0 by day, 1 at night. temp: degrees, where they are known. */
export type Sky = { wet: number; fog: number; night: number; temp: number; hour: number }
/** out: under the open sky. bare: without an umbrella over him, because he runs or sits on a scooter. */
export type Where = { out: boolean; bare: boolean }
export const RAIN = .25, HOT = 33
/** Seconds in a cloudburst until one is wet through, and until one is dry again under a roof and outside. */
const SOAKS = 60, DRIES = 80, AIRS = 200
/** What a day takes of food and rest in a second, as in life.ts. */
const FOOD = 100 / 2400, REST = 100 / 3600

/** What `dt` seconds of this weather do, on top of what life does anyway. */
export function weathers(l: Life, s: Sky, at: Where, dt: number): Life {
  if (l.over) return l
  const rain = at.out && s.wet > RAIN, soak = Math.max(0, Math.min(100, l.soak + (rain && at.bare ? 100 / SOAKS * s.wet : rain ? 0 : -100 / (at.out ? AIRS : DRIES)) * dt)), ill = soak >= 100 && !l.cold
  const heat = at.out && s.night < .3 ? Math.max(0, s.temp - HOT + 1) * .1 : 0, late = s.night > .7 ? .3 : 0
  const out = { ...l, soak, cold: l.cold || ill, food: Math.max(0, l.food - FOOD * heat * dt), rest: Math.max(0, l.rest - REST * (late + (l.cold ? .6 : 0) + heat * .5) * dt) }
  return ill ? note(out, 'Wet through, and now a cold.') : out
}
/** How fast the traffic goes, as a part of what it does on a dry day. */
export const roads = (s: Pick<Sky, 'wet' | 'fog'>) => 1 - .38 * s.wet - .25 * s.fog
/** Whoever carries something or somebody through the rain, or in the small hours, gets more for it. Not for both. */
export const EXTRA = 1.25, more = (s: Pick<Sky, 'wet' | 'hour'>) => s.wet > RAIN || s.hour < 5 ? EXTRA : 1

/** What people want to buy in a cloudburst, as a part of a dry day; and in the heat. As in server/unscriptia/api/lives.py. */
export const WET: Record<string, number> = { chai: 1.25, vadapav: 1.2, bhel: .65, fruit: .65, flowers: .7, books: .55 }, HEAT: Record<string, number> = { chai: .85, vadapav: .9, bhel: 1, fruit: 1.25, flowers: 1, books: .95 }
/** What the weather makes of a business. Under a roof, from the shop on, bad weather takes only a half of it. */
export function sells(kind: string, level: number, weather: string, much: number, temp: number) {
  const q = weather === 'rain' ? 1 + (WET[kind] - 1) * much : temp >= HOT + 1 ? HEAT[kind] : 1; return q < 1 && level >= 2 ? (1 + q) / 2 : q
}

/** What to say when it changes: each once. */
export const word = (s: Sky) => s.wet > RAIN ? 'rain' : s.fog > .5 ? 'fog' : s.temp >= HOT + 1 && s.night < .3 ? 'heat' : ''
export const SAYS: Record<string, string> = {
  rain: 'Rain. The roads are slow, parcels and passengers pay a quarter more, and whoever runs gets wet.', fog: 'Fog. The traffic goes slowly, and so should you.', heat: 'It is hot. Hunger and tiredness come sooner in the sun: look for shade.',
}
/** The same for the sheet of his life, line by line. */
export function told(s: Sky, l: Pick<Life, 'soak' | 'cold'>): string[] {
  const out: string[] = []
  if (s.wet > RAIN) out.push(`Rain: traffic at ${Math.round(roads(s) * 100)}% of its speed, and the way until a car stands is longer.`, 'Walking, you are under your umbrella. Running or on a scooter you get wet.', 'Parcels and passengers pay a quarter more. Chai and vada pav sell better, everything else worse.')
  else if (s.fog > .5) out.push('Fog: the traffic goes slowly.')
  else if (s.temp >= HOT + 1 && s.night < .3) out.push(`${Math.round(s.temp)} degrees: in the sun hunger and tiredness come sooner. Fruit sells better, chai worse.`)
  if (s.night > .7) out.push('Night: whoever is awake gets tired sooner.'); if (s.hour < 5) out.push('Until five in the morning parcels and passengers pay a quarter more.')
  if (l.cold) out.push('You have a cold and tire quickly. A night in a bed or a doctor helps.'); else if (l.soak > 20) out.push(l.soak > 60 ? 'You are nearly wet through. Get under a roof, or a cold comes.' : 'Your clothes are wet. Under a roof they dry.')
  return out
}
