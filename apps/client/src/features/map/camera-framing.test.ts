import { describe, expect, it } from 'vitest'
import { frameTile, tileCenter, tileSize } from './camera-framing.js'

const pixelRatio = 2
const viewport = { width: 412 * pixelRatio, height: 915 * pixelRatio }
const mapSize = { width: 20, height: 20 }

function frame(focus: { x: number; y: number }) {
  return frameTile({ focus, viewport, pixelRatio, mapSize })
}

describe('frameTile', () => {
  it('shows tiles that are large enough for a finger', () => {
    expect((frame({ x: 10, y: 10 }).zoom * tileSize) / pixelRatio).toBe(48)
  })

  it('centers a tile in the middle of the map', () => {
    expect(frame({ x: 10, y: 10 }).center).toEqual(tileCenter({ x: 10, y: 10 }))
  })

  it.each([
    { x: 0, y: 0 },
    { x: 19, y: 0 },
    { x: 0, y: 19 },
    { x: 19, y: 19 },
  ])('keeps a town in the corner $x,$y on screen', (focus) => {
    const { zoom, center } = frame(focus)
    const town = tileCenter(focus)
    const half = tileSize / 2
    expect(Math.abs(town.x - center.x) + half).toBeLessThan(
      viewport.width / zoom / 2,
    )
    expect(Math.abs(town.y - center.y) + half).toBeLessThan(
      viewport.height / zoom / 2,
    )
  })

  it('centers a map that is smaller than the screen', () => {
    const { center } = frameTile({
      focus: { x: 0, y: 0 },
      viewport: { width: 4000, height: 4000 },
      pixelRatio: 1,
      mapSize,
    })
    expect(center).toEqual({ x: 10 * tileSize, y: 10 * tileSize })
  })
})
