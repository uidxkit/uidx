import type { UidxDocument, UidxPatch } from '@uidx/format'
import type { NodePatchMessage, PagesPatchMessage, ServerMessage } from '@uidx/server/protocol'

/**
 * The client half of the write path (stories C1 and C3).
 *
 * Owns the one thing the server cannot: knowing which patches are in flight, and
 * what the author should be told when one does not land. The server answers a
 * patch three ways and they mean different things to a person —
 *
 *   `patch:applied`  the file moved; nothing to say
 *   `patch:stale`    somebody else edited the file first; re-sync and retry
 *   `patch:rejected` the edit cannot be made at all; say why
 *
 * — so collapsing them into "failed" would leave the author unable to tell a
 * race from a mistake.
 *
 * Deliberately not a Vue composable: it is a state machine over messages, and
 * keeping it framework-free is what lets it be tested without mounting anything.
 */

export type PatchOutcome = 'applied' | 'stale' | 'rejected' | 'dropped'

export interface PatchNotice {
  kind: Exclude<PatchOutcome, 'applied'>
  message: string
}

export interface InFlight {
  patchId: string
  file: string
  baseRevision: number
  patches: readonly UidxPatch[]
  /** The document the patches were written against, for the rebase check. */
  baseDoc?: UidxDocument
  /** How many times this patch has been re-sent after a stale answer. */
  rebases: number
  /** False while it waits for its page to be free. */
  sent: boolean
  /** Sent with other pages, which land together or not at all. */
  grouped: boolean
}

/** One page's part of an edit, as the caller hands it over. */
export interface PageEdit {
  file: string
  baseRevision: number
  patches: readonly UidxPatch[]
  baseDoc?: UidxDocument
}

/** A fast external writer could stale the same patch forever; three is plenty. */
const MAX_REBASES = 3

export interface PatchChannelOptions {
  /**
   * What sets this client's patch ids apart. The server repeats an id to every
   * window, so with equal ids another window's edit passes for one of ours.
   */
  client?: string
  /** Returns false when the connection is down, which is a `dropped` outcome. */
  send(message: NodePatchMessage | PagesPatchMessage): boolean
  /**
   * Called when in-flight optimistic state must be thrown away — a stale
   * rejection, a refusal, or a patch that never left. The authoritative document
   * arrives separately as `file:changed`; this is the signal to stop trusting
   * what the canvas is currently showing.
   */
  onRollback(
    inFlight: InFlight,
    outcome: Exclude<PatchOutcome, 'applied'>,
    /** Nothing was wrong with the edit, so asking for it again can work. */
    retryable: boolean,
  ): void
  onNotice(notice: PatchNotice | null): void
  /**
   * Answers a stale rejection with patches safe to re-send against `revision`,
   * or null when they cannot be trusted anymore — the node they target left
   * the file, or something else sits at its address (E4). Absent, every stale
   * patch rolls back the way it did before rebasing existed.
   */
  rebase?(entry: InFlight, revision: number): UidxPatch[] | null
  /** Injectable so tests are not at the mercy of a clock. */
  now?: () => number
}

export interface PatchChannel {
  /** Sends patches for one page. Returns the id, or null if nothing was sent. */
  dispatch(
    file: string,
    baseRevision: number,
    patches: readonly UidxPatch[],
    baseDoc?: UidxDocument,
  ): string | null
  /**
   * Sends one edit over several pages as one message, so the server can refuse
   * it before writing any of them. Returns an id per part, null where nothing
   * was sent.
   */
  dispatchAll(edits: readonly PageEdit[]): (string | null)[]
  /**
   * Takes back an edit that still waits for its pages, given the ids of all its
   * parts. Returns false, and leaves it, when any of it was sent already.
   */
  withdraw(patchIds: readonly string[]): boolean
  /** The page an unanswered part is for. */
  fileOf(patchId: string): string | undefined
  /** Changes what a part that still waits will send. False when it has left. */
  rewrite(patchId: string, patches: readonly UidxPatch[]): boolean
  /** Feed every server message here; unrelated ones are ignored. */
  accept(message: ServerMessage): void
  /** The connection went down: whatever is unanswered will never be answered. */
  disconnected(): void
  readonly pending: number
  /** True while any patch this client sent is unanswered. */
  isPending(patchId: string): boolean
}

