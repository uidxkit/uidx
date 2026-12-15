import { describe, expect, it } from 'vitest'
import {
  SceneGraph,
  TransformMatrix,
  getWorldMatrix,
  type SceneNode,
} from '@open-pencil/scene-graph'

/**
 * The scene graph's hit-test is patched (patches/@open-pencil__scene-graph):
 * it carries the point down the tree instead of asking every node for its world
 * matrix, and it skips subtrees whose cached bounds the point is outside. Both
 * are pure speed-ups, so the reference below is the SDK's own algorithm as it
 * shipped, and the patched one has to agree with it — including after the
 * graph is edited, because a stale bounds cache would make a node unclickable.
 */

const CONTAINERS = new Set([
  'CANVAS',
  'FRAME',
  'GROUP',
  'SECTION',
  'COMPONENT',
  'COMPONENT_SET',
  'INSTANCE',
])
const OPAQUE = new Set(['COMPONENT', 'INSTANCE'])

function contains(graph: SceneGraph, node: SceneNode, px: number, py: number): boolean {
  const inv = TransformMatrix.invert(getWorldMatrix(node, graph))
  if (!inv) return false
  const [x, y] = TransformMatrix.mapPoints(inv, [px, py]) as [number, number]
  return x >= 0 && x <= node.width && y >= 0 && y <= node.height
}

function painted(node: SceneNode): boolean {
  return node.fills.some((f) => f.visible) || node.strokes.some((s) => s.visible)
}

function reference(
  graph: SceneGraph,
  px: number,
  py: number,
  parentId: string,
  deep: boolean,
): SceneNode | null {
  const parent = graph.getNode(parentId)
  if (!parent) return null
  if (parent.clipsContent && !contains(graph, parent, px, py)) return null
  for (let i = parent.childIds.length - 1; i >= 0; i--) {
    const child = graph.getNode(parent.childIds[i]!)
    if (!child || child.internalOnly || !child.visible) continue
    if (CONTAINERS.has(child.type)) {
      if (OPAQUE.has(child.type) && !deep) {
        if (!contains(graph, child, px, py)) continue
        if (reference(graph, px, py, child.id, deep)) return child
        if (painted(child)) return child
        continue
      }
      if (child.type === 'GROUP') {
        if (!contains(graph, child, px, py)) continue
        return deep ? (reference(graph, px, py, child.id, deep) ?? child) : child
      }
      const hit = reference(graph, px, py, child.id, deep)
      if (hit) return child.locked ? child : hit
      if (contains(graph, child, px, py) && painted(child)) return child
      continue
    }
    if (contains(graph, child, px, py)) return child
  }
  return null
}

function seeded(seed: number): () => number {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

const TYPES = ['FRAME', 'GROUP', 'RECTANGLE', 'TEXT', 'COMPONENT', 'INSTANCE', 'ELLIPSE'] as const

function build(rnd: () => number): { graph: SceneGraph; page: string } {
  const graph = new SceneGraph()
  const page = graph.getNode(graph.rootId)!.childIds[0]!
  const add = (type: (typeof TYPES)[number], parentId: string, depth: number): void => {
    const node = graph.createNode(type, parentId, {
      x: rnd() * 200 - 50,
      y: rnd() * 200 - 50,
      width: rnd() * 150 + 1,
      height: rnd() * 150 + 1,
      rotation: rnd() < 0.3 ? rnd() * 360 : 0,
      flipX: rnd() < 0.15,
      flipY: rnd() < 0.15,
      clipsContent: rnd() < 0.3,
      visible: rnd() > 0.05,
      locked: rnd() < 0.05,
      fills:
        rnd() < 0.6
          ? [{ type: 'SOLID', color: { r: 1, g: 0, b: 0, a: 1 }, opacity: 1, visible: true }]
          : [],
    } as Partial<SceneNode>)
    if (depth < 4 && ['FRAME', 'GROUP', 'COMPONENT', 'INSTANCE'].includes(type)) {
      const count = Math.floor(rnd() * 4)
      for (let i = 0; i < count; i++)
        add(TYPES[Math.floor(rnd() * TYPES.length)]!, node.id, depth + 1)
    }
  }
  for (let i = 0; i < 6; i++) add('FRAME', page, 0)
  return { graph, page }
}

function agree(graph: SceneGraph, page: string, rnd: () => number): number {
  const scopes = [
    page,
    ...[...graph.nodes.values()]
      .filter((n) => n.type === 'FRAME')
      .map((n) => n.id)
      .slice(0, 3),
  ]
  let hits = 0
  for (let q = 0; q < 40; q++) {
    const px = rnd() * 500 - 150
    const py = rnd() * 500 - 150
    for (const scope of scopes) {
      for (const deep of [false, true]) {
        const want = reference(graph, px, py, scope, deep)?.id ?? null
        const got =
          (deep ? graph.hitTestDeep(px, py, scope) : graph.hitTest(px, py, scope))?.id ?? null
        expect(got, `(${px}, ${py}) in ${scope}${deep ? ', deep' : ''}`).toBe(want)
        if (want) hits++
      }
    }
  }
  return hits
}

describe('patched scene-graph hit-test', () => {
  it('answers exactly as the unpatched algorithm, rotations and flips included', () => {
    const rnd = seeded(1)
    let hits = 0
    for (let trial = 0; trial < 40; trial++) {
      const { graph, page } = build(rnd)
      hits += agree(graph, page, rnd)
    }
    // A comparison that never hits anything proves nothing.
    expect(hits).toBeGreaterThan(200)
  })

  it('keeps agreeing as nodes move, grow, appear, change parent and disappear', () => {
    const rnd = seeded(7)
    for (let trial = 0; trial < 25; trial++) {
      const { graph, page } = build(rnd)
      agree(graph, page, rnd)
      for (let step = 0; step < 20; step++) {
        const nodes = [...graph.nodes.values()].filter((n) => n.parentId && n.type !== 'CANVAS')
        const node = nodes[Math.floor(rnd() * nodes.length)]
        if (!node) break
        const roll = rnd()
        if (roll < 0.35) {
          graph.updateNode(node.id, { x: node.x + rnd() * 300 - 150, width: rnd() * 250 + 1 })
        } else if (roll < 0.5) {
          graph.updateNodePreview(node.id, { y: node.y + rnd() * 300 - 150, rotation: rnd() * 360 })
        } else if (roll < 0.65) {
          graph.createNode('RECTANGLE', node.id, {
            x: rnd() * 600 - 300,
            y: rnd() * 600 - 300,
            width: 30,
            height: 30,
          })
        } else if (roll < 0.8) {
          const targets = nodes.filter(
            (t) =>
              t.id !== node.id &&
              ['FRAME', 'GROUP'].includes(t.type) &&
              !graph.isDescendant(t.id, node.id),
          )
          const target = targets[Math.floor(rnd() * targets.length)]
          if (target) graph.reparentNode(node.id, target.id)
        } else {
          graph.deleteNode(node.id)
        }
        agree(graph, page, rnd)
      }
    }
  })
})
