import { describe, expect, it } from 'vitest'
import {
  applyPatches,
  applyPatchesIncremental,
  diffToPatches,
  inversePatches,
  parseOrThrow,
  PatchError,
  predictDocument,
  type JsonValue,
  type UidxNode,
  type UidxPatch,
} from '../src/index.js'

/** Everything an author may write around a layer that uidx itself would not. */
const SRC = `---
id: p
---

## Visual Contract

<Page>
  {/* the whole page */}

  {/* the sidebar */}
  <Frame name="sidebar" width={10}   height={20}>
    {/* keep the peak 22 wide { braces } */}
    <Frame name="logo"
      width={22}>
      {/* inside
          on two lines */}
      <Rectangle name="peak" fills={[{ type: 'SOLID', color: { r: 1, g: 0, b: 0, a: 1 } }]} />
    </Frame>

    {/* stays here */}

    {/* first of two */}
    {/* second of two */}
    <Text name="title" characters="Hi"/>
    <Rectangle name="a" /><Rectangle name="b" /> {/* about b */}
    <Rectangle name="c" />
    {/* the end */}
  </Frame>
  <Frame
    name="empty"
    width={10}
  />
    <Frame name="hollow"></Frame>
  <Frame name="open">
  </Frame>

  <Frame name="last"><Text name="only" characters="x" /></Frame>
</Page>
`

const FILES: [string, string][] = [
  ['line feeds', SRC],
  ['Windows line endings', SRC.replace(/\n/g, '\r\n')],
  ['tabs', SRC.replace(/^( {2})+/gm, (m) => '\t'.repeat(m.length / 2))],
  ['no indentation', SRC.replace(/^ +/gm, '')],
]

const layers = (node: UidxNode): UidxNode[] => node.children.flatMap((c) => [c, ...layers(c)])

/** Undo, redo and undo again, by both engines, and the file is the author's each time. */
function undoes(source: string, patches: UidxPatch[]): string {
  const doc = parseOrThrow(source)
  const after = applyPatches(source, patches).source
  const inverse = inversePatches(doc, patches)
  const label = JSON.stringify(patches)
  expect(applyPatches(after, inverse).source, label).toBe(source)
  const fast = applyPatchesIncremental(doc, patches).doc
  expect(fast.source, label).toBe(after)
  expect(fast.tree, label).toEqual(parseOrThrow(after).tree)
  const back = applyPatchesIncremental(fast, inverse).doc
  expect(back.source, label).toBe(source)
  expect(back.tree, label).toEqual(doc.tree)
  return after
}

describe.each(FILES)('undo gives the file back byte for byte: %s', (_, source) => {
  const all = layers(parseOrThrow(source).tree)

  it('after deleting any layer', () => {
    for (const layer of all) undoes(source, [{ op: 'remove-node', address: layer.address }])
  })

  it('after deleting several layers at once', () => {
    undoes(source, [
      { op: 'remove-node', address: 'sidebar#logo' },
      { op: 'remove-node', address: 'sidebar#title' },
      { op: 'remove-node', address: 'empty' },
    ])
  })

  it('after moving any layer anywhere', () => {
    let moves = 0
    for (const layer of all) {
      for (const parent of ['', ...all.map((l) => l.address)]) {
        for (const index of [0, 1, 3]) {
          const patch: UidxPatch = {
            op: 'move-node',
            address: layer.address,
            newParent: parent,
            index,
          }
          try {
            applyPatches(source, [patch])
          } catch (err) {
            expect(err).toBeInstanceOf(PatchError)
            continue
          }
          undoes(source, [patch])
          moves++
        }
      }
    }
    expect(moves).toBeGreaterThan(100)
  }, 60_000)

  it('after a drop, which also writes a position', () => {
    undoes(source, [
      { op: 'set', address: 'sidebar#logo', prop: 'name', value: 'logo-2' },
      { op: 'move-node', address: 'sidebar#logo-2', newParent: 'open', index: 0 },
      { op: 'add', address: 'open#logo-2', prop: 'x', value: 4 },
    ])
  })
})

