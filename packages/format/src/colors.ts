import { isAlias } from './alias.js'
import { CODES, diagnostic } from './diagnostics.js'
import { serializeJson5 } from './values.js'
import type { Diagnostic, JsonValue, UidxAttr, UidxDocument, UidxNode } from './types.js'

/** Attributes whose entries carry a `color`. */
const PAINT_PROPS = ['fills', 'strokes', 'effects'] as const

const FORM = '{ r, g, b, a }, each from 0 to 1'

const isRecord = (value: JsonValue | undefined): value is Record<string, JsonValue> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** A color the canvas can draw, or a token that stands for one. `a` may be left out. */
function readable(color: JsonValue): boolean {
  if (isAlias(color)) return true
  if (!isRecord(color)) return false
  const { r, g, b, a = 1 } = color
  return [r, g, b, a].every((c) => typeof c === 'number' && Number.isFinite(c))
}

/** `#f00`, `#f00f`, `#ff0000` or `#ff0000ff` as the format writes a color, else null. */
function fromHex(text: string): string | null {
  const digits = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(text.trim())?.[1]
  if (!digits) return null
  const pairs = digits.length < 6 ? [...digits].map((d) => d + d) : digits.match(/../g)!
  const [r, g, b, a = 1] = pairs.map((p) => parseInt(p, 16) / 255)
  return serializeJson5({ r: r!, g: g!, b: b!, a }, true)
}

interface Unreadable {
  color: JsonValue
  /** Written as an entry's `color`, rather than in place of the entry. */
  keyed: boolean
}

/** Every color in one paint attribute's value that cannot be read. */
function unreadableIn(value: JsonValue): Unreadable[] {
  if (isAlias(value)) return []
  if (typeof value === 'string') return [{ color: value, keyed: false }]
  if (!Array.isArray(value)) return []
  return value.flatMap((entry): Unreadable[] => {
    if (typeof entry === 'string') return isAlias(entry) ? [] : [{ color: entry, keyed: false }]
    if (!isRecord(entry) || entry.color === undefined || readable(entry.color)) return []
    return [{ color: entry.color, keyed: true }]
  })
}

/**
 * Colors that will not draw as the author meant, as warnings.
 *
 * The canvas has to draw something, and for a color it cannot read that is
 * black, which looks like a choice somebody made. A warning rather than an
 * error, because the page is otherwise fine and still opens; and hex is
 * translated in the message rather than accepted, so that the format keeps one
 * way to write a color.
 */
export function unreadableColors(doc: UidxDocument): Diagnostic[] {
  const out: Diagnostic[] = []
  let cleaned: { attr: UidxAttr; text: string } | null = null

  /** Reports what is found from `from` in the attribute's text on, and returns where it ended. */
  const report = (
    node: UidxNode,
    attr: UidxAttr,
    prop: string,
    colors: Unreadable[],
    from = 0,
  ): number => {
    // Cleaned once per attribute: an instance may override hundreds of layers.
    if (colors.length && cleaned?.attr !== attr) {
      cleaned = { attr, text: withoutComments(attr.raw) }
    }
    const text = cleaned?.text ?? ''
    for (const { color, keyed } of colors) {
      const shown = typeof color === 'string' ? `'${color}'` : serializeJson5(color)
      // Pointed at the color itself where its spelling can be found, because a
      // stack of paints is usually written over several lines.
      const at = typeof color === 'string' ? text.slice(from).search(quoted(color, keyed)) : -1
      const start = attr.valueLoc.start + (at === -1 ? 0 : from + at)
      const end = at === -1 ? attr.valueLoc.end : start + String(color).length + 2
      if (at !== -1) from += at + String(color).length + 2
      const right = typeof color === 'string' ? fromHex(color) : null
      out.push(
        diagnostic(
          doc.source,
          CODES.BAD_COLOR,
          `${node.address || '<page>'}: ${prop} has the color ${shown}, which uidx can't read, ` +
            `so it draws black; write ${right ?? `a color as ${FORM}`}`,
          { start, end },
          'warning',
        ),
      )
    }
    return from
  }

  const walk = (node: UidxNode): void => {
    for (const prop of PAINT_PROPS) {
      const attr = node.attrs[prop]
      if (attr) report(node, attr, prop, unreadableIn(attr.value))
    }
    // An instance's overrides are the same attributes, one level down.
    const overrides = node.attrs.overrides
    if (overrides && isRecord(overrides.value)) {
      // One search through all of them, in the order they are written: two
      // layers given the same color are two places to fix.
      let from = 0
      for (const [layer, props] of Object.entries(overrides.value)) {
        if (!isRecord(props)) continue
        for (const [prop, value] of Object.entries(props)) {
          if (!(PAINT_PROPS as readonly string[]).includes(prop)) continue
          from = report(node, overrides, `${prop} of "${layer}"`, unreadableIn(value), from)
        }
      }
    }
    node.children.forEach(walk)
  }
  walk(doc.tree)
  return out
}

/** A string as written, and only after a `color` key when that is where it stood. */
const quoted = (text: string, keyed: boolean): RegExp =>
  new RegExp(
    `${keyed ? `(?<=\\bcolor['"]?\\s*:\\s*)` : ''}(['"\`])${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\1`,
  )

/** The same text with its comments blanked, so a color named in one is not found. */
const withoutComments = (text: string): string =>
  text.replace(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    (found, string?: string) => string ?? ' '.repeat(found.length),
  )
