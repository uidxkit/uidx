import JSON5 from 'json5'
import type { JsonValue } from './types.js'

export class ValueError extends Error {}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/

/**
 * Parses the inner text of an expression attribute (`{...}` with the braces
 * stripped) under the restricted grammar of spec §3.3.
 *
 * JSON5 does the heavy lifting: identifiers, calls and template strings are not
 * JSON5 literals, so they throw here rather than silently becoming something the
 * patch engine cannot write back.
 */
export function parseExpression(text: string): JsonValue {
  const trimmed = text.trim()
  if (trimmed === '') throw new ValueError('empty expression')
  let parsed: unknown
  try {
    parsed = JSON5.parse(trimmed)
  } catch (err) {
    throw new ValueError(
      `not a statically evaluable literal (${(err as Error).message}). ` +
        'Only strings, numbers, booleans, null and JSON5 object/array literals are allowed.',
    )
  }
  assertJsonValue(parsed)
  return parsed
}

function assertJsonValue(value: unknown, path = ''): asserts value is JsonValue {
  const at = path ? ` at ${path}` : ''
  if (value === null) return
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return
    case 'number':
      // JSON5 accepts Infinity and NaN; neither survives a round trip as data.
      if (!Number.isFinite(value)) throw new ValueError(`non-finite number${at}`)
      return
    case 'object': {
      if (Array.isArray(value)) {
        value.forEach((v, i) => assertJsonValue(v, `${path}[${i}]`))
        return
      }
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        assertJsonValue(v, path ? `${path}.${k}` : k)
      }
      return
    }
    default:
      throw new ValueError(`unsupported value of type ${typeof value}${at}`)
  }
}

/**
 * Canonical number rounding (spec §4.1): three decimals for geometry, four for
 * colour channels. Integers pass through untouched so `{16}` never becomes
 * `{16.0}`.
 */
export function roundNumber(n: number, inColor: boolean): number {
  if (Number.isInteger(n)) return n
  return Number.parseFloat(n.toFixed(inColor ? 4 : 3))
}

/** Half an emoji, which a UTF-8 file can't hold: it would be saved as U+FFFD. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g

function quoteSingle(s: string): string {
  const text = s
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replaceAll('\0', '\\x00')
    .replace(LONE_SURROGATE, (c) => `\\u${c.charCodeAt(0).toString(16)}`)
  return `'${closesItsBraces(s) ? text : text.replace(/\{/g, '\\x7b').replace(/\}/g, '\\x7d')}'`
}

/**
 * Whether every brace in the string has its partner, in order.
 *
 * The parser finds the end of an expression by counting braces, and counts the
 * ones inside strings too (see `MICROMARK_EXTENSIONS`), so a lone one ends the
 * attribute early or swallows the rest of the page. Those strings are written
 * with their braces escaped. The rest are not, which keeps a token reference
 * readable and files that already have one as they are.
 */
function closesItsBraces(s: string): boolean {
  let depth = 0
  for (const c of s) {
    if (c === '{') depth++
    else if (c === '}' && --depth < 0) return false
  }
  return depth === 0
}

function quoteDouble(s: string): string {
  return `"${s}"`
}

/** Serialises a value to JSON5 source text, without the outer `{}`. */
export function serializeJson5(value: JsonValue, inColor = false): string {
  if (value === null) return 'null'
  switch (typeof value) {
    case 'string':
      return quoteSingle(value)
    case 'boolean':
      return String(value)
    case 'number':
      return String(roundNumber(value, inColor))
    default:
      break
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => serializeJson5(v, inColor)).join(', ')}]`
  }
  const entries = Object.entries(value).map(([k, v]) => {
    const key = IDENTIFIER.test(k) ? k : quoteSingle(k)
    // Colour channels get the finer rounding; the flag latches on for the
    // subtree under a `color` key.
    return `${key}: ${serializeJson5(v, inColor || k === 'color')}`
  })
  return entries.length ? `{ ${entries.join(', ')} }` : '{}'
}

/**
 * Serialises a value to a complete, delimited attribute value — the exact text
 * that occupies an attribute's `valueLoc`.
 *
 * Strings become JSX string attributes (`"label"`). A string carrying a double
 * quote or a line break cannot be written that way, and one spelling out a
 * character reference (`&amp;`) would be read as the character it stands for,
 * so those fall back to an expression with single quotes. So do a NUL and half
 * an emoji, which do not survive being saved and read as plain text.
 */
export function serializeValue(value: JsonValue): string {
  if (typeof value === 'string') {
    const needsEscape =
      /["\n\r]|&#?\w+;/.test(value) || value.includes('\0') || value.search(LONE_SURROGATE) !== -1
    return needsEscape ? `{${quoteSingle(value)}}` : quoteDouble(value)
  }
  return `{${serializeJson5(value)}}`
}
