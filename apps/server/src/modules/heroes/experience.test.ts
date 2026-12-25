import { describe, expect, it } from 'vitest'
import { assignPoints, awardExperience, createHero } from './index.js'

const hero = createHero('hero-1', 'player-1')
/** The approved values: docs/08 section 1.5. */
const rules = { levelStep: 50, maxLevel: 200, pointsPerLevel: 2 }

describe('awardExperience', () => {
  it.each([
    ['a win', 50, 120, 60],
    ['a draw', 50, 100, 50],
    ['nothing lost', 0, 120, 0],
    ['a fraction rounded down', 9, 120, 10],
  ])('gives %s: %i lost at %i%% is %i', (_case, lost, percent, gained) => {
    expect(awardExperience(hero, lost, percent, rules).experience).toBe(gained)
  })

  it('adds to the existing total and changes nothing else', () => {
    const veteran = { ...hero, experience: 50, level: 2 }
    expect(awardExperience(veteran, 50, 120, rules)).toEqual({
      ...veteran,
      experience: 110,
    })
  })
})

describe('levels', () => {
  // At 100% the experience gained equals the hit points lost.
  const gain = (from: typeof hero, experience: number) =>
    awardExperience(from, experience, 100, rules)

  it.each([
    [49, 1, 0],
    [50, 2, 2],
    [149, 2, 2],
    [150, 3, 4],
    [2_250, 10, 18],
    [995_000, 200, 398],
  ])(
    'puts %i experience at level %i with %i points',
    (experience, level, statPoints) => {
      expect(gain(hero, experience)).toMatchObject({ level, statPoints })
    },
  )

  it('adds points only for the levels that are new', () => {
    const second = gain(hero, 50)
    const spent = { ...second, statPoints: 0, damageBonus: 2 }
    expect(gain(spent, 100)).toMatchObject({ level: 3, statPoints: 2 })
  })

  it('stops at level 200 while experience keeps growing', () => {
    const top = gain(hero, 2_000_000)
    expect(top).toMatchObject({
      level: 200,
      statPoints: 398,
      experience: 2_000_000,
    })
    expect(gain(top, 500_000)).toMatchObject({
      level: 200,
      statPoints: 398,
      experience: 2_500_000,
    })
  })
})

describe('assignPoints', () => {
  const rich = { ...hero, level: 3, statPoints: 4, damageBonus: 1 }

  it('moves points into damage and defense for good', () => {
    expect(assignPoints(rich, 1, 2)).toEqual({
      ok: true,
      value: { ...rich, statPoints: 1, damageBonus: 2, defenseBonus: 2 },
    })
  })

  it.each([
    ['more than the hero has', 3, 2],
    ['no point at all', 0, 0],
    ['a negative amount', 2, -1],
    ['a fraction', 0.5, 0],
  ])('refuses %s', (_case, damage, defense) => {
    expect(assignPoints(rich, damage, defense)).toMatchObject({
      ok: false,
      violation: { code: 'ILLEGAL_ACTION' },
    })
  })
})
