import '@fontsource-variable/figtree'
import '@fontsource/young-serif'
import { createRoot } from 'react-dom/client'
import './styles.css'
import { flat } from './view'

// Letters are painted on signs, so the fonts must be ready first.
Promise.race([Promise.all([document.fonts.load('40px "Young Serif"'), document.fonts.load('600 20px "Figtree Variable"')]), new Promise(r => setTimeout(r, 2500))]).finally(async () => {
  // The admin page needs no city, and the flat map is for devices that cannot draw it: both open without loading the 3D part.
  const Page = location.pathname.startsWith('/admin') ? (await import('./panels/Admin')).AdminPage : flat() ? (await import('./light/Light')).Light : (await import('./App')).App
  createRoot(document.getElementById('root')!).render(<Page />)
})
