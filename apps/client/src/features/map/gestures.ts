export interface ScreenPoint {
  x: number
  y: number
}

export type Gesture =
  | { kind: 'tap'; at: ScreenPoint }
  | { kind: 'pan'; dx: number; dy: number }
  /** Scales around `at`, which itself moved by (dx, dy). */
  | { kind: 'pinch'; factor: number; at: ScreenPoint; dx: number; dy: number }

/** A finger rarely stays perfectly still; less than this is still a tap. */
export const tapSlopCssPixels = 10

/**
 * Turns pointer events, in CSS pixels, into gestures. A sequence lasts from the
 * first finger down to the last finger up. Once it has contained a drag or a
 * second finger, it cannot end as a tap.
 */
export class GestureTracker {
  readonly #pointers = new Map<number, ScreenPoint>()
  #start: ScreenPoint = { x: 0, y: 0 }
  #canBeTap = false

  down(id: number, at: ScreenPoint): void {
    this.#pointers.set(id, at)
    this.#canBeTap = this.#pointers.size === 1
    this.#start = at
  }

  move(id: number, at: ScreenPoint): Gesture | null {
    const previous = this.#pointers.get(id)
    if (previous === undefined) return null
    const before = this.#firstTwo()

    if (before === null) {
      if (this.#canBeTap && distance(this.#start, at) <= tapSlopCssPixels) {
        // The pointer keeps its old position, so the drag starts without a gap.
        return null
      }
      this.#canBeTap = false
      this.#pointers.set(id, at)
      return { kind: 'pan', dx: at.x - previous.x, dy: at.y - previous.y }
    }

    this.#pointers.set(id, at)
    const after = this.#firstTwo()
    return after === null ? null : pinchBetween(before, after)
  }

  up(id: number): Gesture | null {
    const isKnown = this.#pointers.delete(id)
    if (!isKnown || !this.#canBeTap) return null
    this.#canBeTap = false
    return { kind: 'tap', at: this.#start }
  }

  /** The browser took the pointer away; that is never a tap. */
  cancel(id: number): void {
    this.#pointers.delete(id)
    this.#canBeTap = false
  }

  #firstTwo(): [ScreenPoint, ScreenPoint] | null {
    const [first, second] = this.#pointers.values()
    return first === undefined || second === undefined ? null : [first, second]
  }
}

function pinchBetween(
  before: [ScreenPoint, ScreenPoint],
  after: [ScreenPoint, ScreenPoint],
): Gesture {
  const from = middle(...before)
  const at = middle(...after)
  const spread = distance(...before)
  return {
    kind: 'pinch',
    factor: spread === 0 ? 1 : distance(...after) / spread,
    at,
    dx: at.x - from.x,
    dy: at.y - from.y,
  }
}

function middle(a: ScreenPoint, b: ScreenPoint): ScreenPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function distance(a: ScreenPoint, b: ScreenPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}
