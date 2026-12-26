import { describe, expect, it } from 'vitest'
import { defaultBalance, type BalanceConfig } from './balance.js'
import { validateBalance } from './validate-balance.js'

function changed(change: (balance: BalanceConfig) => void): BalanceConfig {
  const balance = structuredClone(defaultBalance)
  change(balance)
  return balance
}

function unitBattle(balance: BalanceConfig, unitTypeId: string) {
  const unit = balance.units[unitTypeId]
  if (!unit) throw new Error(`no unit ${unitTypeId} in the test balance`)
  return unit.battle
}

function artifact(balance: BalanceConfig, typeId: string) {
  const type = balance.artifacts[typeId]
  if (!type) throw new Error(`no artifact ${typeId} in the test balance`)
  return type
}

describe('validateBalance', () => {
  it('accepts the approved values', () => {
    expect(validateBalance(defaultBalance)).toBe(defaultBalance)
  })

  it.each<[string, (balance: BalanceConfig) => void, RegExp]>([
    ['zero turns', (b) => (b.turnLimit = 0), /turnLimit/],
    ['fractional movement', (b) => (b.movementPerTurn = 1.5), /movement/],
    ['not a number', (b) => (b.stepIntervalMs = Number.NaN), /stepInterval/],
    ['negative income', (b) => (b.dailyIncome.gold = -1), /dailyIncome.gold/],
    ['a missing unit type', (b) => delete b.units.knight, /3 types/],
    [
      'an unknown unit in an army',
      (b) => (b.startingHeroArmy.dragon = 1),
      /unknown unit "dragon"/,
    ],
    [
      'a winner that can lose everything',
      (b) => (b.combat.winnerLossPercent = 100),
      /winnerLossPercent/,
    ],
    [
      'a Townhall without its third level',
      (b) => b.buildings.townhall.pop(),
      /townhall must have 3 levels/,
    ],
    [
      'a unit building with a third level',
      (b) =>
        b.buildings.units.militia!.push({
          cost: { gold: 30, wood: 30 },
          weeklyGrowth: 30,
        }),
      /militia must have 2 levels/,
    ],
    [
      'a unit without a building',
      (b) => delete b.buildings.units.knight,
      /buildings.units.knight is missing/,
    ],
    [
      'a building of an unknown unit',
      (b) => (b.buildings.units.dragon = []),
      /unknown unit "dragon"/,
    ],
    [
      'a unit called townhall',
      (b) => (b.units.townhall = b.units.knight!),
      /must not name a unit "townhall"/,
    ],
    [
      'a level that costs no more Gold',
      (b) => (b.buildings.townhall[1]!.cost.gold = 5),
      /townhall\[1\].cost/,
    ],
    [
      'a level that costs less Wood',
      (b) => (b.buildings.units.archer![1]!.cost.wood = 4),
      /archer\[1\].cost/,
    ],
    [
      'an effect that does not rise',
      (b) => (b.buildings.units.knight![1]!.weeklyGrowth = 2),
      /knight\[1\].weeklyGrowth must rise/,
    ],
    [
      'a level without an effect',
      (b) => (b.buildings.townhall[0]!.dailyGold = 0),
      /townhall\[0\].dailyGold/,
    ],
    [
      'a reversed range',
      (b) => (b.map.camps.guardStrength = { minimum: 9, maximum: 6 }),
      /guardStrength.maximum/,
    ],
    ['a map below 20 tiles', (b) => (b.map.size = 19), /map.size/],
    ['a map above 32 tiles', (b) => (b.map.size = 33), /map.size/],
    [
      'barriers below 25 percent',
      (b) => (b.map.obstaclePercent = 24),
      /map.obstaclePercent/,
    ],
    [
      'barriers above 35 percent',
      (b) => (b.map.obstaclePercent = 36),
      /map.obstaclePercent/,
    ],
    ['no seed at all', (b) => (b.map.maxSeeds = 0), /map.maxSeeds/],
    [
      'a first unit level for free',
      (b) => (b.unitExperience.levels[0]!.experience = 0),
      /levels\[0\]\.experience/,
    ],
    [
      'a unit level that is not harder than the one before',
      (b) => (b.unitExperience.levels[2]!.experience = 75),
      /levels\[2\]\.experience/,
    ],
    [
      'a unit boost that falls',
      (b) => (b.unitExperience.levels[1]!.defense = 0),
      /levels\[1\]\.defense/,
    ],
    [
      'a negative formula strength per unit level',
      (b) => (b.unitExperience.formulaStrengthPercent = -1),
      /formulaStrengthPercent/,
    ],
    [
      'an unknown object level',
      (b) => Object.assign(b.map.objectLevels, { resourcePiles: 'many' }),
      /map.objectLevels.resourcePiles/,
    ],
    ['a free level', (b) => (b.heroes.levelStep = 0), /heroes.levelStep/],
    ['no level at all', (b) => (b.heroes.maxLevel = 0), /heroes.maxLevel/],
    [
      'negative level points',
      (b) => (b.heroes.pointsPerLevel = -1),
      /heroes.pointsPerLevel/,
    ],
    ['a fractional award', (b) => (b.heroes.winPercent = 1.5), /winPercent/],
    [
      'a negative draw award',
      (b) => (b.heroes.drawPercent = -1),
      /drawPercent/,
    ],
    [
      'a negative retreat award',
      (b) => (b.heroes.retreatPercent = -1),
      /retreatPercent/,
    ],
    [
      'a negative formula bonus',
      (b) => (b.heroes.formulaBonusPercent = -1),
      /formulaBonusPercent/,
    ],
    [
      'a negative retreat movement',
      (b) => (b.heroes.retreatMovement = -1),
      /retreatMovement/,
    ],
    [
      'a negative guard bonus',
      (b) => (b.heroes.guardHealthPerStrength = -1),
      /guardHealthPerStrength/,
    ],
    [
      'a passage guard range that is reversed',
      (b) => (b.map.passageGuardStrength = { minimum: 28, maximum: 22 }),
      /passageGuardStrength.maximum/,
    ],
    [
      'a biome with no movement cost',
      (b) => (b.map.biomes.swamp.movementCost = 0),
      /map.biomes.swamp.movementCost/,
    ],
    [
      'a zone that names an unknown biome',
      (b) => Object.assign(b.map.zones['neutral-1'], { biome: 'desert' }),
      /unknown biome "desert"/,
    ],
    [
      'start zones with different biomes',
      (b) => (b.map.zones['start-b'].biome = 'forest'),
      /same biome/,
    ],
    [
      'a zone that is missing',
      (b) => Reflect.deleteProperty(b.map.zones, 'neutral-2'),
      /map.zones.neutral-2 is missing/,
    ],
    [
      'a zone that is not in the layout',
      (b) =>
        Object.assign(b.map.zones, {
          'neutral-3': { ...b.map.zones['neutral-1'] },
        }),
      /unknown zone "neutral-3"/,
    ],
    ['overlapping corners', (b) => (b.map.townCornerSize = 11), /townCorner/],
    [
      'an initiative above 5',
      (b) => (unitBattle(b, 'knight').initiative = 6),
      /knight.battle.initiative/,
    ],
    [
      'zero health',
      (b) => (unitBattle(b, 'militia').health = 0),
      /militia.battle.health/,
    ],
    [
      'negative defense',
      (b) => (unitBattle(b, 'militia').defense = -1),
      /militia.battle.defense/,
    ],
    [
      'zero speed',
      (b) => (unitBattle(b, 'militia').speed = 0),
      /militia.battle.speed/,
    ],
    [
      'a ranged unit without a range',
      (b) => {
        const archer = unitBattle(b, 'archer')
        if (archer.attackType === 'ranged') archer.range = 0
      },
      /archer.battle.range/,
    ],
    [
      'a battlefield smaller than the unit types',
      (b) => (b.battle.battlefieldSize = 2),
      /battlefieldSize/,
    ],
    [
      'an obstacle share of 100 percent',
      (b) => (b.battle.obstaclePercent = 100),
      /battle.obstaclePercent/,
    ],
    [
      'an attack type that is neither melee nor ranged',
      (b) => Object.assign(unitBattle(b, 'militia'), { attackType: 'siege' }),
      /attackType must be 'melee' or 'ranged'/,
    ],
    [
      'a negative defend bonus',
      (b) => (b.battle.defendBonus = -1),
      /battle.defendBonus/,
    ],
    [
      'miss and critical above 100 percent together',
      (b) => {
        b.battle.missPercent = 60
        b.battle.criticalPercent = 50
      },
      /missPercent \+ battle.criticalPercent/,
    ],
    [
      'a critical damage below 100 percent',
      (b) => (b.battle.criticalDamagePercent = 99),
      /criticalDamagePercent/,
    ],
    [
      'a zero round limit',
      (b) => (b.battle.roundLimit = 0),
      /battle.roundLimit/,
    ],
    [
      'zero generation attempts',
      (b) => (b.battle.maxGenerationAttempts = 0),
      /maxGenerationAttempts/,
    ],
    [
      'an unknown artifact slot',
      (b) => Object.assign(artifact(b, 'leather-cap'), { slot: 'ring' }),
      /artifacts.leather-cap.slot/,
    ],
    [
      'an unknown artifact level',
      (b) => Object.assign(artifact(b, 'leather-cap'), { level: 4 }),
      /artifacts.leather-cap.level/,
    ],
    [
      'an unknown artifact statistic',
      (b) =>
        Object.assign(artifact(b, 'leather-cap'), { modifiers: { luck: 1 } }),
      /artifacts.leather-cap.modifiers names the unknown statistic "luck"/,
    ],
    [
      'a zero artifact change',
      (b) => (artifact(b, 'leather-cap').modifiers.defense = 0),
      /artifacts.leather-cap.modifiers.defense/,
    ],
    [
      'a fractional artifact change',
      (b) => (artifact(b, 'leather-cap').modifiers.defense = 1.5),
      /artifacts.leather-cap.modifiers.defense/,
    ],
    [
      'too few level-1 artifacts for a start zone',
      (b) => (b.map.artifacts.perStartZone = 7),
      /map.artifacts.perStartZone/,
    ],
    [
      'too few level-2 artifacts for a neutral zone',
      (b) => (b.map.artifacts.perNeutralZone = 7),
      /map.artifacts.perNeutralZone/,
    ],
    [
      'a camp chance above 100',
      (b) => (b.map.artifacts.campPercent = 101),
      /map.artifacts.campPercent/,
    ],
    [
      'a camp chance without level-3 artifacts',
      (b) => {
        for (const [id, type] of Object.entries(b.artifacts)) {
          if (type.level === 3) delete b.artifacts[id]
        }
      },
      /level 3/,
    ],
  ])('rejects %s', (_name, change, message) => {
    expect(() => validateBalance(changed(change))).toThrow(message)
  })

  it('reports every problem at once', () => {
    const balance = changed((b) => {
      b.turnLimit = 0
      b.visionRadius = 0
    })
    expect(() => validateBalance(balance)).toThrow(/turnLimit[^]*visionRadius/)
  })
})
