import { describe, expect, it } from 'vitest'
import { awardExperience, createHero } from './index.js'

const hero = createHero('hero-1', 'player-1')

describe('awardExperience', () => {
  it.each([
    ['a win', 50, 120, 60],
    ['a draw', 50, 100, 50],
    ['nothing lost', 0, 120, 0],
    ['a fraction rounded down', 9, 120, 10],
  ])('gives %s: %i lost at %i%% is %i', (_case, lost, percent, gained) => {
    expect(awardExperience(hero, lost, percent).experience).toBe(gained)
  })

  it('adds to the existing total and changes nothing else', () => {
    const veteran = { ...hero, experience: 100 }
    expect(awardExperience(veteran, 50, 120)).toEqual({
      ...veteran,
      experience: 160,
    })
  })
})