describe('the comments directly above a layer move with it', () => {
  const move = (address: string, newParent: string, index: number): string =>
    undoes(SRC, [{ op: 'move-node', address, newParent, index }])

  it('takes every comment without an empty line in between', () => {
    expect(move('sidebar#title', 'open', 0)).toContain(
      `  <Frame name="open">
    {/* first of two */}
    {/* second of two */}
    <Text name="title" characters="Hi"/>
  </Frame>`,
    )
  })

  it('leaves a comment with an empty line under it', () => {
    const moved = move('sidebar#title', 'sidebar', 0)
    expect(moved).toContain(`    </Frame>

    {/* stays here */}

    <Rectangle name="a" />`)
    expect(moved).toContain(`height={20}>
    {/* first of two */}
    {/* second of two */}
    <Text name="title" characters="Hi"/>
    {/* keep the peak 22 wide { braces } */}
    <Frame name="logo"`)
  })

  it('leaves a comment on the line of the layer before it', () => {
    const moved = move('sidebar#c', 'open', 0)
    expect(moved).toContain(`<Rectangle name="b" /> {/* about b */}\n    {/* the end */}`)
    expect(moved).toContain(`  <Frame name="open">\n    <Rectangle name="c" />\n  </Frame>`)
  })
})

describe('a comment that ends the line of a layer stays with that layer', () => {
  const after = (patch: UidxPatch): string => undoes(SRC, [patch])

  it('when another layer is moved in under it', () => {
    expect(after({ op: 'move-node', address: 'sidebar#title', newParent: 'sidebar', index: 3 }))
      .toContain(`<Rectangle name="b" /> {/* about b */}
    {/* first of two */}
    {/* second of two */}
    <Text name="title" characters="Hi"/>
    <Rectangle name="c" />`)
  })

  it('when everything is on one line', () => {
    const one = SRC.replace(
      '<Text name="only" characters="x" /></Frame>',
      '<Text name="only" characters="x" /> {/* about only */}</Frame>',
    )
    const line = '<Text name="only" characters="x" /> {/* about only */}\n    '
    const node = { element: 'Frame' as const, attrs: { name: 'new' } }
    expect(undoes(one, [{ op: 'insert-node', parent: 'last', index: 1, node }])).toContain(
      `${line}<Frame name="new" /></Frame>`,
    )
    expect(
      undoes(one, [{ op: 'move-node', address: 'sidebar#c', newParent: 'last', index: 1 }]),
    ).toContain(`${line}<Rectangle name="c" /></Frame>`)
  })

  it('when a new layer is drawn under it', () => {
    const node = { element: 'Frame' as const, attrs: { name: 'new' } }
    expect(after({ op: 'insert-node', parent: 'sidebar', index: 4, node })).toContain(
      `{/* about b */}\n    <Frame name="new" />\n    <Rectangle name="c" />`,
    )
  })
})

