import { describe, expect, it } from 'vitest'
import type { UidxPatch } from '@uidx/format'
import { createUndoStack, historyBatches } from '../src/undo-stack'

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

  it('goes back where it was when undoing or redoing it wrote nothing', () => {
    const { stack } = deleteToken()
    const entry = stack.undo()!
    stack.putBack(entry)
    expect([stack.canUndo, stack.canRedo]).toEqual([true, false])
    expect(stack.undo()).toBe(entry)
    expect(stack.redo()).toBe(entry)
    stack.putBack(entry)
    expect([stack.canUndo, stack.canRedo]).toEqual([false, true])
  })

  it('is there to ask for again when another edit landed before the refusal', () => {
    const { stack } = deleteToken()
    const entry = stack.undo()!
    stack.pushExternal('a.uidx', [set(false)], [set(true)], 'h1')
    stack.putBack(entry)
    expect(stack.undo()).toBe(entry)
    stack.redo()
    stack.undo()
    expect(stack.undo()?.origin).toBe('external')

    stack.redo()
    const redone = stack.redo()!
    expect(redone).toBe(entry)
    stack.pushExternal('a.uidx', [set(false)], [set(true)], 'h2')
    stack.putBack(redone)
    expect(stack.redo()).toBe(entry)
  })

  it('keeps the order of several refused at once', () => {
    const stack = createUndoStack()
    for (const name of ['one', 'two', 'three'])
      stack.authorStep(name).add('p.uidx', [set(false)], [set(true)])
    const [three, two] = [stack.undo()!, stack.undo()!]
    stack.putBack(three)
    stack.putBack(two)
    expect(stack.entries.map((e) => e.label)).toEqual(['one', 'two', 'three'])
    // And one refused later goes above what came back before it.
    stack.authorStep('four').add('p.uidx', [set(false)], [set(true)])
    stack.putBack(stack.undo()!)
    expect(stack.entries.map((e) => e.label)).toEqual(['one', 'two', 'three', 'four'])
  })
})
