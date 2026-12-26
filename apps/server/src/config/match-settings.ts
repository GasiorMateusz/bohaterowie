import type { GuardStrength, MatchSettings, ResourceType } from '@heroes/shared'
import { obstacleShareRange } from '../modules/world/index.js'
import type { BalanceConfig, IntegerRange, MapBalance } from './balance.js'

interface SettingRange {
  minimum: number
  maximum: number
  /** The value must be a multiple of this; 1 by default. */
  step?: number
}

const resourceRange = { minimum: 0, maximum: 100 }
const incomeRange = { minimum: 0, maximum: 20 }
const objectLevels = ['low', 'normal', 'high'] as const

/** What players may choose (specs/004-lobby-game-settings/data-model.md). */
export const matchSettingLimits = {
  turnLimit: { minimum: 5, maximum: 60 },
  mapSize: { minimum: 20, maximum: 32 },
  artifacts: { minimum: 0, maximum: 12, step: 2 },
  obstaclePercent: obstacleShareRange,
  resourcePiles: objectLevels,
  guardedObjects: objectLevels,
  guardStrength: ['weak', 'normal', 'strong'],
  movementPerTurn: { minimum: 4, maximum: 20 },
  visionRadius: { minimum: 2, maximum: 8 },
  turnsPerWeek: { minimum: 2, maximum: 10 },
  startingResources: { gold: resourceRange, wood: resourceRange },
  dailyIncome: { gold: incomeRange, wood: incomeRange },
} as const

/** The settings that hold one value each. */
export const singleValueSettings = [
  'turnLimit',
  'mapSize',
  'artifacts',
  'obstaclePercent',
  'resourcePiles',
  'guardedObjects',
  'guardStrength',
  'movementPerTurn',
  'visionRadius',
  'turnsPerWeek',
] as const
export type SingleValueSetting = (typeof singleValueSettings)[number]

/** The settings that hold one amount for each resource. */
export const resourceSettings = ['startingResources', 'dailyIncome'] as const
export type ResourceSetting = (typeof resourceSettings)[number]

export const resourceTypes = ['gold', 'wood'] as const

export function isAllowedSetting<Field extends SingleValueSetting>(
  field: Field,
  value: unknown,
): value is MatchSettings[Field] {
  const limit: SettingRange | readonly string[] = matchSettingLimits[field]
  return 'minimum' in limit
    ? isWithin(value, limit)
    : typeof value === 'string' && limit.includes(value)
}

export function isAllowedResourceAmount(
  field: ResourceSetting,
  type: ResourceType,
  value: unknown,
): value is number {
  return isWithin(value, matchSettingLimits[field][type])
}

function isWithin(
  value: unknown,
  { minimum, maximum, step = 1 }: SettingRange,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minimum &&
    value <= maximum &&
    value % step === 0
  )
}

export function defaultMatchSettings(balance: BalanceConfig): MatchSettings {
  return {
    turnLimit: balance.turnLimit,
    mapSize: balance.map.size,
    artifacts: balance.map.artifacts.perNeutralZone * 2,
    obstaclePercent: balance.map.obstaclePercent,
    ...balance.map.objectLevels,
    guardStrength: 'normal',
    movementPerTurn: balance.movementPerTurn,
    visionRadius: balance.visionRadius,
    turnsPerWeek: balance.turnsPerWeek,
    startingResources: { ...balance.startingResources },
    dailyIncome: { ...balance.dailyIncome },
  }
}

/** Throws one error that lists every configured default outside its limits. */
export function checkDefaultMatchSettings(balance: BalanceConfig): void {
  const settings = defaultMatchSettings(balance)
  const limits = matchSettingLimits
  const numbers: [string, number, SettingRange][] = [
    ['turnLimit', settings.turnLimit, limits.turnLimit],
    ['mapSize', settings.mapSize, limits.mapSize],
    ['artifacts', settings.artifacts, limits.artifacts],
    ['obstaclePercent', settings.obstaclePercent, limits.obstaclePercent],
    ['movementPerTurn', settings.movementPerTurn, limits.movementPerTurn],
    ['visionRadius', settings.visionRadius, limits.visionRadius],
    ['turnsPerWeek', settings.turnsPerWeek, limits.turnsPerWeek],
    ...resourceTypes.flatMap((type): [string, number, SettingRange][] => [
      [
        `startingResources.${type}`,
        settings.startingResources[type],
        limits.startingResources[type],
      ],
      [
        `dailyIncome.${type}`,
        settings.dailyIncome[type],
        limits.dailyIncome[type],
      ],
    ]),
  ]
  const problems = numbers.flatMap(([name, value, range]) => {
    const { minimum, maximum, step = 1 } = range
    return isWithin(value, range)
      ? []
      : [
          `${name} must be a multiple of ${step} in ${minimum}..${maximum}; received ${value}`,
        ]
  })
  if (problems.length > 0) {
    throw new Error(`Invalid default match settings:\n${problems.join('\n')}`)
  }
}

const guardFactors: Record<GuardStrength, number> = {
  weak: 0.75,
  normal: 1,
  strong: 1.5,
}

/** The balance of one match, as a copy of the server balance. */
export function applyMatchSettings(
  balance: BalanceConfig,
  settings: MatchSettings,
): BalanceConfig {
  const { turnLimit, mapSize, artifacts, obstaclePercent } = settings
  const { resourcePiles, guardedObjects, guardStrength } = settings
  const { movementPerTurn, visionRadius, turnsPerWeek } = settings
  return {
    ...balance,
    turnLimit,
    movementPerTurn,
    visionRadius,
    turnsPerWeek,
    startingResources: { ...settings.startingResources },
    dailyIncome: { ...settings.dailyIncome },
    map: {
      ...scaleGuards(balance.map, guardFactors[guardStrength]),
      size: mapSize,
      obstaclePercent,
      objectLevels: { resourcePiles, guardedObjects },
      artifacts: { ...balance.map.artifacts, perNeutralZone: artifacts / 2 },
    },
  }
}

/** Every guard, and every reward for beating one, by the same factor. */
function scaleGuards(map: MapBalance, factor: number): MapBalance {
  // A guard or a reward never rounds away; a zero stays zero.
  const scale = (value: number): number =>
    value === 0 ? 0 : Math.max(1, Math.round(value * factor))
  const scaleRange = ({ minimum, maximum }: IntegerRange): IntegerRange => ({
    minimum: scale(minimum),
    maximum: scale(maximum),
  })
  const zone = (value: MapBalance['zones']['start-a']) => ({
    ...value,
    neutralGroupStrength: scaleRange(value.neutralGroupStrength),
  })
  const { zones, camps, neutralGroups } = map
  return {
    ...map,
    zones: {
      'start-a': zone(zones['start-a']),
      'neutral-1': zone(zones['neutral-1']),
      'start-b': zone(zones['start-b']),
      'neutral-2': zone(zones['neutral-2']),
    },
    passageGuardStrength: scaleRange(map.passageGuardStrength),
    camps: {
      guardStrength: scaleRange(camps.guardStrength),
      rewards: camps.rewards.map((reward) =>
        Object.fromEntries(
          Object.entries(reward).map(([id, count]) => [id, scale(count)]),
        ),
      ),
    },
    neutralGroups: {
      reward: {
        gold: scale(neutralGroups.reward.gold),
        wood: scale(neutralGroups.reward.wood),
      },
    },
  }
}
