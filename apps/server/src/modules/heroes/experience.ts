import type { Hero } from '@heroes/shared'

export interface LevelRules {
  /** Level n needs levelStep * n * (n - 1) / 2 experience in total. */
  levelStep: number
  maxLevel: number
  pointsPerLevel: number
}

/** The experience for the hit points lost in one fight, rounded down. */
export function experienceFor(hitPointsLost: number, percent: number): number {
  return Math.floor((hitPointsLost * percent) / 100)
}

/** Adds the experience of one fight and every level that it reaches. */
export function awardExperience(
  hero: Hero,
  hitPointsLost: number,
  percent: number,
  { levelStep, maxLevel, pointsPerLevel }: LevelRules,
): Hero {
  const experience = hero.experience + experienceFor(hitPointsLost, percent)
  let { level } = hero
  while (
    level < maxLevel &&
    experience >= (levelStep * (level + 1) * level) / 2
  ) {
    level += 1
  }
  const statPoints = hero.statPoints + pointsPerLevel * (level - hero.level)
  return { ...hero, experience, level, statPoints }
}
