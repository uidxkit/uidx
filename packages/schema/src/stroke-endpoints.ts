import type { SceneNode, StrokeCap, VectorNetwork } from '@open-pencil/scene-graph'
import { arrowEndpointAngle } from '@open-pencil/scene-graph/arrow-caps'
import { aliasTarget, type JsonValue } from '@uidx/format'

export const STROKE_ENDPOINT_CAPS = [
  'NONE',
  'ROUND',
  'SQUARE',
  'ARROW_LINES',
  'ARROW_EQUILATERAL',
  'TRIANGLE_REVERSE',
  'DIAMOND_FILLED',
  'CIRCLE_FILLED',
] as const

/** The scene's name for a cap the file writes. Only the triangle differs. */
export function sceneCap(cap: string): StrokeCap {
  return (cap === 'TRIANGLE_REVERSE' ? 'TRIANGLE_FILLED' : cap) as StrokeCap
}

/** The file's name for a cap the scene holds. */
export function uidxCap(cap: string): string {
  return cap === 'TRIANGLE_FILLED' ? 'TRIANGLE_REVERSE' : cap
}

export type StrokeEndpointProp = 'strokeStartCap' | 'strokeEndCap'
export function isStrokeEndpointProp(prop: string): prop is StrokeEndpointProp {
  return prop === 'strokeStartCap' || prop === 'strokeEndCap'
}

/** One loose end of an open path: the vertex it sits on, and which end of the path it is. */
export interface VectorEndpoint {
  vertex: number
  start: boolean
}

/** The vertices exactly one segment touches, leaving out ends with no direction. */
export function vectorEndpoints(network: VectorNetwork | null | undefined): VectorEndpoint[] {
  if (!network) return []
  const links = network.vertices.map((): { segment: number; start: boolean }[] => [])
  network.segments.forEach((segment, index) => {
    links[segment.start]?.push({ segment: index, start: true })
    links[segment.end]?.push({ segment: index, start: false })
  })
  return links.flatMap((edges, vertex) => {
    if (edges.length !== 1) return []
    const { segment, start } = edges[0]!
    if (arrowEndpointAngle(network, segment, start ? 'start' : 'end') === null) return []
    return [{ vertex, start }]
  })
}

/** Endpoint properties decorate the network without altering its path geometry. */
export function withStrokeEndpoints(
  network: VectorNetwork,
  caps: { strokeStartCap?: JsonValue; strokeEndCap?: JsonValue },
  resolveAlias?: (address: string) => JsonValue | undefined,
): VectorNetwork {
  const vertices = network.vertices.map((vertex) => ({ ...vertex }))
  for (const endpoint of vectorEndpoints(network)) {
    const value = caps[endpoint.start ? 'strokeStartCap' : 'strokeEndCap']
    const target = value === undefined ? null : aliasTarget(value)
    const cap = target === null ? value : resolveAlias?.(target)
    if (typeof cap === 'string' && (STROKE_ENDPOINT_CAPS as readonly string[]).includes(cap))
      vertices[endpoint.vertex]!.strokeCap = sceneCap(cap)
  }
  return { ...network, vertices }
}

export function strokeEndpointValue(node: Partial<SceneNode>, prop: StrokeEndpointProp): string {
  const start = prop === 'strokeStartCap'
  const endpoint = vectorEndpoints(node.vectorNetwork).find((end) => end.start === start)
  return uidxCap(
    (endpoint ? node.vectorNetwork?.vertices[endpoint.vertex]?.strokeCap : undefined) ??
      node.strokeCap ??
      'NONE',
  )
}
