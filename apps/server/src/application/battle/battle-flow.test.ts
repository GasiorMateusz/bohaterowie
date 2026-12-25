import type { Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import type { GameState, MatchRules } from '../match/consequences.js'
import { drawMatch, testRules } from '../../tests/support/match-fixture.js'
import { actInBattle } from './act-in-battle.js'
import { combatProfiles } from './combat-profiles.js'
import { actableStacks } from '../../modules/battle/index.js'
import { queueBattle, lockedHeroIds, startNextBattle } from './battle-queue.js'
import { settleBattle } from './settle-battle.js'
import { startBattle } from './start-battle.js'

const map = ['A.....', '......', '......', '......', '......', '.....B']

function fightState(): GameState {
  return {
    ...drawMatch({ map, heroes: { a1: [2, 2], b1: [3, 2] } }),
    rngState: '0000002a',
  }
}

/** Rules that end every battle as a draw after its first round. */
const shortRules: MatchRules = {
  ...testRules,
  balance: {
    ...defaultBalance,
    battle: { ...defaultBalance.battle, roundLimit: 1 },
  },
}

function startFight(state: GameState = fightState()): GameState {
  const started = startBattle(
    state,
    'a1',
    { kind: 'hero', heroId: 'b1' },
    shortRules,
  )
  if (!started.ok) throw new Error(started.violation.message)
  return started.value
}

describe('battle application', () => {
  it('starts a battle between two heroes with no automatic result', () => {
    const state = startFight()
    expect(state.battle).toMatchObject({ status: 'active', round: 1 })
    expect(state.heroes.a1?.status).toBe('active')
    expect(state.heroes.b1?.status).toBe('active')
    expect([...lockedHeroIds(state)].sort()).toEqual(['a1', 'b1'])
  })

  it('answers an unknown battle, an unknown stack, and an opponent stack the same way', () => {
    const state = startFight()
    const battle = state.battle
    if (!battle) throw new Error('no battle')
    const opponentStack =
      battle.stacks.find((stack) => stack.side === 'defender')?.id ?? ''
    const messages = [
      actInBattle(
        state,
        'a',
        { battleId: 'other', stackId: opponentStack, action: { kind: 'wait' } },
        shortRules,
      ),
      actInBattle(
        state,
        'a',
        { battleId: battle.id, stackId: 'missing', action: { kind: 'wait' } },
        shortRules,
      ),
      actInBattle(
        state,
        'a',
        {
          battleId: battle.id,
          stackId: opponentStack,
          action: { kind: 'wait' },
        },
        shortRules,
      ),
    ].map((result) => (result.ok ? 'accepted' : result.violation.message))
    expect(new Set(messages)).toEqual(new Set(['No such stack in your battle']))
  })

  it('ends a battle that reaches the round limit as a draw and keeps both heroes', () => {
    let state = startFight()
    const battleId = state.battle?.id ?? ''
    const messages: { playerId: string; message: unknown }[] = []
    while (state.battle) {
      const battle = state.battle
      const actor = actableStacks(
        battle.stacks,
        combatProfiles(shortRules.balance),
        battle.level,
      )[0]
      if (!actor) throw new Error('nothing can act')
      const playerId = actor.side === 'attacker' ? 'a' : 'b'
      const result = actInBattle(
        state,
        playerId,
        { battleId, stackId: actor.id, action: { kind: 'wait' } },
        shortRules,
      )
      if (!result.ok) throw new Error(result.violation.message)
      state = result.value.state
      messages.push(...result.value.messages)
    }
    expect(messages.map((m) => m.playerId).sort()).toEqual(['a', 'b'])
    expect(messages[0]?.message).toMatchObject({
      type: 'battle.ended',
      winner: null,
      reason: 'roundLimit',
    })
    expect(state.heroes.a1).toMatchObject({
      status: 'active',
      position: { x: 2, y: 2 },
    })
    expect(state.heroes.b1).toMatchObject({
      status: 'active',
      position: { x: 3, y: 2 },
    })
  })

  it('takes the losing hero off the board and moves the winner onto its tile', () => {
    const started = startFight()
    const battle = started.battle
    if (!battle) throw new Error('no battle')
    // A finished battle in which every defender unit fell.
    const won = {
      ...battle,
      status: 'won' as const,
      result: { winner: 'attacker' as const, reason: 'annihilation' as const },
      stacks: battle.stacks.filter((stack) => stack.side === 'attacker'),
    }
    const settled = settleBattle({ ...started, battle: won }, shortRules)
    expect(settled.state.battle).toBeNull()
    expect(settled.state.heroes.b1?.status).toBe('defeated')
    expect(settled.state.heroes.a1?.position).toEqual({ x: 3, y: 2 })
    const forA = settled.messages.find((m) => m.playerId === 'a')
    expect(forA?.message).toMatchObject({
      type: 'battle.ended',
      winner: 'attacker',
    })
    expect(forA?.message).toMatchObject({
      enemyLosses: [
        { unitTypeId: 'archer', count: 3 },
        { unitTypeId: 'militia', count: 10 },
      ],
    })
  })

  it('drops a waiting attack whose target is gone when the battle ends', () => {
    const started = startFight()
    const queued = queueBattle(started, {
      id: 'w1',
      attackerHeroId: 'a1',
      target: { kind: 'hero', heroId: 'b1' },
    })
    const battle = queued.battle
    if (!battle) throw new Error('no battle')
    const won = {
      ...battle,
      status: 'won' as const,
      result: { winner: 'attacker' as const, reason: 'annihilation' as const },
      stacks: battle.stacks.filter((stack) => stack.side === 'attacker'),
    }
    const settled = settleBattle({ ...queued, battle: won }, shortRules).state
    const next = startNextBattle(settled, shortRules)
    expect(next.battle).toBeNull()
    expect(next.battleQueue).toEqual([])
  })
})

describe('a waiting attack', () => {
  const waiting = {
    id: 'w1',
    attackerHeroId: 'a1',
    target: { kind: 'hero' as const, heroId: 'b1' },
  }

  it('starts when its attacker and target are still adjacent', () => {
    const next = startNextBattle(queueBattle(fightState(), waiting), shortRules)
    expect(next.battle).toMatchObject({ status: 'active' })
    expect(next.battleQueue).toEqual([])
  })

  it('is dropped when its attacker has left the board', () => {
    const state = queueBattle(moveHero(fightState(), 'a1', null), waiting)
    const next = startNextBattle(state, shortRules)
    expect(next.battle).toBeNull()
    expect(next.battleQueue).toEqual([])
  })

  it('is dropped when its target has moved out of reach', () => {
    const state = queueBattle(
      moveHero(fightState(), 'b1', { x: 5, y: 5 }),
      waiting,
    )
    const next = startNextBattle(state, shortRules)
    expect(next.battle).toBeNull()
    expect(next.battleQueue).toEqual([])
  })
})

function moveHero(
  state: GameState,
  heroId: string,
  position: Coord | null,
): GameState {
  const hero = state.heroes[heroId]
  if (!hero) throw new Error(`no hero ${heroId}`)
  return {
    ...state,
    heroes: { ...state.heroes, [heroId]: { ...hero, position } },
  }
}
