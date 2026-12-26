import type { BattleDropReason, Coord, UnitTypeId } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  defaultBalance,
  type BalanceConfig,
  type UnitBalance,
  type UnitBattleBalance,
} from '../../config/balance.js'
import { createRandom } from '../../kernel/index.js'
import type { GameState, MatchRules } from '../match/consequences.js'
import {
  drawMatch,
  testRules,
  withHero,
} from '../../tests/support/match-fixture.js'
import { actInBattle } from './act-in-battle.js'
import { combatProfiles } from './combat-profiles.js'
import {
  actableStacks,
  isPassable,
  strikeDamage,
  type BattleStack,
} from '../../modules/battle/index.js'
import { createArmy } from '../../modules/heroes/index.js'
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
      attackerPlayerId: 'a',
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
    const next = startNextBattle(settled, shortRules).state
    expect(next.battle).toBeNull()
    expect(next.battleQueue).toEqual([])
  })
})

describe('a waiting attack', () => {
  const waiting = {
    id: 'w1',
    attackerPlayerId: 'a',
    attackerHeroId: 'a1',
    target: { kind: 'hero' as const, heroId: 'b1' },
  }

  it('starts when its attacker and target are still adjacent', () => {
    const next = startNextBattle(
      queueBattle(fightState(), waiting),
      shortRules,
    ).state
    expect(next.battle).toMatchObject({ status: 'active' })
    expect(next.battleQueue).toEqual([])
  })

  it('is dropped when its attacker has left the board', () => {
    const state = queueBattle(moveHero(fightState(), 'a1', null), waiting)
    const next = startNextBattle(state, shortRules).state
    expect(next.battle).toBeNull()
    expect(next.battleQueue).toEqual([])
  })

  it('is dropped when its target has moved out of reach', () => {
    const state = queueBattle(
      moveHero(fightState(), 'b1', { x: 5, y: 5 }),
      waiting,
    )
    const next = startNextBattle(state, shortRules).state
    expect(next.battle).toBeNull()
    expect(next.battleQueue).toEqual([])
  })

  it('tells the attacker why the attack was dropped', () => {
    const state = queueBattle(moveHero(fightState(), 'a1', null), waiting)
    expect(startNextBattle(state, shortRules).messages).toEqual(
      dropped('attackerGone'),
    )
  })

  it('reports a target that has moved out of reach', () => {
    const state = queueBattle(
      moveHero(fightState(), 'b1', { x: 5, y: 5 }),
      waiting,
    )
    expect(startNextBattle(state, shortRules).messages).toEqual(
      dropped('notAdjacent'),
    )
  })

  it('reports a target hero that is defeated', () => {
    const state = fightState()
    const hero = state.heroes.b1
    if (!hero) throw new Error('no hero b1')
    const defeated = {
      ...state,
      heroes: {
        ...state.heroes,
        b1: { ...hero, status: 'defeated' as const, position: null },
      },
    }
    expect(
      startNextBattle(queueBattle(defeated, waiting), shortRules).messages,
    ).toEqual(dropped('targetGone'))
  })

  it('drops an attack on a target whose army is gone', () => {
    const state = fightState()
    const hero = state.heroes.b1
    if (!hero) throw new Error('no hero b1')
    const emptied = {
      ...state,
      heroes: {
        ...state.heroes,
        b1: { ...hero, army: { stacks: [] } },
      },
    }
    const next = startNextBattle(queueBattle(emptied, waiting), shortRules)
    expect(next.state.battle).toBeNull()
    expect(next.messages).toEqual(dropped('targetEmpty'))
  })

  it('reports a layout that does not fit and leaves the match as it was', () => {
    const noLayoutRules: MatchRules = {
      ...shortRules,
      balance: {
        ...shortRules.balance,
        battle: { ...shortRules.balance.battle, maxGenerationAttempts: 0 },
      },
    }
    const state = queueBattle(fightState(), waiting)
    const next = startNextBattle(state, noLayoutRules)
    expect(next.messages).toEqual(dropped('noLayout'))
    expect(next.state.battle).toBeNull()
    expect(next.state.heroes).toEqual(state.heroes)
    expect(next.state.rngState).toBe(state.rngState)
  })
})

function dropped(reason: BattleDropReason) {
  return [{ playerId: 'a', message: { type: 'battle.dropped', reason } }]
}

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

type BattleState = NonNullable<GameState['battle']>
type Hex = { q: number; r: number }

const directions: Hex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
]

/** Rules whose balance differs from the default in one value. */
function withBalance(
  change: (balance: BalanceConfig) => BalanceConfig,
): MatchRules {
  return { ...testRules, balance: change(defaultBalance) }
}

