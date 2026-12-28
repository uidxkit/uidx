/**
 * The uidx project server, in the page.
 *
 * The viewer talks to `uidx dev` over one WebSocket and a few HTTP routes. On
 * this site there is no server, so this script runs before the viewer and
 * answers both from memory: it holds the example's `.uidx` files, applies the
 * viewer's patches with the same `@uidx/format` engine the real server uses,
 * and replies in the same protocol. The viewer itself is the shipped one,
 * unmodified.
 *
 * Nothing leaves the browser, and nothing is kept after a reload.
 */
import {
  applyPatchesIncremental,
  diffToPatches,
  parse,
  resolve,
  type Diagnostic,
  type UidxDocument,
} from '@uidx/format'
import type { ClientMessage, ServerMessage } from '@uidx/server/protocol'

interface Project {
  id: string
  entry: string
  files: Record<string, string>
}

interface Page {
  revision: number
  source: string
  /** The last document that parsed; edits from the canvas apply to this one. */
  doc: UidxDocument | null
  diagnostics: Diagnostic[]
}

const BASE = new URL('./', location.href)
const pages = new Map<string, Page>()
const sockets = new Set<PageSocket>()
const nativeFetch = globalThis.fetch.bind(globalThis)

const wanted = new URL(location.href).searchParams.get('project') ?? ''
const project: Promise<Project> = /^[a-z0-9/-]+$/.test(wanted)
  ? nativeFetch(new URL(`../projects/${wanted}.json`, BASE)).then((response) => {
      if (!response.ok) throw new Error(`No project "${wanted}" on this site.`)
      return response.json() as Promise<Project>
    })
  : Promise.reject(new Error('No project was named.'))

const ready = project.then((loaded) => {
  for (const [file, source] of Object.entries(loaded.files)) {
    const { doc, diagnostics } = parse(source)
    pages.set(file, { revision: 1, source, doc: doc ?? null, diagnostics })
  }
  return loaded
})
ready.then(
  () => tellHost({ type: 'uidx:ready', files: sources() }),
  (error: Error) => tellHost({ type: 'uidx:failed', message: error.message }),
)

function sources(): Record<string, string> {
  return Object.fromEntries([...pages].map(([file, page]) => [file, page.source]))
}

function tellHost(message: object): void {
  if (parent !== window) parent.postMessage(message, location.origin)
}

function broadcast(message: ServerMessage): void {
  for (const socket of sockets) socket.deliver(message)
}

function snapshot(file: string, page: Page): ServerMessage {
  return page.doc && page.doc.source === page.source
    ? {
        type: 'file:changed',
        file,
        revision: page.revision,
        doc: page.doc,
        sourceHash: page.doc.sourceHash,
      }
    : { type: 'file:error', file, revision: page.revision, diagnostics: page.diagnostics }
}

function announcement(entry: string): ServerMessage {
  return { type: 'document:opened', id: wanted, pages: [...pages.keys()].sort(), entry }
}

/** Token pages go first, so nothing is ever drawn with its colors missing. */
function openingMessages(entry: string): ServerMessage[] {
  const rank = ([file, page]: [string, Page]): number =>
    page.doc?.tree.element === 'Tokens' ? 0 : file === entry ? 1 : 2
  const ordered = [...pages].sort((a, b) => rank(a) - rank(b))
  return [announcement(entry), ...ordered.map(([file, page]) => snapshot(file, page))]
}

/** Every other page may use a token or component this one declares. */
function reresolveOthers(changed: string): void {
  for (const file of pages.keys()) {
    if (file !== changed) broadcast({ type: 'page:reresolve', file })
  }
}

function applyFromCanvas(
  socket: PageSocket,
  message: Extract<ClientMessage, { type: 'node:patch' }>,
): void {
  const { file, patchId } = message
  const page = pages.get(file)
  if (!page?.doc || page.doc.source !== page.source) {
    socket.deliver({
      type: 'patch:rejected',
      file,
      patchId,
      revision: page?.revision ?? 0,
      reason: page ? 'this page does not currently parse' : `no page "${file}" in this document`,
    })
    return
  }
  if (message.baseRevision !== page.revision) {
    socket.deliver({ type: 'patch:stale', file, patchId, revision: page.revision })
    return
  }
  let doc: UidxDocument
  try {
    doc = applyPatchesIncremental(page.doc, message.patches).doc
  } catch (error) {
    socket.deliver({
      type: 'patch:rejected',
      file,
      patchId,
      revision: page.revision,
      reason: (error as Error).message,
    })
    return
  }
  if (doc.source !== page.source) {
    const base = page.revision
    pages.set(file, { revision: base + 1, source: doc.source, doc, diagnostics: [] })
    broadcast({
      type: 'file:changed',
      file,
      revision: base + 1,
      patches: message.patches,
      base,
      sourceHash: doc.sourceHash,
      patchId,
    })
    reresolveOthers(file)
    tellHost({ type: 'uidx:file', file, source: doc.source })
  }
  socket.deliver({
    type: 'patch:applied',
    file,
    patchId,
    revision: pages.get(file)!.revision,
  })
}

