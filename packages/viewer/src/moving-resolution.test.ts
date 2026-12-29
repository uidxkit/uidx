import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMovingResolution, MIN_SCALE, SHARPEN_MS } from './moving-resolution'

/** A screen whose frames take as long as the test says. */
function machine(pixels = 4_000_000) {
  let time = 0
  let next: ((time: number) => void) | null = null
  const scales: number[] = []
  const resolution = createMovingResolution({
    pixels: () => pixels,
    apply: (scale) => scales.push(scale),
    requestFrame: (callback) => {
      next = callback
      return 1
    },
    cancelFrame: () => (next = null),
    now: () => time,
  })
  const frames = (...lengths: number[]): void => {
    for (const ms of lengths) {
      time += ms
      const callback = next
      next = null
      callback?.(time)
    }
  }
  return { resolution, scales, frames, waiting: () => next !== null }
}

const steady = (ms: number, count = 20): number[] => Array.from({ length: count }, () => ms)

describe('resolution while the view moves', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('stays sharp on a machine that keeps up', () => {
    const { resolution, scales, frames, waiting } = machine()
    resolution.moving()
    frames(...steady(17))
    resolution.settled()
    expect(scales).toEqual([])
    expect(waiting()).toBe(false)
  })

  it('stays sharp through one long frame', () => {
    const { resolution, scales, frames } = machine()
    resolution.moving()
    frames(17, 17, 400, 17, 17, 17, 17, 17, 17)
    expect(scales).toEqual([])
  })

  it('goes coarser when frames are long, and sharp again at rest', () => {
    const { resolution, scales, frames } = machine()
    resolution.moving()
    frames(...steady(50))
    expect(scales).toEqual([0.5])
    resolution.settled()
    expect(scales).toEqual([0.5])
    vi.advanceTimersByTime(SHARPEN_MS)
    expect(scales).toEqual([0.5, 1])
  })

  it('counts long and short frames in turns as falling behind', () => {
    const { resolution, scales, frames } = machine()
    resolution.moving()
    frames(...steady(0, 10).flatMap(() => [50, 17]))
    expect(scales).toEqual([0.5])
  })

  it('starts the next pan coarse, until the machine is forgotten', () => {
    const { resolution, scales, frames } = machine()
    resolution.moving()
    frames(...steady(50))
    resolution.settled()
    vi.advanceTimersByTime(SHARPEN_MS)
    resolution.moving()
    expect(scales).toEqual([0.5, 1, 0.5])
    resolution.settled()
    vi.advanceTimersByTime(SHARPEN_MS)
    frames(120_000)
    resolution.moving()
    expect(scales).toEqual([0.5, 1, 0.5, 1])
  })

  it('stays coarse between the clicks of a mouse wheel', () => {
    const { resolution, scales, frames } = machine()
    resolution.moving()
    frames(...steady(50))
    for (let click = 0; click < 5; click++) {
      resolution.settled()
      vi.advanceTimersByTime(SHARPEN_MS - 100)
      resolution.moving()
    }
    vi.advanceTimersByTime(SHARPEN_MS * 2)
    expect(scales).toEqual([0.5])
  })

  it('leaves a small canvas alone and keeps a huge one readable', () => {
    const small = machine(900_000)
    small.resolution.moving()
    small.frames(...steady(50))
    expect(small.scales).toEqual([])
    const huge = machine(40_000_000)
    huge.resolution.moving()
    huge.frames(...steady(50))
    expect(huge.scales).toEqual([MIN_SCALE])
  })
})
