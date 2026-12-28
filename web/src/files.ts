// Where the heavy files come from: the map, textures, pictures from above, plans and bus routes. Normally from the site itself. When the owner has put them into a bucket (server/unscriptia/store/bucket.py),
// the layout says so, and they come from there. Whatever the bucket fails to give still comes from the site, so nobody is ever left with a hole in the city. Workers use this file too.
let far: [string, string][] = [], bad = 0
/** The addresses in the bucket, for each folder of the site. */
export const filesFrom = (at?: Record<string, string>) => { far = Object.entries(at ?? {}); bad = 0 }
/** The address of a file in the bucket, or an empty text when it is not there. */
export const away = (path: string) => { const f = far.find(([a]) => path.startsWith(a + '/')); return f ? f[1] + path.slice(f[0].length) : '' }
/** One file, from the first address that has it. After three failures the bucket is left alone until the next visit. */
export async function either(first: string, own: string): Promise<Response> {
  if (first && bad < 3) { try { const r = await fetch(first, { credentials: 'omit' }); if (r.ok) return r } catch { /* no way there, or no leave to read it */ } bad++ }
  return fetch(own)
}
/** A file of the site by its path, as with fetch. */
export const grab = (path: string) => either(away(path), path)
