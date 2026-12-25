import { describe, expect, it } from 'vitest'
import { boardCells, fitHexLayout, type Viewport } from './hex-layout.js'

const portrait: Viewport = { width: 390, height: 640 }
const landscape: Viewport = { width: 900, height: 420 }

describe('fitHexLayout', () => {
  it.each([2, 8, 12])(
    'keeps every hex of a %i by %i board inside a phone in portrait',
    (size) => {
      const layout = fitHexLayout(size, portrait)
      for (const cell of boardCells(size)) {
        for (const corner of layout.corners(cell)) {
          expect(corner.x).toBeGreaterThanOrEqual(0)
          expect(corner.x).toBeLessThanOrEqual(portrait.width)
          expect(corner.y).toBeGreaterThanOrEqual(0)
          expect(corner.y).toBeLessThanOrEqual(portrait.height)
        }
      }
    },
  )

  it('keeps a board inside a wide, short viewport too', () => {
    const layout = fitHexLayout(8, landscape)
    for (const cell of boardCells(8)) {
      for (const corner of layout.corners(cell)) {
        expect(corner.x).toBeGreaterThanOrEqual(0)
        expect(corner.x).toBeLessThanOrEqual(landscape.width)
        expect(corner.y).toBeGreaterThanOrEqual(0)
        expect(corner.y).toBeLessThanOrEqual(landscape.height)
      }
    }
  })

  it('makes a tap on the centre of a hex find that hex', () => {
    for (const size of [2, 8, 12]) {
      const layout = fitHexLayout(size, portrait)
      for (const cell of boardCells(size)) {
        expect(layout.toHex(layout.toPixel(cell), size)).toEqual(cell)
      }
    }
  })

  it('finds the hex of a tap near its edge', () => {
    const layout = fitHexLayout(8, portrait)
    const center = layout.toPixel({ x: 3, y: 4 })
    const nearEdge = { x: center.x + layout.radius * 0.9, y: center.y }
    expect(layout.toHex(nearEdge, 8)).toEqual({ x: 3, y: 4 })
  })

  it('finds no hex for a tap off the board', () => {
    const layout = fitHexLayout(8, portrait)
    expect(layout.toHex({ x: -50, y: -50 }, 8)).toBeNull()
    expect(layout.toHex({ x: 2000, y: 2000 }, 8)).toBeNull()
  })

  it('places neighbours one hex apart', () => {
    const layout = fitHexLayout(8, portrait)
    const origin = layout.toPixel({ x: 3, y: 3 })
    const east = layout.toPixel({ x: 4, y: 3 })
    const northEast = layout.toPixel({ x: 4, y: 2 })
    const distance = (a: { x: number; y: number }, b: typeof a) =>
      Math.hypot(a.x - b.x, a.y - b.y)
    const apart = Math.sqrt(3) * layout.radius
    expect(distance(origin, east)).toBeCloseTo(apart)
    expect(distance(origin, northEast)).toBeCloseTo(apart)
  })

  it('lays the board out as a rectangle of equal columns', () => {
    const layout = fitHexLayout(8, portrait)
    const topOf = (column: number) =>
      Math.min(
        ...boardCells(8)
          .filter((cell) => cell.x === column)
          .map((cell) => layout.toPixel(cell).y),
      )
    expect(boardCells(8)).toHaveLength(64)
    for (let column = 0; column < 7; column++) {
      const step = topOf(column + 1) - topOf(column)
      // Each column shifts half a hex, down on odd columns and back up on even ones.
      expect(Math.abs(step)).toBeCloseTo((Math.sqrt(3) / 2) * layout.radius)
      expect(step).toBeCloseTo(
        (column % 2 === 0 ? 1 : -1) * (Math.sqrt(3) / 2) * layout.radius,
      )
    }
  })

  it('makes a bigger board smaller on the same phone', () => {
    expect(fitHexLayout(12, portrait).radius).toBeLessThan(
      fitHexLayout(8, portrait).radius,
    )
  })
})
