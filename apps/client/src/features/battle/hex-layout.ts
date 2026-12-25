import type { Coord } from '@heroes/shared'

export interface Point {
  x: number
  y: number
}

export interface Viewport {
  width: number
  height: number
}

/** Pixel placement of a flat-top hex board inside a viewport. */
export interface HexLayout {
  /** Circumradius of one hex in pixels. */
  radius: number
  toPixel(coord: Coord): Point
  /** The hex under a pixel; null when the point lies off the board. */
  toHex(point: Point, size: number): Coord | null
  /** The six corners of a hex, clockwise from the right. */
  corners(coord: Coord): Point[]
}

const sqrt3 = Math.sqrt(3)
/** Keeps the board off the edges of the viewport. */
const margin = 0.94

/**
 * Fits the axial rhombus of `size` cells into the viewport, keeping the whole
 * board on screen and centred. Axial x is q and y is r; the hexes are flat-top.
 */
export function fitHexLayout(size: number, viewport: Viewport): HexLayout {
  const unit = unitBounds(size)
  const scale = Math.min(
    viewport.width / (unit.maxX - unit.minX),
    viewport.height / (unit.maxY - unit.minY),
  )
  const radius = scale * margin
  const offsetX =
    (viewport.width - (unit.maxX - unit.minX) * radius) / 2 - unit.minX * radius
  const offsetY =
    (viewport.height - (unit.maxY - unit.minY) * radius) / 2 -
    unit.minY * radius

  const toPixel = (coord: Coord): Point => {
    const raw = rawCenter(coord)
    return { x: offsetX + raw.x * radius, y: offsetY + raw.y * radius }
  }

  return {
    radius,
    toPixel,
    toHex(point, boardSize) {
      const q = ((point.x - offsetX) / radius) * (2 / 3)
      const r =
        (point.y - offsetY) / radius / sqrt3 - (point.x - offsetX) / radius / 3
      const hex = roundAxial(q, r)
      return isOnBoard(hex, boardSize) ? hex : null
    },
    corners(coord) {
      const center = toPixel(coord)
      return [0, 1, 2, 3, 4, 5].map((index) => {
        const angle = (Math.PI / 3) * index
        return {
          x: center.x + radius * Math.cos(angle),
          y: center.y + radius * Math.sin(angle),
        }
      })
    },
  }
}

/** Centres of the board and of its edges, with the hex radius as 1. */
function rawCenter({ x: q, y: r }: Coord): Point {
  return { x: 1.5 * q, y: sqrt3 * (r + q / 2) }
}

function unitBounds(size: number) {
  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (let q = 0; q < size; q++) {
    for (let r = 0; r < size; r++) {
      const { x, y } = rawCenter({ x: q, y: r })
      minX = Math.min(minX, x - 1)
      maxX = Math.max(maxX, x + 1)
      minY = Math.min(minY, y - sqrt3 / 2)
      maxY = Math.max(maxY, y + sqrt3 / 2)
    }
  }
  return { minX, maxX, minY, maxY }
}

function isOnBoard({ x, y }: Coord, size: number): boolean {
  return x >= 0 && x < size && y >= 0 && y < size
}

/** Rounds fractional axial coordinates to the hex that contains them. */
function roundAxial(q: number, r: number): Coord {
  const s = -q - r
  let roundedQ = Math.round(q)
  let roundedR = Math.round(r)
  const roundedS = Math.round(s)
  const diffQ = Math.abs(roundedQ - q)
  const diffR = Math.abs(roundedR - r)
  const diffS = Math.abs(roundedS - s)
  if (diffQ > diffR && diffQ > diffS) {
    roundedQ = -roundedR - roundedS
  } else if (diffR > diffS) {
    roundedR = -roundedQ - roundedS
  }
  // Math.round can give -0, which is not the same coordinate as 0 for equality.
  return { x: roundedQ || 0, y: roundedR || 0 }
}
