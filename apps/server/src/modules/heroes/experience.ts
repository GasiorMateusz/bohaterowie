import type { Hero } from '@heroes/shared'

/** The experience for the hit points lost in one fight, rounded down. */
export function experienceFor(hitPointsLost: number, percent: number): number {
  return Math.floor((hitPointsLost * percent) / 100)
}

export function awardExperience(
  hero: Hero,
  hitPointsLost: number,
  percent: number,
): Hero {
  return {
    ...hero,
    experience: hero.experience + experienceFor(hitPointsLost, percent),
  }
}
