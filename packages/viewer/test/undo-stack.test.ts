import { describe, expect, it } from 'vitest'
import type { UidxPatch } from '@uidx/format'
import {
  createHistoryRunner,
  type HistoryStep,
  createUndoStack,
  historyBatches,
  type StackEntry,
  type UndoStack,
} from '../src/undo-stack'

const set = (value: boolean): UidxPatch => ({ op: 'set', address: 'a', prop: 'visible', value })

describe('createUndoStack (spec §5)', () => {
  it('undo returns the top entry and moves it to redo; redo brings it back', () => {
    const stack = createUndoStack()
    stack.authorStep('Hide a').add('p.uidx', [set(false)], [set(true)])
    expect(stack.canUndo).toBe(true)
    const entry = stack.undo()!
    expect(entry.files.get('p.uidx')!.inverse).toEqual([set(true)])
    expect(stack.canUndo).toBe(false)
    expect(stack.canRedo).toBe(true)
    expect(stack.redo()!.files.get('p.uidx')!.forward).toEqual([set(false)])
    expect(stack.canRedo).toBe(false)
    expect(stack.undo()).not.toBeNull()
    expect(stack.undo()).toBeNull()
  })

  it('a new entry clears redo', () => {
    const stack = createUndoStack()
    stack.authorStep('one').add('p.uidx', [set(false)], [set(true)])
    stack.undo()
    stack.pushExternal('p.uidx', [set(false)], [set(true)], 'h1')
    expect(stack.canRedo).toBe(false)
  })

  it('external entries are labelled, carry their hash, and say when there is nothing to undo', () => {
    const stack = createUndoStack()
    stack.pushExternal('p.uidx', [set(false)], [set(true)], 'h1')
    stack.pushExternal('q.uidx', [], [], 'h2')
    expect(stack.entries[0]).toMatchObject({ origin: 'external', hashes: ['h1'] })
    expect(stack.entries[1]!.label).toMatch(/nothing to undo/)
  })

  it('attributeTurn merges the run of external entries a turn wrote into one entry', () => {
    const stack = createUndoStack()
    stack.authorStep('mine').add('p.uidx', [set(false)], [set(true)])
    stack.pushExternal('p.uidx', [set(true)], [set(false)], 'h1')
    stack.pushExternal('q.uidx', [set(false)], [set(true)], 'h2')
    stack.pushExternal('p.uidx', [set(false)], [set(true)], 'h9') // somebody else's
    stack.attributeTurn('t1', ['h1', 'h2'])
    expect(stack.entries.map((e) => e.origin)).toEqual(['author', { turn: 't1' }, 'external'])
    const turn = stack.entries[1]!
    expect([...turn.files.keys()].sort()).toEqual(['p.uidx', 'q.uidx'])
    expect(turn.hashes).toEqual(['h1', 'h2'])
  })

  it('a turn entry with two revisions on one file appends forward and prepends inverse', () => {
    const stack = createUndoStack()
    stack.pushExternal('p.uidx', [set(true)], [set(false)], 'h1')
    stack.pushExternal('p.uidx', [set(false)], [set(true)], 'h2')
    stack.attributeTurn('t1', ['h1', 'h2'])
    const entry = stack.undo()!
    expect(entry.files.get('p.uidx')!.forward).toEqual([set(true), set(false)])
    expect(entry.files.get('p.uidx')!.inverse).toEqual([set(true), set(false)])
  })

  it('attributeTurn with no matching entries changes nothing', () => {
    const stack = createUndoStack()
    stack.pushExternal('p.uidx', [set(true)], [set(false)], 'h1')
    const v = stack.version
    stack.attributeTurn('t1', ['zzz'])
    expect(stack.version).toBe(v)
    expect(stack.entries).toHaveLength(1)
  })
})