export function createPatchChannel(options: PatchChannelOptions): PatchChannel {
  const inFlight = new Map<string, InFlight>()
  let counter = 0

  /**
   * One envelope per page on the wire, the rest waiting their turn.
   *
   * Every envelope names the revision it was written against, so a second one
   * sent before the first is answered is stale by the time it arrives. A few of
   * those were saved by the rebase. Holding down ⌘Z sent ten at once, each
   * landing made the others stale again, and past `MAX_REBASES` the edits were
   * thrown away along with their undo steps.
   */
  const sending = new Map<string, string>()
  const waiting = new Map<string, InFlight[]>()
  /** Edits over several pages, which leave once every one of their pages is free. */
  const groups = new Map<string, InFlight[]>()

  const next = (file: string, patchId: string, revision: number): void => {
    if (sending.get(file) !== patchId) return
    sending.delete(file)
    const entry = waiting.get(file)?.shift()
    if (!entry) return
    entry.baseRevision = revision
    sending.set(file, entry.patchId)
    release(entry)
  }

  /** Sends an edit whose page is free, or its whole group once all pages are. */
  const release = (entry: InFlight): boolean => {
    const group = groups.get(entry.patchId)
    if (!group) return post([entry])
    if (group.some((part) => sending.get(part.file) !== part.patchId)) return true
    for (const part of group) groups.delete(part.patchId)
    return post(group)
  }

  const settle = (
    patchId: string,
    outcome: Exclude<PatchOutcome, 'applied'>,
    message: string,
    retryable = false,
  ) => {
    const entry = inFlight.get(patchId)
    if (!entry) return
    inFlight.delete(patchId)
    options.onRollback(entry, outcome, retryable)
    options.onNotice({ kind: outcome, message })
  }

  const post = (entries: readonly InFlight[]): boolean => {
    const parts = entries.map(({ file, patchId, baseRevision, patches }) => ({
      file,
      patchId,
      baseRevision,
      patches: [...patches],
    }))
    const sent = options.send(
      parts.length === 1 ? { type: 'node:patch', ...parts[0]! } : { type: 'pages:patch', parts },
    )
    for (const entry of entries) entry.sent = sent
    if (!sent) {
      for (const entry of entries) {
        sending.delete(entry.file)
        settle(
          entry.patchId,
          'dropped',
          'Not connected to the uidx server — that edit did not reach the file.',
          true,
        )
      }
    }
    return sent
  }

  const dispatchAll = (edits: readonly PageEdit[]): (string | null)[] => {
    const grouped = edits.filter((edit) => edit.patches.length).length > 1
    const entries = edits.map((edit): InFlight | null =>
      edit.patches.length
        ? {
            ...edit,
            patchId: `${options.client ?? ''}p${++counter}`,
            rebases: 0,
            sent: false,
            grouped,
          }
        : null,
    )
    const group = entries.filter((entry) => entry !== null)
    for (const entry of group) {
      inFlight.set(entry.patchId, entry)
      if (group.length > 1) groups.set(entry.patchId, group)
      if (sending.has(entry.file)) {
        waiting.set(entry.file, [...(waiting.get(entry.file) ?? []), entry])
      } else sending.set(entry.file, entry.patchId)
    }
    // The last page to come free sends them all, so one of them is enough.
    const ready = group.every((entry) => sending.get(entry.file) === entry.patchId)
    if (ready && group.length) release(group[0]!)
    return entries.map((entry) => (entry && inFlight.has(entry.patchId) ? entry.patchId : null))
  }

  return {
    dispatch(file, baseRevision, patches, baseDoc) {
      return dispatchAll([{ file, baseRevision, patches, baseDoc }])[0] ?? null
    },
    dispatchAll,

    withdraw(patchIds) {
      const entries = patchIds.flatMap((id) => inFlight.get(id) ?? [])
      if (entries.length !== patchIds.length || entries.some((entry) => entry.sent)) return false
      for (const { patchId, file } of entries) {
        inFlight.delete(patchId)
        groups.delete(patchId)
        const line = waiting.get(file)?.filter((other) => other.patchId !== patchId)
        if (line) waiting.set(file, line)
      }
      for (const entry of entries) options.onRollback(entry, 'dropped', false)
      // A page it was keeping for itself goes to whoever is next.
      for (const { file, patchId, baseRevision } of entries) next(file, patchId, baseRevision)
      return true
    },

    fileOf: (patchId) => inFlight.get(patchId)?.file,

    rewrite(patchId, patches) {
      const entry = inFlight.get(patchId)
      if (!entry || entry.sent) return false
      entry.patches = patches
      return true
    },

    accept(message) {
      switch (message.type) {
        case 'patch:applied': {
          if (!inFlight.delete(message.patchId)) return
          // Success is silent on purpose. The file changed, the canvas already
          // shows it, and a toast for every committed drag is noise.
          options.onNotice(null)
          next(message.file, message.patchId, message.revision)
          return
        }
        case 'patch:stale': {
          // E4. The file moved, but the file moving is normal — it is the
          // source of truth. If the edit's target survived the change it
          // re-applies against the revision the server actually has, and the
          // author never hears about the race.
          const entry = inFlight.get(message.patchId)
          if (entry?.grouped) {
            settle(
              message.patchId,
              'stale',
              'A page changed at the same moment, so nothing was written. Try again.',
              true,
            )
            next(message.file, message.patchId, message.revision)
            return
          }
          if (entry && options.rebase && entry.rebases < MAX_REBASES) {
            const rebased = options.rebase(entry, message.revision)
            if (rebased) {
              entry.baseRevision = message.revision
              entry.patches = rebased
              entry.rebases += 1
              post([entry])
              return
            }
            settle(
              message.patchId,
              'stale',
              'The file changed underneath that edit and the node it targeted is ' +
                'no longer there, so it was not applied.',
            )
            next(message.file, message.patchId, message.revision)
            return
          }
          settle(
            message.patchId,
            'stale',
            'The file changed underneath that edit, so it was not applied. ' +
              'The canvas has been re-synced — try again.',
          )
          next(message.file, message.patchId, message.revision)
          return
        }
        case 'patch:rejected':
          settle(message.patchId, 'rejected', message.reason, message.unwritten === true)
          next(message.file, message.patchId, message.revision)
          return
        default:
          return
      }
    },

    disconnected() {
      // Nothing sent before the drop will be answered, and a page waiting on an
      // answer would hold every later edit. The reconnect brings the whole file.
      const lost = [...inFlight.keys()]
      sending.clear()
      waiting.clear()
      groups.clear()
      for (const patchId of lost) {
        settle(
          patchId,
          'dropped',
          'The connection to the uidx server was lost before your last edit was confirmed. ' +
            'Check that it is still there once the canvas is back.',
          inFlight.get(patchId)?.sent === false,
        )
      }
    },

    get pending() {
      return inFlight.size
    },

    isPending(patchId) {
      return inFlight.has(patchId)
    },
  }
}
