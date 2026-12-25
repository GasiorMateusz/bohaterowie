import { describe, expect, it } from 'vitest'
import { createRandom, parseRandomState } from './random.js'

function draw(seed: number, count: number): number[] {
  const random = createRandom(seed)
  return Array.from({ length: count }, () => random.integer(1, 6))
}

describe('createRandom', () => {
  it('repeats the same sequence for the same seed', () => {
    expect(draw(42, 50)).toEqual(draw(42, 50))
    expect(draw(42, 50)).not.toEqual(draw(43, 50))
  })

  it('reaches both inclusive bounds and never leaves them', () => {
    expect([...new Set(draw(7, 500))].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('rejects a reversed range', () => {
    expect(() => createRandom(1).integer(3, 2)).toThrow(RangeError)
  })

  it('resumes from a saved state string', () => {
    const random = createRandom(99)
    random.integer(1, 6)
    const resumed = createRandom(parseRandomState(random.state()))
    expect(resumed.integer(1, 6)).toBe(random.integer(1, 6))
  })
})

describe('parseRandomState', () => {
  it('reads back the seed written by state()', () => {
    expect(parseRandomState(createRandom(0xdeadbeef).state())).toBe(0xdeadbeef)
  })

  it('rejects text that is not hex', () => {
    expect(() => parseRandomState('not-a-state')).toThrow(
      'Not a random state: not-a-state',
    )
  })
})
