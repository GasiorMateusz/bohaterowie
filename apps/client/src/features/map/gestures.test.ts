import { describe, expect, it } from 'vitest'
import { GestureTracker, tapSlopCssPixels } from './gestures.js'

const at = (x: number, y = 0) => ({ x, y })

describe('GestureTracker', () => {
  it('reports a tap where the finger went down', () => {
    const tracker = new GestureTracker()
    tracker.down(1, at(100, 50))
    expect(tracker.up(1)).toEqual({ kind: 'tap', at: at(100, 50) })
  })

  it('forgives a small wobble without moving the map', () => {
    const tracker = new GestureTracker()
    tracker.down(1, at(100))
    expect(tracker.move(1, at(100 + tapSlopCssPixels))).toBeNull()
    expect(tracker.up(1)).toEqual({ kind: 'tap', at: at(100) })
  })

  it('turns a longer move into a pan that follows the finger exactly', () => {
    const tracker = new GestureTracker()
    tracker.down(1, at(100))
    tracker.move(1, at(106))
    expect(tracker.move(1, at(120, 5))).toEqual({ kind: 'pan', dx: 20, dy: 5 })
    expect(tracker.move(1, at(121, 5))).toEqual({ kind: 'pan', dx: 1, dy: 0 })
    expect(tracker.up(1)).toBeNull()
  })

  it('does not end a drag as a tap, even back at the start', () => {
    const tracker = new GestureTracker()
    tracker.down(1, at(100))
    tracker.move(1, at(150))
    tracker.move(1, at(100))
    expect(tracker.up(1)).toBeNull()
  })

  it('pinches around the middle of two fingers', () => {
    const tracker = new GestureTracker()
    tracker.down(1, at(100))
    tracker.down(2, at(200))
    expect(tracker.move(2, at(300))).toEqual({
      kind: 'pinch',
      factor: 2,
      at: at(200),
      dx: 50,
      dy: 0,
    })
  })

  it('never ends a pinch as a tap, and pans on with the remaining finger', () => {
    const tracker = new GestureTracker()
    tracker.down(1, at(100))
    tracker.down(2, at(200))
    expect(tracker.up(2)).toBeNull()
    expect(tracker.move(1, at(103))).toEqual({ kind: 'pan', dx: 3, dy: 0 })
    expect(tracker.up(1)).toBeNull()

    tracker.down(3, at(10))
    expect(tracker.up(3)).toEqual({ kind: 'tap', at: at(10) })
  })

  it('does not take two resting fingers for a tap', () => {
    const tracker = new GestureTracker()
    tracker.down(1, at(100))
    tracker.down(2, at(200))
    expect(tracker.up(1)).toBeNull()
    expect(tracker.up(2)).toBeNull()
  })

  it('ignores cancelled and unknown pointers', () => {
    const tracker = new GestureTracker()
    tracker.down(1, at(100))
    tracker.cancel(1)
    expect(tracker.up(1)).toBeNull()
    expect(tracker.move(7, at(5))).toBeNull()
    expect(tracker.up(7)).toBeNull()
  })
})
