import { set, useStore } from '../net'

const WORDS: Record<string, string> = { clear: 'clear sky', cloudy: 'cloudy', rain: 'raining', fog: 'foggy' }
/** The weather beside the clock. With the real weather of Mumbai it says so, and a click tells where it comes from. */
export function Air() {
  const weather = useStore(s => s.weather), air = useStore(s => s.air), word = weather === 'fog' && air && air.much < .5 ? 'misty' : weather === 'rain' && air && air.much < .4 ? 'light rain' : WORDS[weather] ?? weather
  if (!air) return <i> · {word}</i>
  const full = `Mumbai now: ${air.temp}°, ${word}`
  return <button className="air" title={`${full}, wind ${Math.round(air.wind * 3.6)} km/h. Forecast for this hour by MET Norway`} aria-label={full} onClick={() => set({ dialog: 'about' })}><i> · {full}</i><b>{air.temp}°</b></button>
}
