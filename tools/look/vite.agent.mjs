// One preview per helper: PORT=5181 npx vite --config ../.cache/vite.agent.mjs   (run inside web/)
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const need = createRequire('D:/Projects/unscriptia/web/package.json'), react = (await import(pathToFileURL(need.resolve('@vitejs/plugin-react')).href)).default, P = +process.env.PORT
export default { root: 'D:/Projects/unscriptia/web', cacheDir: `D:/Projects/unscriptia/.cache/vite-${P}`, plugins: [react()], server: { port: P, strictPort: true, hmr: false, proxy: { '/api': 'http://127.0.0.1:8015', '/ws': { target: 'ws://127.0.0.1:8015', ws: true } } } }
