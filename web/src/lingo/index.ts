import { tongue } from './match'
// The site speaks English. The people of the city speak the language that the viewer chooses. The server knows nothing of it: it sends every line in English, and the page finds the same line in Hindi or Marathi.
export type Lang = 'en' | 'hi' | 'mr'
export const LANGS: [Lang, string][] = [['en', 'English'], ['hi', 'हिन्दी'], ['mr', 'मराठी']]
const KEY = 'talk', own = () => { try { return localStorage.getItem(KEY) } catch { return null } }
/** Without a choice: Hindi where the clock of the device is an Indian one, English everywhere else. */
const first = (): Lang => { const s = own(); if (s === 'en' || s === 'hi' || s === 'mr') return s; try { return /^Asia\/(Kolkata|Calcutta)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'hi' : 'en' } catch { return 'en' } }
let now = first(), say: ((s: string) => string) | null = null
async function load() { const want = now; say = null; if (want === 'en') return; try { const { default: text } = await import('./lines.txt?raw'); if (now === want) say = tongue(text, want === 'hi' ? 1 : 2) } catch { /* then they speak English */ } }
void load()
export const lang = () => now
export function choose(l: Lang) { now = l; try { localStorage.setItem(KEY, l) } catch { /* only for this visit */ } return load() }
/** A line in the language of the viewer. */
export const spoken = (s: string) => say ? say(s) : s