/** Someone typed in the file, which is the other half of the loop. */
function applyFromFile(file: string, source: string): void {
  const page = pages.get(file)
  if (!page || page.source === source) return
  const { doc, diagnostics } = parse(source)
  if (!doc) {
    pages.set(file, { ...page, source, diagnostics })
    broadcast({ type: 'file:error', file, revision: page.revision, diagnostics })
    tellHost({ type: 'uidx:problem', file, message: describe(diagnostics) })
    return
  }
  const recovering = !page.doc || page.doc.source !== page.source
  const next: Page = { revision: page.revision + 1, source, doc, diagnostics: [] }
  pages.set(file, next)
  broadcast(
    recovering
      ? snapshot(file, next)
      : {
          type: 'file:changed',
          file,
          revision: next.revision,
          patches: diffToPatches(page.doc!, doc),
          base: page.revision,
          sourceHash: doc.sourceHash,
        },
  )
  reresolveOthers(file)
  tellHost({ type: 'uidx:problem', file, message: null })
}

function describe(diagnostics: Diagnostic[]): string {
  const first = diagnostics.find((d) => d.severity === 'error') ?? diagnostics[0]
  return first ? `Line ${first.line}: ${first.message}` : 'This file does not parse.'
}

function reportSelection(file: string, addresses: string[]): void {
  const doc = pages.get(file)?.doc
  const node = doc && addresses[0] ? resolve(doc.tree, addresses[0]) : null
  tellHost({ type: 'uidx:selection', file, range: node ? node.loc : null })
}

/** The slice of WebSocket the viewer uses. */
class PageSocket {
  onopen: ((event: unknown) => unknown) | null = null
  onclose: ((event: unknown) => unknown) | null = null
  onerror: ((event: unknown) => unknown) | null = null
  onmessage: ((event: { data: unknown }) => unknown) | null = null

  constructor() {
    void ready.then((loaded) => {
      sockets.add(this)
      this.onopen?.({})
      for (const message of openingMessages(loaded.entry)) this.deliver(message)
    })
  }

  deliver(message: ServerMessage): void {
    // A copy, and later: the viewer was written against a wire.
    const data = JSON.stringify(message)
    queueMicrotask(() => this.onmessage?.({ data }))
  }

  send(raw: string): void {
    const message = JSON.parse(raw) as ClientMessage
    if (message.type === 'node:patch') applyFromCanvas(this, message)
    else if (message.type === 'selection:changed') reportSelection(message.file, message.addresses)
    else if (message.type === 'page:request') {
      const page = pages.get(message.file)
      if (page) this.deliver(snapshot(message.file, page))
    }
  }

  close(): void {
    sockets.delete(this)
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function createPage(name: unknown): Response {
  const stem = String(name ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  if (!stem) return json(400, { error: 'Use a name containing Latin letters or numbers.' })
  const file = `${stem}.uidx`
  if (pages.has(file)) return json(409, { error: 'A page with this filename already exists.' })
  const source = `---\nid: ${JSON.stringify(stem)}\n---\n\n## Core Intent\n\nDescribe what this page is for.\n\n## Visual Contract\n\n<Page>\n</Page>\n`
  const page: Page = { revision: 1, source, doc: parse(source).doc ?? null, diagnostics: [] }
  pages.set(file, page)
  broadcast(announcement(file))
  broadcast(snapshot(file, page))
  tellHost({ type: 'uidx:file', file, source })
  return json(201, { file })
}

globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href)
  // The optional chat service runs on the reader's own machine. Asking for it
  // from a public page would raise the browser's local-network prompt.
  if (url.origin !== location.origin) return json(404, { error: 'Not available on this site.' })
  if (url.pathname === '/__uidx/pages') {
    return createPage((JSON.parse(String(init?.body ?? '{}')) as { name?: unknown }).name)
  }
  if (url.pathname.startsWith('/__uidx/fonts')) {
    const reading = (init?.method ?? 'GET') === 'GET'
    return reading
      ? json(200, [])
      : json(400, { error: 'Adding fonts needs uidx running in your own project.' })
  }
  if (url.pathname.startsWith('/__uidx/')) return json(404, { error: 'Not found.' })
  // The viewer expects to live at the root of its own server.
  const face = /^\/(?:fonts\/)?(Inter-\w+\.ttf)$/.exec(url.pathname)
  if (face) return nativeFetch(new URL(`fonts/${face[1]}`, BASE), init)
  if (url.pathname === '/canvaskit.wasm') {
    return nativeFetch(new URL(url.pathname.slice(1), BASE), init)
  }
  return nativeFetch(input, init)
}

globalThis.WebSocket = PageSocket as unknown as typeof WebSocket

window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || event.source !== parent) return
  const message = event.data as { type?: string; file?: string; source?: string }
  if (message?.type === 'uidx:edit' && message.file && typeof message.source === 'string') {
    applyFromFile(message.file, message.source)
  }
})

// Follow the viewer's own navigation, so the file beside it is the page on it.
const reportView = (): void =>
  tellHost({ type: 'uidx:view', file: new URL(location.href).searchParams.get('page') })
for (const method of ['pushState', 'replaceState'] as const) {
  const original = history[method].bind(history)
  history[method] = (...args: Parameters<History['pushState']>): void => {
    original(...args)
    reportView()
  }
}
window.addEventListener('popstate', reportView)
