import '@fontsource-variable/figtree'
import '@fontsource/young-serif'
import './styles.css'
import { ahead } from './ahead'
import { flat } from './view'

// Everything the first view needs is asked for at once. The admin page needs no city, and the flat map is for devices that cannot draw it: both open without loading the 3D part.
const admin = location.pathname.startsWith('/admin'), light = !admin && flat(); if (!admin) ahead()
const page = admin ? import('./panels/Admin').then(o => o.AdminPage) : light ? import('./light/Light').then(o => o.Light) : import('./App').then(o => o.App)
// Letters are painted on signs, so the fonts must be ready first.
const fonts = Promise.race([Promise.all([document.fonts.load('40px "Young Serif"'), document.fonts.load('600 20px "Figtree Variable"')]), new Promise(r => setTimeout(r, 2500))]).catch(() => {})
Promise.all([import('react-dom/client'), page, fonts]).then(([{ createRoot }, Page]) => createRoot(document.getElementById('root')!).render(<Page />))
