// Which picture of the city this visitor gets: the 3D one, or the flat map for devices that cannot draw it. No three.js here.
const KEY = 'view'
const keep = (v: string | null) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY) } catch { /* no storage: then only the address says it */ } }
const kept = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const has = (word: string) => new URLSearchParams(location.search).has(word)

/** True where the browser can show the 3D city: it needs WebGL 2. */
export const works = () => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g } catch { return false } }
/** True if the flat map opens: the address asks for it, the visitor chose it before, or there is no 3D here. ?3d forgets the choice. */
export function flat() {
  if (has('light')) return true
  if (has('3d')) keep(null)
  return kept() === 'light' || !works()
}
/** Opens the same address with or without ?light. What stands behind the # stays, for example the life of somebody. */
function go(light: boolean) {
  const q = new URLSearchParams(location.search); q.delete('light'); q.delete('3d'); const rest = q.toString().replace(/=(?=&|$)/g, ''), search = [light ? 'light' : '', rest].filter(Boolean).join('&'), to = location.pathname + (search ? '?' + search : '') + location.hash
  if (to === location.pathname + location.search + location.hash) location.reload(); else location.assign(to)
}
/** Remembers the flat map and opens it. */
export const openLight = () => { keep('light'); go(true) }
/** Forgets the flat map and opens the 3D city. */
export const open3d = () => { keep(null); go(false) }
