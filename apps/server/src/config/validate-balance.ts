import type { BalanceConfig, IntegerRange, UnitAmounts } from './balance.js'

/** Throws one error that lists every invalid value; returns the same object. */
export function validateBalance(balance: BalanceConfig): BalanceConfig {
  const problems: string[] = []

  function integer(
    path: string,
    value: number,
    minimum: number,
    maximum = Number.MAX_SAFE_INTEGER,
  ): void {
    if (!Number.isInteger(value) || value < minimum || value > maximum) {
      problems.push(
        `${path} must be an integer in ${minimum}..${maximum}; received ${value}`,
      )
    }
  }

  function resources(path: string, value: Record<string, number>): void {
    integer(`${path}.gold`, value.gold ?? Number.NaN, 0)
    integer(`${path}.wood`, value.wood ?? Number.NaN, 0)
  }

  function units(path: string, value: UnitAmounts): void {
    for (const [unitTypeId, count] of Object.entries(value)) {
      if (!Object.hasOwn(balance.units, unitTypeId)) {
        problems.push(`${path} names the unknown unit "${unitTypeId}"`)
      }
      integer(`${path}.${unitTypeId}`, count, 0)
    }
  }

  function range(path: string, value: IntegerRange, minimum: number): void {
    integer(`${path}.minimum`, value.minimum, minimum)
    integer(`${path}.maximum`, value.maximum, value.minimum)
  }

  integer('turnLimit', balance.turnLimit, 1)
  integer('turnsPerWeek', balance.turnsPerWeek, 1)
  integer('movementPerTurn', balance.movementPerTurn, 1)
  integer('stepIntervalMs', balance.stepIntervalMs, 1)
  // At radius 0 a hero could walk into an enemy that its owner cannot see.
  integer('visionRadius', balance.visionRadius, 1)
  integer('reconnectWindowMs', balance.reconnectWindowMs, 1)
  resources('startingResources', balance.startingResources)
  resources('dailyIncome', balance.dailyIncome)

  const unitTypes = Object.entries(balance.units)
  if (unitTypes.length !== 3) {
    problems.push(`units must define 3 types; received ${unitTypes.length}`)
  }
  for (const [unitTypeId, unit] of unitTypes) {
    integer(`units.${unitTypeId}.strength`, unit.strength, 1)
    integer(`units.${unitTypeId}.weeklyGrowth`, unit.weeklyGrowth, 0)
    resources(`units.${unitTypeId}.cost`, unit.cost)
    const battle = unit.battle
    const battlePath = `units.${unitTypeId}.battle`
    integer(`${battlePath}.initiative`, battle.initiative, 0, 5)
    integer(`${battlePath}.health`, battle.health, 1)
    integer(`${battlePath}.damageStrength`, battle.damageStrength, 1)
    integer(`${battlePath}.defense`, battle.defense, 0)
    integer(`${battlePath}.speed`, battle.speed, 1)
    // Read as unknown: the type already narrows it, but input may not match.
    const attackType: unknown = battle.attackType
    if (attackType !== 'melee' && attackType !== 'ranged') {
      problems.push(
        `${battlePath}.attackType must be 'melee' or 'ranged'; received ${JSON.stringify(attackType)}`,
      )
    }
    if (battle.attackType === 'ranged') {
      integer(`${battlePath}.range`, battle.range, 1)
    }
  }

  units('startingHeroArmy', balance.startingHeroArmy)
  units('startingGarrison', balance.startingGarrison)
  integer('recruitPoolWeeks.maximum', balance.recruitPoolWeeks.maximum, 0)
  integer(
    'recruitPoolWeeks.starting',
    balance.recruitPoolWeeks.starting,
    0,
    balance.recruitPoolWeeks.maximum,
  )
  resources('heroPrice', balance.heroPrice)
  integer('activeHeroLimit', balance.activeHeroLimit, 1)
  integer('inventoryLimit', balance.inventoryLimit, 0)
  // Below 100 percent, so that the winner always keeps at least one unit.
  integer('combat.winnerLossPercent', balance.combat.winnerLossPercent, 0, 99)
  integer('combat.drawLossPercent', balance.combat.drawLossPercent, 0, 100)

  const battle = balance.battle
  integer(
    'battle.battlefieldSize',
    battle.battlefieldSize,
    Math.max(2, unitTypes.length),
  )
  integer('battle.obstaclePercent', battle.obstaclePercent, 0, 99)
  integer('battle.defendBonus', battle.defendBonus, 0)
  integer('battle.missPercent', battle.missPercent, 0, 100)
  integer('battle.criticalPercent', battle.criticalPercent, 0, 100)
  if (battle.missPercent + battle.criticalPercent > 100) {
    problems.push(
      `battle.missPercent + battle.criticalPercent must be at most 100; received ${battle.missPercent + battle.criticalPercent}`,
    )
  }
  integer('battle.criticalDamagePercent', battle.criticalDamagePercent, 100)
  integer('battle.roundLimit', battle.roundLimit, 1)
  integer('battle.maxGenerationAttempts', battle.maxGenerationAttempts, 1)

  const { map } = balance
  integer('map.size', map.size, 2)
  integer('map.obstaclePercent', map.obstaclePercent, 0, 99)
  // At most half the map, so that the two town corners cannot overlap.
  integer('map.townCornerSize', map.townCornerSize, 1, Math.floor(map.size / 2))
  integer('map.maxSeeds', map.maxSeeds, 1)
  range('map.goldPiles.amount', map.goldPiles.amount, 1)
  range('map.woodPiles.amount', map.woodPiles.amount, 1)
  range('map.camps.guardStrength', map.camps.guardStrength, 1)
  range('map.neutralGroups.strength', map.neutralGroups.strength, 1)
  resources('map.neutralGroups.reward', map.neutralGroups.reward)
  if (map.camps.rewards.length === 0) {
    problems.push('map.camps.rewards must offer at least one reward')
  }
  map.camps.rewards.forEach((reward, index) =>
    units(`map.camps.rewards[${index}]`, reward),
  )
  for (const kind of [
    'goldPiles',
    'woodPiles',
    'camps',
    'neutralGroups',
    'items',
  ] as const) {
    integer(`map.${kind}.count`, map[kind].count, 0)
    if (map[kind].count % 2 !== 0) {
      problems.push(`map.${kind}.count must be even to split between halves`)
    }
  }

  if (problems.length > 0) {
    throw new Error(
      `Invalid balance configuration:\n- ${problems.join('\n- ')}`,
    )
  }
  return balance
}
