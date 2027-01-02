import { lowerAt, pathTo, shiftAttr, shiftAttrs, shifted } from './fragment.js'
import { fnv1a, parse, resolve } from './parse.js'
import { applyPatch, applyPatches, insertionPoint, PatchError, travellingSpan } from './patch.js'
import { isAlias } from './alias.js'
import { mapLengthLeaves, parseLength, isUnitLength, UNITLESS_NUMBER_PROPS } from './lengths.js'
import type {
  Range,
  UidxAttr,
  UidxDocument,
  UidxElement,
  UidxNode,
  UidxPatch,
  UidxPlace,
} from './types.js'

export interface IncrementalResult {
  doc: UidxDocument
  /** Addresses re-lowered — the enclosing element after the parent-bump rule. */
  changed: string[]
  /** True when a full parse ran instead. */
  fellBack: boolean
}

/**
 * Elements whose shape checks span their children: a change to a child is
 * re-lowered from here so those checks run (spec §1, step 2).
 */
const SHAPED = new Set<UidxElement>([
  'Component',
  'Variant',
  'Instance',
  'Slot',
  'Variable',
  'Collection',
])

/**
 * Attributes the lowering reads for more than their value — a name is an
 * address, `variants` are axes, pins and sizes are checked against each other.
 * A change to one of these re-lowers the element; any other attribute is a
 * value the tree can take directly (spec §1, the attribute fast path).
 */
const READ_BY_CHECKS = new Set([
  'rootFontSize',
  'name',
  'value',
  'type',
  'modes',
  'variants',
  'status',
  'scopes',
  'props',
  'overrides',
  'layoutPositioning',
  'layoutMode',
  'constraints',
  'component',
  'width',
  'height',
  'x',
  'y',
  'left',
  'right',
  'top',
  'bottom',
  'centerX',
  'centerY',
])

/** Where a node is and how big: in the list above only because pins are checked against them. */
const GEOMETRY = new Set(['x', 'y', 'width', 'height'])
const PINS = ['constraints', 'right', 'bottom', 'centerX', 'centerY']

/**
 * A move or a resize, which is what most canvas edits are, and always two
 * attributes of one node: re-lowering that as a batch re-parses the whole file
 * between the two. The pin checks ask which offsets a node *has*, never what
 * they are, so a new number in place of an old one cannot change their answer,
 * and on a node with no pin neither can adding one or taking it away.
 */
function isPlainGeometry(node: UidxNode, patch: PlainAttributePatch): boolean {
  if (!GEOMETRY.has(patch.prop)) return false
  if (patch.op !== 'remove' && !Number.isFinite(patch.value)) return false
  return patch.op === 'set' || !PINS.some((pin) => node.attrs[pin])
}

/**
 * Elements whose *own* attributes are not values at all: a `<Variant>`'s
 * attributes are its coordinates, so any of them renames it. Every other
 * element's plain attributes may be taken straight into the tree — an
 * `<Instance>`'s `visible` is its own look, not part of what it expands to,
 * and that is the edit the states grid makes.
 */
const SHAPED_ELEMENTS = new Set<UidxElement>(['Variant'])

/**
 * Applies patches and re-parses only the element they touched (spec: viewer
 * at scale §1). The result is what `parse(applyPatches(...).source)` would
 * return — tested to be, offsets included — at a cost proportional to the
 * element rather than the file: about 1 s for the 63k-line atlas page became
 * tens of milliseconds.
 *
 * Falls back to the full parse whenever the fast path cannot vouch for the
 * result: a change to the root itself or outside the tree, a fragment that does not
 * lower cleanly, a sibling-name collision. Throws `PatchError` when even the
 * full parse refuses, exactly as `applyPatch`'s validation does.
 */