function withUnitBattle(
  unitTypeId: UnitTypeId,
  change: (battle: UnitBattleBalance) => UnitBattleBalance,
): MatchRules {
  return withBalance((balance) => {
    const unit = balance.units[unitTypeId]
    if (!unit) throw new Error(`no unit ${unitTypeId}`)
    const updated: UnitBalance = { ...unit, battle: change(unit.battle) }
    return {
      ...balance,
      units: { ...balance.units, [unitTypeId]: updated },
    }
  })
}

function startUnder(rules: MatchRules): GameState {
  const started = startBattle(
    fightState(),
    'a1',
    { kind: 'hero', heroId: 'b1' },
    rules,
  )
  if (!started.ok) throw new Error(started.violation.message)
  return started.value
}

function attackerStack(
  battle: BattleState,
  unitTypeId: UnitTypeId,
): BattleStack {
  const stack = battle.stacks.find(
    (other) => other.side === 'attacker' && other.unitTypeId === unitTypeId,
  )
  if (!stack) throw new Error(`no attacking ${unitTypeId}`)
  return stack
}

/** A straight path of open hexes of `length` steps from the stack. */
function openLine(
  battle: BattleState,
  stack: BattleStack,
  length: number,
): Hex[] {
  const taken = battle.stacks.map((other) => other.position)
  for (const direction of directions) {
    const path = Array.from({ length }, (_, index) => ({
      q: stack.position.q + direction.q * (index + 1),
      r: stack.position.r + direction.r * (index + 1),
    }))
    const open = path.every(
      (hex) =>
        isPassable(battle.battlefield, hex) &&
        !taken.some((other) => other.q === hex.q && other.r === hex.r),
    )
    if (open) return path
  }
  throw new Error('No open straight line from the stack')
}

describe('balance values change battles without code changes', () => {
  it('limits a stack to the speed its balance gives it', () => {
    const slow = withUnitBattle('archer', (battle) => ({ ...battle, speed: 1 }))
    const slowState = startUnder(slow)
    const battle = slowState.battle
    if (!battle) throw new Error('no battle')
    const archer = attackerStack(battle, 'archer')
    // Commands carry wire coordinates: x is q and y is r.
    const path = openLine(battle, archer, 2).map((hex) => ({
      x: hex.q,
      y: hex.r,
    }))
    const command = {
      battleId: battle.id,
      stackId: archer.id,
      action: { kind: 'move' as const, path },
    }
    const rejected = actInBattle(slowState, 'a', command, slow)
    expect(rejected.ok).toBe(false)
    if (rejected.ok) return

    const accepted = actInBattle(startUnder(testRules), 'a', command, testRules)
    expect(accepted.ok).toBe(true)
  })

  it('starts the schedule at the initiative level its balance gives', () => {
    const eager = withUnitBattle('militia', (battle) => ({
      ...battle,
      initiative: 5,
    }))
    const battle = startUnder(eager).battle
    if (!battle) throw new Error('no battle')
    expect(battle.level).toBe(5)
    const acting = actableStacks(
      battle.stacks,
      combatProfiles(eager.balance),
      5,
    )
    expect(acting.map((stack) => stack.unitTypeId).sort()).toEqual([
      'militia',
      'militia',
    ])
  })

  it('places the battle on the battlefield size its balance gives', () => {
    const wide = withBalance((balance) => ({
      ...balance,
      battle: { ...balance.battle, battlefieldSize: 12 },
    }))
    const battle = startUnder(wide).battle
    if (!battle) throw new Error('no battle')
    expect(battle.battlefield.size).toBe(12)
    for (const stack of battle.stacks) {
      expect(stack.position.q).toBe(stack.side === 'attacker' ? 0 : 11)
    }
  })

  it('applies the Defend bonus from the balance to a defending stack', () => {
    const battle = startUnder(testRules).battle
    if (!battle) throw new Error('no battle')
    const profiles = combatProfiles(testRules.balance)
    const knight = profiles.knight
    const militia = profiles.militia
    if (!knight || !militia) throw new Error('no unit profiles')
    const attacker = { ...attackerStack(battle, 'militia'), count: 1 }
    const defender = battle.stacks.find((stack) => stack.side === 'defender')
    if (!defender) throw new Error('no defender')
    // No misses or criticals, so the damage is the plain formula.
    const strike = (bonus: number, isDefending: boolean) =>
      strikeDamage(
        attacker,
        knight,
        { ...defender, isDefending },
        militia,
        {
          defendBonus: bonus,
          missPercent: 0,
          criticalPercent: 0,
          criticalDamagePercent: 100,
        },
        createRandom(1),
      )
    expect(strike(1, false)).toBe(7)
    expect(strike(1, true)).toBe(6)
    expect(strike(3, true)).toBe(4)
  })
})

