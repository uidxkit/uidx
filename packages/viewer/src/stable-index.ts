/**
 * Keep the previous value when a rebuilt index holds exactly the same things.
 *
 * `pages` is republished on every save, so anything computed from it is rebuilt
 * on every save. What reads those indexes tests identity: a new map means "the
 * definitions moved", and every dashboard tile that draws through a component
 * is thrown away. Pages that did not change keep their parsed nodes, so
 * comparing entries by identity is cheap and exact.
 */
export function stableMap<K, V>(previous: Map<K, V> | undefined, next: Map<K, V>): Map<K, V> {
  if (!previous || previous.size !== next.size) return next
  for (const [key, value] of next) {
    if (!previous.has(key) || previous.get(key) !== value) return next
  }
  return previous
}

/** `stableMap` for a list, where order counts. */
export function stableList<T>(
  previous: readonly T[] | undefined,
  next: readonly T[],
): readonly T[] {
  if (!previous || previous.length !== next.length) return next
  return next.every((item, i) => item === previous[i]) ? previous : next
}
