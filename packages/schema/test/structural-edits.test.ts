import { afterEach, describe, expect, it } from 'vitest'
import { applyPatchesIncremental, parseOrThrow, type UidxPatch } from '@uidx/format'
import { getTextMeasurer, setTextMeasurer } from '@open-pencil/core/layout'
import { applyChanges, diffDocuments, toSceneGraph } from '../src/index.js'

const PAGE = parseOrThrow(`---
id: demo
---

## Visual Contract

<Page>
  <Component name="Chip" props={{ label: { type: 'TEXT', default: 'Chip' } }}>
    <Frame name="row" layoutMode="HORIZONTAL" itemSpacing={4}>
      <Text name="label" characters="{label}" />
      <Rectangle name="dot" width={8} height={8} />
    </Frame>
  </Component>
  <Rectangle name="rule" x={0} y={10} width={90} height={1} />
  <Frame name="list" layoutMode="VERTICAL" itemSpacing={8} x={200}>
    <Rectangle name="a" width={90} height={20} />
    <Rectangle name="b" width={50} height={30} />
    <Instance name="chip" component="Chip" props={{ label: 'One' }} />
  </Frame>
  <Frame name="board" width={300} height={200} x={600}>
    <Text name="free" characters="Free" x={5} y={5} />
    <Instance name="chip" component="Chip" x={40} y={40} />
  </Frame>
  <Instance name="loose" component="Chip" x={900} />
</Page>
`)

const component = PAGE.tree.children[0]!
const options = { resolveComponent: (name: string) => (name === 'Chip' ? component : undefined) }

/**
 * The whole scene: every node, in order, with its geometry and look. Without the
 * engine's own log of which fields were ever written.
 */
function picture({ graph, rootId, addresses }: ReturnType<typeof toSceneGraph>): unknown {
  const walk = (id: string): unknown => {
    const { childIds, parentId, ...own } = structuredClone(graph.getNode(id)!)
    delete (own as { source?: unknown }).source
    return {
      ...own,
      parentId: parentId === rootId ? 'page' : parentId,
      address: addresses.addressOf(id),
      children: childIds.map(walk),
    }
  }
  return graph.getNode(rootId)!.childIds.map(walk)
}

function edit(patches: UidxPatch[]) {
  const scene = toSceneGraph(PAGE, options)
  const next = applyPatchesIncremental(PAGE, patches).doc
  const changes = diffDocuments(PAGE, next)
  expect(changes).not.toBeNull()
  const applied = applyChanges(scene, changes!, options)
  expect(picture(scene)).toEqual(picture(toSceneGraph(next, options)))
  return { scene, changes: changes!, applied }
}

const chip = { element: 'Instance', attrs: { name: 'new', component: 'Chip', x: 9 } } as const

describe('a node added, removed or moved leaves the scene a rebuild would', () => {
  const cases: [string, UidxPatch[]][] = [
    [
      'add a shape first',
      [
        {
          op: 'insert-node',
          parent: '',
          index: 0,
          node: { element: 'Rectangle', attrs: { name: 'n', width: 5, height: 5 } },
        },
      ],
    ],
    ['add an instance to the page', [{ op: 'insert-node', parent: '', index: 2, node: chip }]],
    ['add an instance to a list', [{ op: 'insert-node', parent: 'list', index: 1, node: chip }]],
    [
      'add a frame holding an instance',
      [
        {
          op: 'insert-node',
          parent: '',
          index: 9,
          node: {
            element: 'Frame',
            attrs: { name: 'f', layoutMode: 'VERTICAL' },
            children: [chip],
          },
        },
      ],
    ],
    ['delete a shape', [{ op: 'remove-node', address: 'rule' }]],
    ['delete an instance', [{ op: 'remove-node', address: 'loose' }]],
    ['delete a frame holding an instance', [{ op: 'remove-node', address: 'board' }]],
    ['delete from a list', [{ op: 'remove-node', address: 'list#a' }]],
    ['delete an instance from a list', [{ op: 'remove-node', address: 'list#chip' }]],
    ['reorder the page', [{ op: 'move-node', address: 'loose', newParent: '', index: 0 }]],
    ['reorder a list', [{ op: 'move-node', address: 'list#b', newParent: 'list', index: 0 }]],
    ['move into a list', [{ op: 'move-node', address: 'rule', newParent: 'list', index: 1 }]],
    [
      'move an instance out of a list',
      [{ op: 'move-node', address: 'list#chip', newParent: '', index: 1 }],
    ],
  ]
  it.each(cases)('%s', (_, patches) => {
    edit(patches)
  })

  it('still rebuilds when a component arrives or leaves', () => {
    const next = applyPatchesIncremental(PAGE, [{ op: 'remove-node', address: 'Chip' }]).doc
    expect(diffDocuments(PAGE, next)).toBeNull()
    expect(diffDocuments(next, PAGE)).toBeNull()
  })
})

describe('what it does not lay out', () => {
  const original = getTextMeasurer()
  afterEach(() => setTextMeasurer(original))

  it.each([
    [
      'adding',
      {
        op: 'insert-node',
        parent: '',
        index: 0,
        node: { element: 'Rectangle', attrs: { name: 'n' } },
      },
    ],
    ['deleting', { op: 'remove-node', address: 'rule' }],
    ['reordering', { op: 'move-node', address: 'loose', newParent: '', index: 0 }],
  ] as [string, UidxPatch][])('%s on the page measures no other frame', (_, patch) => {
    const scene = toSceneGraph(PAGE, options)
    const next = applyPatchesIncremental(PAGE, [patch]).doc
    let asked = 0
    setTextMeasurer(() => {
      asked += 1
      return { width: 10, height: 10 }
    })
    applyChanges(scene, diffDocuments(PAGE, next)!, options)
    expect(asked).toBe(0)
  })
})

it('says when an inserted text could only be estimated', () => {
  const original = getTextMeasurer()
  setTextMeasurer(() => null)
  try {
    const { applied } = edit([{ op: 'insert-node', parent: '', index: 0, node: chip }])
    expect(applied.unmeasuredText).toBeGreaterThan(0)
  } finally {
    setTextMeasurer(original)
  }
})
