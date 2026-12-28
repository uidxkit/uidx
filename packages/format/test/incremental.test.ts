import { largeDocument } from './large-document.js'
import { describe, expect, it } from 'vitest'
import {
  applyPatches,
  applyPatchesIncremental,
  assertOffsetInvariant,
  parseOrThrow,
  PatchError,
  type UidxNode,
  type UidxNodeSpec,
  type UidxPatch,
} from '../src/index.js'

const PAGE = `---
id: demo
---

## Core Intent

Some prose that the tree never touches.

## Visual Contract

<Page>
  <Component name="Chip" status="draft" variants={{ tone: ['quiet', 'loud'] }}>
    <Variant tone="quiet">
      <Frame name="root" layoutMode="HORIZONTAL" itemSpacing={4}>
        <Text name="label" characters="Hi" fontSize={12} />
        <Slot name="icon" />
      </Frame>
    </Variant>
    <Variant tone="loud">
      <Frame name="root" layoutMode="HORIZONTAL" itemSpacing={8}>
        <Text name="label" characters="HI" fontSize={14} />
      </Frame>
    </Variant>
  </Component>
  <Frame name="doc" layoutMode="VERTICAL">
    <Frame name="section" width={100} height={40}>
      <Rectangle name="rule" width={90} height={1} />
      <Rectangle name="cover" width={10} height={10} visible={true} />
    </Frame>
    <Instance name="chip" component="Chip" props={{ tone: 'loud' }} />
  </Frame>
</Page>
`

const TOKENS = `---
id: tokens
---

## Visual Contract

<Tokens>
  <Collection name="space" modes={['comfy', 'compact']}>
    <Variable name="sm" type="FLOAT">
      <Mode name="comfy" value={8} />
      <Mode name="compact" value={4} />
    </Variable>
  </Collection>
</Tokens>
`

/** Everything the tree records, so offsets and spans are compared too. */
const shape = (node: UidxNode): unknown => ({
  element: node.element,
  name: node.name,
  address: node.address,
  loc: node.loc,
  openTagLoc: node.openTagLoc,
  selfClosing: node.selfClosing,
  indent: node.indent,
  attrs: Object.fromEntries(
    Object.entries(node.attrs).map(([k, a]) => [
      k,
      { raw: a.raw, value: a.value, loc: a.loc, valueLoc: a.valueLoc },
    ]),
  ),
  children: node.children.map(shape),
})

function agrees(source: string, patches: UidxPatch[], expectFast = true): void {
  const doc = parseOrThrow(source)
  const result = applyPatchesIncremental(doc, patches)
  const full = parseOrThrow(applyPatches(source, patches).source)
  expect(result.doc.source).toBe(full.source)
  expect(result.doc.sourceHash).toBe(full.sourceHash)
  expect(shape(result.doc.tree)).toEqual(shape(full.tree))
  assertOffsetInvariant(result.doc)
  if (expectFast) expect(result.fellBack).toBe(false)
  // The input was not mutated.
  expect(shape(doc.tree)).toEqual(shape(parseOrThrow(source).tree))
}

describe('applyPatchesIncremental agrees with a full parse (spec §1)', () => {
  it('set on an inner node', () => {
    agrees(PAGE, [{ op: 'set', address: 'doc#section/cover', prop: 'visible', value: false }])
  })
  it('add and remove on inner nodes, in one batch', () => {
    agrees(PAGE, [
      { op: 'add', address: 'doc#section/rule', prop: 'opacity', value: 0.5 },
      { op: 'remove', address: 'doc#section/cover', prop: 'visible' },
    ])
  })
  it('a value that changes length shifts everything after it', () => {
    agrees(PAGE, [
      {
        op: 'set',
        address: 'Chip#tone=quiet/root/label',
        prop: 'characters',
        value: 'A much longer label',
      },
    ])
  })
  it('re-lowers the node for an attribute, the shaped parent for a rename', () => {
    const doc = parseOrThrow(PAGE)
    const result = applyPatchesIncremental(doc, [
      { op: 'set', address: 'Chip#tone=loud/root/label', prop: 'fontSize', value: 20 },
    ])
    expect(result.fellBack).toBe(false)
    // An attribute cannot change the variant's shape, so only the node is re-lowered.
    expect(result.changed).toEqual(['Chip#tone=loud/root/label'])
    agrees(PAGE, [{ op: 'set', address: 'Chip#tone=loud/root/label', prop: 'fontSize', value: 20 }])
    // A rename of the variant's only child re-lowers the variant, whose arity check reads it.
    const renamed = applyPatchesIncremental(doc, [
      { op: 'set', address: 'Chip#tone=loud/root', prop: 'name', value: 'box' },
    ])
    expect(renamed.changed).toEqual(['Chip#tone=loud'])
  })
  it('insert-node, remove-node and move-node', () => {
    agrees(PAGE, [
      {
        op: 'insert-node',
        parent: 'doc#section',
        index: 1,
        node: { element: 'Rectangle', attrs: { name: 'added', width: 3 } },
      },
    ])
    agrees(PAGE, [{ op: 'remove-node', address: 'doc#section/rule' }])
    agrees(PAGE, [{ op: 'move-node', address: 'doc#section/cover', newParent: 'doc', index: 0 }])
  })
  it('a rename', () => {
    agrees(PAGE, [{ op: 'set', address: 'doc#section/cover', prop: 'name', value: 'lid' }])
  })
  it('set-mode on a variable re-lowers the variable', () => {
    agrees(TOKENS, [{ op: 'set-mode', address: 'space#sm', mode: 'compact', value: 2 }])
  })
  it('a change on the root falls back to a full parse', () => {
    agrees(PAGE, [{ op: 'add', address: '', prop: 'modes', value: { space: 'compact' } }], false)
  })
  it('a rename onto a sibling name is refused like the full parse refuses it', () => {
    const doc = parseOrThrow(PAGE)
    expect(() =>
      applyPatchesIncremental(doc, [
        { op: 'set', address: 'doc#section/cover', prop: 'name', value: 'rule' },
      ]),
    ).toThrow(PatchError)
  })
  it('a no-op batch returns the same document', () => {
    const doc = parseOrThrow(PAGE)
    const result = applyPatchesIncremental(doc, [
      { op: 'set', address: 'doc#section/cover', prop: 'visible', value: true },
    ])
    expect(result.doc).toBe(doc)
    expect(result.changed).toEqual([])
  })
})

