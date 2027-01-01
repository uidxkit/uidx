import type { JsonValue, UidxDocument, UidxNode } from '@uidx/format'

/**
 * Page pictures kept on disk between sessions, and the digest that says whether
 * one is still right.
 *
 * The server stores what it is given and never judges it (`pictures.ts` in
 * `@uidx/server`). Judging is this module's: a picture is named by a digest of
 * everything it was drawn from, so an edit made by anyone, with the viewer open
 * or not, gives the page a different name and the old picture is not used.
 */
export const PICTURE_ROUTE = '/__uidx/pictures'

/** Where one saved picture is served. */
export const pictureUrl = (file: string, key: string): string =>
  `${PICTURE_ROUTE}?page=${encodeURIComponent(file)}&key=${key}`

/** Page -> the key of the picture held for it, or null when the server cannot say yet. */
export async function savedPictures(): Promise<Map<string, string> | null> {
  try {
    const response = await fetch(PICTURE_ROUTE)
    if (!response.ok) return null
    const body = (await response.json()) as { pages?: Record<string, string> }
    return new Map(Object.entries(body.pages ?? {}))
  } catch {
    return null
  }
}

/** The bytes of a saved picture, or null when it is no longer there. */
export async function loadPicture(file: string, key: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(pictureUrl(file, key))
    const body = await response.arrayBuffer()
    return response.ok ? new Uint8Array(body) : null
  } catch {
    return null
  }
}

/** Keeps a picture. False when it could not be, which costs a redraw next time. */
export async function savePicture(file: string, key: string, bytes: Uint8Array): Promise<boolean> {
  try {
    const response = await fetch(pictureUrl(file, key), {
      method: 'PUT',
      headers: { 'content-type': 'image/png' },
      body: bytes as BodyInit,
    })
    // A refusal has a body, and the request stays open until it is read.
    if (!response.ok) await response.body?.cancel()
    return response.ok
  } catch {
    return false
  }
}

/**
 * The component definitions a page may draw through, its components' own included.
 *
 * Every string that names a component counts, not only `component` on an
 * `<Instance>`: an instance-swap property, a slot and an alias can each supply
 * the name. Counting one too many costs a redraw; missing one keeps a wrong
 * picture.
 */
export function definitionsOf(
  tree: UidxNode,
  components: ReadonlyMap<string, UidxNode> | undefined,
  literals: ReadonlyMap<string, JsonValue> | undefined,
): UidxNode[] {
  const found = new Map<string, UidxNode>()
  if (!components?.size) return []
  const read = (value: JsonValue | undefined): void => {
    if (typeof value === 'string') {
      const aliased = /^\{(.+)\}$/.exec(value)
      const name = aliased ? literals?.get(aliased[1]!) : value
      if (typeof name !== 'string' || found.has(name)) return
      const definition = components.get(name)
      if (!definition) return
      found.set(name, definition)
      walk(definition)
    } else if (Array.isArray(value)) value.forEach(read)
    else if (value && typeof value === 'object') Object.values(value).forEach(read)
  }
  const walk = (node: UidxNode): void => {
    for (const attr of Object.values(node.attrs)) read(attr.value)
    node.children.forEach(walk)
  }
  walk(tree)
  return [...found.keys()].sort().map((name) => found.get(name)!)
}

/** What a definition says, without where in its file it says it. */
function contentOf(node: UidxNode): unknown {
  return [
    node.element,
    node.name,
    Object.entries(node.attrs).map(([name, attr]) => [name, attr.value]),
    node.children.map(contentOf),
  ]
}

const contents = new WeakMap<UidxNode, string>()
function definitionText(node: UidxNode): string {
  let text = contents.get(node)
  if (text === undefined) contents.set(node, (text = JSON.stringify(contentOf(node))))
  return text
}

const stampOf = (doc: UidxDocument): string => `${doc.sourceHash}:${doc.source.length}`

export interface PictureSources {
  /** The viewer build. Another build may draw the same page differently. */
  build: string
  doc: UidxDocument
  definitions: readonly UidxNode[]
  tokenDocs: readonly UidxDocument[]
  /** `src` and content hash of the artwork painted with. */
  artwork: readonly (readonly [src: string, hash: string])[]
  /** The fonts added to the project. */
  fonts: readonly string[]
  width: number
  height: number
}

/** The digest a picture is stored under, or null where the browser cannot make one. */
export async function pictureKey(sources: PictureSources): Promise<string | null> {
  // An edit still on its way to the file: its values are ahead of its source.
  if (sources.doc.predicted || sources.tokenDocs.some((doc) => doc.predicted)) return null
  if (!globalThis.crypto?.subtle) return null
  const text = JSON.stringify([
    sources.build,
    sources.width,
    sources.height,
    stampOf(sources.doc),
    sources.definitions.map(definitionText),
    sources.tokenDocs.map(stampOf),
    sources.artwork,
    sources.fonts,
  ])
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
