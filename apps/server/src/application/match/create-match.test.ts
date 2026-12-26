import type { Army } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import { createMatch, projectPlayer, type MatchRules } from './index.js'

function create(firstSeed = 1) {
  let ids = 0
  const rules: MatchRules = {
    balance: defaultBalance,
    createId: () => `id-${++ids}`,
  }
  const playerIds = ['a', 'b'] as const
  const state = createMatch({ matchId: 'm', playerIds, firstSeed }, rules)
  return { state, rules }
}

describe('createMatch', () => {
  it.each(['a', 'b'])('gives player %s the approved start', (playerId) => {
    const { state, rules } = create()
    const { ownPlayer, tiles, turn, week, visibleEnemies } = projectPlayer(
      state,
      playerId,
      rules,
    )
    expect({ turn, week, visibleEnemies }).toEqual({
      turn: 1,
      week: 1,
      visibleEnemies: [],
    })
    const { position } = ownPlayer.town
    expect(ownPlayer).toMatchObject({
      id: playerId,
      ready: false,
      resources: { gold: 20, wood: 10 },
      heroes: [
        {
          status: 'active',
          ownerId: playerId,
          position,
          movementRemaining: 8,
          army: {
            stacks: [
              { unitTypeId: 'militia', count: 10 },
              { unitTypeId: 'archer', count: 3 },
            ],
          },
        },
        { status: 'available', position: null, army: { stacks: [] } },
      ],
      town: {
        ownerId: playerId,
        garrison: {
          stacks: [
            { unitTypeId: 'militia', count: 5 },
            { unitTypeId: 'archer', count: 2 },
          ],
        },
        buildings: { townhall: 0, militia: 0, archer: 0, knight: 0 },
        weeklyGrowth: { militia: 0, archer: 0, knight: 0 },
        availableRecruits: { militia: 0, archer: 0, knight: 0 },
        builtToday: false,
      },
    })
    expect(tiles[position.y * 20 + position.x]?.visibleObject).toEqual({
      kind: 'town',
      townId: ownPlayer.town.id,
    })
    for (const { coord, visibility } of tiles) {
      const steps = Math.max(
        Math.abs(coord.x - position.x),
        Math.abs(coord.y - position.y),
      )
      expect(visibility).toBe(steps <= 4 ? 'visible' : 'unknown')
    }
  })

  it('guards the map with armies of the approved strength', () => {
    const { units, map } = defaultBalance
    const strengthOf = ({ stacks }: Army) =>
      stacks.reduce(
        (sum, { unitTypeId, count }) =>
          sum + count * (units[unitTypeId]?.strength ?? Number.NaN),
        0,
      )
    const camps: number[] = []
    const neutrals: number[] = []
    const passages: number[] = []
    for (let seed = 1; seed <= 5; seed += 1) {
      const { world } = create(seed).state
      for (const tile of world.tiles.flat()) {
        const object = tile.objectId ? world.objects[tile.objectId] : undefined
        if (object?.kind === 'camp') camps.push(strengthOf(object.guard))
        if (object?.kind === 'neutral') {
          const target = tile.terrain === 'passage' ? passages : neutrals
          target.push(strengthOf(object.army))
        }
      }
    }
    // Per map: 4 camps, 6 neutral groups in zones, and 4 passage guards.
    expect([camps.length, neutrals.length, passages.length]).toEqual([
      20, 30, 20,
    ])
    for (const [strengths, range] of [
      [camps, map.camps.guardStrength],
      [neutrals, { minimum: 8, maximum: 20 }],
      [passages, map.passageGuardStrength],
    ] as const) {
      expect(Math.min(...strengths)).toBeGreaterThanOrEqual(range.minimum)
      expect(Math.max(...strengths)).toBeLessThanOrEqual(range.maximum)
    }
  })

  it('creates the same map from the same seed', () => {
    expect(create(7).state).toEqual(create(7).state)
    expect(create(7).state.world).not.toEqual(create(8).state.world)
  })
})
