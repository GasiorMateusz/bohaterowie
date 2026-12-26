import type { Army } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { createArmy } from '../../modules/heroes/index.js'
import {
  drawMatch,
  path,
  withHero,
  withMilitia,
} from '../../tests/support/match-fixture.js'
import { move, tick } from '../../tests/support/play-match.js'
import type { GameState, PrivateMessage } from './index.js'

/** An empty map with the towns in two corners and symbols at some tiles. */
function mapWith(symbols: Record<string, string> = {}): string[] {
  const all: Record<string, string> = { '0,0': 'A', '13,13': 'B', ...symbols }
  return Array.from({ length: 14 }, (_, y) =>
    Array.from({ length: 14 }, (_, x) => all[`${x},${y}`] ?? '.').join(''),
  )
}

/** Hero a1 attacks the guard of militia 6 (strength 6) at 6,6. */
function againstGuard(symbol: 'C' | 'N', army?: Army): GameState {
  const state = drawMatch({
    map: mapWith({ '6,6': symbol }),
    heroes: { a1: [5, 5], b1: [12, 1] },
  })
  return army ? withHero(state, 'a1', { army }) : state
}

function attack(state: GameState, target: [number, number]) {
  return tick(move(state, 'a1', path(target)))
}

/** The experience values that one player is told, fight by fight. */
function reported(messages: PrivateMessage[], playerId: string) {
  return messages
    .filter((message) => message.playerId === playerId)
    .map(({ message }) => {
      if (message.type !== 'combat.resolved') throw new Error(message.type)
      const { ownExperience, enemyExperience } = message
      return { ownExperience, enemyExperience }
    })
}

describe('experience from formula fights', () => {
  // Default army: 10 militia and 3 archers. It loses 3 militia (30 HP); the
  // guard loses 6 militia (60 HP) and adds 10 per point of strength (60).
  it.each(['N', 'C'] as const)(
    'counts a defeated guard (%s) with its strength bonus',
    (symbol) => {
      const { state, messages } = attack(againstGuard(symbol), [6, 6])
      expect(state.heroes.a1?.experience).toBe(180)
      expect(reported(messages, 'a')).toEqual([{ ownExperience: 180 }])
    },
  )

  it('adds to the experience that the hero has', () => {
    const veteran = withHero(againstGuard('N'), 'a1', { experience: 100 })
    expect(attack(veteran, [6, 6]).state.heroes.a1?.experience).toBe(280)
  })

  it('gives a draw the lost hit points, without a bonus for the guard', () => {
    const start = againstGuard('C', createArmy({ militia: 6 }))
    const { state, messages } = attack(start, [6, 6])
    expect(state.heroes.a1?.experience).toBe(60)
    expect(reported(messages, 'a')).toEqual([{ ownExperience: 60 }])
  })

  it('gives a beaten hero nothing', () => {
    const start = againstGuard('N', createArmy({ militia: 1 }))
    expect(reported(attack(start, [6, 6]).messages, 'a')).toEqual([
      { ownExperience: 0 },
    ])
  })

  it('reports both heroes when a defending hero wins', () => {
    const start = withMilitia(
      drawMatch({ map: mapWith(), heroes: { a1: [5, 5], b1: [6, 6] } }),
      { a1: 0, b1: 5 },
    )
    const { state, messages } = attack(start, [6, 6])
    expect(state.heroes.b1?.experience).toBe(0)
    expect(reported(messages, 'b')).toEqual([
      { ownExperience: 0, enemyExperience: 0 },
    ])
  })

  // A hero without units on its own town tile: the duel is by formula, and the
  // garrison fight after it too. The attacker's 20 militia lose 7 (70 HP), the
  // garrison of 5 militia and 2 archers loses 66 HP.
  function siege(): GameState {
    const state = drawMatch({
      map: mapWith(),
      heroes: { a1: [12, 12], b1: [13, 13] },
    })
    return withMilitia(state, { a1: 20, b1: 0 })
  }

  it('awards both stages, no garrison, and hides an unseen enemy gain', () => {
    const { state, messages } = attack(siege(), [13, 13])
    expect(state.heroes.a1?.experience).toBe(163)
    expect(reported(messages, 'a')).toEqual([
      { ownExperience: 0, enemyExperience: 0 },
      { ownExperience: 163 },
    ])
    expect(reported(messages, 'b')).toEqual([
      { ownExperience: 0, enemyExperience: 0 },
      // Its hero is gone, so the town owner no longer sees the attacker.
      {},
    ])
  })
})

