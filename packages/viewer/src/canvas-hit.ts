import type { SceneGraph, SceneNode } from '@open-pencil/scene-graph'

/**
 * What the canvas needs to know to answer "what is under the pointer".
 *
 * `enteredContainerId` is the container the author has stepped into; a hit is
 * looked for inside it, and on the whole page when there is none.
 */
export interface HitScope {
  graph: SceneGraph
  currentPageId: string
  enteredContainerId: string | null
}

/**
 * The layer a click at a page point lands on.
 *
 * The SDK's editor has a `hitTestAtPoint` of its own, and it is not used here:
 * it opens containers by what is selected, so where one click lands depends on
 * the click before it. This canvas descends by double-click instead: a plain
 * click reaches through frames to the layer it lands on and stops at groups,
 * components and instances, and a stepped-into container limits where it looks.
 * `deep` reaches past those too, to the innermost layer.
 */
export function hitAt(scope: HitScope, x: number, y: number, deep = false): SceneNode | null {
  const { graph, currentPageId, enteredContainerId } = scope
  const within =
    enteredContainerId && graph.getNode(enteredContainerId) ? enteredContainerId : currentPageId
  return deep ? graph.hitTestDeep(x, y, within) : graph.hitTest(x, y, within)
}

/**
 * The container one level out from the one stepped into, or null for the page.
 *
 * The SDK leaves every entered container at once. Here each Escape, or each
 * click on empty canvas, undoes one double-click.
 */
export function containerAround(scope: HitScope): string | null {
  const { graph, currentPageId, enteredContainerId } = scope
  const parentId = enteredContainerId ? graph.getNode(enteredContainerId)?.parentId : null
  return parentId && parentId !== currentPageId ? parentId : null
}