describe('one author action over several pages (issue #99)', () => {
  /** A token delete: the pages that used it, then the page that declares it. */
  const deleteToken = () => {
    const stack = createUndoStack()
    const step = stack.authorStep('remove-node')
    for (const file of ['a.uidx', 'b.uidx', 'tokens.uidx'])
      step.add(file, [set(false)], [set(true)])
    return { stack, step }
  }

  it('is one undo, which starts with the page written last', () => {
    const { stack } = deleteToken()
    expect(stack.entries).toHaveLength(1)
    const entry = stack.undo()!
    expect(historyBatches(entry, 'undo', 'a.uidx')).toEqual([
      ['tokens.uidx', [set(true)]],
      ['b.uidx', [set(true)]],
      ['a.uidx', [set(true)]],
    ])
    expect(stack.canUndo).toBe(false)
  })

  it('is one redo, in the order it was made', () => {
    const { stack } = deleteToken()
    stack.undo()
    const batches = historyBatches(stack.redo()!, 'redo', 'a.uidx')
    expect(batches.map(([file]) => file)).toEqual(['a.uidx', 'b.uidx', 'tokens.uidx'])
    expect(batches[0]![1]).toEqual([set(false)])
    expect(stack.canRedo).toBe(false)
  })

  it('leaves out a page that refused its part, and goes away when all of them did', () => {
    const { stack, step } = deleteToken()
    step.drop('b.uidx')
    expect([...stack.entries[0]!.files.keys()]).toEqual(['a.uidx', 'tokens.uidx'])
    step.drop('a.uidx')
    step.drop('tokens.uidx')
    expect(stack.canUndo).toBe(false)
  })

  it('takes in a page confirmed later, unless the step was undone meanwhile', () => {
    const { stack, step } = deleteToken()
    step.add('late.uidx', [set(false)], [set(true)])
    expect(stack.entries).toHaveLength(1)
    stack.undo()
    step.add('later.uidx', [set(false)], [set(true)])
    expect(stack.entries.map((e) => [...e.files.keys()])).toEqual([['later.uidx']])
  })

  it('keeps separate actions separate', () => {
    const stack = createUndoStack()
    stack.authorStep('one').add('p.uidx', [set(false)], [set(true)])
    stack.authorStep('two').add('p.uidx', [set(true)], [set(false)])
    expect(stack.entries).toHaveLength(2)
  })

  it('leaves the open page for last when another writer made the change', () => {
    const stack = createUndoStack()
    stack.pushExternal('a.uidx', [set(false)], [set(true)], 'h1')
    stack.pushExternal('b.uidx', [set(false)], [set(true)], 'h2')
    stack.attributeTurn('t1', ['h1', 'h2'])
    const batches = historyBatches(stack.undo()!, 'undo', 'a.uidx')
    expect(batches.map(([file]) => file)).toEqual(['b.uidx', 'a.uidx'])
  })

  it('is there to ask for again when another edit landed before the refusal', () => {
    const { stack } = deleteToken()
    const entry = stack.undo()!
    stack.pushExternal('a.uidx', [set(false)], [set(true)], 'h1')
    stack.putBack(entry, true)
    expect(stack.undo()).toBe(entry)
    stack.redo()
    stack.undo()
    expect(stack.undo()?.origin).toBe('external')

    stack.redo()
    const redone = stack.redo()!
    expect(redone).toBe(entry)
    stack.pushExternal('a.uidx', [set(false)], [set(true)], 'h2')
    stack.putBack(redone, false)
    expect(stack.redo()).toBe(entry)
  })

  it('keeps the order of several refused at once', () => {
    const stack = createUndoStack()
    for (const name of ['one', 'two', 'three'])
      stack.authorStep(name).add('p.uidx', [set(false)], [set(true)])
    const [three, two] = [stack.undo()!, stack.undo()!]
    stack.putBack(three, true)
    stack.putBack(two, true)
    expect(stack.entries.map((e) => e.label)).toEqual(['one', 'two', 'three'])
    // And one refused later goes above what came back before it.
    stack.authorStep('four').add('p.uidx', [set(false)], [set(true)])
    stack.putBack(stack.undo()!, true)
    expect(stack.entries.map((e) => e.label)).toEqual(['one', 'two', 'three', 'four'])
  })
})

