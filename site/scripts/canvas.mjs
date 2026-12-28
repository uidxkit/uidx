import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { build } from 'esbuild'

const run = promisify(execFile)

/**
 * The shipped viewer, built for a folder instead of a server root, with the
 * in-page project server from `src/play/server.ts` loaded ahead of it.
 */
export async function buildCanvas(site, out) {
  const viewer = resolve(site, '../packages/viewer')
  const vite = createRequire(resolve(viewer, 'package.json')).resolve('vite/package.json')
  await run(
    process.execPath,
    [resolve(vite, '../bin/vite.js'), 'build', '--base', './', '--outDir', out, '--emptyOutDir'],
    { cwd: viewer, maxBuffer: 1e8 },
  )
  await build({
    entryPoints: [resolve(site, 'src/play/server.ts')],
    outfile: resolve(out, 'server.js'),
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2022',
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  const page = resolve(out, 'index.html')
  const html = await readFile(page, 'utf8')
  const head = '<meta name="robots" content="noindex" />\n    <script src="./server.js"></script>'
  if (!html.includes('<title>')) throw new Error('The viewer page changed shape; check canvas.mjs.')
  await writeFile(page, html.replace('<title>', `${head}\n    <title>`))
}
