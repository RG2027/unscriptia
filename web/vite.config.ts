import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import { defineConfig, type Plugin } from 'vite'

/** Packs the files of the page once, as small as they get, so that the server never has to do it for a visitor (server: Assets in api/app.py). */
const packed = (): Plugin => ({
  name: 'packed', apply: 'build', closeBundle() {
    const dir = path.resolve(import.meta.dirname, 'dist/assets'); if (!fs.existsSync(dir)) return
    for (const f of fs.readdirSync(dir)) if (/\.(js|css)$/.test(f)) { const b = fs.readFileSync(path.join(dir, f)); if (b.length < 1000) continue; fs.writeFileSync(path.join(dir, f + '.br'), brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } })); fs.writeFileSync(path.join(dir, f + '.gz'), gzipSync(b, { level: 9 })) }
  },
})
/** Files that need each other in a circle can run before what they need is there, and the page stays blank. Such a build must not leave this machine. */
const straight = (): Plugin => ({
  name: 'straight', apply: 'build', generateBundle(_, bundle) {
    const done = new Set<string>(), walk = (f: string, way: string[]) => {
      if (way.includes(f)) this.error(`these files need each other in a circle: ${[...way.slice(way.indexOf(f)), f].join(' > ')}`)
      const o = bundle[f]; if (done.has(f) || o?.type !== 'chunk') return
      for (const next of o.imports) walk(next, [...way, f]); done.add(f)
    }
    for (const f in bundle) walk(f, [])
  },
})
/** What seldom changes gets files of its own, which a visitor keeps when the city gets a new version. */
const parts = [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }, { name: 'three', test: /node_modules[\\/]three[\\/]/ }, { name: 'view', test: /node_modules[\\/](?!(react|react-dom|scheduler|three|n8ao|@fontsource|@fontsource-variable)[\\/])/ }]

export default defineConfig({
  plugins: [react(), straight(), packed()],
  build: { chunkSizeWarningLimit: 1600, assetsInlineLimit: 0, rolldownOptions: { treeshake: { moduleSideEffects: id => !/[\\/]n8ao[\\/]/.test(id) }, output: { codeSplitting: { includeDependenciesRecursively: false, groups: parts } } } },
  server: { proxy: { '/api': 'http://127.0.0.1:8000', '/ws': { target: 'ws://127.0.0.1:8000', ws: true } } },
})