describe('retreating', () => {
  it('ends the battle for the other side and keeps the retreating hero', () => {
    const state = startFight()
    const battle = state.battle
    if (!battle) throw new Error('no battle')
    const stack = actableStacks(
      battle.stacks,
      combatProfiles(shortRules.balance),
      battle.level,
    ).find((candidate) => candidate.side === 'attacker')
    if (!stack) throw new Error('no attacker can act')
    const result = actInBattle(
      state,
      'a',
      { battleId: battle.id, stackId: stack.id, action: { kind: 'retreat' } },
      shortRules,
    )
    if (!result.ok) throw new Error(result.violation.message)
    expect(result.value.state.battle).toBeNull()
    const { a1 } = result.value.state.heroes
    expect(a1?.status).toBe('active')
    expect(a1?.army).toEqual(createArmy({ archer: 3, militia: 10 }))
    // Nothing was lost before the retreat.
    expect(a1?.experience).toBe(0)
    expect(result.value.state.heroes.b1?.status).toBe('active')
    expect(result.value.messages[0]?.message).toMatchObject({
      type: 'battle.ended',
      winner: 'defender',
      reason: 'retreat',
    })
  })

  it('refuses a retreat by a defending hero standing in its town', () => {
    const state = {
      ...drawMatch({ map, heroes: { a1: [2, 2], b1: [5, 5] } }),
      rngState: '0000002a',
    }
    const started = startBattle(
      state,
      'a1',
      { kind: 'hero', heroId: 'b1' },
      shortRules,
    )
    if (!started.ok) throw new Error(started.violation.message)
    const battle = started.value.battle
    if (!battle) throw new Error('no battle')
    const stack = actableStacks(
      battle.stacks,
      combatProfiles(shortRules.balance),
      battle.level,
    ).find((candidate) => candidate.side === 'defender')
    if (!stack) throw new Error('no defender can act')
    const refused = actInBattle(
      started.value,
      'b',
      { battleId: battle.id, stackId: stack.id, action: { kind: 'retreat' } },
      shortRules,
    )
    expect(refused.ok ? '' : refused.violation.message).toBe(
      'A hero in a town cannot retreat',
    )
  })
})

// Each side starts with 10 militia and 3 archers: 124 hit points.
function finished(
  state: GameState,
  winner: 'attacker' | 'defender' | null,
  remaining: Partial<Record<string, number>>,
  reason: 'annihilation' | 'retreat' = 'annihilation',
) {
  const battle = state.battle
  if (!battle) throw new Error('no battle')
  const stacks = battle.stacks.flatMap((stack) => {
    const health = remaining[`${stack.side} ${stack.unitTypeId}`]
    if (health === undefined) return []
    const unitHealth = combatProfiles(shortRules.balance)[stack.unitTypeId]
      ?.unitHealth
    const count = Math.ceil(health / (unitHealth ?? Number.NaN))
    return [{ ...stack, health, count }]
  })
  const result = {
    winner,
    reason: winner === null ? 'roundLimit' : reason,
  } as const
  const status = winner === null ? 'draw' : 'won'
  return settleBattle(
    { ...state, battle: { ...battle, stacks, status, result } },
    shortRules,
  )
}

function experienceIn(
  messages: ReturnType<typeof settleBattle>['messages'],
  playerId: string,
) {
  const message = messages.find((m) => m.playerId === playerId)?.message
  if (message?.type !== 'battle.ended') throw new Error('no battle.ended')
  const { ownExperience, enemyExperience } = message
  return { ownExperience, enemyExperience }
}

