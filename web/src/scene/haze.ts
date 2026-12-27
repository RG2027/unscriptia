import * as THREE from 'three'
import { murk } from './weather'

/** Height through which the haze thins out, in metres. */
export const DEEP = 13
/** Thickness of the haze, 0 to 1: most before eight in the morning, hardly any at noon, some at night and in rain. */
export function hazeOf(h: number, wet: number, grey: number) { const s = THREE.MathUtils.smoothstep, early = s(h, 3.5, 5.6) * (1 - s(h, 7, 10.2)), late = s(h, 15.6, 18) * (1 - s(h, 19, 20.6)), night = h < 12 ? 1 - s(h, 4, 5.6) : s(h, 18.8, 20.4); return Math.min(1, .045 + early * .95 + late * .4 + night * .26 + wet * .36 + grey * .1 + murk.value * .8) }