export function applyPatchesIncremental(
  doc: UidxDocument,
  patches: readonly UidxPatch[],
): IncrementalResult {
  // Plain attribute values first, one op at a time: the tree takes the new
  // value and every offset after it moves, no parsing at all. A node added,
  // removed or moved parses that node alone. What is left — names, anything a
  // check reads — goes through the re-lowering below in one batch.
  let current = doc
  const rest: UidxPatch[] = []
  const changed: string[] = []
  for (const patch of patches) {
    if (rest.length === 0 && isPlainAttribute(current, patch)) {
      const next = takeAttribute(current, patch)
      if (next) {
        current = next
        if (!changed.includes(patch.address)) changed.push(patch.address)
        continue
      }
    }
    if (rest.length === 0 && isStructural(patch)) {
      const next = takeStructure(current, patch)
      if (next) {
        current = next.doc
        if (next.address !== null && !changed.includes(next.address)) changed.push(next.address)
        continue
      }
    }
    rest.push(patch)
  }
  if (rest.length === 0) {
    if (current === doc) return { doc, changed: [], fellBack: false }
    const out: UidxDocument = { ...current, sourceHash: fnv1a(current.source) }
    delete (out as { predicted?: true }).predicted
    return { doc: out, changed, fellBack: false }
  }
  if (current !== doc) current = { ...current, sourceHash: fnv1a(current.source) }
  const relowered = relowerBatch(current, rest)
  return { ...relowered, changed: [...changed, ...relowered.changed] }
}

type PlainAttributePatch = Extract<UidxPatch, { op: 'set' | 'add' | 'remove' }>

function isPlainAttribute(doc: UidxDocument, patch: UidxPatch): patch is PlainAttributePatch {
  if (patch.op !== 'set' && patch.op !== 'add' && patch.op !== 'remove') return false
  if (patch.address === '') return false
  const node = resolve(doc.tree, patch.address)
  if (!node || node.synthetic) return false
  if (READ_BY_CHECKS.has(patch.prop) && !isPlainGeometry(node, patch)) return false
  // Keep valid distance edits on the cheap path, but let the lowerer report
  // unsupported units exactly as a full parse would.
  if (patch.op !== 'remove') {
    let invalid = UNITLESS_NUMBER_PROPS.has(patch.prop) && isUnitLength(patch.value)
    mapLengthLeaves(patch.prop, patch.value, (value) => {
      if (value !== null && !isAlias(value) && !parseLength(value)) invalid = true
      return value
    })
    if (invalid) return false
  }
  return !SHAPED_ELEMENTS.has(node.element)
}

/**
 * One attribute op taken straight into the tree: the patcher splices the
 * text (offsets exact by construction) and the node's attribute record is
 * rewritten from the splice, then every range after the edit moves by the
 * delta. Returns null when the splice did not do what this expects, in which
 * case the caller re-lowers instead.
 */
function takeAttribute(doc: UidxDocument, patch: PlainAttributePatch): UidxDocument | null {
  let spliced: { source: string; changedRange: Range }
  try {
    spliced = applyPatch(doc.source, patch, { document: doc, validate: false })
  } catch {
    return null
  }
  const source = spliced.source
  const delta = source.length - doc.source.length
  if (delta === 0 && source === doc.source) return doc
  const node = resolve(doc.tree, patch.address)!

  let from: number
  let attrs: Record<string, UidxAttr>
  if (patch.op === 'set') {
    const old = node.attrs[patch.prop]
    if (!old) return null
    const raw = source.slice(old.valueLoc.start, old.valueLoc.end + delta)
    from = old.valueLoc.end
    attrs = withAttr(node.attrs, patch.prop, {
      name: patch.prop,
      raw,
      value: patch.value,
      loc: { start: old.loc.start, end: old.loc.end + delta },
      valueLoc: { start: old.valueLoc.start, end: old.valueLoc.end + delta },
    })
  } else if (patch.op === 'remove') {
    const old = node.attrs[patch.prop]
    if (!old) return null
    from = old.loc.end
    attrs = withAttr(node.attrs, patch.prop, null)
  } else {
    if (node.attrs[patch.prop]) return null
    from = spliced.changedRange.start
    const inserted = source.slice(from, from + delta)
    const start = from + (inserted.length - inserted.trimStart().length)
    const end = from + delta
    const eq = source.indexOf('=', start)
    if (eq === -1 || eq >= end || source.slice(start, eq) !== patch.prop) return null
    attrs = withAttr(node.attrs, patch.prop, {
      name: patch.prop,
      raw: source.slice(eq + 1, end),
      value: patch.value,
      loc: { start, end },
      valueLoc: { start: eq + 1, end },
    })
  }

  // Shift attributes of the edited node that sit after the edit, then the tree.
  for (const [k, a] of Object.entries(attrs)) {
    if (k === patch.prop) continue
    if (a.loc.start >= from) attrs[k] = shiftAttr(a, delta)
  }
  // An undo can put an attribute back among the others; a parse reads in order.
  if (patch.op === 'add') {
    attrs = Object.fromEntries(
      Object.entries(attrs).sort(([, a], [, b]) => a.loc.start - b.loc.start),
    )
  }
  const tree = moveAfter(doc.tree, from, delta, node.address, attrs)
  return { ...doc, tree, source }
}

