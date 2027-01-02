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
  /** Undoes what the last `undo()` or `redo()` of the entry did to the stack. */
  takeBack(entry: StackEntry, direction: 'undo' | 'redo'): void
  /** Counts entries, undos and redos, so that one can be told to be the older. */
  readonly time: number
  /** When the author last made an edit. */
  readonly lastEdit: number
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
  let time = 0
  let lastEdit = 0
  /** When each entry was made, which is the order of both lists. */
  const made = new WeakMap<StackEntry, number>()
  /** When each entry was last undone or redone. */
  const taken = new WeakMap<StackEntry, number>()
  const version = shallowRef(0)
  const bump = (): void => {
    version.value += 1
  }

  const push = (entry: StackEntry): void => {
    made.set(entry, ++time)
    if (entry.origin === 'author') lastEdit = time
    past.push(entry)
    if (past.length > MAX_ENTRIES) past.shift()
    future.length = 0
    bump()
  }

  const remove = (entry: StackEntry): void => {
    for (const list of [past, future]) {
      const at = list.indexOf(entry)
      if (at !== -1) list.splice(at, 1)
    }
    bump()
  }

  /** Moves an entry to its place by age: newest last in `past`, first in `future`. */
  const place = (
    entry: StackEntry,
    to: StackEntry[],
    passes: (other: StackEntry) => boolean = () => true,
  ): void => {
    remove(entry)
    const nearer = (other: StackEntry): boolean =>
      to === past ? made.get(other)! > made.get(entry)! : made.get(other)! < made.get(entry)!
    let at = to.length
    while (at > 0 && nearer(to[at - 1]!) && passes(to[at - 1]!)) at -= 1
    to.splice(at, 0, entry)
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
          remove(entry)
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
      made.set(merged, made.get(run.at(-1)!)!)
      past.splice(start, run.length, merged)
      bump()
    },
    undo() {
      const entry = past.pop() ?? null
      if (entry) {
        taken.set(entry, ++time)
        future.push(entry)
        bump()
      }
      return entry
    },
    redo() {
      const entry = future.pop() ?? null
      if (entry) {
        taken.set(entry, ++time)
        past.push(entry)
        bump()
      }
      return entry
    },
    putBack(entry, stands) {
      const asked = taken.get(entry) ?? 0
      // An edit that was refused itself has left nothing to undo. And a new edit
      // by the author ends what could be redone before it, also when the redo
      // was still under way.
      if (!entry.files.size || (!stands && lastEdit > asked)) return remove(entry)
      // Above somebody else's edit that landed in the meantime: the key that
      // asked for it should find it.
      const arrived = (other: StackEntry): boolean =>
        other.origin !== 'author' && made.get(other)! > asked
      place(entry, stands ? past : future, (other) => !arrived(other))
    },
    takeBack(entry, direction) {
      place(entry, direction === 'undo' ? past : future)
    },
    get time() {
      return time
    },
    get lastEdit() {
      return lastEdit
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
   * One page of an edit changed nothing, and with its last page the edit leaves
   * the history. An undo of it may be waiting. When the edit was refused, that
   * undo has what it wanted. When the page already said the same (`same`), the
   * author saw no edit, so the undo is meant for the change before it.
   */
  drop(edit: AuthorStep, file: string, same: boolean): void
  /** Call once per step that was sent. `written` is false when it changed nothing. */
  answered(step: HistoryStep, written: boolean): void
}

/**
 * Keeps the stack true to the files while undos and redos are under way.
 *
 * Every step is sent at once, so that it keeps its place among the edits made
 * before and after it. What it was sent for can turn out wrong: an undo before
 * it was refused, or the edit it undoes changed nothing. The steps behind it
 * then point at the wrong entries. They still wait for the same page, so they
 * are withdrawn, and the same keys are asked again of the history as it is.
 */
