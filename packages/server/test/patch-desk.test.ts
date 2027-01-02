import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UidxDocument } from '@uidx/format'
import { PatchDesk } from '../src/patch-desk.js'
import type { PagePatch, ServerMessage } from '../src/protocol.js'
import { FileSession } from '../src/session.js'

/** Page names the disk refuses, each after this many more writes. */
const refused = vi.hoisted(() => new Map<string, number>())
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>()
  return {
    ...fs,
    rename: async (from: string, to: string) => {
      const name = to.split(/[\\/]/).at(-1)!
      const left = refused.get(name)
      if (left === 0) throw new Error('EACCES: permission denied')
      if (left) refused.set(name, left - 1)
      return fs.rename(from, to)
    },
  }
})

const source = (x: number) =>
  `---\nid: p\n---\n\n## Visual Contract\n\n<Page>\n  <Frame name="Card" x={${x}} />\n</Page>\n`
const NAMES = ['a.uidx', 'b.uidx', 'c.uidx']

let dir: string
let sessions: Map<string, FileSession>
let broadcasts: ServerMessage[]
let desk: PatchDesk

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'uidx-desk-'))
  broadcasts = []
  sessions = new Map()
  for (const name of NAMES) {
    await writeFile(join(dir, name), source(1))
    const session = new FileSession({
      file: join(dir, name),
      page: name,
      onBroadcast: (m) => broadcasts.push(m),
    })
    await session.reload()
    sessions.set(name, session)
  }
  broadcasts.length = 0
  desk = new PatchDesk({
    session: (page) => sessions.get(page),
    pages: () =>
      new Map(
        [...sessions].flatMap(([name, { current }]): [string, UidxDocument][] =>
          current.kind === 'ok' ? [[name, current.doc]] : [],
        ),
      ),
  })
})

afterEach(async () => {
  refused.clear()
  for (const session of sessions.values()) await session.close()
  await rm(dir, { recursive: true, force: true })
})

const moveAll = async (): Promise<ServerMessage[]> => {
  const replies: ServerMessage[] = []
  const parts = NAMES.map((file): PagePatch => ({
    file,
    patchId: `p-${file}`,
    baseRevision: sessions.get(file)!.revision,
    patches: [{ op: 'set', address: 'Card', prop: 'x', value: 2 }],
  }))
  await desk.apply(parts, (message) => replies.push(message))
  return replies
}
const onDisk = () => Promise.all(NAMES.map((name) => readFile(join(dir, name), 'utf8')))

describe('an edit over several pages that the disk refuses halfway', () => {
  it('changes no page, tells nobody, and can be sent again', async () => {
    refused.set('c.uidx', 0)
    const replies = await moveAll()
    expect(replies).toHaveLength(3)
    for (const reply of replies) {
      expect(reply).toMatchObject({ type: 'patch:rejected', unwritten: true })
      expect((reply as { reason: string }).reason).toMatch(/c\.uidx: EACCES.*No page was changed/)
    }
    expect(await onDisk()).toEqual([source(1), source(1), source(1)])
    // The watcher sees files that read as they did, which is no news.
    for (const session of sessions.values()) expect(await session.reload()).toBeNull()
    expect(broadcasts).toEqual([])

    refused.clear()
    expect((await moveAll()).map((m) => m.type)).toEqual(Array(3).fill('patch:applied'))
    expect(await onDisk()).toEqual([source(2), source(2), source(2)])
    expect(broadcasts.map((m) => m.type)).toEqual(Array(3).fill('file:changed'))
  })

  it('hears an outside save of the very text it took back', async () => {
    refused.set('c.uidx', 0)
    await moveAll()
    await writeFile(join(dir, 'a.uidx'), source(2))
    expect(await sessions.get('a.uidx')!.reload()).toMatchObject({ type: 'file:changed' })
  })

  it('says which page changed when one cannot be put back, with the reason last', async () => {
    refused.set('a.uidx', 1)
    refused.set('c.uidx', 0)
    const replies = await moveAll()
    expect(replies.map((m) => m.type)).toEqual([
      'patch:applied',
      'patch:rejected',
      'patch:rejected',
    ])
    expect(replies.at(-1)).not.toHaveProperty('unwritten')
    expect((replies.at(-1) as { reason: string }).reason).toContain('Only a.uidx changed')
    expect(await onDisk()).toEqual([source(2), source(1), source(1)])
  })
})
