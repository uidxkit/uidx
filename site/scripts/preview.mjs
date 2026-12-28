import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.zip': 'application/zip',
}

/** Serves a build the way GitHub Pages does: under a folder, with a 404 page. */
export function serve(dist, base, port) {
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
    if (path === '/' || path === base.slice(0, -1)) {
      response.writeHead(302, { location: base }).end()
      return
    }
    const inside = normalize(path.slice(base.length)).replace(/^(\.\.[/\\])+/, '')
    const file = join(dist, path.endsWith('/') ? join(inside, 'index.html') : inside)
    try {
      if (!path.startsWith(base)) throw new Error('outside the site')
      const body = await readFile(file)
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain' }).end(body)
    } catch {
      const body = await readFile(join(dist, '404.html'))
      response.writeHead(404, { 'content-type': TYPES['.html'] }).end(body)
    }
  })
  return new Promise((ready) => server.listen(port, 'localhost', () => ready(server)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = resolve(fileURLToPath(import.meta.url), '../../dist')
  const base = process.env.SITE_BASE ?? '/uidx/'
  await serve(dist, base, 4321)
  console.log(`http://localhost:4321${base}`)
}
