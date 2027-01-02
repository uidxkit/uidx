import {
  findOpenTagEnd,
  FLOW_MODES,
  isWithin,
  Lowerer,
  parseFragmentRoot,
  resolve,
} from './parse.js'
import { componentVariants } from './variants.js'
import type { JsonValue, Range, UidxAttr, UidxDocument, UidxNode } from './types.js'

/**
 * Lowering one element on its own, with the context the real tree gives it.
 * Shared by the incremental re-parse, and by the patcher when it is handed the
 * text of a layer and has to know that the text still says what it should.
 */

const WRAP_OPEN = '<Page>\n'
const WRAP_CLOSE = '\n</Page>\n'

/** The path from the root to `address`, root first. */
export function pathTo(doc: UidxDocument, address: string): UidxNode[] | null {
  const node = resolve(doc.tree, address)
  if (!node) return null
  const path = [doc.tree]
  let at = doc.tree
  while (at !== node) {
    const next = at.children.find((c) => c === node || isWithin(c.address, address))
    if (!next) return null
    path.push(next)
    at = next
  }
  return path
}

export const shiftRange = (r: Range, by: number): Range => ({
  start: r.start + by,
  end: r.end + by,
})

export function shiftAttr(a: UidxAttr, by: number): UidxAttr {
  return {
    name: a.name,
    raw: a.raw,
    value: a.value,
    loc: shiftRange(a.loc, by),
    valueLoc: shiftRange(a.valueLoc, by),
  }
}

/**
 * A copy of an attribute record with every offset moved.
 *
 * Built by assignment rather than `Object.fromEntries`, which returns a
 * dictionary-mode object in V8. Thousands of nodes are copied per edit, and
 * once their attribute records are dictionaries every later read of them is
 * slow: the workspace's symbol pass over one page went from 20ms to 1.2s.
 */
export function shiftAttrs(attrs: Record<string, UidxAttr>, by: number): Record<string, UidxAttr> {
  const out: Record<string, UidxAttr> = {}
  for (const key in attrs) out[key] = shiftAttr(attrs[key]!, by)
  return out
}

/** A copy of the subtree with every offset moved by `by`. */
export function shifted(node: UidxNode, by: number): UidxNode {
  if (by === 0) return node
  return {
    ...node,
    loc: shiftRange(node.loc, by),
    openTagLoc: shiftRange(node.openTagLoc, by),
    attrs: shiftAttrs(node.attrs, by),
    children: node.children.map((c) => shifted(c, by)),
  }
}

/**
 * The context the real tree gives a node lowered under `parent` — the same
 * arguments `Lowerer.element` receives for it during a full parse.
 */
function contextFor(ancestors: readonly UidxNode[]): {
  axes: ReadonlyMap<string, readonly string[]> | null
  modes: readonly string[] | null
  inFill: boolean
  inComponent: boolean
  parentFlows: boolean
} {
  const parent = ancestors[ancestors.length - 1]!
  let inFill = false
  let inComponent = false
  for (let i = 0; i < ancestors.length; i++) {
    const a = ancestors[i]!
    if (a.element === 'Component') inComponent = true
    if (a.element === 'Slot' && ancestors[i - 1]?.element === 'Instance') inFill = true
  }
  let axes: ReadonlyMap<string, readonly string[]> | null = null
  if (parent.element === 'Component' && parent.attrs.variants) {
    const declared = componentVariants(parent).axes
    axes = declared.size ? declared : null
  }
  let modes: readonly string[] | null = null
  if (parent.element === 'Collection') {
    const declared = parent.attrs.modes?.value
    if (Array.isArray(declared) && declared.every((m) => typeof m === 'string')) {
      modes = declared as string[]
    }
  }
  return {
    axes,
    modes,
    inFill,
    inComponent,
    parentFlows: FLOW_MODES.has(parent.attrs.layoutMode?.value as string),
  }
}

/**
 * The one element between `lineStart` and `end` of `source`, lowered as a child
 * of the last ancestor, or null when that text is not exactly one clean element.
 *
 * From the start of its line so `indent` reads the same whitespace the full
 * parse reads, wrapped as a page's only child.
 */
export function lowerAt(
  doc: UidxDocument,
  ancestors: readonly UidxNode[],
  source: string,
  lineStart: number,
  end: number,
): UidxNode | null {
  if (end < lineStart || end > source.length) return null
  const wrapped = `${WRAP_OPEN}${source.slice(lineStart, end)}${WRAP_CLOSE}`
  const root = parseFragmentRoot(wrapped)
  const page = root?.children?.find((c: { type: string }) => c.type === 'mdxJsxFlowElement')
  const el = page?.children?.find((c: { type: string }) => c.type === 'mdxJsxFlowElement')
  if (!el) return null

  const parent = ancestors[ancestors.length - 1]!
  const ctx = contextFor(ancestors)
  const lowerer = new Lowerer(wrapped)
  const fresh = lowerer.element(
    el,
    parent.address,
    parent.element,
    doc.tree.name,
    ctx.axes,
    ctx.modes,
    ctx.inFill,
    ctx.inComponent,
    ctx.parentFlows,
    // The fragment is lowered at the depth it sits at in the real tree, so
    // the nesting bound answers the same here as in a full parse.
    ancestors.length,
  )
  if (!fresh || lowerer.diagnostics.some((d) => d.severity === 'error')) return null
  // The fragment must be exactly the element — a splice that broke its close
  // tag would lower as a different span.
  const by = lineStart - WRAP_OPEN.length
  if (fresh.loc.end + by !== end) return null
  return shifted(fresh, by)
}

/** Whether `text` is one attribute value, and the one that reads as `value`. */
export function readsAs(text: string, value: JsonValue): boolean {
  const open = `<Frame x=${text} />`
  const wrapped = `${WRAP_OPEN}${open}${WRAP_CLOSE}`
  // The patcher finds the end of a tag this way, so it has to agree.
  if (findOpenTagEnd(wrapped, WRAP_OPEN.length) !== WRAP_OPEN.length + open.length) return false
  const page = parseFragmentRoot(wrapped)?.children?.find(
    (c: { type: string }) => c.type === 'mdxJsxFlowElement',
  )
  const elements = (page?.children ?? []).filter((c: { type: string }) => c.type !== 'text')
  if (elements.length !== 1 || elements[0].type !== 'mdxJsxFlowElement') return false
  const lowerer = new Lowerer(wrapped)
  const attrs = lowerer.attributes(elements[0])
  return (
    lowerer.diagnostics.length === 0 &&
    Object.keys(attrs).length === 1 &&
    attrs.x?.raw === text &&
    JSON.stringify(attrs.x.value) === JSON.stringify(value)
  )
}
