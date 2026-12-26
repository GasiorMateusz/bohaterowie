import { describe, expect, it } from 'vitest'
import {
  profiles,
  rules,
  scripted,
  stack,
} from '../../tests/support/battle-fixture.js'
import { strikeDamage } from './damage.js'
import { initiativeOf } from './initiative.js'
import {
  createStack,
  damageStack,
  effectiveProfile,
  type BattleStack,
} from './stack.js'

const militia = profiles.militia!
const plain = stack('a', 'attacker', 'militia', 3, { q: 0, r: 0 })
const enemy = stack('d', 'defender', 'militia', 3, { q: 1, r: 0 })
const changed = (change: Partial<BattleStack>): BattleStack => ({
  ...plain,
  ...change,
})

describe('effectiveProfile', () => {
  it('adds the changes of the stack to the unit values', () => {
    const boosted = changed({
      damageBonus: 2,
      defenseBonus: 1,
      healthBonus: 4,
      speedBonus: 1,
      initiativeBonus: 1,
    })
    expect(effectiveProfile(boosted, militia)).toEqual({
      ...militia,
      damageStrength: militia.damageStrength + 2,
      defense: militia.defense + 1,
      unitHealth: militia.unitHealth + 4,
      speed: militia.speed + 1,
      initiative: militia.initiative + 1,
    })
  })

  it('keeps damage, health and speed at 1 and defense and initiative at 0', () => {
    const lowered = changed({
      damageBonus: -100,
      defenseBonus: -100,
      healthBonus: -100,
      speedBonus: -100,
      initiativeBonus: -100,
    })
    expect(effectiveProfile(lowered, militia)).toMatchObject({
      damageStrength: 1,
      defense: 0,
      unitHealth: 1,
      speed: 1,
      initiative: 0,
    })
  })

  it('keeps initiative at most 5', () => {
    const fast = changed({ initiativeBonus: 100 })
    expect(initiativeOf(fast, profiles)).toBe(5)
  })
})

describe('a stack with a health bonus', () => {
  const sturdy = createStack({
    id: 's',
    side: 'attacker',
    unitTypeId: 'militia',
    count: 3,
    position: { q: 0, r: 0 },
    profile: militia,
    healthBonus: 2,
  })

  it('starts with the raised health', () => {
    expect(sturdy.health).toBe(3 * (militia.unitHealth + 2))
  })

  it('loses a unit only after the raised health is gone', () => {
    const hurt = damageStack(sturdy, militia, militia.unitHealth)
    expect(hurt?.count).toBe(3)
    expect(damageStack(sturdy, militia, militia.unitHealth + 2)?.count).toBe(2)
  })

  it('is wiped out by damage equal to all its health', () => {
    expect(damageStack(sturdy, militia, sturdy.health)).toBeNull()
  })
})

describe('a strike with lowered values', () => {
  it('deals at least one point per unit with damage below 1', () => {
    const weak = changed({ damageBonus: -100 })
    expect(
      strikeDamage(weak, militia, enemy, militia, rules, scripted(50)),
    ).toBe(3)
  })

  it('does not raise damage through defense below 0', () => {
    const bare = { ...enemy, defenseBonus: -100 }
    expect(
      strikeDamage(plain, militia, bare, militia, rules, scripted(50)),
    ).toBe(3 * militia.damageStrength)
  })
})