describe('level points in formula fights', () => {
  // 10 militia and 3 archers have strength 16; the guard has 6.
  const guarded = (state: GameState, count: number): GameState => {
    const objects = Object.fromEntries(
      Object.entries(state.world.objects).map(([id, object]) => [
        id,
        object.kind === 'neutral'
          ? { ...object, army: createArmy({ militia: count }) }
          : object,
      ]),
    )
    return { ...state, world: { ...state.world, objects } }
  }
  const fight = (damageBonus: number, defenseBonus: number) => {
    const start = withHero(
      guarded(againstGuard('N', createArmy({ militia: 10 })), 11),
      'a1',
      { damageBonus, defenseBonus },
    )
    return attack(start, [6, 6]).state.heroes.a1
  }

  it('loses without points against a stronger guard', () => {
    expect(fight(0, 0)?.status).toBe('defeated')
  })

  it('wins when 10 points add 20% to its strength', () => {
    // 10 × 120 = 1200 against 11 × 100 = 1100.
    expect(fight(4, 6)?.status).toBe('active')
  })
})

describe('unit experience from formula fights', () => {
  const unitsOf = (army: Army | undefined) => army?.stacks ?? []

  // The winner earns 180 (see above); 7 militia and 3 archers survive.
  it('shares the amount of the hero between the survivors', () => {
    const { state } = attack(againstGuard('N'), [6, 6])
    expect(unitsOf(state.heroes.a1?.army)).toEqual([
      { unitTypeId: 'militia', count: 7, experience: 126 },
      { unitTypeId: 'archer', count: 3, experience: 54 },
    ])
  })

  it('gives the survivors of a draw the amount of the draw', () => {
    const start = againstGuard('C', createArmy({ militia: 6 }))
    const { state } = attack(start, [6, 6])
    expect(unitsOf(state.heroes.a1?.army)).toEqual([
      { unitTypeId: 'militia', count: 3, experience: 60 },
    ])
  })

  it('gives guards nothing', () => {
    const start = againstGuard('N', createArmy({ militia: 1 }))
    const { state } = attack(start, [6, 6])
    const guard = Object.values(state.world.objects).find(
      ({ kind }) => kind === 'neutral',
    )
    expect(guard?.kind === 'neutral' && guard.army.stacks[0]).toStrictEqual({
      unitTypeId: 'militia',
      count: 6,
    })
  })
})

describe('unit levels in formula fights', () => {
  // 10 militia against a guard of 11: only levels can turn the fight.
  const fightWith = (experience: number) => {
    const field = againstGuard('N')
    const objects = Object.fromEntries(
      Object.entries(field.world.objects).map(([id, object]) => [
        id,
        object.kind === 'neutral'
          ? { ...object, army: createArmy({ militia: 11 }) }
          : object,
      ]),
    )
    const army = {
      stacks: [{ unitTypeId: 'militia', count: 10, experience }],
    }
    const start = withHero(
      { ...field, world: { ...field.world, objects } },
      'a1',
      { army },
    )
    return attack(start, [6, 6]).state.heroes.a1?.status
  }

  it('adds 10% of strength for each level', () => {
    expect(fightWith(149)).toBe('defeated')
    // Level 2 is 10 militia × 120%, which is 12 against 11.
    expect(fightWith(450)).toBe('active')
  })
})

describe('unit experience in the fight report', () => {
  const given = (messages: PrivateMessage[]) =>
    messages.map(({ message }) =>
      message.type === 'combat.resolved'
        ? message.ownUnitExperience
        : message.type,
    )

  it('tells what the surviving units received', () => {
    expect(given(attack(againstGuard('N'), [6, 6]).messages)).toEqual([180])
  })

  it('says nothing when no unit survived', () => {
    const start = againstGuard('N', createArmy({ militia: 1 }))
    expect(given(attack(start, [6, 6]).messages)).toEqual([undefined])
  })
})
