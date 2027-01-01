import { Parts } from './geo'
import { bulb, plate, rod, saloon } from './vehicles'

// The fine cars of the city, of a house that exists only here: Rajhans. Drawn for this city and after nobody else's: a long, low one for two, and a big quiet one for whoever is driven. Painted white, like every car; the paint comes with the colour that was chosen. Their front is a swan's neck of thin gold on a plain round mark.
type P3 = [number, number, number]
const N = '#17181b', C = '#d6cfbd', GOLD = '#c99a3a'
/** The mark of the house: a ring with a swan in it, two strokes and a wing. It looks along +z. */
function mark(k: Parts, y: number, z: number, r = .055) {
  k.cyl(r, r, .014, N, [0, y, z], [Math.PI / 2, 0, 0], 20); k.cyl(r * 1.14, r * 1.14, .01, GOLD, [0, y, z - .004], [Math.PI / 2, 0, 0], 20); const q = z + .01
  const neck: P3[] = [[-.3, .55, 0], [.02, .62, 0], [.1, .34, 0], [-.16, .04, 0], [-.1, -.34, 0], [.5, -.36, 0]]; for (let i = 0; i < neck.length - 1; i++) rod(k, [neck[i][0] * r, y + neck[i][1] * r, q], [neck[i + 1][0] * r, y + neck[i + 1][1] * r, q], r * .1, r * .1, GOLD, 5); rod(k, [.5 * r, y - .36 * r, q], [.62 * r, y + .2 * r, q], r * .1, r * .04, GOLD, 5); rod(k, [.62 * r, y + .2 * r, q], [0, y - .1 * r, q], r * .04, r * .08, GOLD, 5)
}
const plates = (k: Parts, y0: number, z0: number, y1: number, z1: number) => { plate(k, y0, z0); k.at([0, 0, 0], Math.PI, () => plate(k, y1, z1)) }
/** Rajhans Vayu: for two, low and round, with a long bonnet and the cabin far back. */
export function vayu() {
  const k = new Parts(41), W = '#ffffff'; k.coat = W
  saloon(k, { body: W, roof: W, belt: .86, r: .345, axles: [1.42, -1.32], doors: [.52, -.72],
    low: [[-2.16, .7, .5, .8], [-2.06, .84, .36, .93], [-1.7, .93, .25, .97], [-1.25, .955, .21, .96], [-.6, .925, .19, .9], [.1, .915, .19, .875], [.8, .93, .2, .87], [1.4, .945, .22, .84], [1.85, .9, .25, .76], [2.14, .76, .31, .66], [2.26, .58, .38, .57]],
    glass: [[-1.86, .6, .82, .94], [-1.3, .68, .82, 1.12], [-.72, .71, .82, 1.23], [-.25, .71, .82, 1.24], [.1, .7, .82, 1.16], [.82, .66, .8, .9]], top: [[-1.2, .64, 1.08, 1.15], [-.85, .68, 1.17, 1.235], [-.42, .69, 1.2, 1.27], [-.1, .68, 1.17, 1.235], [.08, .65, 1.11, 1.165]], a: [[.7, .86, .76], [.6, 1.15, .06]], b: [[.72, .87, -.66], [.6, 1.2, -.58]], c: [[.72, .9, -1.72], [.58, 1.14, -1.14]] })
  // The mouth: a low oval with fine bars, the mark above it, and a slim lamp that follows the wing at each side
  k.box(.94, .2, .1, N, [0, .47, 2.2], undefined, .09); for (let i = -3; i <= 3; i++) k.slab(.01, .15, .02, C, [i * .115, .47, 2.255]); k.slab(.98, .014, .05, GOLD, [0, .585, 2.235]); mark(k, .665, 2.115)
  k.box(1.12, .1, .2, N, [0, .315, 2.1], undefined, .035); k.box(1.46, .12, .14, N, [0, .34, -2.1], undefined, .04)
  for (const s of [-1, 1]) {
    k.box(.34, .075, .3, '#fff4d8', [s * .665, .665, 1.99], [.34, s * .62, 0], .035, 'glow'); bulb(k); k.box(.4, .05, .06, '#ff4a30', [s * .54, .76, -2.115], [0, s * .22, 0], .022, 'glow'); bulb(k)
    k.cyl(.05, .05, .1, C, [s * .5, .33, -2.17], [Math.PI / 2, 0, 0], 14); k.cyl(.038, .038, .104, '#0c0c0e', [s * .5, .33, -2.172], [Math.PI / 2, 0, 0], 12); k.slab(.05, .05, 1.7, N, [s * .855, .262, -.1]); k.box(.02, .1, .3, N, [s * .94, .6, -1.02], [0, 0, 0], .01); k.slab(.012, .016, .17, C, [s * .93, .74, -.5]); k.slab(.012, .3, .012, '#0f1013', [s * .26, .99, .6], [-1.05, 0, s * 1.15])
  }
  k.slab(.64, .012, .03, GOLD, [0, .78, -2.14]); plates(k, .345, 2.245, .52, 2.145); return k
}
/** Rajhans Mahal: long, upright and quiet, with a tall front and a line of gold along its side. */
export function mahal() {
  const k = new Parts(42), W = '#ffffff'; k.coat = W
  saloon(k, { body: W, roof: W, belt: 1.03, r: .36, axles: [1.62, -1.6], doors: [1.02, .02, -1.12],
    low: [[-2.58, .76, .5, .9], [-2.48, .88, .36, 1.02], [-1.9, .95, .28, 1.07], [-.8, .965, .25, 1.06], [.6, .965, .25, 1.05], [1.3, .955, .26, 1.03], [2.0, .93, .29, 1.0], [2.4, .88, .33, .95], [2.53, .78, .4, .88]],
    glass: [[-2.02, .76, .98, 1.1], [-1.62, .79, .98, 1.42], [-1.0, .8, .98, 1.56], [-.2, .8, .98, 1.58], [.42, .79, .98, 1.5], [1.22, .75, .96, 1.07]], top: [[-1.68, .75, 1.38, 1.47], [-1.2, .79, 1.5, 1.585], [-.4, .8, 1.535, 1.625], [.2, .78, 1.51, 1.59], [.46, .74, 1.44, 1.52]], a: [[.78, 1.03, 1.16], [.66, 1.5, .44]], b: [[.81, 1.03, -.12], [.68, 1.54, -.14]], c: [[.8, 1.05, -1.9], [.68, 1.49, -1.5]] })
  // The front: an arch like a window of an old palace, with upright bars, and the mark on a little foot above it
  k.box(.62, .5, .08, GOLD, [0, .67, 2.52], undefined, .05); k.box(.56, .44, .09, N, [0, .67, 2.525], undefined, .04); for (let i = -4; i <= 4; i++) k.slab(.016, .42 - Math.abs(i) * .018, .03, C, [i * .06, .665, 2.57]); mark(k, .985, 2.5, .06)
  k.box(1.5, .1, .1, C, [0, .38, 2.5], undefined, .04); k.box(1.56, .1, .1, C, [0, .42, -2.56], undefined, .04)
  for (const s of [-1, 1]) {
    k.box(.34, .17, .14, '#fff4d8', [s * .58, .8, 2.47], [.06, s * .2, 0], .05, 'glow'); bulb(k); k.cyl(.055, .055, .06, '#fff4d8', [s * .58, .58, 2.52], [Math.PI / 2, 0, 0], 14); k.box(.11, .32, .08, '#ff4a30', [s * .74, .84, -2.53], [0, s * .24, 0], .03, 'glow'); bulb(k)
    k.slab(.01, .016, 4.3, GOLD, [s * .972, .9, -.05]); k.slab(.016, .05, 2.6, C, [s * .965, .31, 0]); for (const z of [.3, -.84]) k.slab(.02, .024, .19, C, [s * .972, .96, z]); k.cyl(.04, .04, .08, C, [s * .55, .36, -2.6], [Math.PI / 2, 0, 0], 12); k.slab(.012, .36, .012, '#0f1013', [s * .3, 1.16, 1.06], [-.95, 0, s * 1.1])
  }
  k.slab(.5, .02, .03, GOLD, [0, .97, -2.52]); plates(k, .48, 2.575, .68, 2.585); return k
}
