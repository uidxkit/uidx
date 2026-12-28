/**
 * The picture on each lesson card: the lesson's idea as a line drawing. Lines
 * are gray, surfaces are filled, and blue marks the one thing the lesson is
 * about.
 */
const rect = (kind, x, y, w, h, rx = 0) =>
  `<rect class="${kind}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`
const circle = (kind, cx, cy, r) => `<circle class="${kind}" cx="${cx}" cy="${cy}" r="${r}"/>`
const path = (kind, d) => `<path class="${kind}" d="${d}"/>`
const each = (items, draw) => items.map(draw).join('')
const text = (x, y, w) => rect('words', x, y, w, 6, 3)
const handle = (x, y) => rect('handle', x - 4, y - 4, 8, 8)
const selected = (x, y, w, h) =>
  rect('mark', x, y, w, h) +
  each(
    [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ],
    ([a, b]) => handle(a, b),
  )
const pointer = (x, y) =>
  `<path class="pointer" transform="translate(${x} ${y})" d="M0 0L0 26L7.2 19.5L12.5 31L18 28.6L12.9 17.3L22 16.5Z"/>`
const leaf = (kind, x, y, s) =>
  path(
    kind,
    `M${x} ${y}c${s * 0.55} 0 ${s} ${s * 0.45} ${s} ${s}c${-s * 0.55} 0 ${-s} ${-s * 0.45} ${-s} ${-s}Z`,
  )
const code = (x, y, widths) => each(widths, ([indent, w], i) => text(x + indent, y + i * 18, w))

const COVERS = {
  // The canvas and its panels.
  'designers/1':
    rect('panel', 60, 40, 280, 160, 8) +
    path('line', 'M122 40V200M278 40V200') +
    each([0, 1, 2, 3], (i) => text(74, 60 + i * 18, [34, 26, 30, 20][i])) +
    each([0, 1, 2], (i) => rect('line', 290, 58 + i * 28, 38, 16, 3)) +
    selected(156, 82, 88, 64) +
    pointer(228, 128),
  // Drawing a plant with the pen.
  'designers/2':
    path('line', 'M168 150h64l-7 46h-50Z') +
    path('line', 'M200 150C200 118 214 92 246 74C250 110 234 138 200 150Z') +
    path('accent', 'M200 150C196 112 176 78 136 62C134 104 156 140 200 150Z') +
    path('mark', 'M136 62L176 44M136 62L118 96') +
    circle('handle', 176, 44, 4) +
    circle('handle', 118, 96, 4) +
    handle(136, 62) +
    handle(200, 150),
  // Colors with names.
  'designers/3': each(
    [
      ['accent', 78],
      ['solid', 46],
      ['line', 60],
    ],
    ([kind, w], i) =>
      rect('panel', 90, 46 + i * 52, 220, 42, 8) +
      rect(kind, 102, 56 + i * 52, 22, 22, 5) +
      text(140, 64 + i * 52, w) +
      text(262, 64 + i * 52, 34),
  ),
  // A card whose spacing is set by auto layout.
  'designers/4':
    rect('panel', 130, 32, 140, 176, 10) +
    rect('line', 146, 48, 108, 62, 5) +
    rect('accent', 146, 110, 108, 16) +
    text(146, 131, 72) +
    rect('accent', 146, 142, 108, 16) +
    rect('line', 146, 162, 60, 28, 6) +
    path('mark', 'M284 110H296M284 126H296M290 110V126'),
  // One component and its copies.
  'designers/5':
    each(
      [56, 164, 272],
      (x, i) =>
        rect('panel', x, 84, 72, 72, 8) + leaf(i === 0 ? 'accent' : 'line', x + 16, 100, 40),
    ) + selected(56, 84, 72, 72),
  // Three states of a button.
  'designers/6':
    each(
      ['solid', 'accent', 'line'],
      (kind, i) =>
        rect(kind, 134, 46 + i * 54, 132, 38, 8) +
        rect(kind === 'line' ? 'words' : 'cut', 172, 62 + i * 54, 56, 6, 3),
    ) + pointer(244, 122),
  // The finished page.
  'designers/7':
    rect('panel', 60, 36, 280, 168, 8) +
    text(78, 54, 40) +
    each([0, 1, 2], (i) => text(246 + i * 28, 54, 18)) +
    path('line', 'M60 74H340') +
    each(
      [78, 166, 254],
      (x, i) =>
        rect('line', x, 90, 68, 68, 5) +
        leaf(i === 1 ? 'accent' : 'line', x + 18, 106, 32) +
        text(x, 170, 44) +
        text(x, 184, 26),
    ),
  // A terminal.
  'developers/1':
    rect('panel', 80, 44, 240, 152, 8) +
    path('line', 'M80 70H320') +
    each([0, 1, 2], (i) => circle('line', 96 + i * 14, 57, 3.5)) +
    path('mark', 'M100 92l10 9l-10 9') +
    text(122, 98, 92) +
    text(100, 126, 130) +
    text(100, 144, 84) +
    rect('accent', 100, 162, 9, 16),
  // Raw values, and the names that point at them.
  'developers/2':
    each(
      [52, 104, 156],
      (y, i) =>
        rect(['accent', 'solid', 'line'][i], 88, y, 32, 32, 6) +
        rect('panel', 216, y, 100, 32, 6) +
        text(230, y + 13, [52, 40, 62][i]),
    ) +
    path('mark', 'M120 68H216') +
    path('line', 'M120 120H216M120 172H216'),
  // A component made of parts.
  'developers/3':
    rect('panel', 140, 36, 120, 168, 10) +
    rect('line', 154, 50, 92, 74, 5) +
    text(154, 138, 64) +
    text(154, 153, 38) +
    rect('accent', 154, 170, 58, 20, 5) +
    selected(140, 36, 120, 168),
  // The button and the lines that describe it.
  'developers/4':
    rect('accent', 60, 100, 112, 40, 8) +
    rect('cut', 88, 117, 56, 6, 3) +
    path('line', 'M200 48V192') +
    code(228, 69, [
      [0, 76],
      [16, 92],
      [16, 60],
      [16, 80],
      [16, 48],
      [0, 44],
    ]),
  // Each value of a property chooses a drawing.
  'developers/5': each(
    [48, 104, 160],
    (y, i) =>
      rect('panel', 72, y, 96, 32, 6) +
      text(86, y + 13, [44, 58, 36][i]) +
      path(i === 1 ? 'mark' : 'line', `M168 ${y + 16}H232`) +
      rect(['solid', 'accent', 'line'][i], 232, y, 96, 32, 8),
  ),
  // The drawing beside its file.
  'developers/6':
    rect('panel', 56, 44, 288, 152, 8) +
    path('line', 'M200 44V196') +
    rect('line', 78, 66, 100, 60, 5) +
    text(78, 140, 62) +
    rect('accent', 78, 158, 48, 18, 5) +
    rect('soft', 201, 118, 142, 18) +
    code(218, 70, [
      [0, 60],
      [14, 84],
      [14, 52],
      [14, 76],
      [14, 58],
      [0, 40],
    ]),
}

/** The drawing for lesson `id`. It takes its colors from the page. */
export function cover(id) {
  const art = COVERS[id]
  if (!art) throw new Error(`Lesson ${id} has no cover. Add one to scripts/covers.mjs.`)
  return `<svg class="cover" viewBox="0 0 400 240" aria-hidden="true">${art}</svg>`
}
