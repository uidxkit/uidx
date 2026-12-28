/** The two drawings a visitor can play with on the front page. */

const SVG = 'http://www.w3.org/2000/svg'
const SEASONS = [
  {
    night: '#0f4a3c',
    tomato: '#f0533c',
    butter: '#ffe08a',
    pink: '#f6a93b',
    mint: '#b9dc8b',
    cream: '#fff8e7',
  },
  {
    night: '#5a1638',
    tomato: '#ff7d5c',
    butter: '#ffc6d9',
    pink: '#ffb23f',
    mint: '#8ec5ff',
    cream: '#fff1e8',
  },
  {
    night: '#0b3a66',
    tomato: '#2f86d6',
    butter: '#e3f4ff',
    pink: '#9fd3f5',
    mint: '#ffffff',
    cream: '#f4fbff',
  },
]

export function startBoard(): void {
  const board = document.querySelector<HTMLElement>('[data-board]')
  if (!board) return
  const svg = board.querySelector('svg')!
  const outline = board.querySelector<SVGGElement>('[data-selection]')!
  const inputs = [...board.querySelectorAll<HTMLInputElement>('input[type=color]')]
  const original = Object.fromEntries(inputs.map((input) => [input.name, input.value]))

  const setColor = (name: string, color: string): void => {
    board.style.setProperty(`--${name}`, color)
  }
  for (const input of inputs) {
    input.addEventListener('input', () => setColor(input.name, input.value))
  }
  const seasons: Record<string, string>[] = [...SEASONS, original]
  let season = 0
  board.querySelector('[data-season]')!.addEventListener('click', () => {
    const colors = seasons[season++ % seasons.length]!
    for (const input of inputs) {
      input.value = colors[input.name]!
      setColor(input.name, input.value)
    }
  })

  /** Draws the selection box around a shape, in the board's own coordinates. */
  let selected: SVGGraphicsElement | null = null
  const select = (shape: SVGGraphicsElement | null): void => {
    selected = shape
    outline.replaceChildren()
    if (!shape) return
    const box = shape.getBBox()
    const matrix = svg.getScreenCTM()!.inverse().multiply(shape.getScreenCTM()!)
    const corners = [
      [box.x, box.y],
      [box.x + box.width, box.y],
      [box.x + box.width, box.y + box.height],
      [box.x, box.y + box.height],
    ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix))
    const line = document.createElementNS(SVG, 'polygon')
    line.setAttribute('points', corners.map(({ x, y }) => `${x},${y}`).join(' '))
    const handles = corners.map(({ x, y }) => {
      const handle = document.createElementNS(SVG, 'rect')
      handle.setAttribute('x', String(x - 4))
      handle.setAttribute('y', String(y - 4))
      handle.setAttribute('width', '8')
      handle.setAttribute('height', '8')
      return handle
    })
    outline.append(line, ...handles)
  }

  const moved = new Map<SVGGraphicsElement, { x: number; y: number; place: string }>()
  const move = (shape: SVGGraphicsElement, dx: number, dy: number): void => {
    const at = moved.get(shape) ?? { x: 0, y: 0, place: shape.getAttribute('transform') ?? '' }
    at.x += dx
    at.y += dy
    moved.set(shape, at)
    shape.setAttribute('transform', `translate(${at.x} ${at.y}) ${at.place}`)
    select(shape)
  }

  svg.addEventListener('pointerdown', (event) => {
    const target = event.target as Element
    const shape = target.closest<SVGGraphicsElement>('[data-shape]')
    // The background of a piece stands for the whole piece.
    const chosen = shape ?? target.closest<SVGGraphicsElement>('[data-piece]')
    select(chosen)
    // On a touch screen the same gesture scrolls the page, so a finger only selects.
    if (!chosen || event.pointerType === 'touch') return
    event.preventDefault()
    svg.setPointerCapture(event.pointerId)
    const scale = (chosen.parentNode as SVGGraphicsElement).getScreenCTM()!.a
    let { clientX: x, clientY: y } = event
    const drag = (next: PointerEvent): void => {
      move(chosen, (next.clientX - x) / scale, (next.clientY - y) / scale)
      x = next.clientX
      y = next.clientY
    }
    svg.addEventListener('pointermove', drag)
    const stop = (): void => svg.removeEventListener('pointermove', drag)
    svg.addEventListener('pointerup', stop, { once: true })
    svg.addEventListener('pointercancel', stop, { once: true })
  })
  select(board.querySelector<SVGGraphicsElement>('[data-shape="moon"]'))
  addEventListener('resize', () => select(selected))
}

export function startQuilt(): void {
  const quilt = document.querySelector<HTMLElement>('[data-quilt]')
  if (!quilt) return
  const names = [...quilt.style].filter((name) => name.startsWith('--'))
  const copies = [...quilt.querySelectorAll<SVGUseElement>('[data-copy-of]')]
  for (const button of quilt.querySelectorAll<HTMLElement>('[data-tile]')) {
    const tile = quilt.querySelector(`#tile-${button.dataset.tile}`)!
    const point = (on: boolean): void => {
      for (const copy of copies) {
        copy.classList.toggle('faded', on && copy.dataset.copyOf !== button.dataset.tile)
      }
    }
    button.addEventListener('pointerenter', () => point(true))
    button.addEventListener('pointerleave', () => point(false))
    button.addEventListener('focus', () => point(button.matches(':focus-visible')))
    button.addEventListener('blur', () => point(false))
    button.addEventListener('click', () => {
      // Every shape takes the next color, so the shapes never blend into each other.
      for (const shape of tile.querySelectorAll('[fill]')) {
        const at = names.findIndex((name) => shape.getAttribute('fill') === `var(${name})`)
        if (at >= 0) shape.setAttribute('fill', `var(${names[(at + 1) % names.length]})`)
      }
    })
  }
}