describe('a layer changed by someone else before the undo', () => {
  const remove: UidxPatch[] = [{ op: 'remove-node', address: 'sidebar#logo' }]
  const undoOn = (edit: (source: string) => string, patches = remove): string => {
    const inverse = inversePatches(parseOrThrow(SRC), patches)
    const edited = edit(applyPatches(SRC, patches).source)
    return applyPatches(edited, inverse).source
  }

  it('keeps edits elsewhere', () => {
    const edit = (s: string): string => s.replace('"Hi"', '"Changed"')
    expect(undoOn(edit)).toBe(edit(SRC))
  })

  it('keeps a comment written where the layer stood, and the layer its own', () => {
    const back = undoOn((s) => s.replace('    {/* stays here */}', '    {/* new */}\n$&'))
    expect(back).toContain('{/* new */}')
    expect(back).toContain('{/* keep the peak 22 wide { braces } */}')
    expect(back).toContain('on two lines */}')
  })

  it('follows a file whose line endings changed', () => {
    const back = undoOn((s) => s.replace(/\n/g, '\r\n'))
    expect(back.replace(/\r\n/g, '')).not.toContain('\n')
    expect(back).toContain('on two lines */}')
  })

  it('moves back what the layer says now, not what it said then', () => {
    const edit = (s: string): string =>
      s.replace('"Hi"', '"Changed"').replace('second of two', 'rewritten')
    const back = undoOn(edit, [
      { op: 'move-node', address: 'sidebar#title', newParent: 'open', index: 0 },
    ])
    expect(back).toBe(edit(SRC))
  })

  it('prints the layer when the remembered text is not that layer', () => {
    const [undo] = inversePatches(parseOrThrow(SRC), remove)
    if (undo?.op !== 'insert-node' || !undo.was) throw new Error('no text on the undo')
    const gone = applyPatches(SRC, remove).source
    for (const text of ['', '\n    <Text name="logo" />', '\n  </Frame><Frame name="logo">']) {
      const back = applyPatches(gone, [{ ...undo, was: { ...undo.was, text } }]).source
      const { was: _was, ...plain } = undo
      const printed = applyPatches(gone, [plain])
      expect(parseOrThrow(back).tree.children[0]!.children[0]!.children).toHaveLength(1)
      expect(back.length).toBe(printed.source.length)
    }
  })
})

it('a change read from two documents brings deleted text back too', () => {
  const doc = parseOrThrow(SRC)
  const gone = applyPatches(SRC, [{ op: 'remove-node', address: 'sidebar' }])
  const back = applyPatches(gone.source, diffToPatches(gone.document!, doc))
  expect(back.source).toBe(SRC)
})

it('offers no text from a predicted document, whose offsets are stale', () => {
  const doc = predictDocument(parseOrThrow(SRC), [
    { op: 'set', address: 'sidebar', prop: 'width', value: 12345 },
  ])
  const [undo] = inversePatches(doc, [{ op: 'remove-node', address: 'sidebar' }])
  expect(undo).not.toHaveProperty('was')
})

it('undoing the delete of an item on a large page parses that item alone', () => {
  const many = Array.from(
    { length: 3000 },
    (_, i) => `  {/* ${i} */}\n  <Frame name="f${i}" width={1} height={2} />`,
  ).join('\n')
  const doc = parseOrThrow(`---\nid: p\n---\n\n## Visual Contract\n\n<Page>\n${many}\n</Page>\n`)
  const patches: UidxPatch[] = [{ op: 'remove-node', address: 'f1500' }]
  const after = applyPatchesIncremental(doc, patches)
  const back = applyPatchesIncremental(after.doc, inversePatches(doc, patches))
  expect(back.fellBack).toBe(false)
  expect(back.doc.source).toBe(doc.source)
})

