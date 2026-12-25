import type { Coord } from '@heroes/shared'

/** Cells are indexed row by row: index = y * size + x. */
export function indexOf(size: number, coord: Coord): number {
  return coord.y * size + coord.x
}

export function coordAt(size: number, index: number): Coord {
  return { x: index % size, y: Math.floor(index / size) }
}

const orthogonal: readonly Coord[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
]

const diagonal: readonly Coord[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
]

/** The cells next to `index` that lie on the map: 4 or 8 of them. */
export function neighbours(
  size: number,
  index: number,
  { diagonals }: { diagonals: boolean },
): number[] {
  const origin = coordAt(size, index)
  const offsets = diagonals ? [...orthogonal, ...diagonal] : orthogonal
  return offsets.flatMap(({ x, y }) => {
    const nx = origin.x + x
    const ny = origin.y + y
    return nx >= 0 && ny >= 0 && nx < size && ny < size
      ? [indexOf(size, { x: nx, y: ny })]
      : []
  })
}
