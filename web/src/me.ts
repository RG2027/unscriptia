// The viewer's own character: a name, a body and clothes that he chose himself. It lives in his browser and nowhere else. Without imports of the city, so that a test can read it.
export type Body = Record<string, any>
export type Self = { name: string; look: Body; gait: Record<string, number> }
type Choice = readonly [value: string, name: string]
export const SKINS = ['#edc4a0', '#e2b48c', '#d29c70', '#c58a5c', '#b5794c', '#a2683f', '#8d5834', '#784828', '#613920']
export const HAIRS = ['#1d1716', '#2f211b', '#4a3024', '#5c3a26', '#8a4a2a', '#a8472a', '#a9a49c', '#e6e1d6', '#2f4a74', '#7a4f94']
export const CLOTHS = ['#f3e8d2', '#c4c4c4', '#2b2a30', '#2f4a74', '#2f7f94', '#2f8f84', '#3f5a4e', '#5f8f56', '#e8ae3c', '#e07b2c', '#c8432f', '#a33a4e', '#d9698a', '#7a4f94', '#8a5a3c', '#d2b48a']
export const EYES = ['#3a2a20', '#6b4a2a', '#4b6b4a', '#3f6585', '#4a4a55']
export const SHOES = ['#3c2a20', '#59402f', '#22232a', '#ece8dc', '#7a3b2c', '#2f4a74']
const c = <const T extends readonly Choice[]>(...list: T) => list
export const FORMS = c(['man', 'Man'], ['woman', 'Woman'])
export const HAIR = c(['short', 'Short'], ['sidepart', 'Side parting'], ['curly', 'Curly'], ['afro', 'Afro'], ['wavy', 'Wavy'], ['bob', 'Bob'], ['long', 'Long'], ['ponytail', 'Ponytail'], ['braids', 'Braids'], ['bun', 'Bun'], ['topknot', 'Topknot'], ['bald', 'None'])
export const BEARDS = c(['none', 'None'], ['stubble', 'Stubble'], ['moustache', 'Moustache'], ['full', 'Full'])
export const TOPS = c(['shirt', 'Shirt'], ['kurta', 'Kurta'], ['sweater', 'Sweater'], ['jacket', 'Jacket'], ['coat', 'Coat'], ['vest', 'Waistcoat'], ['overalls', 'Overalls'], ['saree', 'Saree'], ['dress', 'Dress'], ['poncho', 'Poncho'])
export const BOTTOMS = c(['trousers', 'Trousers'], ['shorts', 'Shorts'], ['skirt', 'Skirt'])
export const HATS = c(['none', 'None'], ['flatcap', 'Cap'], ['bucket', 'Bucket hat'], ['beanie', 'Beanie'], ['topi', 'Gandhi topi'], ['turban', 'Turban'], ['headscarf', 'Headscarf'], ['straw', 'Straw hat'], ['beret', 'Beret'], ['bowler', 'Bowler'])
export const EXTRAS = c(['none', 'Nothing'], ['backpack', 'Backpack'], ['satchel', 'Satchel'], ['scarf', 'Scarf'], ['bowtie', 'Bow tie'], ['basket', 'Basket'], ['flower', 'Flower'])
/** How the character moves. Each is a gait of the people of the city, in their numbers. */
export const WALKS = { easy: ['Easy', { speed: 1.3, stride: 1, bounce: 1, sway: 1, arms: 1, lean: .02 }], proud: ['Proud', { speed: 1.3, stride: 1.08, bounce: 1.1, sway: 1.15, arms: 1.15, lean: -.05 }], bouncy: ['Bouncy', { speed: 1.4, stride: 1, bounce: 1.6, sway: 1.2, arms: 1.25, lean: .01 }], calm: ['Calm', { speed: 1.15, stride: .94, bounce: .7, sway: .7, arms: .75, lean: .03 }] } as const satisfies Record<string, [string, Record<string, number>]>
export const TALL: [number, number] = [.9, 1.1], WIDE: [number, number] = [.84, 1.24]
/** Sentences belong on no name tag. */
export const named = (v: unknown) => (typeof v === 'string' ? v : '').replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trimStart().slice(0, 24)
const among = (list: readonly Choice[], v: unknown, or: string) => list.some(q => q[0] === v) ? v as string : or, tone = (v: unknown, or: string) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : or, num = (v: unknown, a: number, b: number, or: number) => typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : or
const pick = <T,>(list: readonly T[], r: () => number) => list[Math.min(list.length - 1, Math.floor(r() * list.length))]
/** How different two colours are: 0 is the same. */
const apart = (a: string, b: string) => [1, 3, 5].reduce((n, i) => n + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)), 0)
/** Whatever a browser has kept, made into somebody who can be drawn. Nothing that is not known gets through. */
export function whole(raw: unknown): Self | null {
  const o = raw as Partial<Self> | null; if (!o || typeof o !== 'object' || !o.look || typeof o.look !== 'object') return null
  const k = o.look, g = o.gait ?? {}, hatColor = tone(k.hatColor, '#2f4a74'), extraColor = tone(k.extraColor, '#a33a4e')
  const look: Body = { form: among(FORMS, k.form, 'man'), height: num(k.height, ...TALL, 1), build: num(k.build, ...WIDE, 1), skin: tone(k.skin, SKINS[3]), hair: among(HAIR, k.hair, 'short'), hairColor: tone(k.hairColor, HAIRS[0]), beard: among(BEARDS, k.beard, 'none'), eyes: tone(k.eyes, EYES[0]), eyeSize: num(k.eyeSize, .85, 1.2, 1), nose: num(k.nose, .7, 1.45, 1), face: num(k.face, .92, 1.1, 1), brow: num(k.brow, -.2, .25, 0), cheeks: !!k.cheeks, freckles: !!k.freckles, glasses: !!k.glasses, top: among(TOPS, k.top, 'shirt'), topColor: tone(k.topColor, CLOTHS[4]), accent: tone(k.accent, CLOTHS[0]), bottom: among(BOTTOMS, k.bottom, 'trousers'), bottomColor: tone(k.bottomColor, CLOTHS[3]), shoes: tone(k.shoes, SHOES[0]), hat: among(HATS, k.hat, 'none'), hatColor, extra: among(EXTRAS, k.extra, 'none'), extraColor }
  return { name: named(o.name).trim(), look, gait: { speed: num(g.speed, .8, 1.8, 1.3), stride: num(g.stride, .8, 1.2, 1), bounce: num(g.bounce, .4, 1.8, 1), sway: num(g.sway, .4, 1.6, 1), arms: num(g.arms, .4, 1.5, 1), lean: num(g.lean, -.08, .12, .02), phase: num(g.phase, 0, 6.3, 1) } }
}
/** Somebody new, made by chance, whose clothes go together. The name stays. */
export function chance(name = '', r: () => number = Math.random): Self {
  const form = pick(FORMS, r)[0], her = form === 'woman', skin = pick(SKINS, r), colours = [...CLOTHS].filter(q => apart(q, skin) > 110), topColor = pick(colours, r), rest = CLOTHS.filter(q => apart(q, topColor) > 120), top = pick(her ? ['shirt', 'kurta', 'sweater', 'jacket', 'saree', 'dress', 'overalls'] : ['shirt', 'shirt', 'kurta', 'sweater', 'jacket', 'vest', 'overalls', 'coat'], r)
  const hair = pick(her ? ['bob', 'long', 'ponytail', 'braids', 'bun', 'wavy', 'curly'] : ['short', 'short', 'sidepart', 'curly', 'afro', 'topknot'], r), walk = pick(Object.keys(WALKS) as (keyof typeof WALKS)[], r)
  return whole({ name, look: { form, height: TALL[0] + r() * (TALL[1] - TALL[0]), build: WIDE[0] + r() * .34, skin, hair, hairColor: HAIRS[Math.floor(r() * 5)], beard: her ? 'none' : pick(['none', 'none', 'stubble', 'moustache', 'full'], r), eyes: pick(EYES, r), eyeSize: .85 + r() * .35, nose: .7 + r() * .75, face: .92 + r() * .18, brow: -.2 + r() * .45, cheeks: r() < .5, freckles: r() < .15, glasses: r() < .2, top, topColor, accent: pick(rest, r), bottom: top === 'saree' ? 'skirt' : pick(her ? ['trousers', 'trousers', 'skirt'] : ['trousers', 'trousers', 'shorts'], r), bottomColor: pick(rest, r), shoes: pick(SHOES, r), hat: top === 'saree' || r() < .65 ? 'none' : pick(['flatcap', 'bucket', 'beanie', 'topi', 'straw'], r), hatColor: pick(rest, r), extra: r() < .5 ? 'none' : pick(['backpack', 'satchel', 'scarf'], r), extraColor: pick(rest, r) }, gait: { ...WALKS[walk][1], phase: r() * 6.28 } })!
}
const KEY = 'self'
/** Who was here before, or nobody. A browser that keeps nothing, or something broken, is no reason to stop. */
export const recall = (): Self | null => { try { return whole(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { return null } }
export const keep = (who: Self | null) => { try { if (who) localStorage.setItem(KEY, JSON.stringify(who)); else localStorage.removeItem(KEY) } catch { /* then only for this visit */ } }
