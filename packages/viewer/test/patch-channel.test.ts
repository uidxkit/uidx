import { describe, expect, it, vi } from 'vitest'
import type { UidxPatch } from '@uidx/format'
import type { ServerMessage } from '@uidx/server/protocol'
import { createPatchChannel, type InFlight, type PatchNotice } from '../src/patch-channel'

const PATCH: UidxPatch = { op: 'set', address: 'c#root', prop: 'cornerRadius', value: 12 }

function harness(
  sendable = true,
  rebase?: (entry: InFlight, revision: number) => UidxPatch[] | null,
) {
  const sent: unknown[] = []
  const rollbacks: { inFlight: InFlight; outcome: string; retryable: boolean }[] = []
  const notices: (PatchNotice | null)[] = []
  const channel = createPatchChannel({
    send: (message) => {
      sent.push(message)
      return sendable
    },
    onRollback: (inFlight, outcome, retryable) => rollbacks.push({ inFlight, outcome, retryable }),
    onNotice: (notice) => notices.push(notice),
    ...(rebase ? { rebase } : {}),
  })
  return { channel, sent, rollbacks, notices }
}

const stale = (patchId: string, revision: number): ServerMessage =>
  ({ type: 'patch:stale', file: 'page.uidx', patchId, revision }) as ServerMessage

