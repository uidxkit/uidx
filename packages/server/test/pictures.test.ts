import { mkdir, mkdtemp, readdir, readFile, rm, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createUidxServer, type UidxServer } from '../src/server.js'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
const A = 'a'.repeat(64)
const B = 'b'.repeat(64)
const source = '---\nid: welcome\n---\n\n## Visual Contract\n\n<Page></Page>\n'

let dir: string
let server: UidxServer

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'uidx-pictures-'))
  await writeFile(join(dir, 'welcome.uidx'), source)
  await writeFile(join(dir, 'other.uidx'), source)
  await writeFile(join(dir, 'uidx.json'), JSON.stringify({ id: 'test', files: ['**/*.uidx'] }))
  await mkdir(join(dir, 'dist'))
  await writeFile(join(dir, 'dist/index.html'), '<title>Viewer</title>')
  server = await createUidxServer({
    file: join(dir, 'welcome.uidx'),
    viewerDist: join(dir, 'dist'),
    port: 4870,
  })
})
afterEach(async () => {
  await server.close()
  await rm(dir, { recursive: true, force: true })
})

const at = (page: string, key: string) =>
  `${server.url}/__uidx/pictures?page=${encodeURIComponent(page)}&key=${key}`
const put = (page: string, key: string, body: Buffer = PNG, headers = {}) =>
  fetch(at(page, key), { method: 'PUT', body: new Uint8Array(body), headers })
const index = async () =>
  ((await (await fetch(`${server.url}/__uidx/pictures`)).json()) as { pages: object }).pages
const files = async () => (await readdir(join(dir, '.uidx-cache'))).sort()

describe('page pictures', () => {
  it('has none, and makes no folder, until one is stored', async () => {
    expect(await index()).toEqual({})
    expect(await readdir(dir)).not.toContain('.uidx-cache')
  })

  it('keeps one picture per page and ignores the folder in Git', async () => {
    expect((await put('welcome.uidx', A)).status).toBe(201)
    expect((await put('other.uidx', A)).status).toBe(201)
    expect((await put('welcome.uidx', B)).status).toBe(201)

    expect(await index()).toEqual({ 'welcome.uidx': B, 'other.uidx': A })
    expect((await fetch(at('welcome.uidx', A))).status).toBe(404)
    const picture = await fetch(at('welcome.uidx', B))
    expect(picture.headers.get('content-type')).toBe('image/png')
    expect(Buffer.from(await picture.arrayBuffer())).toEqual(PNG)
    expect(await files()).toHaveLength(3)
    expect(await readFile(join(dir, '.uidx-cache/.gitignore'), 'utf8')).toBe('*\n')
  })

  it('deletes the picture of a page that left the document', async () => {
    await put('other.uidx', A)
    await rm(join(dir, 'other.uidx'))
    await server.workspace!.refreshMembers()
    expect(await index()).toEqual({})
    expect(await files()).toEqual(['.gitignore'])
  })

  it('keeps a picture when several viewers store the same page at once', async () => {
    const keys = [...'0123456789'].map((digit) => digit.repeat(64))
    await Promise.all(keys.map((key) => put('welcome.uidx', key)))
    expect(Object.keys(await index())).toEqual(['welcome.uidx'])
    expect(await files()).toHaveLength(2)
  })

  it('clears up after a crash, keeping the newest picture', async () => {
    await put('welcome.uidx', A)
    const old = (await files()).find((name) => name.endsWith('.png'))!
    const cache = join(dir, '.uidx-cache')
    await writeFile(join(cache, old.replace(A, B)), PNG)
    await utimes(join(cache, old), 1, 1)
    await writeFile(join(cache, 'half.tmp'), 'x')
    expect(await index()).toEqual({ 'welcome.uidx': B })
    expect(await files()).toEqual(['.gitignore', old.replace(A, B)])
  })

  it('refuses what is not a picture of a page here', async () => {
    expect((await put('missing.uidx', A)).status).toBe(404)
    expect((await put('welcome.uidx', '../escape')).status).toBe(404)
    expect((await put('welcome.uidx', A, Buffer.from('<svg/>'))).status).toBe(400)
    expect((await put('welcome.uidx', A, Buffer.alloc(3 * 1024 * 1024))).status).toBe(413)
    expect((await put('welcome.uidx', A, PNG, { origin: 'http://evil.test' })).status).toBe(403)
    expect(await index()).toEqual({})
  })

  it('does not follow a linked cache folder out of the document', async () => {
    await mkdir(join(dir, 'elsewhere'))
    await symlink(join(dir, 'elsewhere'), join(dir, '.uidx-cache'))
    expect((await put('welcome.uidx', A)).status).toBe(500)
    expect(await readdir(join(dir, 'elsewhere'))).toEqual([])
  })
})
