import { describe, expect, it } from 'vitest'
import { createStack, damageStack, type UnitCombatProfile } from './stack.js'

const militia: UnitCombatProfile = {
  initiative: 1,
  unitHealth: 10,
  damageStrength: 2,
  defense: 1,
  speed: 3,
  attackType: 'melee',
}

describe('battle stack', () => {
  it('starts with full health and no flags', () => {
    const stack = createStack({
      id: 's1',
      side: 'attacker',
      unitTypeId: 'militia',
      count: 4,
      position: { q: 0, r: 2 },
      profile: militia,
    })
    expect(stack).toMatchObject({
      count: 4,
      health: 40,
      hasActed: false,
      hasStruckBack: false,
      isDefending: false,
      route: null,
    })
  })

  it('removes whole units as health falls', () => {
    const stack = createStack({
      id: 's1',
      side: 'attacker',
      unitTypeId: 'militia',
      count: 4,
      position: { q: 0, r: 0 },
      profile: militia,
    })
    const hurt = damageStack(stack, militia, 15)
    expect(hurt).toMatchObject({ health: 25, count: 3 })
  })

  it('keeps a partly wounded unit alive', () => {
    const stack = createStack({
      id: 's1',
      side: 'attacker',
      unitTypeId: 'militia',
      count: 3,
      position: { q: 0, r: 0 },
      profile: militia,
    })
    // 30 health - 22 damage = 8 left: one unit still stands, wounded.
    expect(damageStack(stack, militia, 22)).toMatchObject({
      health: 8,
      count: 1,
    })
  })

  it('loses overkill damage and returns null when wiped out', () => {
    const stack = createStack({
      id: 's1',
      side: 'defender',
      unitTypeId: 'militia',
      count: 1,
      position: { q: 7, r: 0 },
      profile: militia,
    })
    expect(damageStack(stack, militia, 500)).toBeNull()
    expect(damageStack(stack, militia, 10)).toBeNull()
  })
})