/** A range after `from` moves; one spanning it grows at the end. */
function moveRange(r: Range, from: number, delta: number): Range {
  if (r.start >= from) return { start: r.start + delta, end: r.end + delta }
  if (r.end >= from) return { start: r.start, end: r.end + delta }
  return r
}

/**
 * The tree with every offset at or after `from` moved by `delta` and the
 * node at `target` given `attrs`. Nodes that end before `from` are shared.
 */
function moveAfter(
  node: UidxNode,
  from: number,
  delta: number,
  target: string,
  attrs: Record<string, UidxAttr>,
): UidxNode {
  const isTarget = node.address === target
  if (!isTarget && node.loc.end < from) return node
  const moved: UidxNode = {
    ...node,
    loc: moveRange(node.loc, from, delta),
    openTagLoc: moveRange(node.openTagLoc, from, delta),
    attrs: isTarget ? attrs : node.loc.start >= from ? shiftAttrs(node.attrs, delta) : node.attrs,
    children: node.children.map((c) => moveAfter(c, from, delta, target, attrs)),
  }
  return moved
}

type StructuralPatch = Extract<UidxPatch, { op: 'insert-node' | 'remove-node' | 'move-node' }>

const isStructural = (patch: UidxPatch): patch is StructuralPatch =>
  patch.op === 'insert-node' || patch.op === 'remove-node' || patch.op === 'move-node'

/** A document whose `sourceHash` is stale; the caller hashes once, at the end. */
interface Step {
  doc: UidxDocument
  /** What was re-lowered or lost a child. */
  address: string
}

/**
 * One node inserted, removed or moved, without re-lowering its siblings.
 *
 * Re-lowering the parent is the honest general answer, and for a child of the
 * page the parent *is* the page: adding one rectangle re-parsed the whole file,
 * 2 s on a 24k-layer page. A parent that is not `SHAPED` checks nothing about its
 * children but that their names differ, so only the node that arrived needs
 * lowering. Returns null when that cannot be vouched for, and the caller
 * re-lowers instead.
 */
function takeStructure(
  doc: UidxDocument,
  patch: StructuralPatch,
): { doc: UidxDocument; address: string | null } | null {
  let source: string
  try {
    source = applyPatch(doc.source, patch, { document: doc, validate: false }).source
  } catch {
    return null
  }
  if (source === doc.source) return { doc, address: null }
  if (patch.op === 'insert-node') {
    return insertedChild(doc, source, patch.parent, patch.index, patch.was)
  }
  if (patch.op === 'remove-node') return removedChild(doc, source, patch.address)

  // A move is the removal and then the insertion, each on its own terms: the
  // two parents may be at opposite ends of the page. One that also gives the
  // old parent its closing tag back edits a third place, and is re-lowered.
  if (patch.emptied !== undefined) return null
  const span = travellingSpan(doc, resolve(doc.tree, patch.address)!)
  const without = doc.source.slice(0, span.start) + doc.source.slice(span.end)
  const removed = removedChild(doc, without, patch.address)
  return removed && insertedChild(removed.doc, source, patch.newParent, patch.index, patch.was)
}

const onlySpace = (text: string): boolean => /^[ \t\r]*$/.test(text)

