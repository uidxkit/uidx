import { readFile } from 'node:fs/promises'
import { aliasTarget, isAlias, parseOrThrow } from '@uidx/format'

const channel = (value) => Math.round(value * 255)

/**
 * The site's CSS variables, read from its own design file.
 *
 * `theme` has a value per mode; each becomes `--name` under that mode. The
 * numbers become `--space-md` and `--radius-md`, and the illustration colors
 * become `--art-coral`. `palette` stays private: the
 * stylesheet can only use a color that has been given a job.
 */
export async function tokensCss(file) {
  const doc = parseOrThrow(await readFile(file, 'utf8'))
  const values = new Map()
  for (const collection of doc.tree.children) {
    for (const variable of collection.children) {
      const modes = variable.children.filter((child) => child.element === 'Mode')
      values.set(`${collection.name}#${variable.name}`, {
        single: variable.attrs.value?.value,
        modes: Object.fromEntries(modes.map((m) => [m.attrs.name.value, m.attrs.value.value])),
      })
    }
  }

  const css = (value, mode) => {
    if (isAlias(value)) {
      const target = values.get(aliasTarget(value))
      if (!target) throw new Error(`${value} does not resolve in ${file}`)
      return css(target.modes[mode] ?? target.single, mode)
    }
    if (typeof value === 'number') return `${value / 16}rem`
    return `rgb(${channel(value.r)} ${channel(value.g)} ${channel(value.b)})`
  }

  const rules = (mode) =>
    [...values]
      .filter(([address]) => address.startsWith('theme#'))
      .map(([address, value]) => `  --${address.slice(6)}: ${css(value.modes[mode], mode)};`)
      .join('\n')
  const sizes = [...values]
    .filter(([address]) => /^(space|radius|art)#/.test(address))
    .map(([address, value]) => `  --${address.replace('#', '-')}: ${css(value.single)};`)
    .join('\n')

  return `/* Generated from examples/uidx-site/.uidx/tokens.uidx. */
:root {
  color-scheme: light;
${sizes}
${rules('light')}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) {
    color-scheme: dark;
${rules('dark')}
  }
}
:root[data-theme='dark'] {
  color-scheme: dark;
${rules('dark')}
}
`
}