describe('the history runner', () => {
  const setup = (...labels: string[]) => {
    const stack = createUndoStack()
    for (const label of labels) stack.authorStep(label).add('p.uidx', [set(false)], [set(true)])
    const sent: HistoryStep[] = []
    const log: string[] = []
    const name = (s: HistoryStep) => `${s.direction} ${s.entry.label}`
    const runner = createHistoryRunner(
      stack,
      (step) => {
        sent.push(step)
        log.push(name(step))
      },
      (step) => log.push(`not ${name(step)}`) > 0,
    )
    return { stack, runner, sent, log: () => log }
  }

  it('leaves an entry where it was when undoing or redoing it wrote nothing', () => {
    const { stack, runner, sent, log } = setup('one')
    runner.request('undo')
    runner.answered(sent[0]!, false)
    expect([stack.canUndo, stack.canRedo]).toEqual([true, false])
    runner.request('undo')
    runner.answered(sent[1]!, true)
    runner.request('redo')
    runner.answered(sent[2]!, false)
    expect([stack.canUndo, stack.canRedo]).toEqual([false, true])
    expect(log()).toEqual(['undo one', 'undo one', 'redo one'])
  })

  it('sends every step at once, so later edits stay behind it', () => {
    const { runner, log } = setup('one', 'two')
    for (const direction of ['undo', 'undo', 'redo'] as const) runner.request(direction)
    expect(log()).toEqual(['undo two', 'undo one', 'redo one'])
  })

  it('takes back the redo of an undo that was refused', () => {
    const { stack, runner, sent, log } = setup('one')
    runner.request('undo')
    runner.request('redo')
    stack.authorStep('later').add('p.uidx', [set(false)], [set(true)])
    runner.answered(sent[0]!, false)
    expect(log()).toEqual(['undo one', 'redo one', 'not redo one'])
    expect(stack.entries.map((e) => e.label)).toEqual(['one', 'later'])
  })

  it('keeps the redo of an undo that worked', () => {
    const { stack, runner, sent, log } = setup('one')
    runner.request('undo')
    runner.request('redo')
    runner.answered(sent[0]!, true)
    runner.answered(sent[1]!, false)
    expect(log()).toEqual(['undo one', 'redo one'])
    expect([stack.canUndo, stack.canRedo]).toEqual([false, true])
  })

  it('ends where a third press asked when the first was refused', () => {
    const { stack, runner, sent, log } = setup('one')
    for (const direction of ['undo', 'redo', 'undo'] as const) runner.request(direction)
    runner.answered(sent[0]!, false)
    expect(log().slice(3)).toEqual(['not undo one', 'not redo one', 'undo one'])
    runner.answered(sent[3]!, true)
    expect([stack.canUndo, stack.canRedo]).toEqual([false, true])
  })

  it('puts a refused undo back below what the author did since', () => {
    const { stack, runner, sent } = setup('one')
    runner.request('undo')
    stack.authorStep('later').add('p.uidx', [set(false)], [set(true)])
    runner.answered(sent[0]!, false)
    expect(stack.entries.map((e) => e.label)).toEqual(['one', 'later'])
  })

  it('leaves nothing to redo after a newer edit, though the redo was refused late', () => {
    const { stack, runner, sent } = setup('one')
    runner.request('undo')
    runner.answered(sent[0]!, true)
    runner.request('redo')
    stack.authorStep('later').add('p.uidx', [set(false)], [set(true)])
    runner.answered(sent[1]!, false)
    expect(stack.entries.map((e) => e.label)).toEqual(['later'])
    expect(stack.canRedo).toBe(false)
  })

  it('undoes to what the page was when the edit landed', () => {
    const stack = createUndoStack()
    const step = stack.authorStep('one')
    expect(step.correct('p.uidx', [])).toBeNull()
    step.add('p.uidx', [set(false)], [set(true)])
    const entry = stack.undo()!
    const inverse = [{ ...set(true), prop: 'locked' }]
    expect(step.correct('p.uidx', inverse)).toBe(entry)
    expect(entry.files.get('p.uidx')).toEqual({ forward: [set(false)], inverse })
  })

  it('undoes the change before an edit that changed nothing', () => {
    const { stack, runner, log } = setup('one')
    const same = stack.authorStep('same')
    same.add('p.uidx', [set(false)], [set(false)])
    runner.request('undo')
    runner.drop(same, 'p.uidx', true)
    expect(log()).toEqual(['undo same', 'not undo same', 'undo one'])
    expect([stack.canUndo, stack.redo()?.label]).toEqual([false, 'one'])
  })

  it('forgets an edit that changed nothing when nothing was asked of it', () => {
    const { stack, runner, log } = setup('one')
    const same = stack.authorStep('same')
    same.add('p.uidx', [set(false)], [set(false)])
    runner.drop(same, 'p.uidx', true)
    expect(log()).toEqual([])
    expect(stack.entries.map((e) => e.label)).toEqual(['one'])
  })

  it('undoes nothing else when the author went on', () => {
    const { stack, runner, log } = setup('one')
    const same = stack.authorStep('same')
    same.add('p.uidx', [set(false)], [set(false)])
    runner.request('undo')
    stack.authorStep('later').add('p.uidx', [set(false)], [set(true)])
    runner.drop(same, 'p.uidx', true)
    expect(log()).toEqual(['undo same', 'not undo same'])
    expect(stack.entries.map((e) => e.label)).toEqual(['one', 'later'])
  })

  const labels = (entries: readonly StackEntry[]) => entries.map((e) => e.label)
  /** What is left to redo, in the order the key brings it back. */
  const redos = (stack: UndoStack) => {
    const out: string[] = []
    for (let entry = stack.redo(); entry; entry = stack.redo()) out.push(entry.label)
    return out
  }

  it('asks the waiting keys again when an undo was refused and an edit was no edit', () => {
    const { stack, runner, sent, log } = setup('one', 'first')
    runner.request('undo')
    const same = stack.authorStep('same')
    same.add('p.uidx', [set(false)], [set(false)])
    runner.request('undo')
    runner.request('undo')
    expect(log()).toEqual(['undo first', 'undo same', 'undo one'])
    runner.answered(sent[0]!, false)
    expect(log().slice(-2)).toEqual(['undo same', 'undo first'])
    runner.drop(same, 'p.uidx', true)
    expect(log().slice(-2)).toEqual(['undo first', 'undo one'])
    for (const step of sent.slice(-2)) runner.answered(step, true)
    expect(labels(stack.entries)).toEqual([])
    expect(redos(stack)).toEqual(['one', 'first'])
  })

  it('asks for two undos and two redos again in the same order', () => {
    const { stack, runner, sent, log } = setup('one', 'first')
    const same = stack.authorStep('same')
    same.add('p.uidx', [set(false)], [set(false)])
    for (const direction of ['undo', 'undo', 'redo', 'redo'] as const) runner.request(direction)
    runner.drop(same, 'p.uidx', true)
    expect(log().slice(-4)).toEqual(['undo first', 'undo one', 'redo one', 'redo first'])
    for (const step of sent.slice(-4)) runner.answered(step, true)
    expect(labels(stack.entries)).toEqual(['one', 'first'])
    expect(stack.canRedo).toBe(false)
  })

  it('never undoes an older change from under one whose undo was refused', () => {
    const { stack, runner, sent, log } = setup('one', 'two')
    runner.request('undo')
    runner.request('undo')
    runner.answered(sent[0]!, false)
    expect(log()).toEqual(['undo two', 'undo one', 'not undo one', 'undo two'])
    runner.answered(sent[2]!, true)
    expect(labels(stack.entries)).toEqual(['one'])
    expect(redos(stack)).toEqual(['two'])
  })

  it('never redoes a newer change on top of one whose redo was refused', () => {
    const { stack, runner, sent } = setup('one', 'two')
    runner.request('undo')
    runner.request('undo')
    for (const step of sent.slice(0, 2)) runner.answered(step, true)
    runner.request('redo')
    runner.request('redo')
    runner.answered(sent[2]!, false)
    expect(sent.at(-1)).toMatchObject({ direction: 'redo', entry: { label: 'one' } })
    runner.answered(sent.at(-1)!, true)
    expect(labels(stack.entries)).toEqual(['one'])
    expect(redos(stack)).toEqual(['two'])
  })

  it('takes the undo of a refused edit as done, and nothing older with it', () => {
    const { stack, runner, log } = setup('one', 'two')
    const edit = stack.authorStep('refused')
    edit.add('p.uidx', [set(false)], [set(true)])
    runner.request('undo')
    runner.request('undo')
    runner.drop(edit, 'p.uidx', false)
    expect(log().slice(-1)).toEqual(['undo two'])
    expect(labels(stack.entries)).toEqual(['one'])
  })

  it('leaves a step that was sent already, on another page', () => {
    const stack = createUndoStack()
    for (const label of ['one', 'two'])
      stack.authorStep(label).add(`${label}.uidx`, [set(false)], [set(true)])
    const sent: HistoryStep[] = []
    const runner = createHistoryRunner(
      stack,
      (step) => sent.push(step),
      () => false,
    )
    runner.request('undo')
    runner.request('undo')
    runner.answered(sent[0]!, false)
    runner.answered(sent[1]!, true)
    expect(sent).toHaveLength(2)
    expect(labels(stack.entries)).toEqual(['two'])
    expect(redos(stack)).toEqual(['one'])
  })

  it('keeps the pages an edit did change', () => {
    const { stack, runner, log } = setup()
    const edit = stack.authorStep('two pages')
    edit.add('a.uidx', [set(false)], [set(false)])
    edit.add('b.uidx', [set(false)], [set(true)])
    runner.request('undo')
    runner.drop(edit, 'a.uidx', true)
    expect(log()).toEqual(['undo two pages'])
    expect([...stack.redo()!.files.keys()]).toEqual(['b.uidx'])
  })

  it('does not bring back an edit that was refused itself', () => {
    const stack = createUndoStack()
    const edit = stack.authorStep('one')
    edit.add('p.uidx', [set(false)], [set(true)])
    const sent: HistoryStep[] = []
    const runner = createHistoryRunner(
      stack,
      (step) => sent.push(step),
      () => false,
    )
    runner.request('undo')
    edit.drop('p.uidx')
    runner.answered(sent[0]!, false)
    expect([stack.canUndo, stack.canRedo]).toEqual([false, false])
  })
})