export function createHistoryRunner(
  stack: UndoStack,
  /** Sends a step. Calls `answered` itself when there was nothing to send. */
  send: (step: HistoryStep) => void,
  /** Takes back a step that has not left yet. False when it has. */
  withdraw: (step: HistoryStep) => boolean,
): HistoryRunner {
  type Direction = HistoryStep['direction']
  type Step = HistoryStep & { at: number }
  /** The unanswered steps, in the order they were asked. */
  const open: Step[] = []
  /** For an entry with steps under way: whether its change is in the files now. */
  const stands = new WeakMap<StackEntry, boolean>()
  /** And whether it will be if all of them work, which is where the stack has it. */
  const asked = new WeakMap<StackEntry, boolean>()

  const busy = (entry: StackEntry): boolean => open.some((step) => step.entry === entry)

  const request = (direction: Direction): void => {
    const entry = stack[direction]()
    if (!entry) return
    if (!busy(entry)) stands.set(entry, direction === 'undo')
    asked.set(entry, direction === 'redo')
    const step: Step = { entry, direction, at: stack.time }
    open.push(step)
    send(step)
  }

  /** Once nothing more is asked of an entry, its place follows from the files. */
  const settle = (entry: StackEntry): void => {
    const stood = stands.get(entry)!
    if (!busy(entry) && stood !== asked.get(entry)) stack.putBack(entry, stood)
  }

  /** Withdraws those of the steps that still wait, and returns them. */
  const pull = (steps: readonly Step[]): Step[] => {
    const pulled: Step[] = []
    for (const step of [...steps].reverse()) {
      if (!withdraw(step)) continue
      open.splice(open.indexOf(step), 1)
      stack.takeBack(step.entry, step.direction)
      asked.set(step.entry, step.direction === 'undo')
      pulled.unshift(step)
    }
    return pulled
  }

  /** The step that asks for the opposite of one that came to nothing. */
  const answerTo = (direction: Direction, later: readonly Step[]): Step | undefined => {
    let depth = 0
    return later.find((step) => {
      if (step.direction === direction) depth += 1
      else if (depth-- === 0) return true
      return false
    })
  }

  /** Whether the author made an edit after these, which then may not pass it. */
  const overtaken = (steps: readonly Step[]): boolean =>
    steps.length > 0 && stack.lastEdit > steps[0]!.at

  /** Withdraws the entry's next step if it asks for what is already so. */
  const cancelNext = (entry: StackEntry): void => {
    const next = open.find((step) => step.entry === entry)
    if (next && (next.direction === 'redo') === stands.get(entry) && withdraw(next)) {
      open.splice(open.indexOf(next), 1)
    }
  }

  return {
    request,
    drop(edit, file, same) {
      const { entry } = edit
      const first = open.findIndex((step) => step.entry === entry)
      // On several pages the rest of it may have changed something.
      if (!entry || first === -1 || entry.files.size > 1) return edit.drop(file)
      const later = open.slice(first)
      if (overtaken(later)) {
        for (const step of later) {
          if (step.entry === entry && withdraw(step)) open.splice(open.indexOf(step), 1)
        }
        return edit.drop(file)
      }
      const undo = same ? undefined : later[0]
      const redo = undo && answerTo(undo.direction, later.slice(1))
      const pulled = pull(later)
      edit.drop(file)
      for (const step of pulled) if (step !== undo && step !== redo) request(step.direction)
    },
    answered(step, written) {
      const at = open.indexOf(step as Step)
      if (at === -1) return
      open.splice(at, 1)
      const { entry, direction } = step
      if (written) {
        stands.set(entry, direction === 'redo')
        return settle(entry)
      }
      const later = open.slice(at)
      if (overtaken(later)) {
        cancelNext(entry)
        return settle(entry)
      }
      const opposite = answerTo(direction, later)
      const pulled = pull(later)
      settle(entry)
      for (const other of pulled) if (other !== opposite) request(other.direction)
    },
  }
}
