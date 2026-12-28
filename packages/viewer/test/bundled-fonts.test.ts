import { describe, expect, it } from 'vitest'
import { faceLoadKey } from '@open-pencil/scene-graph/font-style'

import { BUNDLED_STYLES } from '../src/fonts'

/**
 * The renderer decides whether a text's face is loaded by turning its weight
 * into a style name and looking that name up. A bundled face registered under
 * any other spelling is invisible to that check: the text raises a font demand
 * on open, is measured by estimate, and the whole page is built again when the
 * demand settles. "Semi Bold" did exactly that for every semibold text.
 */
describe('the bundled Inter faces', () => {
  it('are registered under the names the renderer asks for', () => {
    for (const weight of [100, 200, 300, 400, 500, 600, 700, 800, 900])
      expect(BUNDLED_STYLES).toContain(faceLoadKey(weight))
  })
})
