import { describe, expect, it } from 'vitest'
import {
  experienceShare,
  experienceToNext,
  shareExperience,
  unitLevel,
} from './index.js'

const army = (militia: number, archer: number, experience: number[] = []) => ({
  stacks: [
    { unitTypeId: 'militia', count: militia },
    { unitTypeId: 'archer', count: archer },
  ]
    .map((stack, index) =>
      experience[index] ? { ...stack, experience: experience[index] } : stack,
    )
    .filter(({ count }) => count > 0),
})

describe('shareExperience', () => {
  it('splits the amount equally between the surviving units', () => {
    expect(shareExperience(army(8, 4), army(8, 4), 120)).toEqual({
      army: army(8, 4, [80, 40]),
      given: 120,
    })
  })

  it('rounds the share of each stack down', () => {
    expect(shareExperience(army(2, 1), army(2, 1), 10)).toEqual({
      army: army(2, 1, [6, 3]),
      given: 9,
    })
  })

  it('takes the share of the dead units away before it adds', () => {
    const before = army(10, 3, [100, 30])
    expect(shareExperience(before, army(5, 3), 0).army).toEqual(
      army(5, 3, [50, 30]),
    )
    expect(shareExperience(before, army(5, 3), 80).army).toEqual(
      army(5, 3, [100, 60]),
    )
  })

  it('stores no field for no experience', () => {
    expect(shareExperience(army(2, 1), army(2, 1), 0).army).toStrictEqual(
      army(2, 1),
    )
  })

  it('gives nothing when nobody survives', () => {
    expect(shareExperience(army(2, 1, [8]), army(0, 0), 50)).toEqual({
      army: { stacks: [] },
      given: 0,
    })
  })
})

describe('experienceShare', () => {
  it('is the part of the total that the moved units own, rounded down', () => {
    const stack = { unitTypeId: 'militia', count: 10, experience: 449 }
    expect(experienceShare(stack, 3)).toBe(134)
    expect(experienceShare(stack, 10)).toBe(449)
    expect(experienceShare({ unitTypeId: 'militia', count: 2 }, 1)).toBe(0)
  })
})

describe('unit levels', () => {
  const levels = [{ experience: 15 }, { experience: 45 }, { experience: 105 }]
  const stack = (count: number, experience: number) => ({
    unitTypeId: 'militia',
    count,
    experience,
  })

  it.each([
    [0, 0, 15],
    [29, 0, 1],
    [30, 1, 30],
    [89, 1, 1],
    [90, 2, 60],
    [209, 2, 1],
    [210, 3, null],
    [5000, 3, null],
  ])(
    'gives 2 units with %i experience level %i',
    (experience, level, toNext) => {
      expect(unitLevel(stack(2, experience), levels)).toBe(level)
      expect(experienceToNext(stack(2, experience), levels)).toBe(toNext)
    },
  )

  it('rounds the experience still needed per unit up', () => {
    expect(experienceToNext(stack(3, 1), levels)).toBe(15)
  })

  it('falls when recruits join, because the average falls', () => {
    expect(unitLevel(stack(5, 225), levels)).toBe(2)
    expect(unitLevel(stack(10, 225), levels)).toBe(1)
  })
})