/** Whether nothing but whitespace follows the offset on its line. */
function lineEndsAt(source: string, offset: number): boolean {
  const newline = source.indexOf('\n', offset)
  return onlySpace(source.slice(offset, newline === -1 ? source.length : newline))
}

function removedChild(doc: UidxDocument, source: string, address: string): Step | null {
  const path = pathTo(doc, address)
  if (!path || path.length < 2) return null
  const node = path[path.length - 1]!
  const ancestors = path.slice(0, -1)
  const parent = ancestors[ancestors.length - 1]!
  if (parent.synthetic) return null
  if (SHAPED.has(parent.element)) {
    // The parent's own checks read its children, so the parent is re-lowered.
    return relower(doc, source, node.loc, true)
  }
  // Something else on the node's line would join another line once it is gone.
  if (!onlySpace(doc.source.slice(lineStartOf(doc.source, node.loc.start), node.loc.start))) {
    return null
  }
  if (!lineEndsAt(doc.source, node.loc.end)) return null
  const delta = source.length - doc.source.length
  const tree = respliced(ancestors, node.loc.end, delta, (children) =>
    children.filter((_, i) => parent.children[i] !== node),
  )
  return { doc: { ...doc, tree, source }, address: parent.address }
}

function insertedChild(
  doc: UidxDocument,
  source: string,
  parentAddress: string,
  index: number,
  was: UidxPlace | undefined,
): Step | null {
  const ancestors = pathTo(doc, parentAddress)
  if (!ancestors) return null
  const parent = ancestors[ancestors.length - 1]!
  if (parent.synthetic) return null
  // An empty parent changes its own tags to take a child, and is cheap to
  // re-lower for the same reason.
  if (SHAPED.has(parent.element) || parent.children.length === 0) {
    return relower(doc, source, parent.loc, false)
  }

  const slot = Math.max(0, Math.min(index, parent.children.length))
  const { at } = insertionPoint(doc.source, parent, parent.children, slot, was)
  const delta = source.length - doc.source.length
  // The splice has to be exactly one block, here, on lines of its own.
  if (delta <= 0 || source.slice(0, at) !== doc.source.slice(0, at)) return null
  if (source.slice(at + delta) !== doc.source.slice(at)) return null
  if (!lineEndsAt(doc.source, at)) return null
  const newline = source.indexOf('\n', at)
  if (newline === -1 || newline >= at + delta || !onlySpace(source.slice(at, newline))) return null

  const fresh = lowerAt(doc, ancestors, source, newline + 1, at + delta)
  if (!fresh || parent.children.some((c) => c.name === fresh.name)) return null
  const tree = respliced(ancestors, at, delta, (children) => [
    ...children.slice(0, slot),
    fresh,
    ...children.slice(slot),
  ])
  return { doc: { ...doc, tree, source }, address: fresh.address }
}

/**
 * The spine rebuilt around an edit to the last ancestor's children: every
 * ancestor grows by `delta`, everything at or after `end` moves by it, and what
 * comes before is shared.
 */
function respliced(
  ancestors: readonly UidxNode[],
  end: number,
  delta: number,
  place: (children: UidxNode[]) => UidxNode[],
): UidxNode {
  const rebuild = (depth: number): UidxNode => {
    const here = ancestors[depth]!
    const next = ancestors[depth + 1]
    const children = here.children.map((c) =>
      c === next ? rebuild(depth + 1) : c.loc.start >= end ? shifted(c, delta) : c,
    )
    return {
      ...here,
      loc: { start: here.loc.start, end: here.loc.end + delta },
      children: next ? children : place(children),
    }
  }
  return rebuild(0)
}

function relowerBatch(doc: UidxDocument, patches: readonly UidxPatch[]): IncrementalResult {
  const spliced = applyPatches(doc.source, patches, { document: doc, validate: false })
  if (spliced.source === doc.source) return { doc, changed: [], fellBack: false }

  const reshape = patches.some(
    (p) =>
      p.op === 'insert-node' ||
      p.op === 'remove-node' ||
      p.op === 'move-node' ||
      p.op === 'retag' ||
      ((p.op === 'set' || p.op === 'add' || p.op === 'remove') && p.prop === 'name'),
  )
  const fast = relower(doc, spliced.source, spliced.changedRange, reshape)
  if (fast) return { doc: fast.doc, changed: [fast.address], fellBack: false }

  const { doc: full, diagnostics } = parse(spliced.source)
  if (!full) {
    const detail = diagnostics
      .filter((d) => d.severity === 'error')
      .map((d) => `${d.line}:${d.column} ${d.code}: ${d.message}`)
      .join('; ')
    throw new PatchError(`the patch would produce an invalid document and was rejected — ${detail}`)
  }
  return { doc: full, changed: [], fellBack: true }
}

