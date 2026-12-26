import { describe, expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import type { GameState, MatchRules } from '../match/consequences.js'
import {
  drawMatch,
  testRules,
  withHero,
} from '../../tests/support/match-fixture.js'
import { createArmy } from '../../modules/heroes/index.js'
import { startBattle } from './start-battle.js'
import { projectBattle } from './project-battle.js'

const map = ['A.....', '......', '......', '......', '......', '.....B']

const rules: MatchRules = {
  ...testRules,
  balance: {
    ...defaultBalance,
    battle: { ...defaultBalance.battle, roundLimit: 1 },
  },
}

function fightState(): GameState {
  const state: GameState = {
    ...drawMatch({ map, heroes: { a1: [2, 2], b1: [3, 2] } }),
    rngState: '0000002a',
  }
  const started = startBattle(
    state,
    'a1',
    { kind: 'hero', heroId: 'b1' },
    rules,
  )
  if (!started.ok) throw new Error(started.violation.message)
  return started.value
}

describe('projectBattle', () => {
  it('shows no battle once the match has ended during it', () => {
    const state = fightState()
    const ended: GameState = { ...state, phase: 'ended' }
    expect(state.battle).not.toBeNull()
    expect(projectBattle(ended, 'a', rules)).toBeUndefined()
    expect(projectBattle(ended, 'b', rules)).toBeUndefined()
  })

  it('shows the battle only to the players who fight in it', () => {
    const state = fightState()
    expect(projectBattle(state, 'outsider', rules)).toBeUndefined()
  })

  it('lets each side command only its own stacks and lists the opponent to act', () => {
    const state = fightState()
    const attacker = state.heroes.a1?.ownerId ?? ''
    const defender = state.heroes.b1?.ownerId ?? ''
    const attackerView = projectBattle(state, attacker, rules)
    const defenderView = projectBattle(state, defender, rules)
    if (!attackerView || !defenderView) throw new Error('no battle view')

    expect(attackerView.viewerSide).toBe('attacker')
    expect(defenderView.viewerSide).toBe('defender')
    expect(attackerView.canAct.length).toBeGreaterThan(0)
    for (const id of attackerView.canAct) {
      expect(id).toContain(':attacker:')
      expect(attackerView.legal[id]).toBeDefined()
    }
    for (const id of attackerView.pendingOpponentStackIds) {
      expect(id).toContain(':defender:')
    }
    // Options are only given for the stacks the viewer may command.
    expect(Object.keys(attackerView.legal).sort()).toEqual(
      [...attackerView.canAct].sort(),
    )
  })
})

describe('the targets of a ranged stack', () => {
  /** Two archer stacks on one row; the defender is moved to the given column. */
  function archersOn(defenderQ: number) {
    const field: GameState = {
      ...drawMatch({ map, heroes: { a1: [2, 2], b1: [3, 2] } }),
      rngState: '0000002a',
    }
    const armed = withHero(
      withHero(field, 'a1', { army: createArmy({ archer: 2 }) }),
      'b1',
      { army: createArmy({ archer: 2 }) },
    )
    const started = startBattle(
      armed,
      'a1',
      { kind: 'hero', heroId: 'b1' },
      rules,
    )
    if (!started.ok) throw new Error(started.violation.message)
    const battle = started.value.battle
    if (battle === null) throw new Error('no battle')
    const stacks = battle.stacks.map((stack) => ({
      ...stack,
      position: { q: stack.side === 'attacker' ? 0 : defenderQ, r: 0 },
    }))
    return {
      state: { ...started.value, battle: { ...battle, stacks } },
      attacker: armed.heroes.a1?.ownerId ?? '',
      shooter: battle.stacks.find((stack) => stack.side === 'attacker')?.id,
      target: battle.stacks.find((stack) => stack.side === 'defender')?.id,
    }
  }

  it('lists an enemy within the range of the archers', () => {
    const { state, attacker, shooter, target } = archersOn(4)
    const view = projectBattle(state, attacker, rules)
    expect(shooter).toBeDefined()
    expect(view?.legal[shooter ?? '']?.targets).toEqual([target])
  })

  it('lists no enemy beyond the range of the archers', () => {
    const { state, attacker, shooter } = archersOn(7)
    const view = projectBattle(state, attacker, rules)
    expect(view?.legal[shooter ?? '']?.targets).toEqual([])
  })
})

describe('hero levels and bonuses in a battle', () => {
  const field: GameState = {
    ...drawMatch({ map, heroes: { a1: [2, 2], b1: [3, 2] } }),
    rngState: '0000002a',
  }
  const strong = withHero(
    withHero(field, 'a1', { level: 4, damageBonus: 5, defenseBonus: 1 }),
    'b1',
    { level: 2, defenseBonus: 2 },
  )

  function viewsOf(
    state: GameState,
    target: Parameters<typeof startBattle>[2],
  ) {
    const started = startBattle(state, 'a1', target, rules)
    if (!started.ok) throw new Error(started.violation.message)
    return ['a', 'b'].map((player) => {
      const view = projectBattle(started.value, player, rules)
      if (!view) throw new Error('no battle view')
      return view
    })
  }

  const militia = (view: ReturnType<typeof viewsOf>[number], side: string) => {
    const found = view.stacks.find(
      (stack) => stack.side === side && stack.unitTypeId === 'militia',
    )
    return { damage: found?.damage, defense: found?.defense }
  }

  it('shows both players both levels and the boosted values', () => {
    // Militia has damage 2 and defense 1.
    for (const view of viewsOf(strong, { kind: 'hero', heroId: 'b1' })) {
      expect(view.heroLevels).toEqual({ attacker: 4, defender: 2 })
      expect(militia(view, 'attacker')).toEqual({ damage: 7, defense: 2 })
      expect(militia(view, 'defender')).toEqual({ damage: 2, defense: 3 })
    }
  })

  it('shows both players the values that worn artifacts give', () => {
    const items = {
      c: { id: 'c', typeId: 'dragon-cuirass' },
      w: { id: 'w', typeId: 'winged-boots' },
    }
    const armed = withHero({ ...field, items }, 'a1', {
      equipment: { chestplate: 'c', boots: 'w' },
    })
    for (const view of viewsOf(armed, { kind: 'hero', heroId: 'b1' })) {
      const own = view.stacks.find(
        (stack) => stack.side === 'attacker' && stack.unitTypeId === 'militia',
      )
      // Militia has health 10, speed 3, initiative 1, defense 1.
      expect(own).toMatchObject({
        unitHealth: 15,
        speed: 4,
        initiative: 1,
        defense: 4,
      })
    }
  })

  it('offers the moves that the changed speed allows', () => {
    const items = { w: { id: 'w', typeId: 'winged-boots' } }
    const armed = withHero({ ...field, items }, 'a1', {
      equipment: { boots: 'w' },
    })
    const movesOf = (state: GameState) => {
      const started = startBattle(
        state,
        'a1',
        { kind: 'hero', heroId: 'b1' },
        rules,
      )
      if (!started.ok) throw new Error(started.violation.message)
      const views = ['a', 'b'].map((player) =>
        projectBattle(started.value, player, rules),
      )
      return views.flatMap((view) =>
        Object.values(view?.legal ?? {}).map(({ moves }) => moves.length),
      )
    }
    // The fastest stack opens the battle: the archers, with speed 2 or 3.
    expect(Math.max(...movesOf(armed))).toBeGreaterThan(
      Math.max(...movesOf(field)),
    )
  })

  it('gives a garrison no level and no bonus', () => {
    const atTown = withHero(strong, 'a1', { position: { x: 4, y: 5 } })
    for (const view of viewsOf(atTown, { kind: 'town', townId: 'town-b' })) {
      expect(view.heroLevels).toEqual({ attacker: 4 })
      expect(militia(view, 'defender')).toEqual({ damage: 2, defense: 1 })
    }
  })
})

describe('unit levels in a battle', () => {
  const veterans = (experiencePerUnit: number) => {
    const state = {
      ...drawMatch({ map, heroes: { a1: [2, 2], b1: [3, 2] } }),
      rngState: '0000002a',
    }
    const army = {
      stacks: [
        {
          unitTypeId: 'militia',
          count: 10,
          experience: 10 * experiencePerUnit,
        },
      ],
    }
    const started = startBattle(
      withHero(state, 'a1', { army, damageBonus: 2, defenseBonus: 1 }),
      'a1',
      { kind: 'hero', heroId: 'b1' },
      rules,
    )
    if (!started.ok) throw new Error(started.violation.message)
    return projectBattle(started.value, 'b', rules)?.stacks.find(
      (stack) => stack.side === 'attacker',
    )
  }

  // A militia has damage 2, defense 1 and speed 3; the hero adds 2 and 1.
  it.each([
    [0, 0, 4, 2, 3],
    [15, 1, 4, 3, 3],
    [45, 2, 5, 3, 3],
    [105, 3, 6, 3, 4],
  ])(
    'boosts a militia with %i experience to level %i',
    (experience, level, damage, defense, speed) => {
      expect(veterans(experience)).toMatchObject({
        level,
        damage,
        defense,
        speed,
      })
    },
  )
})
