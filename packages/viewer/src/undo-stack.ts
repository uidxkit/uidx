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
  /**
   * Nothing came of what was last asked of the entry, so it is back where it
   * was: still to be undone when its change stands, still to be redone when not.
   */
  putBack(entry: StackEntry, stands: boolean): void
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
  /** When each entry was last undone or redone, to put several back in order. */
  const taken = new WeakMap<StackEntry, number>()
  /** Entries handed back: when they were taken, and how many were by their return. */
  const returned = new WeakMap<StackEntry, { order: number; takes: number }>()
  let takes = 0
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
        taken.set(entry, ++takes)
        future.push(entry)
        bump()
      }
      return entry
    },
    redo() {
      const entry = future.pop() ?? null
      if (entry) {
        taken.set(entry, ++takes)
        past.push(entry)
        bump()
      }
      return entry
    },
    putBack(entry, stands) {
      for (const list of [past, future]) {
        const at = list.indexOf(entry)
        if (at !== -1) list.splice(at, 1)
      }
      const order = taken.get(entry)
      // An edit that was refused itself has left nothing to undo.
      if (order !== undefined && entry.files.size) {
        // On top, also when somebody else's edit landed in the meantime: the key
        // that asked for it should find it. Several come back in their old order.
        const list = stands ? past : future
        const above = (other: StackEntry): boolean => {
          const back = returned.get(other)
          return back !== undefined && back.order < order && back.takes >= order
        }
        let at = list.length
        while (at > 0 && above(list[at - 1]!)) at -= 1
        list.splice(at, 0, entry)
        returned.set(entry, { order, takes })
      }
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

/** One undo or redo of one entry, from the key press to the answer. */
export interface HistoryStep {
  readonly entry: StackEntry
  readonly direction: 'undo' | 'redo'
}

export interface HistoryRunner {
  request(direction: HistoryStep['direction']): void
  /** Call once per step that was sent. `written` is false when it changed nothing. */
  answered(step: HistoryStep, written: boolean): void
}

/**
 * Sends undos and redos, one at a time for each entry.
 *
 * The stack moves at once, so ten quick Ctrl+Z take ten entries. But a redo
 * pressed before its undo is answered can't be sent yet. Should the undo be
 * refused, there is nothing to redo, and sending it anyway could make a second
 * copy of a layer that never left. So it waits, with everything asked after it,
 * and a step whose result is there already is not sent at all.
 */
export function createHistoryRunner(
  stack: UndoStack,
  send: (step: HistoryStep) => void,
): HistoryRunner {
  const queue: HistoryStep[] = []
  const sent = new Map<StackEntry, HistoryStep>()
  /** For an entry with steps under way: whether its change is in the files now. */
  const stands = new WeakMap<StackEntry, boolean>()

  const busy = (entry: StackEntry): boolean =>
    sent.has(entry) || queue.some((step) => step.entry === entry)

  /** Once nothing more is asked of the entry, its place follows from the files. */
  const finish = ({ entry, direction }: HistoryStep): void => {
    if (busy(entry)) return
    const stood = stands.get(entry)!
    if (stood !== (direction === 'redo')) stack.putBack(entry, stood)
  }

  const drain = (): void => {
    while (queue.length && !sent.has(queue[0]!.entry)) {
      const step = queue.shift()!
      if (stands.get(step.entry) === (step.direction === 'redo')) finish(step)
      else {
        sent.set(step.entry, step)
        send(step)
      }
    }
  }

  return {
    request(direction) {
      const entry = stack[direction]()
      if (!entry) return
      if (!busy(entry)) stands.set(entry, direction === 'undo')
      queue.push({ entry, direction })
      drain()
    },
    answered(step, written) {
      if (sent.get(step.entry) !== step) return
      sent.delete(step.entry)
      if (written) stands.set(step.entry, step.direction === 'redo')
      finish(step)
      drain()
    },
  }
}
