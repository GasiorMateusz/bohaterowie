import { describe, expect, it } from 'vitest'
import {
  frameTile,
  panFrame,
  tileAtScreen,
  tileCenter,
  tileSize,
  zoomFrame,
  type CameraFrame,
  type Lens,
} from './camera-framing.js'

const lens: Lens = {
  viewport: { width: 824, height: 1830 },
  pixelRatio: 2,
  mapSize: { width: 20, height: 20 },
}
const middle = { x: 10, y: 10 }
const tileCssPixels = ({ zoom }: CameraFrame) =>
  (zoom * tileSize) / lens.pixelRatio

function toScreen({ zoom, center }: CameraFrame, x: number, y: number) {
  const world = tileCenter({ x, y })
  return {
    x: (world.x - center.x) * zoom + lens.viewport.width / 2,
    y: (world.y - center.y) * zoom + lens.viewport.height / 2,
  }
}

describe('camera', () => {
  it('starts with tiles that are large enough for a finger', () => {
    const frame = frameTile(middle, lens)
    expect(tileCssPixels(frame)).toBe(48)
    expect(frame.center).toEqual(tileCenter(middle))
  })

  it.each([
    [0, 0],
    [19, 0],
    [0, 19],
    [19, 19],
  ])('starts with a town in the corner %i,%i on screen', (x, y) => {
    const screen = toScreen(frameTile({ x, y }, lens), x, y)
    const half = 24 * lens.pixelRatio
    expect(screen.x).toBeGreaterThanOrEqual(half)
    expect(screen.x).toBeLessThanOrEqual(lens.viewport.width - half)
    // Between the top bar and the bottom bar.
    expect(screen.y).toBeGreaterThan(100 * lens.pixelRatio)
    expect(screen.y).toBeLessThan(lens.viewport.height - 100 * lens.pixelRatio)
  })

  it('moves the map along with the finger', () => {
    const frame = frameTile(middle, lens)
    const before = toScreen(frame, 10, 10)
    const after = toScreen(panFrame(frame, 30, -50, lens), 10, 10)
    expect(after.x - before.x).toBeCloseTo(30)
    expect(after.y - before.y).toBeCloseTo(-50)
  })

  it.each([
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])('never loses the map when dragged far to %i,%i', (dx, dy) => {
    const frame = panFrame(frameTile(middle, lens), dx * 1e6, dy * 1e6, lens)
    const corner = { x: dx > 0 ? 0 : 19, y: dy > 0 ? 0 : 19 }
    const screen = toScreen(frame, corner.x, corner.y)
    expect(tileAtScreen(frame, screen, lens)).toEqual(corner)
    expect(screen.x).toBeGreaterThan(0)
    expect(screen.x).toBeLessThan(lens.viewport.width)
    expect(screen.y).toBeGreaterThan(0)
    expect(screen.y).toBeLessThan(lens.viewport.height)
  })

  it('zooms around the fingers', () => {
    const frame = frameTile(middle, lens)
    const anchor = toScreen(frame, 12, 8)
    const zoomed = zoomFrame(frame, 1.5, anchor, lens)
    expect(tileCssPixels(zoomed)).toBeCloseTo(72)
    expect(toScreen(zoomed, 12, 8).x).toBeCloseTo(anchor.x)
    expect(toScreen(zoomed, 12, 8).y).toBeCloseTo(anchor.y)
  })

  it('stops zooming at both limits', () => {
    const frame = frameTile(middle, lens)
    const anchor = { x: 400, y: 900 }
    expect(tileCssPixels(zoomFrame(frame, 100, anchor, lens))).toBeCloseTo(96)
    expect(tileCssPixels(zoomFrame(frame, 0.01, anchor, lens))).toBeCloseTo(20)
  })

  it('knows the tile under a finger, and that there is none beside the map', () => {
    const frame = frameTile({ x: 0, y: 0 }, lens)
    const { x, y } = toScreen(frame, 0, 0)
    expect(tileAtScreen(frame, { x, y }, lens)).toEqual({ x: 0, y: 0 })
    expect(tileAtScreen(frame, { x: x + 96, y }, lens)).toEqual({ x: 1, y: 0 })
    expect(tileAtScreen(frame, { x, y: y - 96 }, lens)).toBeNull()
  })
})
