import type {
  BalanceConfig,
  IntegerRange,
  ResourceAmounts,
  UnitAmounts,
} from './balance.js'
import {
  builtInLayout,
  layoutProblems,
  obstacleShareRange,
} from '../modules/world/index.js'

/** Owner-approved map sizes (docs/08 section 1.4). */
const MAP_SIZE_MINIMUM = 20
const MAP_SIZE_MAXIMUM = 32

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

  /** Each level costs more Gold, no less Wood, and has a larger effect. */
  function levels(
    path: string,
    value: readonly { cost: ResourceAmounts; effect: number }[],
    count: number,
    effectName: string,
  ): void {
    if (value.length !== count) {
      problems.push(
        `${path} must have ${count} levels; received ${value.length}`,
      )
    }
    value.forEach(({ cost, effect }, index) => {
      const level = `${path}[${index}]`
      resources(`${level}.cost`, cost)
      integer(`${level}.${effectName}`, effect, 1)
      const below = value[index - 1]
      if (below === undefined) return
      if (cost.gold <= below.cost.gold || cost.wood < below.cost.wood) {
        problems.push(`${level}.cost must be higher than the level below`)
      }
      if (effect <= below.effect) {
        problems.push(`${level}.${effectName} must rise with the level`)
      }
    })
  }

  function artifacts(): void {
    const slots = [
      'helmet',
      'chestplate',
      'trousers',
      'boots',
      'leftArm',
      'rightArm',
    ]
    const stats = [
      'damage',
      'defense',
      'health',
      'speed',
      'initiative',
      'movement',
    ]
    const types = Object.entries(balance.artifacts)
    for (const [typeId, type] of types) {
      const path = `artifacts.${typeId}`
      if (!slots.includes(type.slot)) {
        problems.push(
          `${path}.slot names the unknown slot ${JSON.stringify(type.slot)}`,
        )
      }
      integer(`${path}.level`, type.level, 1, 3)
      for (const [stat, value] of Object.entries(type.modifiers)) {
        if (!stats.includes(stat)) {
          problems.push(
            `${path}.modifiers names the unknown statistic "${stat}"`,
          )
        }
        if (!Number.isInteger(value) || value === 0) {
          problems.push(
            `${path}.modifiers.${stat} must be a non-zero integer; received ${value}`,
          )
        }
      }
    }

    const ofLevel = (level: number) =>
      types.filter(([, type]) => type.level === level).length
    const counts = balance.map.artifacts
    // No zone repeats a type, so each level needs as many types as a zone holds.
    integer('map.artifacts.perStartZone', counts.perStartZone, 0, ofLevel(1))
    integer(
      'map.artifacts.perNeutralZone',
      counts.perNeutralZone,
      0,
      ofLevel(2),
    )
    integer('map.artifacts.campPercent', counts.campPercent, 0, 100)
    if (counts.campPercent > 0 && ofLevel(3) === 0) {
      problems.push('artifacts must offer a level 3 type for camp rewards')
    }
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
  const { townhall, units: unitBuildings } = balance.buildings
  levels(
    'buildings.townhall',
    townhall.map(({ cost, dailyGold }) => ({ cost, effect: dailyGold })),
    3,
    'dailyGold',
  )
  // The Townhall shares its id space with the unit buildings.
  if (Object.hasOwn(balance.units, 'townhall')) {
    problems.push('units must not name a unit "townhall"')
  }
  for (const unitTypeId of Object.keys(unitBuildings)) {
    if (!Object.hasOwn(balance.units, unitTypeId)) {
      problems.push(`buildings.units names the unknown unit "${unitTypeId}"`)
    }
  }
  for (const [unitTypeId] of unitTypes) {
    const path = `buildings.units.${unitTypeId}`
    const building = unitBuildings[unitTypeId]
    if (building === undefined) {
      problems.push(`${path} is missing`)
      continue
    }
    levels(
      path,
      building.map(({ cost, weeklyGrowth }) => ({
        cost,
        effect: weeklyGrowth,
      })),
      2,
      'weeklyGrowth',
    )
  }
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

  artifacts()

  const { heroes } = balance
  integer('heroes.levelStep', heroes.levelStep, 1)
  integer('heroes.maxLevel', heroes.maxLevel, 1)
  integer('heroes.pointsPerLevel', heroes.pointsPerLevel, 0)
  integer('heroes.winPercent', heroes.winPercent, 0)
  integer('heroes.drawPercent', heroes.drawPercent, 0)
  integer('heroes.retreatPercent', heroes.retreatPercent, 0)
  integer('heroes.formulaBonusPercent', heroes.formulaBonusPercent, 0)
  integer('heroes.retreatMovement', heroes.retreatMovement, 0)
  integer('heroes.retreatRerolls', heroes.retreatRerolls, 0)
  integer('heroes.guardHealthPerStrength', heroes.guardHealthPerStrength, 0)

  const { levels: unitLevels, formulaStrengthPercent } = balance.unitExperience
  integer('unitExperience.formulaStrengthPercent', formulaStrengthPercent, 0)
  let below = { experience: 0, damage: 0, defense: 0, speed: 0 }
  let step = 0
  unitLevels.forEach((level, index) => {
    const path = `unitExperience.levels[${index}]`
    // Each level needs a larger step than the one before it.
    integer(`${path}.experience`, level.experience, below.experience + step + 1)
    integer(`${path}.damage`, level.damage, below.damage)
    integer(`${path}.defense`, level.defense, below.defense)
    integer(`${path}.speed`, level.speed, below.speed)
    step = level.experience - below.experience
    below = level
  })

  const { map } = balance
  integer('map.size', map.size, MAP_SIZE_MINIMUM, MAP_SIZE_MAXIMUM)
  // Barriers plus inner obstacles; the owner-approved share (docs/08 section 1.4).
  integer(
    'map.obstaclePercent',
    map.obstaclePercent,
    obstacleShareRange.minimum,
    obstacleShareRange.maximum,
  )
  // At most half the map, so that the two town corners cannot overlap.
  integer('map.townCornerSize', map.townCornerSize, 1, Math.floor(map.size / 2))
  integer('map.maxSeeds', map.maxSeeds, 1)
  for (const [kind, level] of Object.entries(map.objectLevels)) {
    if (!['low', 'normal', 'high'].includes(level)) {
      problems.push(
        `map.objectLevels.${kind} must be 'low', 'normal' or 'high'; received ${JSON.stringify(level)}`,
      )
    }
  }
  range('map.goldPiles.amount', map.goldPiles.amount, 1)
  range('map.woodPiles.amount', map.woodPiles.amount, 1)
  range('map.camps.guardStrength', map.camps.guardStrength, 1)
  range('map.passageGuardStrength', map.passageGuardStrength, 1)
  resources('map.neutralGroups.reward', map.neutralGroups.reward)
  if (map.camps.rewards.length === 0) {
    problems.push('map.camps.rewards must offer at least one reward')
  }
  map.camps.rewards.forEach((reward, index) =>
    units(`map.camps.rewards[${index}]`, reward),
  )
  integer('map.passageMovementCost', map.passageMovementCost, 1)
  for (const [biomeId, biome] of Object.entries(map.biomes)) {
    integer(`map.biomes.${biomeId}.movementCost`, biome.movementCost, 1)
  }
  for (const problem of layoutProblems(builtInLayout)) {
    problems.push(`layout: ${problem}`)
  }
  const zoneIds = builtInLayout.zones.map(({ id }) => id)
  for (const key of Object.keys(map.zones)) {
    if (!zoneIds.some((zoneId) => zoneId === key)) {
      problems.push(`map.zones names the unknown zone "${key}"`)
    }
  }
  for (const zoneId of zoneIds) {
    if (!Object.hasOwn(map.zones, zoneId)) {
      problems.push(`map.zones.${zoneId} is missing`)
      continue
    }
    const zone = map.zones[zoneId]
    integer(`map.zones.${zoneId}.relativeSize`, zone.relativeSize, 1)
    range(
      `map.zones.${zoneId}.neutralGroupStrength`,
      zone.neutralGroupStrength,
      1,
    )
    if (!Object.hasOwn(map.biomes, zone.biome)) {
      problems.push(
        `map.zones.${zoneId}.biome names the unknown biome "${zone.biome}"`,
      )
    }
  }
  const startBiomes = builtInLayout.zones
    .filter(({ role }) => role === 'start')
    .map(({ id }) => map.zones[id]?.biome)
  if (startBiomes.length === 2 && startBiomes[0] !== startBiomes[1]) {
    problems.push('both start zones must use the same biome')
  }

  if (problems.length > 0) {
    throw new Error(
      `Invalid balance configuration:\n- ${problems.join('\n- ')}`,
    )
  }
  return balance
}
