import { describe, expect, it } from 'vitest'
import { strike, strikeDamage } from './damage.js'
import {
  profiles,
  rules,
  scripted,
  stack,
} from '../../tests/support/battle-fixture.js'

describe('damage', () => {
  const attacker = stack('a', 'attacker', 'militia', 3, { q: 0, r: 0 })
  const target = stack('d', 'defender', 'militia', 4, { q: 1, r: 0 })

  it('is units times strength minus defense', () => {
    // 3 units × (2 − 1) = 3
    expect(
      strikeDamage(
        attacker,
        profiles.militia!,
        target,
        profiles.militia!,
        rules,
        scripted(50),
      ),
    ).toBe(3)
  })

  it('never falls below one point of damage per unit', () => {
    const weak = { ...attacker, count: 2 }
    const tough = { ...target, isDefending: false }
    const knightTarget = stack('k', 'defender', 'knight', 1, { q: 1, r: 0 })
    expect(
      strikeDamage(
        weak,
        profiles.militia!,
        knightTarget,
        profiles.knight!,
        rules,
        scripted(50),
      ),
    ).toBe(2)
    expect(tough.count).toBe(4)
  })

  it('misses when the roll is within the miss share', () => {
    expect(
      strikeDamage(
        attacker,
        profiles.militia!,
        target,
        profiles.militia!,
        rules,
        scripted(10),
      ),
    ).toBe(0)
  })

  it('criticals when the roll is in the top share, rounded down', () => {
    // base 3 × 150% = 4.5, rounded down to 4
    expect(
      strikeDamage(
        attacker,
        profiles.militia!,
        target,
        profiles.militia!,
        rules,
        scripted(91),
      ),
    ).toBe(4)
  })

  it('counts the Defend bonus against the target', () => {
    const knight = stack('k', 'attacker', 'knight', 1, { q: 0, r: 0 })
    // 1 × (8 − 1) = 7 normally, and 1 × (8 − 2) = 6 while defending.
    expect(
      strikeDamage(
        knight,
        profiles.knight!,
        target,
        profiles.militia!,
        rules,
        scripted(50),
      ),
    ).toBe(7)
    const defending = { ...target, isDefending: true }
    expect(
      strikeDamage(
        knight,
        profiles.knight!,
        defending,
        profiles.militia!,
        rules,
        scripted(50),
      ),
    ).toBe(6)
  })

  it('applies the damage to the target stack', () => {
    const hurt = strike(
      attacker,
      profiles.militia!,
      target,
      profiles.militia!,
      rules,
      scripted(50),
    )
    // 40 health − 3 damage = 37; still four units standing.
    expect(hurt).toMatchObject({ count: 4, health: 37 })
  })
})

describe('hero bonuses', () => {
  const militia = profiles.militia!
  const attacker = stack('a', 'attacker', 'militia', 3, { q: 0, r: 0 })
  const target = stack('d', 'defender', 'militia', 4, { q: 1, r: 0 })
  const hit = (damageBonus: number, defenseBonus: number, defends = false) =>
    strikeDamage(
      { ...attacker, damageBonus },
      militia,
      { ...target, defenseBonus, isDefending: defends },
      militia,
      rules,
      scripted(50),
    )

  it('adds the damage bonus to every unit', () => {
    // 3 × (2 + 2 − 1)
    expect(hit(2, 0)).toBe(9)
  })

  it('stacks the defense bonus with Defend', () => {
    // 3 × (2 + 4 − 1 − 2), then the same with 1 more for Defend
    expect(hit(4, 2)).toBe(9)
    expect(hit(4, 2, true)).toBe(6)
  })

  it('keeps at least one point of damage per unit', () => {
    expect(hit(0, 20)).toBe(3)
  })
})
