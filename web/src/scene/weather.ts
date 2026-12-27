import * as THREE from 'three'
import { hour } from '../net'

/** 0 by day, 1 at night. */
export function night() { const h = hour(); return h > 12 ? THREE.MathUtils.smoothstep(h, 17.6, 19.6) : 1 - THREE.MathUtils.smoothstep(h, 5.4, 7) }
/** 0 dry, 1 raining. */
export const wet = { value: 0 }
/** 0 clear air, 1 thick fog. */
export const murk = { value: 0 }
