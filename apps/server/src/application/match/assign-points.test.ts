import { describe, expect, it } from 'vitest'
import {
  drawMatch,
  testRules,
  withHero,
} from '../../tests/support/match-fixture.js'
import { ready } from '../../tests/support/play-match.js'
import { executeCommand, type GameState, type MatchCommand } from './index.js'

const map = ['A.....', '......', '......', '......', '......', '.....B']

const start = withHero(
  drawMatch({
    map,
    heroes: { a1: [2, 2], b1: [3, 2] },
    reserves: ['a2'],
  }),
  'a1',
  { level: 2, statPoints: 2 },
)

const assign = (heroId: string): MatchCommand => ({
  type: 'hero.assignPoints',
  heroId,
  damage: 2,
  defense: 0,
})

const send = (state: GameState, heroId: string) =>
  executeCommand(state, 'a', assign(heroId), testRules)

const refused = { ok: false, violation: { code: 'ILLEGAL_ACTION' } }

describe('hero.assignPoints', () => {
  it('raises the hero and leaves the turn open', () => {
    const result = send(start, 'a1')
    if (!result.ok) throw new Error(result.violation.message)
    expect(result.value.state.heroes.a1).toMatchObject({
      statPoints: 0,
      damageBonus: 2,
      defenseBonus: 0,
    })
    expect(result.value.state.turns).toEqual(start.turns)
  })

  it('is allowed after the player ended the turn', () => {
    expect(send(ready(start, 'a'), 'a1').ok).toBe(true)
  })

  it('answers an unknown hero and an enemy hero the same way', () => {
    expect(send(start, 'b1')).toMatchObject(refused)
    expect(send(start, 'b1')).toEqual(send(start, 'nobody'))
  })

  it('refuses a hero that is not on the board', () => {
    const waiting = withHero(start, 'a2', { level: 2, statPoints: 2 })
    expect(send(waiting, 'a2')).toMatchObject(refused)
  })

  it.each<[string, Partial<GameState>]>([
    [
      'attacks in a waiting battle',
      {
        battleQueue: [
          {
            id: 'w1',
            attackerPlayerId: 'a',
            attackerHeroId: 'a1',
            target: { kind: 'hero', heroId: 'b1' },
          },
        ],
      },
    ],
    [
      'is the target of a waiting battle',
      {
        battleQueue: [
          {
            id: 'w1',
            attackerPlayerId: 'b',
            attackerHeroId: 'b1',
            target: { kind: 'hero', heroId: 'a1' },
          },
        ],
      },
    ],
  ])('refuses a hero that %s', (_case, change) => {
    expect(send({ ...start, ...change }, 'a1')).toMatchObject(refused)
  })
})
