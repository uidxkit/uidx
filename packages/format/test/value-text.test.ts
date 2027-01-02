import { describe, expect, it } from 'vitest'
import {
  applyPatches,
  applyPatchesIncremental,
  parseOrThrow,
  resolve,
  serializeJson5,
  serializeValue,
  type JsonValue,
} from '../src/index.js'

/**
 * Any text an author can type is written so that the page reads back the same
 * (issue #98). The parser finds the end of an expression by counting braces,
 * inside strings as well.
 */
const DOC = parseOrThrow(`---
id: page
---

## Visual Contract

<Page>
  <Instance name="chip" component="Chip" props={{ label: 'New' }} />
  <Frame name="box" description="A box" fills={[{ type: 'SOLID', color: '{theme#accent}' }]}>
    <Text name="title" characters="Title" />
  </Frame>
</Page>
`)

const TEXTS = [
  'a}b',
  'a{b',
  '}{',
  '}}{{',
  "it's }",
  '{x}',
  '{',
  '"}',
  '\\}',
  "'}'",
  '{\n"',
  '\\x7d',
  'a\rb',
  'a\nb',
  'a\\',
  '&amp;',
  '&#123;',
  '/*',
  '//',
  '<b>',
  'A\0B',
  'A\x0012',
  'half \ud83d emoji',
  'whole 😀 emoji',
]

describe('a text in a value reads back as it was typed', () => {
  const slots: [string, string, (text: string) => JsonValue][] = [
    ['chip', 'props', (text) => ({ label: text })],
    ['box', 'fills', (text) => [{ type: 'SOLID', color: text }]],
    ['box', 'description', (text) => text],
    ['box#title', 'characters', (text) => text],
  ]
  for (const [address, prop, valueFor] of slots) {
    it.each(TEXTS)(`${prop}: %j`, (text) => {
      const value = valueFor(text)
      const patches = [{ op: 'set' as const, address, prop, value }]
      const full = applyPatches(DOC.source, patches).source
      const incremental = applyPatchesIncremental(DOC, patches).doc
      const read = parseOrThrow(full)
      expect(resolve(read.tree, address)!.attrs[prop]!.value).toEqual(value)
      expect(incremental.source).toBe(full)
      expect(incremental.tree).toEqual(read.tree)
    })
  }

  it('reads back a key with a lone brace', () => {
    const value = { 'a}b': 'x' }
    const { source } = applyPatches(DOC.source, [
      { op: 'set', address: 'chip', prop: 'props', value },
    ])
    expect(resolve(parseOrThrow(source).tree, 'chip')!.attrs.props!.value).toEqual(value)
  })
})

describe('only what needs it is escaped', () => {
  it('leaves references and paired braces as they are', () => {
    expect(serializeJson5('{theme#accent}')).toBe("'{theme#accent}'")
    expect(serializeJson5('a {b} c')).toBe("'a {b} c'")
    expect(serializeJson5('a}b')).toBe("'a\\x7db'")
  })

  it('keeps plain strings, lone braces included, in double quotes', () => {
    expect(serializeValue('a}b')).toBe('"a}b"')
    expect(serializeValue('Terms & conditions; more')).toBe('"Terms & conditions; more"')
  })
})
