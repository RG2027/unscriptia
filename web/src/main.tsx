import '@fontsource-variable/figtree'
import '@fontsource/young-serif'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

// Letters are painted on signs, so the fonts must be ready first.
Promise.race([Promise.all([document.fonts.load('40px "Young Serif"'), document.fonts.load('600 20px "Figtree Variable"')]), new Promise(r => setTimeout(r, 2500))]).finally(() => createRoot(document.getElementById('root')!).render(<App />))
