/**
 * Fewer pixels while the view moves, on a machine that cannot keep up.
 *
 * A pan or a zoom changes every pixel of both canvases, and without a fast
 * graphics card showing them costs by the pixel: two empty canvases of 1734 by
 * 1575 already take two frames' time. No drawing we save makes up for that, so
 * a view that falls behind is drawn coarser until it rests, and sharp again
 * then. A machine that keeps up never sees any of this.
 */

/** Pixels a canvas may have while it moves on a slow machine. */
export const MOVING_PIXELS = 1_000_000
/** Below this the page is no longer readable in passing. */
export const MIN_SCALE = 0.5
/** Frames taking longer than this on average are a view that falls behind. */
export const SLOW_FRAME_MS = 26
/**
 * How many frames the average is over. A browser that is behind hands out a long
 * frame and then a short one, so single frames say little.
 */
const FRAMES = 6
/** What one frame may count for, so a lone hiccup does not make a slow machine. */
const HICCUP_MS = 60
/** How long a machine is remembered as slow, so the next pan starts smooth. */
const REMEMBER_MS = 60_000
/**
 * How long the view rests before it is sharp again. Clicks of a mouse wheel come
 * further apart than the engine's own idea of a rest, and changing the canvas's
 * size for each would cost more than it saves.
 */
export const SHARPEN_MS = 300

export interface MovingResolution {
  /** The view moved. */
  moving(): void
  /** The view came to rest. */
  settled(): void
  /** The canvas is going away. */
  dispose(): void
}

export function createMovingResolution(host: {
  /** Device pixels of one canvas at full sharpness. */
  pixels(): number
  /** Draw at this share of full sharpness on each side. */
  apply(scale: number): void
  requestFrame?(callback: (time: number) => void): number
  cancelFrame?(id: number): void
  now?(): number
}): MovingResolution {
  const requestFrame = host.requestFrame ?? ((callback) => requestAnimationFrame(callback))
  const cancelFrame = host.cancelFrame ?? ((id) => cancelAnimationFrame(id))
  const now = host.now ?? (() => performance.now())

  let frame: number | null = null
  let last: number | null = null
  let recent: number[] = []
  let slowUntil = -Infinity
  let lowered = false
  let sharpen: ReturnType<typeof setTimeout> | undefined

  const lower = (): void => {
    const scale = Math.max(MIN_SCALE, Math.sqrt(MOVING_PIXELS / Math.max(1, host.pixels())))
    if (scale > 0.9) return
    lowered = true
    host.apply(scale)
  }

  const tick = (time: number): void => {
    if (last !== null) recent = [...recent.slice(1 - FRAMES), Math.min(time - last, HICCUP_MS)]
    last = time
    const total = recent.reduce((sum, ms) => sum + ms, 0)
    if (recent.length === FRAMES && total / FRAMES > SLOW_FRAME_MS) {
      frame = null
      slowUntil = now() + REMEMBER_MS
      lower()
    } else frame = requestFrame(tick)
  }

  return {
    moving() {
      clearTimeout(sharpen)
      if (lowered || frame !== null) return
      if (now() < slowUntil) return lower()
      last = null
      recent = []
      frame = requestFrame(tick)
    },
    settled() {
      if (frame !== null) cancelFrame(frame)
      frame = null
      if (!lowered) return
      clearTimeout(sharpen)
      sharpen = setTimeout(() => {
        lowered = false
        host.apply(1)
      }, SHARPEN_MS)
    },
    dispose() {
      if (frame !== null) cancelFrame(frame)
      frame = null
      clearTimeout(sharpen)
    },
  }
}
