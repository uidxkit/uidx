import { shallowRef } from 'vue'
import type { UidxPatch } from '@uidx/format'

export type Origin = 'author' | { turn: string } | 'external'

export interface StackEntry {
  label: string
  origin: Origin
  files: Map<string, { forward: UidxPatch[]; inverse: UidxPatch[] }>
  /** Source hashes of the revisions this entry covers, for turn attribution. */
  hashes: string[]
}

/** One author action: a single Ctrl+Z, however many pages it writes. */
export interface AuthorStep {
  /** Records one page's part. The first part puts the step on the stack. */
  add(file: string, forward: UidxPatch[], inverse: UidxPatch[]): void
  /** The page refused its part, so there is nothing to undo in it. */
  drop(file: string): void
}

export interface UndoStack {
  authorStep(label: string): AuthorStep
  pushExternal(file: string, forward: UidxPatch[], inverse: UidxPatch[], sourceHash: string): void
  /** Merges the run of external entries whose hashes a turn wrote into one turn entry. */
  attributeTurn(turn: string, written: readonly string[]): void
  undo(): StackEntry | null
  redo(): StackEntry | null
  /** The undo or redo just handed out wrote nothing: it is still there to ask for. */
  putBack(entry: StackEntry): void
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly entries: readonly StackEntry[]
  readonly version: number
}

const MAX_ENTRIES = 200

/**
 * What undoing or redoing an entry sends, page by page, in order.
 *
 * The author's own actions are written so that a page interrupted halfway never
 * points at something already gone: a deleted token goes after the pages that
 * used it. Undo walks that order backwards, so the token is there again before
 * they ask for it. Entries from other writers carry no such order, and for them
 * the open page goes last, so the canvas settles on it.
 */
export function historyBatches(
  entry: StackEntry,
  direction: 'undo' | 'redo',
  open: string | null,
): [file: string, patches: UidxPatch[]][] {
  const files = [...entry.files.keys()]
  if (entry.origin !== 'author') files.sort((a, b) => Number(a === open) - Number(b === open))
  else if (direction === 'undo') files.reverse()
  return files.flatMap((file) => {
    const { forward, inverse } = entry.files.get(file)!
    const patches = direction === 'undo' ? inverse : forward
    return patches.length ? [[file, patches] as [string, UidxPatch[]]] : []
  })
}

/**
 * One linear history for every writer (spec §5). Undo hands back the entry;
 * dispatching its inverse is the shell's job, because that is a write like any
 * other — predicted, sent, confirmed — never a private rewind.
 *
 * Any new entry clears redo, whoever wrote it: one shared stack has one
 * linear history, and a redo over somebody else's revision would replay an
 * edit against a document it was never made on.
 */
export function createUndoStack(): UndoStack {
  const past: StackEntry[] = []
  const future: StackEntry[] = []
  const version = shallowRef(0)
  const bump = (): void => {
    version.value += 1
  }

  const push = (entry: StackEntry): void => {
    past.push(entry)
    if (past.length > MAX_ENTRIES) past.shift()
    future.length = 0
    bump()
  }

  return {
    authorStep(label) {
      let entry: StackEntry | null = null
      return {
        add(file, forward, inverse) {
          // A page's part can arrive after its confirmation. By then the step
          // may have been undone without it, and the part is its own step.
          if (!entry || !past.includes(entry)) {
            entry = { label, origin: 'author', files: new Map(), hashes: [] }
            push(entry)
          }
          entry.files.set(file, { forward, inverse })
          bump()
        },
        drop(file) {
          if (!entry?.files.delete(file) || entry.files.size) return
          for (const list of [past, future]) {
            const at = list.indexOf(entry)
            if (at !== -1) list.splice(at, 1)
          }
          bump()
        },
      }
    },
    pushExternal(file, forward, inverse, sourceHash) {
      const label = forward.length
        ? `Change to ${file}`
        : `Change to ${file} (prose only — nothing to undo)`
      push({
        label,
        origin: 'external',
        files: new Map([[file, { forward, inverse }]]),
        hashes: [sourceHash],
      })
    },
    attributeTurn(turn, written) {
      const owned = new Set(written)
      const isTurns = (entry: StackEntry): boolean =>
        entry.origin === 'external' && entry.hashes.every((h) => owned.has(h))
      // The turn's revisions are a contiguous run of external entries; an
      // author edit made after the turn sits above the run and stays put.
      let end = past.length
      while (end > 0 && !isTurns(past[end - 1]!)) end -= 1
      let start = end
      while (start > 0 && isTurns(past[start - 1]!)) start -= 1
      if (start === end) return
      const run = past.slice(start, end)
      const merged: StackEntry = {
        label: 'LLM turn',
        origin: { turn },
        files: new Map(),
        hashes: run.flatMap((e) => e.hashes),
      }
      for (const entry of run) {
        for (const [file, { forward, inverse }] of entry.files) {
          const slot = merged.files.get(file) ?? { forward: [], inverse: [] }
          slot.forward.push(...forward)
          slot.inverse.unshift(...inverse)
          merged.files.set(file, slot)
        }
      }
      past.splice(start, run.length, merged)
      bump()
    },
    undo() {
      const entry = past.pop() ?? null
      if (entry) {
        future.push(entry)
        bump()
      }
      return entry
    },
    redo() {
      const entry = future.pop() ?? null
      if (entry) {
        past.push(entry)
        bump()
      }
      return entry
    },
    putBack(entry) {
      const [from, to] = past.at(-1) === entry ? [past, future] : [future, past]
      if (from.at(-1) !== entry) return
      to.push(from.pop()!)
      bump()
    },
    get canUndo() {
      void version.value
      return past.length > 0
    },
    get canRedo() {
      void version.value
      return future.length > 0
    },
    get entries() {
      void version.value
      return past
    },
    get version() {
      return version.value
    },
  }
}
