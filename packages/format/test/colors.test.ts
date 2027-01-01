import { describe, expect, it } from 'vitest'
import { formatDiagnostic, parseOrThrow, unreadableColors } from '../src/index.js'

const page = (attrs: string): string => `---
id: p
---

## Visual Contract

<Page>
  <Frame name="card"
    width={10}
    ${attrs}
  />
</Page>
`
const warnings = (attrs: string): string[] =>
  unreadableColors(parseOrThrow(page(attrs))).map((d) => formatDiagnostic(d, 'p.uidx'))

const USES: [string, (color: string) => string][] = [
  ['fills', (c) => `fills={[{ type: 'SOLID', color: ${c} }]}`],
  ['strokes', (c) => `strokes={[{ type: 'SOLID', color: ${c} }]}`],
  [
    'effects',
    (c) => `effects={[{ type: 'DROP_SHADOW', color: ${c}, offset: { x: 0, y: 1 }, radius: 2 }]}`,
  ],
]

describe.each(USES)('a color uidx cannot read in %s', (prop, write) => {
  it('hex: names the layer and the line, and gives the same color in the right form', () => {
    const [warning, ...rest] = warnings(write(`'#ff0000'`))
    expect(rest).toEqual([])
    expect(warning).toMatch(/^p\.uidx:10:\d+ warning UIDX304: card: /)
    expect(warning).toContain(prop)
    expect(warning).toContain(`'#ff0000'`)
    expect(warning).toContain('{ r: 1, g: 0, b: 0, a: 1 }')
  })

  it('a word: says what a color looks like', () => {
    expect(warnings(write(`'banana'`))).toEqual([
      expect.stringContaining(`'banana', which uidx can't read`),
    ])
  })

  it('says nothing about a color or a token', () => {
    expect(warnings(write('{ r: 1, g: 0.5, b: 0, a: 1 }'))).toEqual([])
    expect(warnings(write('{ r: 1, g: 0.5, b: 0 }'))).toEqual([])
    expect(warnings(write(`'{color#red}'`))).toEqual([])
  })
})

it.each([
  ['#f80', '{ r: 1, g: 0.5333, b: 0, a: 1 }'],
  ['#F808', '{ r: 1, g: 0.5333, b: 0, a: 0.5333 }'],
  ['#00000080', '{ r: 0, g: 0, b: 0, a: 0.502 }'],
])('reads %s', (hex, right) => {
  expect(warnings(`fills="${hex}"`)).toEqual([expect.stringContaining(right)])
})

it('points at each color of a stack on its own line', () => {
  const doc = parseOrThrow(
    page(`fills={[
      { type: 'SOLID', color: '#fff' },
      { type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 } },
      { type: 'SOLID', color: '#fff' },
      { type: 'SOLID', color: [1, 2, 3] },
    ]}`),
  )
  const found = unreadableColors(doc)
  expect(found.map((d) => d.line)).toEqual([11, 13, 10])
  expect(doc.source.slice(found[1]!.loc.start, found[1]!.loc.end)).toBe(`'#fff'`)
})

it('looks inside what an instance overrides', () => {
  const doc = parseOrThrow(
    page('').replace(
      '</Page>',
      `  <Instance name="i" component="C" overrides={{ root: { fills: [{ type: 'SOLID', color: '#000' }] } }} />\n</Page>`,
    ),
  )
  expect(unreadableColors(doc).map((d) => d.message)).toEqual([
    expect.stringContaining('i: fills of "root" has the color'),
  ])
})

it('points at each override on its own line, in the order they are written', () => {
  const paint = `[{ type: 'SOLID', color: '#ff0000' }]`
  const doc = parseOrThrow(
    page('').replace(
      '</Page>',
      `  <Instance name="i" component="C" overrides={{
    box: { strokes: ${paint},
      fills: ${paint} },
    label: { fills: ${paint} },
  }} />\n</Page>`,
    ),
  )
  const found = unreadableColors(doc)
  const first = doc.source.slice(0, doc.source.indexOf('box:')).split('\n').length
  expect(found.map((d) => d.line)).toEqual([first, first + 1, first + 2])
  expect(found.map((d) => doc.source.slice(d.loc.start, d.loc.end))).toEqual(
    Array(3).fill(`'#ff0000'`),
  )
})

it('is not led astray by a comment or another text that holds the same color', () => {
  const doc = parseOrThrow(
    page('').replace(
      '</Page>',
      `  <Instance name="i" component="C" overrides={{
    /* use color: '#ff0000' */
    // color: '#ff0000'
    label: { characters: '#ff0000',
      fills: [{ type: 'SOLID', color: '#ff0000' }] },
  }} />\n</Page>`,
    ),
  )
  const [found] = unreadableColors(doc)
  expect(found!.loc.start).toBe(doc.source.lastIndexOf(`'#ff0000'`))
})

it('stays fast on an instance that overrides thousands of layers', () => {
  const layers = Array.from(
    { length: 2000 },
    (_, i) => `l${i}: { fills: [{ type: 'SOLID', color: '#ff0000' }] }`,
  ).join(',\n')
  const doc = parseOrThrow(
    page('').replace(
      '</Page>',
      `  <Instance name="i" component="C" overrides={{ ${layers} }} />\n</Page>`,
    ),
  )
  const start = performance.now()
  const found = unreadableColors(doc)
  const ms = performance.now() - start
  expect(new Set(found.map((d) => d.line)).size).toBe(2000)
  // Cleaning the text again for every layer takes over two seconds here.
  expect(ms).toBeLessThan(500)
})
