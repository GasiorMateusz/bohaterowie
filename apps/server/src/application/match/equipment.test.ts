import { describe, expect, it } from 'vitest'
import {
  drawMatch,
  testRules,
  withHero,
} from '../../tests/support/match-fixture.js'
import { ready } from '../../tests/support/play-match.js'
import { executeCommand, type GameState, type MatchCommand } from './index.js'

const map = ['A.....', '......', '......', '......', '......', '.....B']

const base = drawMatch({
  map,
  heroes: { a1: [2, 2], b1: [3, 2] },
  reserves: ['a2'],
})
const start = withHero(
  { ...base, items: { i1: { id: 'i1', typeId: 'short-sword' } } },
  'a1',
  { inventory: ['i1'] },
)

const equipSword = (heroId: string): MatchCommand => ({
  type: 'hero.equip',
  heroId,
  itemId: 'i1',
})

const send = (state: GameState, command: MatchCommand) =>
  executeCommand(state, 'a', command, testRules)

function stateAfter(state: GameState, command: MatchCommand): GameState {
  const result = send(state, command)
  if (!result.ok) throw new Error(result.violation.message)
  return result.value.state
}

const refused = { ok: false, violation: { code: 'ILLEGAL_ACTION' } }

describe('hero.equip and hero.unequip', () => {
  it('wears and takes off an artifact', () => {
    const worn = stateAfter(start, equipSword('a1'))
    expect(worn.heroes.a1).toMatchObject({
      inventory: [],
      equipment: { rightArm: 'i1' },
    })
    const off = stateAfter(worn, {
      type: 'hero.unequip',
      heroId: 'a1',
      slot: 'rightArm',
    })
    expect(off.heroes.a1).toMatchObject({ inventory: ['i1'], equipment: {} })
  })

  it('is allowed after the player ended the turn', () => {
    expect(send(ready(start, 'a'), equipSword('a1')).ok).toBe(true)
  })

  it('answers an unknown hero and an enemy hero the same way', () => {
    expect(send(start, equipSword('b1'))).toMatchObject(refused)
    expect(send(start, equipSword('b1'))).toEqual(
      send(start, equipSword('nobody')),
    )
  })

  it('refuses a hero that is not on the board', () => {
    const waiting = withHero(start, 'a2', { inventory: ['i1'] })
    expect(send(waiting, equipSword('a2'))).toMatchObject(refused)
  })

  it('refuses a hero in a battle and leaves the state unchanged', () => {
    const busy: GameState = {
      ...start,
      battleQueue: [
        {
          id: 'w1',
          attackerPlayerId: 'b',
          attackerHeroId: 'b1',
          target: { kind: 'hero', heroId: 'a1' },
        },
      ],
    }
    const before = structuredClone(busy)
    expect(send(busy, equipSword('a1'))).toMatchObject(refused)
    expect(busy).toEqual(before)
  })
})
