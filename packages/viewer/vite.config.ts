import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { thirdPartyNotices } from './licenses.js'

/**
 * Ships CanvasKit's 10 MB binary once.
 *
 * Its loader names the file relative to itself, which Vite answers with a second,
 * hashed copy. The engine asks for `/canvaskit.wasm` instead, the one
 * `scripts/setup-assets.mjs` puts in `public/`, so nothing ever loads the copy.
 */
function oneCanvasKit(): Plugin {
  return {
    name: 'uidx:one-canvaskit',
    generateBundle(_options, bundle) {
      for (const [file, output] of Object.entries(bundle))
        if (output.type === 'asset' && /\/canvaskit-[^/]+\.wasm$/.test(file)) delete bundle[file]
    },
  }
}

export default defineConfig({
  plugins: [vue(), thirdPartyNotices(), oneCanvasKit()],
  server: {
    // The workspace packages this imports live above the package root.
    fs: { allow: ['../..'] },
  },
  // @open-pencil/taffy initialises its WASM with a top-level await, which
  // esbuild rejects under Vite's default dep-optimizer target. All three need
  // esnext or the app fails to start.
  esbuild: { target: 'esnext' },
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
  build: { target: 'esnext' },
})
