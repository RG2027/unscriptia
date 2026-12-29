// The map of the city is asked for while the code of the page is still on its way. Whoever wants it first takes this answer; everybody later asks anew.
let first: Promise<Response> | null = null
export const ahead = () => { first = fetch('/api/layout'); first.catch(() => {}); return first }
export const taken = () => { const f = first; first = null; return f }