describe('experience from a tactical battle', () => {
  it('gives the winner 120% of both sides, partial damage included', () => {
    // 5 damage on one militia, and all 124 hit points of the defender.
    const { state, messages } = finished(startFight(), 'attacker', {
      'attacker militia': 95,
      'attacker archer': 24,
    })
    expect(state.heroes.a1?.experience).toBe(154)
    expect(experienceIn(messages, 'a')).toEqual({
      ownExperience: 154,
      enemyExperience: 0,
    })
    expect(experienceIn(messages, 'b')).toEqual({
      ownExperience: 0,
      enemyExperience: 154,
    })
  })

  it('gives both heroes of a draw 100%', () => {
    const { state, messages } = finished(startFight(), null, {
      'attacker militia': 80,
      'attacker archer': 24,
      'defender militia': 70,
      'defender archer': 24,
    })
    expect(state.heroes.a1?.experience).toBe(50)
    expect(state.heroes.b1?.experience).toBe(50)
    expect(experienceIn(messages, 'b')).toEqual({
      ownExperience: 50,
      enemyExperience: 50,
    })
  })

  it('gives a garrison nothing and tells its owner the attacker gain', () => {
    const started = startBattle(
      drawMatch({ map, heroes: { a1: [4, 5], b1: [0, 3] } }),
      'a1',
      { kind: 'town', townId: 'town-b' },
      shortRules,
    )
    if (!started.ok) throw new Error(started.violation.message)
    // The garrison of 5 militia and 2 archers has 66 hit points.
    const { state, messages } = finished(started.value, 'attacker', {
      'attacker militia': 100,
      'attacker archer': 24,
    })
    expect(state.heroes.a1?.experience).toBe(79)
    expect(state.heroes.b1?.experience).toBe(0)
    expect(experienceIn(messages, 'a')).toEqual({
      ownExperience: 79,
      enemyExperience: undefined,
    })
    expect(experienceIn(messages, 'b')).toEqual({
      ownExperience: undefined,
      enemyExperience: 79,
    })
  })
})

describe('settling a retreat', () => {
  // 19 and 30 hit points lost: the winner earns 120%, the retreater 80%.
  const damaged = {
    'attacker militia': 81,
    'attacker archer': 24,
    'defender militia': 70,
    'defender archer': 24,
  }

  it('keeps the survivors and gives the retreating hero 80%', () => {
    const { state, messages } = finished(
      startFight(),
      'defender',
      damaged,
      'retreat',
    )
    expect(state.heroes.a1?.status).toBe('active')
    expect(state.heroes.a1?.army).toEqual({
      stacks: [
        { unitTypeId: 'archer', count: 3, experience: 9 },
        { unitTypeId: 'militia', count: 9, experience: 29 },
      ],
    })
    expect(state.heroes.a1?.experience).toBe(39)
    expect(state.heroes.b1?.experience).toBe(58)
    expect(experienceIn(messages, 'a')).toEqual({
      ownExperience: 39,
      enemyExperience: 58,
    })
  })

  it('lets a winning attacker take the tile that the defender left', () => {
    const { state } = finished(startFight(), 'attacker', damaged, 'retreat')
    expect(state.heroes.b1?.status).toBe('active')
    expect(state.heroes.b1?.position).not.toEqual({ x: 3, y: 2 })
    expect(state.heroes.a1?.position).toEqual({ x: 3, y: 2 })
  })

  it('keeps the attacker where it is when the defender cannot move', () => {
    const walled = drawMatch({
      map: ['A.....', '..###.', '....#.', '..###.', '......', '.....B'],
      heroes: { a1: [2, 2], b1: [3, 2] },
    })
    const { state } = finished(
      startFight(walled),
      'attacker',
      damaged,
      'retreat',
    )
    expect(state.heroes.b1?.position).toEqual({ x: 3, y: 2 })
    expect(state.heroes.a1?.position).toEqual({ x: 2, y: 2 })
  })

  it('walks the attacker back and drops an attack that waited for it', () => {
    const state = {
      ...drawMatch({ map, heroes: { a1: [2, 2], b1: [3, 2], b2: [2, 3] } }),
      trails: {
        a1: [
          { x: 0, y: 2 },
          { x: 1, y: 2 },
        ],
      },
    }
    const queued = queueBattle(startFight(state), {
      id: 'w1',
      attackerPlayerId: 'b',
      attackerHeroId: 'b2',
      target: { kind: 'hero', heroId: 'a1' },
    })
    const settled = finished(queued, 'defender', damaged, 'retreat')
    expect(settled.state.heroes.a1?.position).toEqual({ x: 0, y: 2 })
    expect(startNextBattle(settled.state, shortRules).messages).toEqual([
      {
        playerId: 'b',
        message: { type: 'battle.dropped', reason: 'notAdjacent' },
      },
    ])
  })
})