describe('patch channel', () => {
  it('sends a page-addressed envelope carrying the base revision', () => {
    const { channel, sent } = harness()
    const id = channel.dispatch('page.uidx', 7, [PATCH])

    expect(id).toBe('p1')
    expect(sent).toEqual([
      {
        type: 'node:patch',
        file: 'page.uidx',
        patchId: 'p1',
        baseRevision: 7,
        patches: [PATCH],
      },
    ])
    expect(channel.pending).toBe(1)
  })

  it('sends nothing for an empty patch list', () => {
    const { channel, sent } = harness()
    expect(channel.dispatch('page.uidx', 1, [])).toBeNull()
    expect(sent).toEqual([])
  })

  it('clears the patch on an ack, and says nothing about it', () => {
    const { channel, rollbacks, notices } = harness()
    const id = channel.dispatch('page.uidx', 1, [PATCH])!
    channel.accept({
      type: 'patch:applied',
      file: 'page.uidx',
      patchId: id,
      revision: 2,
    } as ServerMessage)

    expect(channel.pending).toBe(0)
    // Success is silent: a toast for every committed drag is noise.
    expect(rollbacks).toEqual([])
    expect(notices).toEqual([null])
  })

  /**
   * C3. A stale rejection means an edit the author made is *not* in their file,
   * which they have to be told — and the optimistic canvas state has to go.
   */
  it('rolls back and explains a stale rejection', () => {
    const { channel, rollbacks, notices } = harness()
    const id = channel.dispatch('page.uidx', 1, [PATCH])!
    channel.accept({
      type: 'patch:stale',
      file: 'page.uidx',
      patchId: id,
      revision: 5,
    } as ServerMessage)

    expect(channel.pending).toBe(0)
    expect(rollbacks).toHaveLength(1)
    expect(rollbacks[0]!.outcome).toBe('stale')
    expect(rollbacks[0]!.inFlight.patches).toEqual([PATCH])
    expect(notices.at(-1)).toMatchObject({ kind: 'stale' })
    expect(notices.at(-1)!.message).toMatch(/changed underneath/)
  })

  it('passes the server’s own reason through on a rejection', () => {
    const { channel, notices } = harness()
    const id = channel.dispatch('page.uidx', 1, [PATCH])!
    channel.accept({
      type: 'patch:rejected',
      file: 'page.uidx',
      patchId: id,
      revision: 1,
      reason: 'no node at address "c#ghost"',
    } as ServerMessage)

    expect(notices.at(-1)).toEqual({ kind: 'rejected', message: 'no node at address "c#ghost"' })
  })

  it('treats a patch that never left as a rollback too', () => {
    const { channel, rollbacks, notices } = harness(false)
    expect(channel.dispatch('page.uidx', 1, [PATCH])).toBeNull()

    expect(channel.pending).toBe(0)
    expect(rollbacks[0]!.outcome).toBe('dropped')
    expect(notices.at(-1)!.message).toMatch(/Not connected/)
  })

  it('ignores an answer to a patch it never sent', () => {
    const { channel, rollbacks, notices } = harness()
    channel.accept({
      type: 'patch:stale',
      file: 'page.uidx',
      patchId: 'someone-else',
      revision: 2,
    } as ServerMessage)
    expect(rollbacks).toEqual([])
    expect(notices).toEqual([])
  })

  it('ignores messages that are not about patches', () => {
    const { channel } = harness()
    channel.dispatch('page.uidx', 1, [PATCH])
    channel.accept({ type: 'document:opened', id: 'd', pages: [], entry: 'x' } as ServerMessage)
    expect(channel.pending).toBe(1)
  })

  /**
   * Holding ⌘Z sends edits faster than the file answers. Sent together they
   * are all written against one revision, so each landing outdates the rest.
   */
  it('sends one envelope per page at a time, each on the revision before it', () => {
    const { channel, sent, rollbacks } = harness(true, () => null)
    const ids = Array.from({ length: 12 }, () => channel.dispatch('page.uidx', 1, [PATCH])!)
    expect(new Set(ids).size).toBe(12)
    expect(sent).toHaveLength(1)
    expect(channel.pending).toBe(12)

    ids.forEach((patchId, i) => {
      expect(sent.at(-1)).toMatchObject({ patchId, baseRevision: i + 1 })
      channel.accept({
        type: 'patch:applied',
        file: 'page.uidx',
        patchId,
        revision: i + 2,
      } as ServerMessage)
    })
    expect(channel.pending).toBe(0)
    expect(rollbacks).toEqual([])
  })

  it('does not hold one page back for another', () => {
    const { channel, sent } = harness()
    channel.dispatch('a.uidx', 1, [PATCH])
    channel.dispatch('b.uidx', 1, [PATCH])
    expect(sent).toHaveLength(2)
  })

  it('goes on with the next edit when one is refused', () => {
    const { channel, sent } = harness()
    const first = channel.dispatch('page.uidx', 4, [PATCH])!
    const second = channel.dispatch('page.uidx', 4, [PATCH])!
    channel.accept({
      type: 'patch:rejected',
      file: 'page.uidx',
      patchId: first,
      revision: 4,
      reason: 'no',
    } as ServerMessage)
    expect(sent.at(-1)).toMatchObject({ patchId: second, baseRevision: 4 })
  })

  it('lets go of everything unanswered when the connection drops', () => {
    const { channel, sent, rollbacks, notices } = harness()
    channel.dispatch('page.uidx', 1, [PATCH])
    channel.dispatch('page.uidx', 1, [PATCH])
    channel.disconnected()
    expect(channel.pending).toBe(0)
    expect(rollbacks.map((r) => r.outcome)).toEqual(['dropped', 'dropped'])
    expect(notices.at(-1)!.message).toMatch(/connection/)

    channel.dispatch('page.uidx', 2, [PATCH])
    expect(sent.at(-1)).toMatchObject({ baseRevision: 2 })
  })

  /**
   * E4. The file is the source of truth and it moved — but the edit was to a
   * node that is still there, so it re-applies against the revision the server
   * actually has instead of being thrown away.
   */
  it('rebases a stale patch onto the server’s revision instead of rolling back', () => {
    const { channel, sent, rollbacks, notices } = harness(true, (entry) => [...entry.patches])
    const id = channel.dispatch('page.uidx', 1, [PATCH])!
    channel.accept(stale(id, 5))

    expect(sent).toHaveLength(2)
    expect(sent[1]).toMatchObject({ patchId: id, baseRevision: 5, patches: [PATCH] })
    expect(channel.isPending(id)).toBe(true)
    expect(rollbacks).toEqual([])
    expect(notices).toEqual([])
  })

  it('hands the rebase hook the entry and the revision the server reported', () => {
    const seen: { entry: InFlight; revision: number }[] = []
    const baseDoc = { source: 'doc-at-rev-1' }
    const { channel } = harness(true, (entry, revision) => {
      seen.push({ entry, revision })
      return null
    })
    const id = channel.dispatch('page.uidx', 1, [PATCH], baseDoc as never)!
    channel.accept(stale(id, 5))

    expect(seen).toHaveLength(1)
    expect(seen[0]!.revision).toBe(5)
    expect(seen[0]!.entry.baseDoc).toBe(baseDoc)
    expect(seen[0]!.entry.patches).toEqual([PATCH])
  })

  it('rolls back with its own explanation when the rebase cannot be trusted', () => {
    const { channel, rollbacks, notices } = harness(true, () => null)
    const id = channel.dispatch('page.uidx', 1, [PATCH])!
    channel.accept(stale(id, 5))

    expect(channel.pending).toBe(0)
    expect(rollbacks[0]!.outcome).toBe('stale')
    expect(notices.at(-1)!.message).toMatch(/no longer there/)
  })

  it('gives up after three rebases so a fast writer cannot livelock it', () => {
    const { channel, sent, rollbacks } = harness(true, (entry) => [...entry.patches])
    const id = channel.dispatch('page.uidx', 1, [PATCH])!
    for (const revision of [2, 3, 4, 5]) channel.accept(stale(id, revision))

    // The original send plus three rebases; the fourth stale settles.
    expect(sent).toHaveLength(4)
    expect(channel.pending).toBe(0)
    expect(rollbacks).toHaveLength(1)
    expect(rollbacks[0]!.outcome).toBe('stale')
  })

  it('clears a rebased patch silently once it lands', () => {
    const { channel, rollbacks, notices } = harness(true, (entry) => [...entry.patches])
    const id = channel.dispatch('page.uidx', 1, [PATCH])!
    channel.accept(stale(id, 5))
    channel.accept({
      type: 'patch:applied',
      file: 'page.uidx',
      patchId: id,
      revision: 6,
    } as ServerMessage)

    expect(channel.pending).toBe(0)
    expect(rollbacks).toEqual([])
    expect(notices).toEqual([null])
  })

  it('gives two clients different ids, as every window hears every id', () => {
    const [one, other] = ['a-', 'b-'].map((client) =>
      createPatchChannel({
        client,
        send: () => true,
        onRollback: () => {},
        onNotice: () => {},
      }),
    )
    const theirs = other!.dispatch('page.uidx', 1, [PATCH])!
    one!.dispatch('page.uidx', 1, [PATCH])
    expect(one!.isPending(theirs)).toBe(false)
  })

  it('does not send when the caller supplies no patches at all', () => {
    const send = vi.fn(() => true)
    const channel = createPatchChannel({ send, onRollback: () => {}, onNotice: () => {} })
    channel.dispatch('page.uidx', 1, [])
    expect(send).not.toHaveBeenCalled()
  })
})

