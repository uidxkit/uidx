import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { MiddlewareHost, ViewerPlugin } from './static-viewer.js'
import type { Workspace } from './workspace.js'

/**
 * The overview's page pictures, kept between sessions.
 *
 * Only the viewer can draw a page, so the viewer draws and this keeps what it is
 * given: one PNG per page, named by the page and by a key. The key is the
 * viewer's digest of everything the picture was drawn from, so this module never
 * has to know what makes a picture stale — it hands out the key it holds, and
 * the viewer compares it with the one it would draw now.
 *
 * It sits beside the manifest and ignores itself in Git. Deleting the folder
 * costs one redraw.
 */
export const PICTURE_ROUTE = '/__uidx/pictures'
export const CACHE_DIR = '.uidx-cache'

/** A 640x400 tile is tens of kilobytes; this only stops something that is not one. */
const MAX_BYTES = 2 * 1024 * 1024
const KEY = /^[0-9a-f]{64}$/
const STORED = /^([0-9a-f]{24})-([0-9a-f]{64})\.png$/
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/** Hashed, because a page's path holds slashes and may be longer than a filename. */
const pageId = (file: string): string =>
  createHash('sha256').update(file).digest('hex').slice(0, 24)

export class PictureStore {
  private readonly dir: string

  constructor(private readonly root: string) {
    this.dir = join(root, CACHE_DIR)
  }

  /** The key held for each of these pages. Pictures of any other page are deleted. */
  async index(pages: readonly string[]): Promise<Record<string, string>> {
    const fileOf = new Map(pages.map((file) => [pageId(file), file]))
    const out: Record<string, string> = {}
    for (const name of await this.stored()) {
      const [, id, key] = STORED.exec(name)!
      const file = fileOf.get(id!)
      if (file !== undefined) out[file] = key!
      else await rm(join(this.dir, name), { force: true })
    }
    return out
  }

  async read(file: string, key: string): Promise<Buffer | null> {
    if (!KEY.test(key) || !(await this.isOurs())) return null
    return readFile(join(this.dir, `${pageId(file)}-${key}.png`)).catch(() => null)
  }

  /** Keeps one picture of a page, in place of the one before it. */
  async write(file: string, key: string, bytes: Buffer): Promise<void> {
    await mkdir(this.dir).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error
    })
    if (!(await this.isOurs())) throw new Error(`${CACHE_DIR} is not a folder`)
    await writeFile(join(this.dir, '.gitignore'), '*\n', { flag: 'wx' }).catch(() => undefined)

    const id = pageId(file)
    const name = `${id}-${key}.png`
    // Renamed into place, so a reader or a crash never meets half a picture.
    const partial = join(this.dir, `${randomUUID()}.tmp`)
    try {
      await writeFile(partial, bytes)
      await rename(partial, join(this.dir, name))
    } finally {
      await rm(partial, { force: true })
    }
    for (const other of await this.stored())
      if (other !== name && other.startsWith(`${id}-`))
        await rm(join(this.dir, other), { force: true })
  }

  /** A link here could lead out of the document, so it is not followed. */
  private async isOurs(): Promise<boolean> {
    return lstat(this.dir).then(
      (stat) => stat.isDirectory(),
      () => false,
    )
  }

  private async stored(): Promise<string[]> {
    if (!(await this.isOurs())) return []
    return (await readdir(this.dir)).filter((name) => STORED.test(name))
  }
}

/**
 * `GET /__uidx/pictures` answers page -> key; with `?page=&key=` it answers that
 * picture, and `PUT` with the same two stores one.
 */
export function picturesRoutePlugin(holder: { current: Workspace | null }): ViewerPlugin {
  const configure = (server: MiddlewareHost): void => {
    server.middlewares.use(PICTURE_ROUTE, (request, response) => {
      const answer = (status: number, body: object): void => {
        if (response.headersSent) return
        response.writeHead(status, {
          'content-type': 'application/json',
          'cache-control': 'no-store',
        })
        response.end(JSON.stringify(body))
      }
      const failed = (): void => answer(500, { error: 'The page picture could not be stored.' })

      const workspace = holder.current
      if (!workspace) return answer(503, { error: 'The document is not ready.' })
      const store = new PictureStore(workspace.manifest.dir)
      const query = new URL(request.url ?? '/', 'http://localhost').searchParams
      const page = query.get('page')
      const key = query.get('key') ?? ''

      if (request.method === 'GET' && page === null) {
        void store.index(workspace.pages).then((pages) => answer(200, { pages }), failed)
        return
      }
      if (page === null || !workspace.pages.includes(page) || !KEY.test(key))
        return answer(404, { error: 'There is no such page picture.' })

      if (request.method === 'GET') {
        void store.read(page, key).then((bytes) => {
          if (!bytes) return answer(404, { error: 'There is no such page picture.' })
          response.writeHead(200, {
            'content-type': 'image/png',
            'x-content-type-options': 'nosniff',
            // The key names the contents, so an address never changes its answer.
            'cache-control': 'private, max-age=31536000, immutable',
          })
          response.end(bytes)
        }, failed)
        return
      }
      if (request.method !== 'PUT') return answer(405, { error: 'Use GET or PUT.' })

      const chunks: Buffer[] = []
      let size = 0
      request.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size <= MAX_BYTES) chunks.push(chunk)
        else {
          chunks.length = 0
          answer(413, { error: 'Page pictures must be at most 2 MiB.' })
        }
      })
      request.on('end', () => {
        if (size > MAX_BYTES) return
        const bytes = Buffer.concat(chunks)
        if (!bytes.subarray(0, PNG.length).equals(PNG))
          return answer(400, { error: 'A page picture must be a PNG.' })
        void store.write(page, key, bytes).then(() => answer(201, {}), failed)
      })
    })
  }
  return { name: 'uidx:pictures', configureServer: configure, configurePreviewServer: configure }
}