describe('the attribute fast path (no parse at all)', () => {
  it('set, add and remove on plain attributes, on one-line and multi-line tags', () => {
    agrees(PAGE, [{ op: 'set', address: 'doc#section/cover', prop: 'visible', value: false }])
    agrees(PAGE, [{ op: 'add', address: 'doc#section/cover', prop: 'opacity', value: 0.5 }])
    agrees(PAGE, [{ op: 'remove', address: 'doc#section/cover', prop: 'visible' }])
    agrees(PAGE, [{ op: 'set', address: 'Chip#tone=quiet/root', prop: 'itemSpacing', value: 12 }])
    agrees(PAGE, [{ op: 'add', address: 'Chip#tone=quiet/root', prop: 'cornerRadius', value: 3 }])
    agrees(PAGE, [
      {
        op: 'add',
        address: 'doc#section/rule',
        prop: 'fills',
        value: [{ type: 'SOLID', color: '#fff' }],
      },
    ])
  })
  it('a batch mixing plain attributes and a name change agrees too', () => {
    agrees(PAGE, [
      { op: 'set', address: 'doc#section/cover', prop: 'visible', value: false },
      { op: 'set', address: 'doc#section/rule', prop: 'name', value: 'line' },
      { op: 'add', address: 'doc#section', prop: 'opacity', value: 0.9 },
    ])
  })
  it('a move and a resize, where a node had the attribute and where it did not', () => {
    agrees(PAGE, [
      { op: 'set', address: 'doc#section/cover', prop: 'width', value: 1234 },
      { op: 'set', address: 'doc#section/cover', prop: 'height', value: 5.5 },
      { op: 'add', address: 'doc#section/cover', prop: 'x', value: -7 },
      { op: 'add', address: 'doc#section/cover', prop: 'y', value: 21 },
      { op: 'remove', address: 'doc#section/rule', prop: 'width' },
    ])
  })

  it('leaves a pinned node its checks when an offset comes or goes', () => {
    const pinned = PAGE.replace(
      'width={10} height={10}',
      "constraints={{ horizontal: 'MAX' }} right={4} width={10} height={10}",
    )
    agrees(pinned, [{ op: 'set', address: 'doc#section/cover', prop: 'width', value: 12 }])
    const patches: UidxPatch[] = [{ op: 'add', address: 'doc#section/cover', prop: 'x', value: 3 }]
    expect(() => applyPatches(pinned, patches)).toThrow(PatchError)
    expect(() => applyPatchesIncremental(parseOrThrow(pinned), patches)).toThrow(PatchError)
  })

  it('a multi-line tag keeps its later attributes in place', () => {
    const MULTI = PAGE.replace(
      '<Rectangle name="cover" width={10} height={10} visible={true} />',
      '<Rectangle\n        name="cover"\n        width={10}\n        height={10}\n        visible={true}\n      />',
    )
    agrees(MULTI, [{ op: 'add', address: 'doc#section/cover', prop: 'opacity', value: 0.5 }])
    agrees(MULTI, [{ op: 'remove', address: 'doc#section/cover', prop: 'visible' }])
    agrees(MULTI, [{ op: 'set', address: 'doc#section/cover', prop: 'visible', value: false }])
  })
})

