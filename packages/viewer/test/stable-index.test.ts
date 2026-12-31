import { describe, expect, it } from 'vitest'

import { stableList, stableMap } from '../src/stable-index'

describe('an index rebuilt from unchanged pages', () => {
  const button = { name: 'Button' }
  const card = { name: 'Card' }

  it('keeps the map it had, so nothing downstream redraws', () => {
    const before = new Map([['Button', button]])
    expect(stableMap(before, new Map([['Button', button]]))).toBe(before)
  })

  it('takes the new map when a definition was edited, added or removed', () => {
    const before = new Map([['Button', button]])
    const edited = new Map([['Button', { name: 'Button' }]])
    const added = new Map([
      ['Button', button],
      ['Card', card],
    ])
    expect(stableMap(before, edited)).toBe(edited)
    expect(stableMap(before, added)).toBe(added)
    expect(stableMap(added, before)).toBe(before)
    expect(stableMap(undefined, before)).toBe(before)
  })

  it('does the same for a list, where order counts', () => {
    const before = [button, card]
    const swapped = [card, button]
    expect(stableList(before, [button, card])).toBe(before)
    expect(stableList(before, swapped)).toBe(swapped)
  })
})
