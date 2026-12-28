import * as THREE from 'three'
import { get, hour, now, world } from '../net'
import { uTime, uWind } from './geo'

/** 0 by day, 1 at night. */
export function night() { const h = hour(); return h > 12 ? THREE.MathUtils.smoothstep(h, 17.6, 19.6) : 1 - THREE.MathUtils.smoothstep(h, 5.4, 7) }
/** 0 dry, 1 raining. */
export const wet = { value: 0 }
/** 0 clear air, 1 thick fog. */
export const murk = { value: 0 }
/** The part of the city where the power is gone now, or undefined. */
export function blackout() { if (!world.troubles.size) return; const t = now(); for (const w of world.troubles.values()) if (w.kind === 'power' && t < w.until) return w }
/** The wind on loose cloth, as strong as it is in Mumbai now: by day from the sea in the west, at night softly from the land, stronger in the rain. `open`: 1 in the street, close to 0 in a room. */
export function breeze(open: number, on: boolean) {
  const day = 1 - night(), t = uTime.value, way = .35 * Math.sin(t * .031) + .2 * Math.sin(t * .11), real = Math.max(.6, Math.min(2.4, (get().air?.wind ?? 3) / 3)), k = open * (.05 + .05 * day) * real * (1 + .4 * wet.value) * (1 + .3 * Math.sin(t * .047)), to = -(2 * day - 1) || -.2, long = Math.hypot(to, way + .25)
  uWind.value.set((way + .25) / long * k, to / long * k, .55 + .3 * wet.value, on ? 1 : 0)
}