describe('a node added, removed or moved parses that node alone', () => {
  const added = (name: string): UidxNodeSpec => ({
    element: 'Frame',
    attrs: { name, width: 3, height: 4 },
    children: [{ element: 'Text', attrs: { name: 'label', characters: 'New' } }],
  })
  const cases: [string, UidxPatch[]][] = [
    ['insert first', [{ op: 'insert-node', parent: '', index: 0, node: added('new') }]],
    ['insert between', [{ op: 'insert-node', parent: '', index: 1, node: added('new') }]],
    ['insert last', [{ op: 'insert-node', parent: '', index: 9, node: added('new') }]],
    [
      'insert without a name',
      [{ op: 'insert-node', parent: '', index: 9, node: { element: 'Rectangle', attrs: {} } }],
    ],
    ['remove first', [{ op: 'remove-node', address: 'Chip' }]],
    ['remove last', [{ op: 'remove-node', address: 'doc' }]],
    ['reorder', [{ op: 'move-node', address: 'doc', newParent: '', index: 0 }]],
    ['move in', [{ op: 'move-node', address: 'doc#section/rule', newParent: 'doc', index: 2 }]],
    ['move out', [{ op: 'move-node', address: 'doc#section', newParent: '', index: 0 }]],
    [
      'move into a component',
      [{ op: 'move-node', address: 'doc#section', newParent: 'Chip#tone=quiet/root', index: 1 }],
    ],
    [
      'move out of a component',
      [
        {
          op: 'move-node',
          address: 'Chip#tone=quiet/root/icon',
          newParent: 'Chip#tone=loud/root',
          index: 0,
        },
      ],
    ],
    [
      'add, move in, and empty the parent',
      [
        {
          op: 'insert-node',
          parent: '',
          index: 1,
          node: { element: 'Frame', attrs: { name: 'n' } },
        },
        { op: 'move-node', address: 'doc#section/rule', newParent: 'n', index: 0 },
        { op: 'move-node', address: 'doc#section/cover', newParent: 'n', index: 0 },
        { op: 'move-node', address: 'n#rule', newParent: 'doc#section', index: 0 },
        { op: 'remove-node', address: 'n' },
      ],
    ],
  ]
  it.each(cases)('%s', (_, patches) => {
    agrees(PAGE, patches)
    agrees(PAGE.replace(/\n/g, '\r\n'), patches)
  })

  it('leaves the nodes before it alone', () => {
    const doc = parseOrThrow(PAGE)
    const { doc: next } = applyPatchesIncremental(doc, [
      { op: 'insert-node', parent: '', index: 9, node: added('new') },
    ])
    expect(next.tree.children[1]).toBe(doc.tree.children[1])
  })

  it('agrees when comments share the lines around the edit', () => {
    const source = PAGE.replace(
      '  <Frame name="doc"',
      '  {/* above */}\n  <Frame name="doc"',
    ).replace('  </Component>\n', '  </Component>\n\n')
    agrees(source, [{ op: 'remove-node', address: 'doc' }])
    agrees(source, [{ op: 'remove-node', address: 'Chip' }])
    agrees(source, [{ op: 'insert-node', parent: '', index: 1, node: added('new') }])
  })

  it('refuses what a full parse refuses', () => {
    const doc = parseOrThrow(PAGE)
    const refused = (patch: UidxPatch) =>
      expect(() => applyPatchesIncremental(doc, [patch])).toThrow(PatchError)
    refused({ op: 'insert-node', parent: '', index: 0, node: added('doc') })
    refused({ op: 'insert-node', parent: '', index: 0, node: added('a#b') })
    refused({ op: 'remove-node', address: 'Chip#tone=quiet' })
    refused({ op: 'remove-node', address: 'gone' })
  })
})

describe('on a large variant document', () => {
  const src = largeDocument()
  it('an attribute op inside a variant is fast and agrees with the full parse', () => {
    const doc = parseOrThrow(src)
    const patches: UidxPatch[] = [
      {
        op: 'add',
        address: 'Atlas#station=approach, land=mesh/atlas',
        prop: 'visible',
        value: false,
      },
    ]
    const t = performance.now()
    const result = applyPatchesIncremental(doc, patches)
    const ms = performance.now() - t
    expect(result.fellBack).toBe(false)
    const t2 = performance.now()
    const full = parseOrThrow(applyPatches(src, patches, { document: doc }).source)
    const fullMs = performance.now() - t2
    // Relative, not absolute: the suite runs files in parallel and a loaded
    // machine stretches both numbers alike. Measured alone: 2 ms vs 1.1 s.
    expect(ms).toBeLessThan(fullMs / 10)
    expect(result.doc.sourceHash).toBe(full.sourceHash)
    expect(shape(result.doc.tree)).toEqual(shape(full.tree))
    console.log('atlas incremental ms', Math.round(ms), 'full parse ms', Math.round(fullMs))
  })
})
