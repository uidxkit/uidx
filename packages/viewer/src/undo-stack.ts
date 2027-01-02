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
  /** Its entry, once a page has added its part. */
  readonly entry: StackEntry | null
  /** Records one page's part. The first part puts the step on the stack. */
  add(file: string, forward: UidxPatch[], inverse: UidxPatch[]): void
  /**
   * The edit landed on a page that was not what it was made on: an undo or an
   * edit before it was refused, say. This is what undoing it has to write.
   * Returns the entry, or null when it no longer holds this page.
   */
  correct(file: string, inverse: UidxPatch[]): StackEntry | null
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
  /** What a redo would bring back. */
  readonly next: StackEntry | null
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

  /** How many undos and redos were asked before each of the author's own edits. */
  const made = new WeakMap<StackEntry, number>()
  let lastMade = -1
  const push = (entry: StackEntry): void => {
    if (entry.origin === 'author') {
      made.set(entry, takes)
      lastMade = takes
    }
    past.push(entry)
    if (past.length > MAX_ENTRIES) past.shift()
    future.length = 0
    bump()
  }

  return {
    authorStep(label) {
      let entry: StackEntry | null = null
      return {
        get entry() {
          return entry
        },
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
        correct(file, inverse) {
          const part = entry?.files.get(file)
          if (!entry || !part) return null
          entry.files.set(file, { forward: part.forward, inverse })
          return entry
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
      // A new edit by the author ends what could be redone before it, also when
      // the redo was still under way.
      const over = !stands && order !== undefined && lastMade >= order
      // And an edit that was refused itself has left nothing to undo.
      if (order !== undefined && !over && entry.files.size) {
        // On top, also when somebody else's edit landed in the meantime: the key
        // that asked for it should find it. Only what the author did after asking
        // is newer, and several come back in their old order.
        const list = stands ? past : future
        const above = (other: StackEntry): boolean => {
          if ((made.get(other) ?? -1) >= order) return true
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
    get next() {
      void version.value
      return future.at(-1) ?? null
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
  /**
   * The edit turned out to have changed nothing, so it leaves the history. An
   * undo of it that still waits is meant for the change before it.
   */
  skip(edit: AuthorStep, file: string): void
  /** Call once per step that was sent. `written` is false when it changed nothing. */
  answered(step: HistoryStep, written: boolean): void
}

/**
 * Keeps the stack true to the files while undos and redos are under way.
 *
 * Every step is sent at once, so that it keeps its place among the edits made
 * before and after it. A step is only worth sending when the one before it on
 * the same entry worked: after a refused undo there is nothing to redo, and a
 * redo anyway could make a second copy of a layer that never left. So that one
 * is withdrawn, which it still can be, because it waits for the same page.
 */
export function createHistoryRunner(
  stack: UndoStack,
  /** Sends a step. Calls `answered` itself when there was nothing to send. */
  send: (step: HistoryStep) => void,
  /** Takes back a step that has not left yet. False when it has. */
  withdraw: (step: HistoryStep) => boolean,
): HistoryRunner {
  /** The unanswered steps of each entry, in the order they were asked. */
  const open = new Map<StackEntry, HistoryStep[]>()
  /** For an entry with steps under way: whether its change is in the files now. */
  const stands = new WeakMap<StackEntry, boolean>()
  /** And whether it will be if all of them work, which is where the stack has it. */
  const asked = new WeakMap<StackEntry, boolean>()

  const request = (direction: HistoryStep['direction']): void => {
    const entry = stack[direction]()
    if (!entry) return
    const step: HistoryStep = { entry, direction }
    const steps = open.get(entry)
    if (steps) steps.push(step)
    else {
      open.set(entry, [step])
      stands.set(entry, direction === 'undo')
    }
    asked.set(entry, direction === 'redo')
    send(step)
  }

  return {
    request,
    skip(edit, file) {
      const { entry } = edit
      const steps = entry && open.get(entry)
      // On several pages the rest of it did change something.
      if (!entry || !steps || entry.files.size > 1) return edit.drop(file)
      const undone = stack.next === entry
      if (!steps.every(withdraw)) return
      open.delete(entry)
      edit.drop(file)
      if (undone) request('undo')
    },
    answered(step, written) {
      const { entry, direction } = step
      const steps = open.get(entry)
      const at = steps?.indexOf(step) ?? -1
      if (!steps || at === -1) return
      steps.splice(at, 1)
      if (written) stands.set(entry, direction === 'redo')
      else {
        const next = steps[at]
        const pointless = next && (next.direction === 'redo') === stands.get(entry)
        if (pointless && withdraw(next)) steps.splice(steps.indexOf(next), 1)
      }
      if (steps.length) return
      open.delete(entry)
      // Nothing more is asked of it, so its place follows from the files.
      const stood = stands.get(entry)!
      if (stood !== asked.get(entry)) stack.putBack(entry, stood)
    },
  }
}