describe('unit experience from a tactical battle', () => {
  const experienceOf = (army: { stacks: { experience?: number }[] }) =>
    army.stacks.map(({ experience }) => experience ?? 0)

  // 154 experience over 10 militia and 3 archers (stacks sorted by type).
  it('shares the winning amount and leaves a beaten side nothing', () => {
    const { state } = finished(startFight(), 'attacker', {
      'attacker militia': 95,
      'attacker archer': 24,
    })
    expect(experienceOf(state.heroes.a1!.army)).toEqual([35, 118])
  })

  it('gives the survivors of both sides of a retreat their amount', () => {
    const { state } = finished(
      startFight(),
      'defender',
      {
        'attacker militia': 81,
        'attacker archer': 24,
        'defender militia': 70,
        'defender archer': 24,
      },
      'retreat',
    )
    // 39 over 9 militia and 3 archers; 58 over 7 militia and 3 archers.
    expect(experienceOf(state.heroes.a1!.army)).toEqual([9, 29])
    expect(experienceOf(state.heroes.b1!.army)).toEqual([17, 40])
  })

  it('gives the survivors of both sides of a draw their amount', () => {
    const { state } = finished(startFight(), null, {
      'attacker militia': 80,
      'attacker archer': 24,
      'defender militia': 70,
      'defender archer': 24,
    })
    // 50 over 8 militia and 3 archers, and over 7 militia and 3 archers.
    expect(experienceOf(state.heroes.a1!.army)).toEqual([13, 36])
    expect(experienceOf(state.heroes.b1!.army)).toEqual([15, 35])
  })

  it('trains a garrison like any other side', () => {
    const started = startBattle(
      drawMatch({ map, heroes: { a1: [4, 5], b1: [0, 3] } }),
      'a1',
      { kind: 'town', townId: 'town-b' },
      shortRules,
    )
    if (!started.ok) throw new Error(started.violation.message)
    // 120% of the 124 hit points of the attacker is 148, over 7 units.
    const { state } = finished(started.value, 'defender', {
      'defender militia': 50,
      'defender archer': 16,
    })
    const garrison = state.towns['town-b']!.garrison
    expect(experienceOf(garrison)).toEqual([42, 105])
  })
})

describe('unit experience in the battle report', () => {
  const given = (messages: ReturnType<typeof settleBattle>['messages']) =>
    messages.map(({ message }) =>
      message.type === 'battle.ended'
        ? message.ownUnitExperience
        : message.type,
    )

  // 118 + 35 of the 154; the beaten side has no unit left.
  it('tells each side only what its own units received', () => {
    const { messages } = finished(startFight(), 'attacker', {
      'attacker militia': 95,
      'attacker archer': 24,
    })
    expect(given(messages)).toEqual([153, undefined])
  })
})

describe('a garrison fight right after a won battle', () => {
  it('uses the levels that the winner has just reached', () => {
    // The defending hero stands on its own town tile.
    const state = drawMatch({ map, heroes: { a1: [4, 5], b1: [5, 5] } })
    const { state: settled } = finished(startFight(state), 'attacker', {
      'attacker militia': 50,
      'attacker archer': 24,
    })
    // 208 experience over 8 units is 26 each, which is level 1.
    const next = startNextBattle(settled, shortRules).state.battle
    const attackers = next?.stacks.filter(({ side }) => side === 'attacker')
    expect(attackers?.map(({ level }) => level)).toEqual([1, 1])
  })
})

describe('worn artifacts in a battle', () => {
  /** a1 wears a chestplate (health +5, defense +3) and boots (speed +1). */
  function armed(): GameState {
    const base = fightState()
    const items = {
      c: { id: 'c', typeId: 'dragon-cuirass' },
      w: { id: 'w', typeId: 'winged-boots' },
    }
    return withHero({ ...base, items }, 'a1', {
      equipment: { chestplate: 'c', boots: 'w' },
    })
  }

  const militiaOf = (state: GameState, side: string) => {
    const found = state.battle?.stacks.find(
      (stack) => stack.side === side && stack.unitTypeId === 'militia',
    )
    if (!found) throw new Error('no militia stack')
    return found
  }

  it('reaches the stacks of the wearer only', () => {
    const state = startFight(armed())
    expect(militiaOf(state, 'attacker')).toMatchObject({
      healthBonus: 5,
      defenseBonus: 3,
      speedBonus: 1,
      health: 10 * 15,
    })
    expect(militiaOf(state, 'defender')).toMatchObject({
      healthBonus: 0,
      speedBonus: 0,
      health: 10 * 10,
    })
  })

  it('counts only damage actually lost when health was raised', () => {
    const state = startFight(armed())
    const battle = state.battle
    if (!battle) throw new Error('no battle')
    const ended: GameState = {
      ...state,
      battle: {
        ...battle,
        status: 'draw',
        result: { winner: null, reason: 'roundLimit' },
      },
    }
    const settled = settleBattle(ended, shortRules)
    expect(settled.messages[0]?.message).toMatchObject({ ownExperience: 0 })
  })
})
