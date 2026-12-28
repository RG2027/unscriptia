import * as THREE from 'three'
import { hour, now, world } from '../net'

/** 0 by day, 1 at night. */
export function night() { const h = hour(); return h > 12 ? THREE.MathUtils.smoothstep(h, 17.6, 19.6) : 1 - THREE.MathUtils.smoothstep(h, 5.4, 7) }
/** 0 dry, 1 raining. */
export const wet = { value: 0 }
/** 0 clear air, 1 thick fog. */
export const murk = { value: 0 }
/** The part of the city where the power is gone now, or undefined. */
export function blackout() { if (!world.troubles.size) return; const t = now(); for (const w of world.troubles.values()) if (w.kind === 'power' && t < w.until) return w }
