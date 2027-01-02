import { describe, expect, it } from 'vitest'
import { parseOrThrow } from '@uidx/format'
import { buildDependentsIndex } from '@uidx/schema'

import {
  componentRenamePlan,
  componentRenameProblem,
  offerableComponents,
  previewRename,
} from '../src/component-rename'

const doc = (id: string, body: string) =>
  parseOrThrow(`---\nid: ${id}\n---\n\n## Visual Contract\n\n${body}\n`)

const LIB = doc(
  'lib',
  `<Page>
  <Component name="Card" status="draft">
    <Frame name="root" />
  </Component>
  <Component name="Lonely" status="draft">
    <Frame name="root" />
  </Component>
  <Component name="Retired" status="draft" deprecated={true}>
    <Frame name="root" />
  </Component>
</Page>`,
)

const USE = doc(
  'use',
  `<Page>
  <Instance name="a" component="Card" />
  <Frame name="plain" />
</Page>`,
)

const pages = new Map([
  ['lib.uidx', LIB],
  ['use.uidx', USE],
])
const deps = () => buildDependentsIndex(pages)

describe('componentRenamePlan', () => {
  it('turns a lone set-name on an instantiated component into the engine plan', () => {
    const plan = componentRenamePlan(pages, deps(), 'lib.uidx', [
      { op: 'set', address: 'Card', prop: 'name', value: 'Panel' },
    ])
    expect(plan).not.toBeNull()
    expect([...plan!.byFile.keys()].sort()).toEqual(['lib.uidx', 'use.uidx'])
    expect(plan!.dependents).toHaveLength(1)
  })

  it('leaves a rename of a component nobody instantiates on the direct path', () => {
    expect(
      componentRenamePlan(pages, deps(), 'lib.uidx', [
        { op: 'set', address: 'Lonely', prop: 'name', value: 'Solo' },
      ]),
    ).toBeNull()
  })

  it('leaves every other patch shape alone', () => {
    expect(
      componentRenamePlan(pages, deps(), 'lib.uidx', [
        { op: 'set', address: 'plain', prop: 'name', value: 'renamed' },
      ]),
    ).toBeNull()
    expect(
      componentRenamePlan(pages, deps(), 'lib.uidx', [
        { op: 'set', address: 'Card', prop: 'name', value: 'Panel' },
        { op: 'set', address: 'plain', prop: 'opacity', value: 0.5 },
      ]),
    ).toBeNull()
  })
})

describe('offerableComponents', () => {
  it('hides deprecated components from the picker, keeps the rest', () => {
    const components = new Map(
      [...LIB.tree.children]
        .filter((node) => node.element === 'Component')
        .map((node) => [node.name, node] as const),
    )
    expect(offerableComponents(components)).toEqual(['Card', 'Lonely'])
  })
})

describe('componentRenameProblem', () => {
  it('speaks for components, used or not, and leaves other layers alone', () => {
    expect(componentRenameProblem(pages, 'lib.uidx', 'Card', 'Lonely')).toContain(
      'already a component',
    )
    expect(componentRenameProblem(pages, 'lib.uidx', 'Lonely', 'Card')).toContain(
      'already a component',
    )
    expect(componentRenameProblem(pages, 'lib.uidx', 'Card', 'Panel')).toBeNull()
    expect(componentRenameProblem(pages, 'use.uidx', 'plain', 'Card')).toBeNull()
  })
})

/** The dialog waits for an answer while another window edits the same pages. */
describe('previewRename', () => {
  const withLib = (edit: (source: string) => string) =>
    new Map([...pages, ['lib.uidx', parseOrThrow(edit(LIB.source))]])

  it('refuses once another window has taken the name', () => {
    expect(previewRename(pages, deps(), 'lib.uidx', 'Card', 'Knob').problem).toBeNull()
    const now = withLib((s) => s.replace('"Lonely"', '"Knob"'))
    expect(previewRename(now, buildDependentsIndex(now), 'lib.uidx', 'Card', 'Knob')).toEqual({
      plan: null,
      problem: 'There is already a component called Knob',
    })
  })

  it('refuses once the component itself is gone', () => {
    const now = withLib((s) => s.replace('"Card"', '"Panel"'))
    expect(
      previewRename(now, buildDependentsIndex(now), 'lib.uidx', 'Card', 'Knob').problem,
    ).toContain('no component called Card')
  })

  it('takes in an instance placed since', () => {
    const more = doc('more', '<Page>\n  <Instance name="b" component="Card" />\n</Page>')
    const now = new Map([...pages, ['more.uidx', more]])
    const { plan } = previewRename(now, buildDependentsIndex(now), 'lib.uidx', 'Card', 'Knob')
    expect(plan!.dependents).toHaveLength(2)
    expect(plan!.byFile.has('more.uidx')).toBe(true)
  })
})

/** A frame is only named on its own page, whatever components are called. */
describe('a frame that shares its name with a component elsewhere', () => {
  const frames = doc('frames', '<Page>\n  <Frame name="Card" />\n</Page>')
  const all = new Map([['frames.uidx', frames], ...pages])
  const rename = (value: string) => [{ op: 'set' as const, address: 'Card', prop: 'name', value }]

  it('is renamed alone, and may take the name of a component', () => {
    const index = buildDependentsIndex(all)
    expect(componentRenamePlan(all, index, 'frames.uidx', rename('Knob'))).toBeNull()
    expect(componentRenameProblem(all, 'frames.uidx', 'Card', 'Lonely')).toBeNull()
  })

  it('does not stand in for the component either', () => {
    const plan = componentRenamePlan(all, buildDependentsIndex(all), 'lib.uidx', rename('Knob'))
    expect([...plan!.byFile.keys()].sort()).toEqual(['lib.uidx', 'use.uidx'])
  })

  it('renames only the component that was picked when two share a name', () => {
    const body = '<Page><Component name="Card"><Frame name="r" /></Component></Page>'
    const twice = new Map([['first.uidx', doc('first', body)], ...pages])
    const index = buildDependentsIndex(twice)
    // The instances keep the name, and the other component with it.
    const { plan } = previewRename(twice, index, 'lib.uidx', 'Card', 'Knob')
    expect([...plan!.byFile]).toEqual([['lib.uidx', rename('Knob')]])
    // No radius to show, so the patch goes straight to its page.
    expect(componentRenamePlan(twice, index, 'lib.uidx', rename('Knob'))).toBeNull()
  })
})
