const root = document.documentElement

// Light and dark.
const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')
if (toggle) {
  const label = toggle.querySelector('[data-theme-label]')!
  const isDark = (): boolean => root.dataset.theme !== 'light'
  const update = (): void => {
    label.textContent = isDark() ? 'Light' : 'Dark'
    toggle.setAttribute('aria-label', `Switch to ${isDark() ? 'light' : 'dark'} colors`)
  }
  toggle.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark'
    try {
      localStorage.setItem('uidx-theme', root.dataset.theme)
    } catch {
      // Private windows may refuse storage; the choice still holds for this page.
    }
    update()
  })
  update()
  toggle.hidden = false
}

// Copy buttons.
document.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>('[data-copy]')
  const text = button?.parentElement?.querySelector('code')?.textContent
  if (!button || !text) return
  navigator.clipboard.writeText(text).then(
    () => {
      button.textContent = 'Copied'
      setTimeout(() => (button.textContent = 'Copy'), 1600)
    },
    () => (button.textContent = 'Press Ctrl+C'),
  )
})

// Tabs. Without this script every choice is listed under its own heading.
for (const [group, tabs] of [...document.querySelectorAll<HTMLElement>('[data-tabs]')].entries()) {
  const panels = [...tabs.querySelectorAll<HTMLElement>(':scope > section')]
  const list = document.createElement('div')
  list.setAttribute('role', 'tablist')
  const buttons = panels.map((panel, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = panel.dataset.label ?? ''
    button.id = `tab-${group}-${index}`
    panel.id = `panel-${group}-${index}`
    button.setAttribute('role', 'tab')
    button.setAttribute('aria-controls', panel.id)
    panel.setAttribute('role', 'tabpanel')
    panel.setAttribute('aria-labelledby', button.id)
    return button
  })
  const show = (chosen: number): void => {
    panels.forEach((panel, index) => (panel.hidden = index !== chosen))
    buttons.forEach((button, index) => {
      button.setAttribute('aria-selected', String(index === chosen))
      button.tabIndex = index === chosen ? 0 : -1
    })
  }
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => show(index))
    button.addEventListener('keydown', (event) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
      if (!step) return
      const next = (index + step + buttons.length) % buttons.length
      show(next)
      buttons[next]!.focus()
    })
  })
  list.append(...buttons)
  tabs.prepend(list)
  tabs.classList.add('ready')
  show(0)
}

// The file and the drawing on the page for developers.
const pair = document.querySelector<HTMLElement>('[data-pair]')
if (pair) {
  const line = (name: string): HTMLElement | null => pair.querySelector(`[data-line="${name}"]`)
  const point = (name: string | null): void => {
    for (const item of pair.querySelectorAll<HTMLElement>('[data-line], [data-part]')) {
      item.classList.toggle(
        'on',
        name !== null && (item.dataset.line ?? item.dataset.part) === name,
      )
    }
  }
  pair.addEventListener('pointerover', (event) => {
    const item = (event.target as Element).closest<HTMLElement | SVGElement>(
      '[data-line], [data-part]',
    )
    const name = item?.dataset.line ?? item?.dataset.part ?? null
    point(name === 'leaf' || name === 'md' ? null : name)
  })
  pair.addEventListener('pointerleave', () => point('card'))
  point('card')

  /** Rewrites the numbers in a highlighted line without disturbing its colors. */
  const writeNumbers = (target: HTMLElement, numbers: string[]): void => {
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT)
    const texts: Text[] = []
    while (walker.nextNode()) texts.push(walker.currentNode as Text)
    const start = texts.findIndex((text) => text.data.includes('{'))
    for (const text of texts.slice(start)) {
      text.data = text.data.replace(/\d+(\.\d+)?/g, (old) => numbers.shift() ?? old)
    }
    target.classList.remove('changed')
    void target.offsetWidth
    target.classList.add('changed')
  }

  pair.querySelector('form')?.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement
    if (input.name === 'leaf') {
      pair.style.setProperty('--leaf', input.value)
      const channels = [1, 3, 5].map((at) =>
        String(Math.round((parseInt(input.value.slice(at, at + 2), 16) / 255) * 1000) / 1000),
      )
      writeNumbers(line('leaf')!, channels)
    } else {
      pair.style.setProperty('--gap', `${input.value}px`)
      writeNumbers(line('md')!, [input.value])
    }
  })
}

// One screen in two modes, with a line to drag between them.
const compare = document.querySelector<HTMLElement>('[data-compare]')
if (compare) {
  const slider = compare.querySelector<HTMLInputElement>('input[type=range]')!
  const move = (): void => compare.style.setProperty('--at', `${slider.value}%`)
  slider.addEventListener('input', move)
  move()
  compare.querySelector('form')!.addEventListener('change', (event) => {
    const brand = (event.target as HTMLInputElement).value
    for (const image of compare.querySelectorAll<HTMLImageElement>('[data-mode]')) {
      image.src = image.src.replace(/[^/]+$/, `${brand}-${image.dataset.mode}.png`)
    }
  })
}
