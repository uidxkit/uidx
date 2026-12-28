import { projectFiles, zip } from '../zip'

/** The bar and the file panel around the canvas. `play/server.ts` is the other end. */
const find = <T extends Element>(selector: string): T => document.querySelector<T>(selector)!
const frame = find<HTMLIFrameElement>('[data-canvas]')
const select = find<HTMLSelectElement>('[data-project]')
const source = find<HTMLTextAreaElement>('[data-source]')
const marks = find<HTMLElement>('[data-marks]')
const fileName = find<HTMLElement>('[data-file-name]')
const state = find<HTMLElement>('[data-file-state]')
const panelToggle = find<HTMLButtonElement>('[data-file-toggle]')
const LINE = 20

type Message =
  | { type: 'uidx:ready'; files: Record<string, string> }
  | { type: 'uidx:failed'; message: string }
  | { type: 'uidx:file'; file: string; source: string }
  | { type: 'uidx:problem'; file: string; message: string | null }
  | { type: 'uidx:selection'; file: string; range: { start: number; end: number } | null }
  | { type: 'uidx:view'; file: string | null }

let files: Record<string, string> = {}
let open: string | null = null
let version = '0.1.8'

function load(project: string, page: string | null): void {
  files = {}
  open = page
  source.value = ''
  source.disabled = true
  marks.replaceChildren()
  fileName.textContent = 'Loading…'
  say('')
  const query = new URLSearchParams({ project })
  if (page) query.set('page', page)
  history.replaceState(null, '', `?${query}`)
  // `replace` keeps the browser's Back button for leaving, not for old projects.
  frame.contentWindow!.location.replace(new URL(`../canvas/?${query}`, location.href))
}

async function start(project: string, page: string | null): Promise<void> {
  const response = await fetch(new URL(`../projects/${project}.json`, location.href))
  if (!response.ok) {
    fileName.textContent = 'There is no project with this name.'
    return
  }
  const data = (await response.json()) as { entry: string; version: string }
  version = data.version
  select.value = project
  load(project, page ?? data.entry)
}

function say(text: string, problem = false): void {
  state.textContent = text
  state.classList.toggle('problem', problem)
}

function show(file: string | null): void {
  if (file) open = file
  if (!open || files[open] === undefined) return
  fileName.textContent = `.uidx/${open}`
  source.disabled = false
  source.value = files[open]!
  marks.replaceChildren()
  say('')
}

/** Highlights whole lines behind the text. */
function mark(from: number, to: number, kind: 'selected' | 'changed'): void {
  const bar = document.createElement('div')
  bar.className = kind
  bar.style.top = `${from * LINE}px`
  bar.style.height = `${(to - from + 1) * LINE}px`
  if (kind === 'selected') marks.querySelector('.selected')?.remove()
  else setTimeout(() => bar.remove(), 1800)
  marks.append(bar)
}

function reveal(line: number): void {
  const top = line * LINE
  const visible = source.clientHeight
  if (top < source.scrollTop || top > source.scrollTop + visible - 3 * LINE) {
    source.scrollTop = Math.max(0, top - visible / 3)
  }
}

function showChange(before: string, after: string): void {
  const old = before.split('\n')
  const now = after.split('\n')
  let first = 0
  while (first < now.length && now[first] === old[first]) first++
  let last = now.length - 1
  let end = old.length - 1
  while (last > first && end >= first && now[last] === old[end]) {
    last--
    end--
  }
  mark(first, Math.max(first, last), 'changed')
  reveal(first)
  say('Saved from the canvas')
}

window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || event.source !== frame.contentWindow) return
  const message = event.data as Message
  if (message.type === 'uidx:ready') {
    files = message.files
    show(open)
  } else if (message.type === 'uidx:failed') {
    fileName.textContent = message.message
  } else if (message.type === 'uidx:view') {
    if (message.file && message.file !== open) show(message.file)
  } else if (message.type === 'uidx:file') {
    const before = files[message.file] ?? ''
    files[message.file] = message.source
    if (message.file !== open) return
    const { scrollTop, scrollLeft } = source
    source.value = message.source
    source.scrollTop = scrollTop
    source.scrollLeft = scrollLeft
    showChange(before, message.source)
  } else if (message.type === 'uidx:problem') {
    if (message.file !== open) return
    if (message.message) say(message.message, true)
    else say('The canvas is up to date')
  } else if (message.type === 'uidx:selection') {
    if (message.file !== open) return
    marks.querySelector('.selected')?.remove()
    if (!message.range) return
    const lineAt = (offset: number): number => source.value.slice(0, offset).split('\n').length - 1
    const from = lineAt(message.range.start)
    mark(from, lineAt(message.range.end), 'selected')
    if (document.activeElement !== source) reveal(from)
  }
})

let typing: ReturnType<typeof setTimeout> | undefined
source.addEventListener('input', () => {
  if (!open) return
  marks.replaceChildren()
  files[open] = source.value
  clearTimeout(typing)
  const file = open
  typing = setTimeout(() => {
    frame.contentWindow!.postMessage(
      { type: 'uidx:edit', file, source: files[file] },
      location.origin,
    )
  }, 250)
})
source.addEventListener('scroll', () => {
  marks.style.transform = `translateY(${-source.scrollTop}px)`
})

const showPanel = (shown: boolean): void => {
  document.body.classList.toggle('no-file', !shown)
  panelToggle.setAttribute('aria-pressed', String(shown))
}
panelToggle.addEventListener('click', () => {
  showPanel(document.body.classList.contains('no-file'))
})
select.addEventListener('change', () => void start(select.value, null))
find('[data-reset]').addEventListener('click', () => void start(select.value, open))
find('[data-download]').addEventListener('click', () => {
  const url = URL.createObjectURL(
    new Blob([zip(projectFiles(select.value, version, files))], { type: 'application/zip' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = `${select.value.replaceAll('/', '-')}.zip`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
})

const query = new URLSearchParams(location.search)
// The file stays out of the way of a drawing, except in the course that teaches it.
showPanel(query.get('project')?.startsWith('developers/') ?? false)
const wide = matchMedia('(min-width: 900px)')
const begin = (): void => void start(query.get('project') ?? 'night-market', query.get('page'))
// The canvas is a 10 MB download, so a phone that can't use it never asks.
if (wide.matches) begin()
else wide.addEventListener('change', begin, { once: true })
