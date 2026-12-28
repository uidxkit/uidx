import { aliasTarget, isAlias, parseOrThrow } from '@uidx/format'

/**
 * Turns the drawn parts of a .uidx page into SVG, for the places on the site
 * where a visitor can recolor or move the drawing. Each color token becomes a
 * CSS variable of the same name.
 *
 * It covers shapes, text and placed instances. A page that uses auto layout
 * needs the real renderer, so those are shown as pictures instead.
 */
export function createDrawing(files) {
  const numbers = new Map()
  const colors = {}
  const components = new Map()
  const frames = new Map()
  for (const [file, source] of Object.entries(files)) {
    const { tree } = parseOrThrow(source)
    for (const node of tree.children) {
      if (tree.element === 'Tokens') {
        for (const variable of node.children) {
          const value = variable.attrs.value?.value
          const address = `${node.name}#${variable.name}`
          if (typeof value === 'number') numbers.set(address, value)
          else if (value && typeof value === 'object') colors[variable.name] = hex(value)
        }
      } else if (node.element === 'Component') components.set(node.name, node)
      else frames.set(`${file}/${node.name}`, node)
    }
  }

  const get = (node, name, fallback) => {
    const value = node.attrs[name]?.value
    if (value === undefined) return fallback
    return isAlias(value) && numbers.has(aliasTarget(value))
      ? numbers.get(aliasTarget(value))
      : value
  }
  const paint = (paints) => {
    const color = paints?.[0]?.color
    if (!color) return 'none'
    return isAlias(color) ? `var(--${aliasTarget(color).split('#')[1]})` : hex(color)
  }

  let clips = 0
  const inside = (node, prefix) => {
    const width = get(node, 'width', 0)
    const height = get(node, 'height', 0)
    const radius = Math.min(get(node, 'cornerRadius', 0), height / 2)
    const box = `<rect width="${width}" height="${height}" rx="${radius}"`
    const clip = `${prefix}-clip-${++clips}`
    return `<clipPath id="${clip}">${box}/></clipPath><g clip-path="url(#${clip})">${box} fill="${paint(get(node, 'fills'))}" data-ground/>${node.children.map(shape).join('')}</g>`
  }
  const shape = (node) => {
    const x = get(node, 'x', 0)
    const y = get(node, 'y', 0)
    const width = get(node, 'width', 0)
    const height = get(node, 'height', 0)
    const turn = get(node, 'rotation', 0)
    const place = `translate(${x} ${y})${turn ? ` rotate(${turn} ${width / 2} ${height / 2})` : ''}`
    const stroke = get(node, 'strokes')
      ? ` stroke="${paint(get(node, 'strokes'))}" stroke-width="${get(node, 'strokeWeight', 1)}" stroke-linecap="round" stroke-linejoin="round"`
      : ''
    const look = `fill="${paint(get(node, 'fills'))}"${stroke} transform="${place}" data-shape="${node.name}"`
    switch (node.element) {
      case 'Rectangle': {
        const low = get(node, 'bottomLeftRadius', 0)
        return low
          ? `<path d="M0 0H${width}V${height - low}Q${width} ${height} ${width - low} ${height}H${low}Q0 ${height} 0 ${height - low}Z" ${look}/>`
          : `<rect width="${width}" height="${height}" rx="${Math.min(get(node, 'cornerRadius', 0), width / 2, height / 2)}" ${look}/>`
      }
      case 'Ellipse':
        return `<ellipse cx="${width / 2}" cy="${height / 2}" rx="${width / 2}" ry="${height / 2}" ${look}/>`
      case 'Vector':
        return `<path d="${get(node, 'vectorPaths')[0].data}" ${look}/>`
      case 'Text': {
        const size = get(node, 'fontSize', 16)
        const weight = { BOLD: 700, SEMI_BOLD: 600, MEDIUM: 500 }[get(node, 'fontWeight')] ?? 400
        return `<text y="${size * 0.97}" font-size="${size}" font-weight="${weight}" ${look}>${get(node, 'characters')}</text>`
      }
      default:
        throw new Error(`${node.element} "${node.name}" can't be drawn as SVG.`)
    }
  }

  return {
    colors,
    /** One drawing, as the inside of an <svg> or <g>. */
    frame(address, prefix) {
      const node = frames.get(address)
      if (!node) throw new Error(`There is no drawing ${address}.`)
      return inside(node, prefix)
    },
    component(name, prefix) {
      return inside(components.get(name), prefix)
    },
    /** The components placed in a frame, with where they sit and how they turn. */
    placed(address) {
      return frames.get(address).children.map((node) => ({
        component: get(node, 'component'),
        x: get(node, 'x', 0),
        y: get(node, 'y', 0),
        turn: get(node, 'rotation', 0),
      }))
    },
  }
}

const hex = ({ r, g, b }) =>
  `#${[r, g, b]
    .map((value) =>
      Math.round(value * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