interface Located {
  /** Root first, the parent of `node` last. */
  ancestors: UidxNode[]
  node: UidxNode
  index: number
}

/**
 * The deepest node whose span holds the range, then the parent-bump rule.
 *
 * An empty range is an insertion point, and a point on a sibling's boundary
 * belongs to the parent, not the sibling — so containment is strict for
 * points. `reshape` says whether the parent's shape checks could be affected
 * (a name, an element, a child count), which is when the bump applies; an
 * attribute on a grandchild cannot change a variant's arity.
 */
function locate(doc: UidxDocument, range: Range, reshape: boolean): Located | null {
  const path: UidxNode[] = []
  let at = doc.tree
  if (range.start < at.loc.start || range.end > at.loc.end) return null
  const holds = (c: UidxNode): boolean =>
    range.start === range.end
      ? c.loc.start < range.start && range.end < c.loc.end
      : c.loc.start <= range.start && range.end <= c.loc.end
  for (;;) {
    const child = at.children.find(holds)
    if (!child) break
    path.push(at)
    at = child
  }
  // Root, or a synthetic page's only child standing in for it: full parse.
  if (path.length === 0) return null
  // One level: the parent's checks read its children's names and count. The
  // grandparent's read the parent's own attributes, which this change did not
  // touch — a variant's coordinates are its attributes, not its child's name.
  if (reshape && path.length > 1 && SHAPED.has(path[path.length - 1]!.element)) {
    at = path.pop()!
  }
  const parent = path[path.length - 1]!
  if (parent.synthetic) return null
  return { ancestors: path, node: at, index: parent.children.indexOf(at) }
}

function lineStartOf(source: string, offset: number): number {
  let i = offset
  while (i > 0 && source[i - 1] !== '\n') i--
  return i
}

/** The same record with one attribute replaced or added, keeping a fast shape. */
function withAttr(
  attrs: Record<string, UidxAttr>,
  name: string,
  attr: UidxAttr | null,
): Record<string, UidxAttr> {
  const out: Record<string, UidxAttr> = {}
  for (const key in attrs) {
    if (key === name) {
      if (attr) out[key] = attr
      continue
    }
    out[key] = attrs[key]!
  }
  if (attr && !(name in attrs)) out[name] = attr
  return out
}

function relower(
  doc: UidxDocument,
  nextSource: string,
  changed: Range,
  reshape: boolean,
): { doc: UidxDocument; address: string } | null {
  const found = locate(doc, changed, reshape)
  if (!found) return null
  const { ancestors, node: old, index } = found
  const parent = ancestors[ancestors.length - 1]!
  const delta = nextSource.length - doc.source.length

  const replacement = lowerAt(
    doc,
    ancestors,
    nextSource,
    lineStartOf(doc.source, old.loc.start),
    old.loc.end + delta,
  )
  if (!replacement) return null

  if (parent.children.some((c, i) => i !== index && c.name === replacement.name)) return null

  const tree = respliced(ancestors, old.loc.end, delta, (children) =>
    children.map((c, i) => (i === index ? replacement : c)),
  )
  const next: UidxDocument = {
    ...doc,
    tree,
    source: nextSource,
    sourceHash: fnv1a(nextSource),
  }
  delete (next as { predicted?: true }).predicted
  // Deliberately not `assertOffsetInvariant` here: it walks every attribute of
  // the page, which on atlas is ~50ms *per edit* on the client's hot path.
  // The tests assert it after every case instead — the invariant is a fact
  // about this code, not about the document it was handed.
  return { doc: next, address: replacement.address }
}
