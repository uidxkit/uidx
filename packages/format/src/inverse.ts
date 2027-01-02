import { addressOf, resolve, resolveParent } from './parse.js'
import { applyPatchesIncremental } from './incremental.js'
import {
  PatchError,
  attrPlaceOf,
  spelling,
  placeOf,
  tagTail,
  travellingSpan,
  withLeadingWhitespace,
} from './patch.js'
import { predictDocument } from './predict.js'
import type { UidxDocument, UidxNode, UidxNodeSpec, UidxPatch } from './types.js'

/** A node as an insert spec: attrs by value, children recursively. */
export function toNodeSpec(node: UidxNode): UidxNodeSpec {
  const attrs = Object.fromEntries(Object.entries(node.attrs).map(([k, a]) => [k, a.value]))
  return node.children.length
    ? { element: node.element, attrs, children: node.children.map(toNodeSpec) }
    : { element: node.element, attrs }
}

/**
 * The batch that undoes `patches`, computed against the document they were
 * written for (spec §5). Later ops in a batch are inverted against the
 * document as the earlier ones leave it, and the result is emitted newest
 * first, so applying it walks the edit back step by step.
 *
 * Undo in this design is a *new* write through the same channel, never a
 * rewind — which is why the answer is patches and not a source string.
 */
export function inversePatches(doc: UidxDocument, patches: readonly UidxPatch[]): UidxPatch[] {
  const out: UidxPatch[] = []
  let current = doc
  // With a structural op in the batch every step is inverted against the real
  // text it will undo, because that text is what the undo puts back. Only a
  // predicted document has none to offer: its spans are not its source's.
  const real = !doc.predicted && patches.some((p) => STRUCTURAL.has(p.op))
  for (const [i, patch] of patches.entries()) {
    // A rename moves the address of everything inside the node, and `advance`
    // cannot say to where. A later op would be inverted against names that are
    // already gone, so the caller falls back to diffing the two documents.
    if (!real && renames(patch) && i < patches.length - 1) {
      throw new PatchError('a rename followed by other edits cannot be inverted up front')
    }
    out.unshift(...invertOne(current, patch))
    if (i === patches.length - 1) break
    current = real ? applyPatchesIncremental(current, [patch]).doc : advance(current, patch)
  }
  return out
}

const STRUCTURAL = new Set<UidxPatch['op']>(['insert-node', 'remove-node', 'move-node'])

/** Whether this patch changes the name an address is made of. */
function renames(patch: UidxPatch): boolean {
  return (
    (patch.op === 'set' || patch.op === 'add' || patch.op === 'remove') && patch.prop === 'name'
  )
}

/** Where a node answers once `patch` has run, which is where its inverse goes. */
function addressAfter(doc: UidxDocument, patch: UidxPatch & { op: 'set' | 'add' }): string {
  if (patch.prop !== 'name' || typeof patch.value !== 'string') return patch.address
  const parent = resolveParent(doc.tree, patch.address)
  return parent ? addressOf(parent.address, patch.value) : patch.address
}

function mustResolve(doc: UidxDocument, address: string): UidxNode {
  const node = resolve(doc.tree, address)
  if (!node) throw new PatchError(`no node at address ${JSON.stringify(address)}`)
  return node
}

function invertOne(doc: UidxDocument, patch: UidxPatch): UidxPatch[] {
  switch (patch.op) {
    case 'set': {
      const attr = mustResolve(doc, patch.address).attrs[patch.prop]
      if (!attr) {
        throw new PatchError(`${patch.address} has no attribute "${patch.prop}" to restore`)
      }
      return [
        {
          op: 'set',
          address: addressAfter(doc, patch),
          prop: patch.prop,
          value: attr.value,
          ...spelling(attr),
        },
      ]
    }
    case 'add':
      return [{ op: 'remove', address: addressAfter(doc, patch), prop: patch.prop }]
    case 'remove': {
      const node = mustResolve(doc, patch.address)
      const attr = node.attrs[patch.prop]
      if (!attr) {
        throw new PatchError(`${patch.address} has no attribute "${patch.prop}" to restore`)
      }
      const was = attrPlaceOf(doc, node, patch.prop)
      return [
        {
          op: 'add',
          address: patch.address,
          prop: patch.prop,
          value: attr.value,
          ...spelling(attr),
          ...(was && { was }),
        },
      ]
    }
    case 'set-mode': {
      const variable = mustResolve(doc, patch.address)
      const mode = variable.children.find(
        (c) => c.element === 'Mode' && c.attrs.name?.value === patch.mode,
      )
      const attr = mode?.attrs.value
      if (!attr) {
        throw new PatchError(`${patch.address} has no mode "${patch.mode}" to restore`)
      }
      return [
        {
          op: 'set-mode',
          address: patch.address,
          mode: patch.mode,
          value: attr.value,
          ...spelling(attr),
        },
      ]
    }
    case 'insert-node': {
      const name = patch.node.attrs.name
      if (typeof name !== 'string') {
        throw new PatchError('an insert-node without a name attribute cannot be inverted')
      }
      mustResolve(doc, patch.parent)
      return [{ op: 'remove-node', address: addressOf(patch.parent, name) }]
    }
    case 'remove-node': {
      const node = mustResolve(doc, patch.address)
      const parent = resolveParent(doc.tree, patch.address)
      if (!parent) throw new PatchError('the root cannot be removed, so there is nothing to invert')
      const index = parent.children.indexOf(node)
      const undo: UidxPatch = {
        op: 'insert-node',
        parent: parent.address,
        index,
        node: toNodeSpec(node),
      }
      if (!doc.predicted) undo.was = placeOf(doc, node, withLeadingWhitespace(doc.source, node.loc))
      return [undo]
    }
    case 'move-node': {
      const node = mustResolve(doc, patch.address)
      const parent = resolveParent(doc.tree, patch.address)
      if (!parent) throw new PatchError('the root cannot be moved, so there is nothing to invert')
      const index = parent.children.indexOf(node)
      const newParent = mustResolve(doc, patch.newParent)
      const undo: UidxPatch = {
        op: 'move-node',
        address: addressOf(patch.newParent, node.name),
        newParent: parent.address,
        index,
      }
      if (!doc.predicted) {
        undo.was = placeOf(doc, node, travellingSpan(doc, node))
        if (newParent.children.length === 0) undo.emptied = tagTail(doc, newParent)
      }
      return [undo]
    }
    default:
      throw new PatchError(`the "${patch.op}" op cannot be inverted`)
  }
}

/** The document after `patch`, well enough for the next inversion to read. */
function advance(doc: UidxDocument, patch: UidxPatch): UidxDocument {
  switch (patch.op) {
    case 'set':
    case 'add':
    case 'remove':
    case 'set-mode':
      return predictDocument(doc, [patch])
    default:
      // A structural op moves addresses. Inverting later ops against the
      // pre-op document is right for every op that does not name what this
      // one moved, and a batch that does is one the server re-parses between.
      return doc
  }
}
