import '@fontsource-variable/figtree'
import '@fontsource/young-serif'
import './styles.css'
import { ahead } from './ahead'
import { board, part, skip, stuck } from './arrive'
import { flat } from './view'

// Everything the first view needs is asked for at once. The admin page needs no city, and the flat map is for devices that cannot draw it: both open without loading the 3D part.
const admin = location.pathname.startsWith('/admin'), light = !admin && flat(); if (admin) skip(); else { board(); ahead().then(() => part('map'), () => {}) }
const page = admin ? import('./panels/Admin').then(o => o.AdminPage) : light ? import('./light/Light').then(o => o.Light) : import('./App').then(o => o.App)
// Letters are painted on signs, so the fonts must be ready first. The rupee sign lies in a file of its own.
const fonts = Promise.race([Promise.all([document.fonts.load('40px "Young Serif"'), document.fonts.load('600 20px "Figtree Variable"', 'a₹')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {})
fonts.then(() => part('letters'))
// The browser asks for every file of the code at once, and says which one has come.
setTimeout(() => { const all = [...document.querySelectorAll<HTMLLinkElement>('link[rel=modulepreload]')]; let n = 0; for (const l of all) l.addEventListener('load', () => part('code', ++n / (all.length + 1))) })
const wait = setTimeout(stuck, 40000)
Promise.all([import('react-dom/client'), page, fonts]).then(([{ createRoot }, Page]) => { clearTimeout(wait); part('code'); createRoot(document.getElementById('root')!).render(<Page />) }).catch(e => { console.error('The page did not load:', e); stuck() })
