import type { BattleStackView } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  describeUnitDetails,
  type UnitBattleBalance,
  type UnitBattleBalanceOf,
} from './battle-details.js'

const militiaBalance: UnitBattleBalance = {
  health: 10,
  damageStrength: 2,
  defense: 1,
  speed: 4,
  initiative: 3,
  attackType: 'melee',
}

const archerBalance: UnitBattleBalance = {
  health: 8,
  damageStrength: 3,
  defense: 0,
  speed: 3,
  initiative: 2,
  attackType: 'ranged',
  range: 5,
}

const balances: Record<string, UnitBattleBalance> = {
  militia: militiaBalance,
  archer: archerBalance,
}

const balanceOf: UnitBattleBalanceOf = (unitTypeId) => balances[unitTypeId]

function stack(overrides: Partial<BattleStackView> = {}): BattleStackView {
  return {
    id: 'B',
    side: 'defender',
    unitTypeId: 'militia',
    count: 3,
    health: 23,
    position: { x: 3, y: 1 },
    level: 0,
    damage: 2,
    defense: 1,
    unitHealth: 10,
    speed: 4,
    initiative: 3,
    hasActed: false,
    isDefending: false,
    ...overrides,
  }
}

function rowsOf(details: ReturnType<typeof describeUnitDetails>) {
  return Object.fromEntries(
    details.rows.map(({ label, value }) => [label, value]),
  )
}

describe('describing the details of a unit', () => {
  it('names the unit and whose it is for the viewer', () => {
    const own = describeUnitDetails(
      stack({ side: 'attacker' }),
      'attacker',
      balanceOf,
    )
    const enemy = describeUnitDetails(stack(), 'attacker', balanceOf)
    expect(own).toMatchObject({ title: 'Militia', owner: 'Your' })
    expect(enemy).toMatchObject({ title: 'Militia', owner: 'Enemy' })
  })

  it('shows the units and the health the stack has left', () => {
    const details = describeUnitDetails(stack(), 'attacker', balanceOf)
    expect(rowsOf(details)).toMatchObject({
      Units: '3',
      'Health left': '23',
      'Health per unit': '10',
    })
  })

  it('shows the damage and defense that the hero bonus gives the stack', () => {
    const boosted = stack({ damage: 7, defense: 4 })
    const rows = rowsOf(describeUnitDetails(boosted, 'attacker', balanceOf))
    expect(rows).toMatchObject({ Damage: '7', Defense: '4' })
  })

  it('shows the battle stats of the unit type', () => {
    const rows = rowsOf(describeUnitDetails(stack(), 'attacker', balanceOf))
    expect(rows).toMatchObject({
      Damage: '2',
      Defense: '1',
      Speed: '4',
      Initiative: '3',
      Attack: 'Melee',
    })
  })

  it('shows the values of the stack, not those of the balance', () => {
    const changed = stack({ unitHealth: 15, speed: 5, initiative: 4 })
    const rows = rowsOf(describeUnitDetails(changed, 'attacker', balanceOf))
    expect(rows).toMatchObject({
      'Health per unit': '15',
      Speed: '5',
      Initiative: '4',
    })
  })

  it('names the range of a ranged unit', () => {
    const details = describeUnitDetails(
      stack({ unitTypeId: 'archer' }),
      'attacker',
      balanceOf,
    )
    expect(rowsOf(details).Attack).toBe('Ranged, range 5')
  })

  it('says whether the stack is defending, has acted, or is ready', () => {
    const status = (overrides: Partial<BattleStackView>) =>
      rowsOf(describeUnitDetails(stack(overrides), 'attacker', balanceOf))
        .Status
    expect(status({})).toBe('Ready')
    expect(status({ hasActed: true })).toBe('Has acted this level')
    expect(status({ isDefending: true, hasActed: true })).toBe('Defending')
  })

  it('keeps the health and the count when the unit has no balance', () => {
    const details = describeUnitDetails(
      stack({ unitTypeId: 'unknown' }),
      'attacker',
      balanceOf,
    )
    expect(details.rows.map(({ label }) => label)).toEqual([
      'Units',
      'Health left',
      'Status',
    ])
  })
})

describe('the level of a stack', () => {
  it('shows the level and the speed that the server reports', () => {
    const veteran = stack({ level: 3, speed: 5 })
    const rows = rowsOf(describeUnitDetails(veteran, 'attacker', balanceOf))
    expect(rows).toMatchObject({ Level: '3', Speed: '5' })
  })
})