describe('an edit over several pages', () => {
  const edit = (file: string) => ({ file, baseRevision: 1, patches: [PATCH] })
  const applied = (file: string, patchId: string, revision: number): ServerMessage =>
    ({ type: 'patch:applied', file, patchId, revision }) as ServerMessage

  it('goes out as one message with a part per page, each answered by its id', () => {
    const { channel, sent, rollbacks } = harness()
    expect(
      channel.dispatchAll([edit('a.uidx'), { ...edit('x'), patches: [] }, edit('b.uidx')]),
    ).toEqual(['p1', null, 'p2'])
    expect(sent).toEqual([
      {
        type: 'pages:patch',
        parts: [
          { ...edit('a.uidx'), patchId: 'p1' },
          { ...edit('b.uidx'), patchId: 'p2' },
        ],
      },
    ])
    channel.accept(applied('a.uidx', 'p1', 2))
    channel.accept({
      type: 'patch:rejected',
      file: 'b.uidx',
      patchId: 'p2',
      revision: 1,
      reason: 'taken',
    } as ServerMessage)
    expect(channel.pending).toBe(0)
    expect(rollbacks.map((r) => r.inFlight.file)).toEqual(['b.uidx'])
  })

  it('waits until every page is free, and takes the revisions they are at by then', () => {
    const { channel, sent } = harness()
    channel.dispatch('a.uidx', 1, [PATCH])
    channel.dispatch('b.uidx', 1, [PATCH])
    channel.dispatchAll([edit('a.uidx'), edit('b.uidx')])
    channel.dispatch('b.uidx', 1, [PATCH])
    expect(sent).toHaveLength(2)
    channel.accept(applied('a.uidx', 'p1', 2))
    expect(sent).toHaveLength(2)
    channel.accept(applied('b.uidx', 'p2', 5))
    expect(sent).toHaveLength(3)
    expect(sent[2]).toMatchObject({
      type: 'pages:patch',
      parts: [
        { file: 'a.uidx', baseRevision: 2 },
        { file: 'b.uidx', baseRevision: 5 },
      ],
    })
    // The edit made after it still waits for its page.
    channel.accept(applied('b.uidx', 'p4', 6))
    expect(sent[3]).toMatchObject({ type: 'node:patch', file: 'b.uidx', baseRevision: 6 })
  })

  it('is dropped on every page when the connection is down', () => {
    const { channel, rollbacks } = harness(false)
    expect(channel.dispatchAll([edit('a.uidx'), edit('b.uidx')])).toEqual([null, null])
    expect(rollbacks.map((r) => r.outcome)).toEqual(['dropped', 'dropped'])
    expect(channel.pending).toBe(0)
  })

  it('is not sent again page by page when one of its pages moved on', () => {
    const { channel, sent, rollbacks, notices } = harness(true, (entry) => [...entry.patches])
    channel.dispatchAll([edit('a.uidx'), edit('b.uidx')])
    channel.accept({ ...stale('p1', 2), file: 'a.uidx' } as ServerMessage)
    channel.accept({ ...stale('p2', 1), file: 'b.uidx' } as ServerMessage)
    expect(sent).toHaveLength(1)
    expect(rollbacks.map((r) => r.outcome)).toEqual(['stale', 'stale'])
    expect(notices.at(-1)!.message).toContain('nothing was written')
  })

  it('says an edit can be asked for again only when nothing was wrong with it', () => {
    const { channel, rollbacks } = harness()
    const refuse = (patchId: string, unwritten?: true) =>
      channel.accept({
        type: 'patch:rejected',
        file: 'a.uidx',
        patchId,
        revision: 1,
        reason: 'no',
        unwritten,
      })
    channel.dispatch('a.uidx', 1, [PATCH])
    refuse('p1')
    channel.dispatch('a.uidx', 1, [PATCH])
    refuse('p2', true)
    expect(rollbacks.map((r) => r.retryable)).toEqual([false, true])
  })

  it('takes back an edit that waits, and keeps the order of the rest', () => {
    const { channel, sent, rollbacks } = harness()
    channel.dispatch('a.uidx', 1, [PATCH])
    const ids = channel.dispatchAll([edit('a.uidx'), edit('b.uidx')]) as string[]
    channel.dispatch('b.uidx', 1, [PATCH])
    channel.dispatch('a.uidx', 1, [PATCH])
    expect(sent).toHaveLength(1)
    expect(channel.withdraw(['p1'])).toBe(false)
    expect(channel.withdraw(ids)).toBe(true)
    expect(rollbacks.map((r) => r.inFlight.patchId)).toEqual(ids)
    // It was keeping b for itself, which is free now. The edit to a still waits.
    expect(sent).toHaveLength(2)
    expect(sent[1]).toMatchObject({ type: 'node:patch', file: 'b.uidx', patchId: 'p4' })
    channel.accept(applied('a.uidx', 'p1', 2))
    expect(sent[2]).toMatchObject({ file: 'a.uidx', patchId: 'p5', baseRevision: 2 })
  })

  it('says an edit that never left can be asked for again after a lost connection', () => {
    const { channel, rollbacks } = harness()
    channel.dispatch('a.uidx', 1, [PATCH])
    channel.dispatch('a.uidx', 1, [PATCH])
    channel.disconnected()
    expect(rollbacks.map((r) => r.retryable)).toEqual([false, true])
  })

  it('changes what a waiting edit will send, and not one that left', () => {
    const { channel, sent } = harness()
    channel.dispatch('a.uidx', 1, [PATCH])
    channel.dispatch('a.uidx', 1, [PATCH])
    expect(channel.fileOf('p2')).toBe('a.uidx')
    const patches = [{ ...PATCH, value: 3 } as UidxPatch]
    expect([channel.rewrite('p1', patches), channel.rewrite('p2', patches)]).toEqual([false, true])
    channel.accept(applied('a.uidx', 'p1', 2))
    expect(sent[1]).toMatchObject({ patchId: 'p2', patches })
  })
})
