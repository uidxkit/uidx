import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { build } from './build.mjs'

// One real build, then everything a broken link or a missing picture would
// otherwise tell a reader first.
const base = '/uidx/'
const origin = 'https://example.test'
let out
let paths
const html = new Map()

const fileOf = (path) => (path === '' || path.endsWith('/') ? `${path}index.html` : path)
const exists = (path) =>
  access(join(out, path)).then(
    () => true,
    () => false,
  )

before(async () => {
  out = await mkdtemp(join(tmpdir(), 'uidx-site-test-'))
  ;({ paths } = await build({ out, base, origin }))
  for (const path of [...paths.map(fileOf), '404.html']) {
    html.set(path, await readFile(join(out, path), 'utf8'))
  }
})
after(() => rm(out, { recursive: true, force: true }))

test('every link, picture and script on the site leads somewhere', async () => {
  const broken = []
  for (const [page, source] of html) {
    const address = new URL(base + page.replace(/index\.html$/, ''), origin)
    for (const [, value] of source.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      const url = new URL(value.replaceAll('&amp;', '&'), address)
      if (url.origin !== origin) continue
      const target = url.pathname.startsWith(base) ? fileOf(url.pathname.slice(base.length)) : null
      if (target === null || !(await exists(target))) broken.push(`${page}: ${value}`)
      else if (url.hash && !html.get(target)?.includes(`id="${url.hash.slice(1)}"`)) {
        broken.push(`${page}: ${value} (no such heading)`)
      }
    }
  }
  assert.deepEqual(broken, [])
})

test('links into the canvas name a project and a page that exist', async () => {
  let count = 0
  for (const [page, source] of html) {
    for (const [, query] of source.matchAll(/href="[^"]*\/play\/\?([^"]*)"/g)) {
      const params = new URLSearchParams(query.replaceAll('&amp;', '&'))
      const project = JSON.parse(
        await readFile(join(out, 'projects', `${params.get('project')}.json`), 'utf8'),
      )
      const file = params.get('page') ?? project.entry
      assert.ok(file in project.files, `${page} opens ${file}, which is not in ${project.id}`)
      count++
    }
  }
  assert.ok(count > 0)
})

test('every page has one title, one main heading and a described picture', () => {
  for (const [page, source] of html) {
    assert.equal(source.match(/<title>[^<]+<\/title>/g)?.length, 1, page)
    assert.equal(source.match(/<h1[ >]/g)?.length, 1, page)
    for (const [image] of source.matchAll(/<img [^>]*>/g)) {
      assert.match(image, /alt="[^"]+"/, `${page}: ${image}`)
    }
  }
})

test('the canvas ships with the files it loads', async () => {
  const canvas = await readdir(join(out, 'canvas'), { recursive: true })
  for (const file of ['index.html', 'server.js', 'canvaskit.wasm', 'fonts/Inter-Regular.ttf']) {
    assert.ok(canvas.includes(file), `canvas/${file} is missing`)
  }
})
