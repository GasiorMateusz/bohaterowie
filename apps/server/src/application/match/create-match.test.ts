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
        availableRecruits: { militia: 8, archer: 5, knight: 2 },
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

  it('creates the same map from the same seed', () => {
    expect(create(7).state).toEqual(create(7).state)
    expect(create(7).state.world).not.toEqual(create(8).state.world)
  })
})