describe('an attribute an undo puts back', () => {
  const ATTRS = parseOrThrow(`---
id: p
---

## Visual Contract

<Page>
  <Frame name="one" width={10}   height={20} description="d" />
  <Frame
    name="two"
    width={10}
    height={20}  description="d"
  >
    <Text characters="Hi" name="t" />
  </Frame>
</Page>
`)
  const remove = (address: string, ...props: string[]): UidxPatch[] =>
    props.map((prop) => ({ op: 'remove', address, prop }))
  const CASES: [string, UidxPatch[]][] = [
    ['in the middle', remove('one', 'width')],
    ['straight after the tag name', remove('two#t', 'characters')],
    ['at the end', remove('two', 'description')],
    ['in several tags', [...remove('one', 'width'), ...remove('two', 'width')]],
    ['beside another that went', remove('two', 'width', 'height')],
    ['beside another, the other way round', remove('two', 'height', 'width')],
    [
      'after a change to the one before it',
      [{ op: 'set', address: 'one', prop: 'width', value: 12345 }, ...remove('one', 'height')],
    ],
  ]
  it.each(CASES)('stands where it stood: %s', (_, patches) => {
    const gone = applyPatches(ATTRS.source, patches)
    expect(gone.source).not.toBe(ATTRS.source)
    for (const undo of [
      inversePatches(ATTRS, patches),
      diffToPatches(parseOrThrow(gone.source), ATTRS),
    ]) {
      expect(applyPatches(gone.source, undo).source).toBe(ATTRS.source)
      const back = applyPatchesIncremental(parseOrThrow(gone.source), undo).doc
      expect(back.source).toBe(ATTRS.source)
      expect(back.tree).toEqual(ATTRS.tree)
      expect(Object.keys(back.tree.children[0]!.attrs)).toEqual(
        Object.keys(ATTRS.tree.children[0]!.attrs),
      )
    }
  })

  it('goes at the end when what it followed is gone', () => {
    const undo = inversePatches(ATTRS, remove('one', 'height'))
    const gone = applyPatches(ATTRS.source, remove('one', 'width', 'height')).source
    expect(applyPatches(gone, undo).source).toContain(
      '<Frame name="one" description="d" height={20} />',
    )
  })

  it('takes nothing but white space from the one who asks', () => {
    const gone = applyPatches(ATTRS.source, remove('one', 'width')).source
    const was = { after: 'name', gap: ' x={1} ', equals: '=' }
    const patch: UidxPatch = { op: 'add', address: 'one', prop: 'width', value: 10, was }
    expect(applyPatches(gone, [patch]).source).not.toContain('x={1}')
    const odd = { ...patch, was: { after: 'name', gap: ' ', equals: '={1} x=' } }
    expect(applyPatches(gone, [odd]).source).toBe(
      applyPatches(gone, [{ ...patch, was: { after: 'name', gap: ' ' } }]).source,
    )
  })
})

describe('a value an undo writes back', () => {
  const ODD = parseOrThrow(`---
id: p
---

## Visual Contract

<Page>
  <Frame name="one" modes = {{theme:'dark'}} width={ 10 } description={"d"}
    fills={[
      // the brand
      { type: "SOLID", color: '{theme#accent}' },
    ]} />
</Page>
`)
  const set = (prop: string, value: JsonValue): UidxPatch => ({
    op: 'set',
    address: 'one',
    prop,
    value,
  })
  it.each<[string, UidxPatch[]]>([
    ['removed', [{ op: 'remove', address: 'one', prop: 'modes' }]],
    ['changed', [set('modes', { theme: 'light' }), set('width', 20), set('description', 'e')]],
    ['with a comment in it', [set('fills', [])]],
    ['changed twice', [set('width', 20), set('width', 30)]],
  ])('is spelled as it was: %s', (_, patches) => {
    const gone = parseOrThrow(applyPatches(ODD.source, patches).source)
    for (const undo of [inversePatches(ODD, patches), diffToPatches(gone, ODD)]) {
      expect(applyPatches(gone.source, undo).source).toBe(ODD.source)
      const back = applyPatchesIncremental(gone, undo).doc
      expect(back.source).toBe(ODD.source)
      expect(back.tree).toEqual(ODD.tree)
    }
  })

  it('keeps the spelling of one mode of a token', () => {
    const doc = parseOrThrow(`---
id: t
---

## Visual Contract

<Tokens>
  <Collection name="c" tier="semantic" modes={['a', 'b']}>
    <Variable name="v" type="STRING">
      <Mode name="a" value={'x'} />
      <Mode name="b" value="y" />
    </Variable>
  </Collection>
</Tokens>
`)
    const patches: UidxPatch[] = [{ op: 'set-mode', address: 'c#v', mode: 'a', value: 'z' }]
    const gone = applyPatches(doc.source, patches).source
    expect(gone).not.toBe(doc.source)
    expect(applyPatches(gone, inversePatches(doc, patches)).source).toBe(doc.source)
  })

  it.each([
    '{ 11 }',
    '{10} height={5}',
    '{10} /><Frame name="x"',
    '{10}>',
    '10',
    '',
    '{10',
    ' {10}',
    '"10"',
  ])('takes no other value for it: %j', (text) => {
    const doc = applyPatches(ODD.source, [{ ...set('width', 10), text } as UidxPatch])
    expect(doc.source).toBe(ODD.source.replace('{ 10 }', '{10}'))
  })
})
