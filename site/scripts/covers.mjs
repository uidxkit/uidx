/**
 * The picture on each lesson card: the lesson's idea, in the shapes of the
 * quilt example. The names in `fill` are the site's own art colors.
 */
const box = (x, y, w, h, fill, rx = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="var(--art-${fill})"/>`
const dot = (cx, cy, r, fill) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--art-${fill})"/>`
const path = (d, fill) => `<path d="${d}" fill="var(--art-${fill})"/>`
const line = (d, color, width = 3) =>
  `<path d="${d}" fill="none" stroke="var(--art-${color})" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const pointer = (x, y, fill = 'night') =>
  `<path d="M0 0L0 40L11 30L19 47L28 43L20 26L34 25Z" transform="translate(${x} ${y})" fill="var(--art-${fill})" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`
const handle = (x, y) =>
  `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" fill="#fff" stroke="var(--art-cobalt)" stroke-width="3"/>`
const frame = (x, y, w, h) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="var(--art-cobalt)" stroke-width="3"/>${handle(x, y)}${handle(x + w, y)}${handle(x, y + h)}${handle(x + w, y + h)}`
const leaf = (x, y, s, fill) =>
  path(
    `M${x} ${y}c${s * 0.55} 0 ${s} ${s * 0.45} ${s} ${s}c${-s * 0.55} 0 ${-s} ${-s * 0.45} ${-s} ${-s}Z`,
    fill,
  )
const pot = (x, y, fill = 'coral') =>
  box(x - 8, y, 96, 20, fill, 5) + path(`M${x} ${y + 20}h80l-9 62h-62Z`, fill)
const plant = (x, y, a = 'pine', b = 'cobalt') =>
  leaf(x - 24, y - 84, 64, a) +
  path(`M${x + 104} ${y - 98}c-34 0 -62 28 -62 98c34 0 62 -28 62 -98Z`, b) +
  pot(x, y)
const code = (x, y, widths, fill) =>
  widths.map(([indent, w], i) => box(x + indent, y + i * 22, w, 9, fill, 4.5)).join('')

const COVERS = {
  'designers/1': [
    'butter',
    dot(130, 120, 62, 'coral') + box(212, 58, 112, 124, 'cobalt', 14) + pointer(182, 126),
  ],
  'designers/2': ['blush', plant(160, 148) + frame(136, 50, 128, 100)],
  'designers/3': [
    'mint',
    dot(100, 120, 44, 'pine') +
      dot(200, 120, 44, 'coral') +
      dot(300, 120, 44, 'butter') +
      [68, 168, 268].map((x) => box(x, 184, 64, 12, 'night', 6)).join(''),
  ],
  'designers/4': [
    'sky',
    box(110, 36, 180, 168, 'milk', 14) +
      box(126, 52, 148, 62, 'cobalt', 8) +
      box(126, 114, 148, 16, 'coral') +
      box(126, 130, 100, 14, 'night', 7) +
      box(126, 144, 148, 16, 'coral') +
      box(126, 160, 64, 28, 'pine', 14),
  ],
  'designers/5': [
    'lilac',
    [64, 160, 256]
      .map((x, i) => box(x, 80, 80, 80, 'milk', 12) + leaf(x + 14, 94, 52, i ? 'coral' : 'cobalt'))
      .join('') + frame(58, 74, 92, 92),
  ],
  'designers/6': [
    'coral',
    box(120, 44, 160, 44, 'night', 22) +
      box(120, 98, 160, 44, 'butter', 22) +
      box(120, 152, 160, 44, 'blush', 22) +
      pointer(236, 116),
  ],
  'designers/7': [
    'pine',
    box(56, 40, 288, 160, 'milk', 14) +
      box(76, 58, 120, 14, 'night', 7) +
      [76, 164, 252]
        .map(
          (x, i) =>
            box(x, 86, 72, 96, ['blush', 'butter', 'mint'][i], 10) +
            leaf(x + 16, 104, 40, ['pine', 'coral', 'cobalt'][i]),
        )
        .join(''),
  ],
  'developers/1': [
    'night',
    box(64, 48, 272, 144, 'milk', 14) +
      line('M92 92l20 18l-20 18', 'coral', 8) +
      box(126, 122, 72, 9, 'cobalt', 4.5) +
      dot(284, 120, 28, 'butter'),
  ],
  'developers/2': [
    'butter',
    ['cobalt', 'coral', 'pine']
      .map(
        (c, i) =>
          dot(96, 68 + i * 52, 18, c) + box(130, 60 + i * 52, [150, 190, 120][i], 16, 'night', 8),
      )
      .join(''),
  ],
  'developers/3': [
    'mint',
    box(130, 40, 140, 160, 'milk', 14) +
      box(146, 56, 108, 68, 'coral', 8) +
      box(146, 138, 80, 12, 'night', 6) +
      box(146, 160, 52, 12, 'cobalt', 6) +
      frame(130, 40, 140, 160),
  ],
  'developers/4': [
    'cobalt',
    box(60, 92, 120, 56, 'butter', 28) +
      code(
        216,
        68,
        [
          [0, 90],
          [20, 110],
          [20, 70],
          [20, 96],
          [0, 56],
        ],
        'milk',
      ),
  ],
  'developers/5': [
    'blush',
    [
      ['cobalt', 44],
      ['pine', 98],
      ['night', 152],
    ]
      .map(
        ([c, y]) =>
          box(76, y, 128, 44, c, 22) + line(`M224 ${y + 22}h44`, c, 5) + dot(300, y + 22, 18, c),
      )
      .join(''),
  ],
  'developers/6': [
    'sky',
    box(56, 48, 176, 144, 'milk', 14) +
      box(74, 66, 140, 60, 'pine', 8) +
      box(74, 140, 90, 12, 'night', 6) +
      box(74, 162, 56, 14, 'coral', 7) +
      code(
        256,
        70,
        [
          [0, 60],
          [16, 76],
          [16, 50],
          [16, 70],
          [0, 40],
        ],
        'cobalt',
      ),
  ],
}

/** `{ field, art }`: a background color and a drawing for lesson `id`. */
export function cover(id) {
  const found = COVERS[id]
  if (!found) throw new Error(`Lesson ${id} has no cover. Add one to scripts/covers.mjs.`)
  const [field, art] = found
  return {
    field,
    art: `<svg class="cover" viewBox="0 0 400 240" aria-hidden="true" style="background:var(--art-${field})">${art}</svg>`,
  }
}
