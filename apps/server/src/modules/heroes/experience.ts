import type { Hero } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'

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

/** Spends unassigned points for good. */
export function assignPoints(
  hero: Hero,
  damage: number,
  defense: number,
): Result<Hero> {
  const spent = damage + defense
  const isAmount = (value: number) => Number.isInteger(value) && value >= 0
  if (
    !isAmount(damage) ||
    !isAmount(defense) ||
    spent < 1 ||
    spent > hero.statPoints
  ) {
    return reject('ILLEGAL_ACTION', 'You cannot assign that many points')
  }
  return accept({
    ...hero,
    statPoints: hero.statPoints - spent,
    damageBonus: hero.damageBonus + damage,
    defenseBonus: hero.defenseBonus + defense,
  })
}
