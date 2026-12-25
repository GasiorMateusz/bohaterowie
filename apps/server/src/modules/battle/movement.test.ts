import { describe, expect, it } from 'vitest'
import type { Battlefield } from './battlefield.js'
import { isValidPath, pathNextTo, reachableHexes } from './movement.js'

const open: Battlefield = { size: 8, impassable: [] }
const origin = { q: 3, r: 3 }

describe('movement', () => {
  it('reaches hexes within speed only', () => {
    const reach = reachableHexes(open, [], origin, 1)
    expect(reach).toHaveLength(6)
  })

  it('walks around impassable and occupied hexes', () => {
    const walled: Battlefield = {
      size: 8,
      impassable: [{ q: 4, r: 3 }],
    }
    const occupied = [{ q: 3, r: 2 }]
    const reach = reachableHexes(walled, occupied, origin, 1)
    expect(reach).not.toContainEqual({ q: 4, r: 3 })
    expect(reach).not.toContainEqual({ q: 3, r: 2 })
    expect(reach).toHaveLength(4)
  })

  it('accepts a path of adjacent open steps within speed', () => {
    expect(
      isValidPath(
        open,
        [],
        { q: 0, r: 3 },
        [
          { q: 1, r: 3 },
          { q: 2, r: 3 },
        ],
        2,
      ),
    ).toBe(true)
  })

  it.each([
    ['a step that is not adjacent', [{ q: 2, r: 3 }], 3],
    [
      'a path longer than speed',
      [
        { q: 1, r: 3 },
        { q: 2, r: 3 },
      ],
      1,
    ],
    ['a step off the battlefield', [{ q: -1, r: 3 }], 3],
  ])('rejects %s', (_name, path, speed) => {
    expect(isValidPath(open, [], { q: 0, r: 3 }, path, speed)).toBe(false)
  })

  it('rejects a step onto an occupied hex', () => {
    expect(
      isValidPath(open, [{ q: 1, r: 3 }], { q: 0, r: 3 }, [{ q: 1, r: 3 }], 3),
    ).toBe(false)
  })

  it('finds the way next to a target within budget, or none', () => {
    const target = { q: 5, r: 3 }
    expect(pathNextTo(open, [], { q: 0, r: 3 }, target, 4)?.length).toBe(4)
    expect(pathNextTo(open, [], { q: 0, r: 3 }, target, 3)).toBeNull()
    expect(pathNextTo(open, [], { q: 4, r: 3 }, target, 3)).toEqual([])
  })
})
