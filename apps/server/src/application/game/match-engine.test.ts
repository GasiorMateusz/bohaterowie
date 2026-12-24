import { expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import { createMatchEngine } from './index.js'

/** Starts one match for each seed with the same engine. */
function startMatches(...seeds: number[]) {
  let ids = 0
  const remaining = [...seeds]
  const engine = createMatchEngine({
    balance: defaultBalance,
    createId: () => `id-${++ids}`,
    createSeed: () => {
      const seed = remaining.shift()
      if (seed === undefined) throw new Error('Too many seeds were drawn')
      return seed
    },
  })
  return seeds.map(() => engine.start(['a', 'b']))
}

it('gives every match its own id and a map from its own seed', () => {
  const [first, second] = startMatches(7, 8)
  expect(first?.matchId).not.toBe(second?.matchId)
  expect(first?.mapSeed).not.toBe(second?.mapSeed)
  expect(first?.world.tiles).not.toEqual(second?.world.tiles)
  // The seed alone decides: the same one gives the same match again.
  expect(startMatches(7)[0]).toEqual(first)
})
