import { describe, expect, it } from 'vitest'
import { SceneGraph, type NodeType, type SceneNode } from '@open-pencil/scene-graph'

import { containerAround, hitAt, type HitScope } from '../src/canvas-hit'
import { containerChainAt } from '../src/drop-target'

const FILL = [
  {
    type: 'SOLID' as const,
    color: { r: 1, g: 0, b: 0, a: 1 },
    opacity: 1,
    visible: true,
  },
]

/**
 * A screen holding a card holding a label, a group of two shapes, and an
 * instance with a label in it — one of each kind a click treats differently.
 */
function build(): HitScope {
  const graph = new SceneGraph()
  const page = graph.getPages()[0]!.id
  const add = (id: string, type: NodeType, parent: string, box: Partial<SceneNode>): void => {
    graph.createNodeWithId(id, type, parent, { name: id, fills: FILL, ...box })
  }
  add('screen', 'FRAME', page, { width: 400, height: 400 })
  add('card', 'FRAME', 'screen', { x: 20, y: 20, width: 200, height: 100 })
  add('label', 'TEXT', 'card', { x: 10, y: 10, width: 50, height: 20, text: 'Hi' })
  add('group', 'GROUP', 'screen', { x: 20, y: 200, width: 100, height: 40, fills: [] })
  add('dot', 'RECTANGLE', 'group', { width: 40, height: 40 })
  add('chip', 'INSTANCE', 'screen', { x: 200, y: 200, width: 80, height: 30 })
  add('chip/label', 'TEXT', 'chip', { x: 5, y: 5, width: 40, height: 20, text: 'Chip' })
  return { graph, currentPageId: page, enteredContainerId: null }
}

const at = (scope: HitScope, x: number, y: number, deep = false): string | null =>
  hitAt(scope, x, y, deep)?.id ?? null

describe('what a click on the canvas lands on', () => {
  it('reaches through frames to the layer under the pointer, whatever is selected', () => {
    const scope = build()
    expect(at(scope, 35, 35)).toBe('label')
    expect(at(scope, 150, 100)).toBe('card')
    expect(at(scope, 390, 390)).toBe('screen')
    expect(at(scope, 500, 500)).toBeNull()
  })

  it('stops at a group and at an instance unless asked to go deep', () => {
    const scope = build()
    expect(at(scope, 30, 210)).toBe('group')
    expect(at(scope, 30, 210, true)).toBe('dot')
    expect(at(scope, 210, 210)).toBe('chip')
    expect(at(scope, 210, 210, true)).toBe('chip/label')
  })

  it('looks only inside the container the author has stepped into', () => {
    const scope = { ...build(), enteredContainerId: 'group' }
    expect(at(scope, 30, 210)).toBe('dot')
    expect(at(scope, 35, 35)).toBeNull()
  })

  it('falls back to the page when the stepped-into container is gone', () => {
    expect(at({ ...build(), enteredContainerId: 'deleted' }, 35, 35)).toBe('label')
  })

  it('steps out one container at a time', () => {
    const scope = build()
    expect(containerAround({ ...scope, enteredContainerId: 'card' })).toBe('screen')
    expect(containerAround({ ...scope, enteredContainerId: 'screen' })).toBeNull()
    expect(containerAround(scope)).toBeNull()
  })
})

describe('the containers a drop is offered', () => {
  const chain = (x: number, y: number, dragged = ''): string[] => {
    const { graph, currentPageId } = build()
    return containerChainAt(graph, currentPageId, { x, y }, dragged)
  }

  it('lists them innermost first, ending at the page', () => {
    expect(chain(35, 35).slice(0, -1)).toEqual(['card', 'screen'])
    expect(chain(30, 210).slice(0, -1)).toEqual(['group', 'screen'])
    expect(chain(900, 900)).toHaveLength(1)
  })

  it('never offers the dragged layer or anything inside it', () => {
    expect(chain(35, 35, 'card').slice(0, -1)).toEqual(['screen'])
  })
})
