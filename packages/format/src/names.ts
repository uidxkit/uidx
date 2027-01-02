import { isAlias } from './alias.js'
import { resolve } from './parse.js'
import type { UidxDocument, UidxNode, UidxPatch } from './types.js'

type Pages = ReadonlyMap<string, UidxDocument>

/**
 * Why a token can't take `newName`, in the author's words, or null when it can.
 *
 * Asked before anything is written. A rename is one batch per page, so a name
 * the declaring page refuses would be found out after the other pages already
 * point at it, and a name another token holds is not refused by them at all:
 * every reference quietly moves to that other token.
 */
export function tokenNameProblem(
  pages: ReadonlyMap<string, UidxDocument>,
  address: string,
  newName: string,
): string | null {
  const collection = address.slice(0, address.indexOf('#'))
  const shape = nameShapeProblem(newName)
  if (shape) return shape
  const mark = /[#/{}]/.exec(newName)
  if (mark) return `A token name can't contain ${mark[0]}`
  const wanted = `${collection}#${newName}`
  if (wanted !== address && declares(pages, 'Variable', wanted)) {
    return `There is already a token called ${newName} in ${collection}`
  }
  return null
}

/** `tokenNameProblem` for a component, whose name is global to the document. */
export function componentNameProblem(
  pages: ReadonlyMap<string, UidxDocument>,
  name: string,
  newName: string,
): string | null {
  const shape = nameShapeProblem(newName)
  if (shape) return shape
  if (newName.includes('#')) return "A component name can't contain #"
  // `component="{x}"` would read back as a reference to a token.
  if (isAlias(newName)) return "A component name can't be wrapped in { }"
  if (newName !== name && declares(pages, 'Component', newName)) {
    return `There is already a component called ${newName}`
  }
  return null
}

function nameShapeProblem(name: string): string | null {
  if (name.trim() === '') return 'Type a name'
  // A reference is read with the spaces at its ends dropped, so it would miss.
  return name === name.trim() ? null : "A name can't start or end with a space"
}

function declares(pages: Pages, element: 'Variable' | 'Component', address: string): boolean {
  for (const doc of pages.values()) {
    if (declaration(doc, address) === element) return true
  }
  return false
}

/** What `address` declares for the whole document, or null for a plain layer. */
function declaration(doc: UidxDocument, address: string): 'Variable' | 'Component' | null {
  const element = resolve(doc.tree, address)?.element
  if (doc.tree.element === 'Tokens') return element === 'Variable' ? element : null
  return element === 'Component' ? element : null
}

/** Whether the patch gives something a new name. */
export function isRename(patch: UidxPatch): boolean {
  return patch.op === 'set' && patch.prop === 'name'
}

/**
 * Why a patch on `file` can't give its token or component the name it asks for,
 * or null: also null for a plain layer, whose page is the only one with a say.
 */
export function renameProblem(pages: Pages, file: string, patch: UidxPatch): string | null {
  if (patch.op !== 'set' || patch.prop !== 'name' || typeof patch.value !== 'string') return null
  const doc = pages.get(file)
  switch (doc ? declaration(doc, patch.address) : null) {
    case 'Variable':
      return tokenNameProblem(pages, patch.address, patch.value)
    case 'Component':
      return componentNameProblem(pages, patch.address, patch.value)
    default:
      return null
  }
}

/**
 * `renameProblem` for an edit that is worked out but not written: judged by the
 * document it would leave behind. Several names may change in one edit, so two
 * can collide with each other, and one can take a name another just gave up.
 */
export function renamedProblem(
  before: Pages,
  after: Pages,
  file: string,
  patch: UidxPatch,
): string | null {
  const doc = after.get(file)
  if (!doc || patch.op !== 'set' || patch.prop !== 'name') return null
  for (const node of declarations(doc)) {
    if (node.name !== patch.value) continue
    const problem =
      node.element === 'Variable'
        ? tokenNameProblem(after, node.address, node.name)
        : componentNameProblem(after, node.address, node.name)
    if (problem) return problem
    // A project that already holds a name twice can still be edited.
    const count = countOf(after, node)
    if (count > 1 && count > countOf(before, node)) {
      const where = node.element === 'Variable' ? ` in ${node.address.split('#')[0]}` : ''
      const kind = node.element === 'Variable' ? 'token' : 'component'
      return `There is already a ${kind} called ${node.name}${where}`
    }
  }
  return null
}

function countOf(pages: Pages, { element, address }: UidxNode): number {
  let count = 0
  for (const doc of pages.values()) {
    for (const node of declarations(doc)) {
      if (node.element === element && node.address === address) count += 1
    }
  }
  return count
}

/** The tokens of a tokens page, or the components of any other. */
function declarations(doc: UidxDocument): UidxNode[] {
  return doc.tree.element === 'Tokens'
    ? doc.tree.children.flatMap((c) => c.children.filter((n) => n.element === 'Variable'))
    : doc.tree.children.filter((n) => n.element === 'Component')
}
