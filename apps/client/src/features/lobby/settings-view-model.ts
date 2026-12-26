import type {
  MatchSettingChanges,
  MatchSettings,
  ResourceType,
} from '@heroes/shared'
import type { AppState } from '../../session/index.js'

type NumberKey =
  | 'turnLimit'
  | 'mapSize'
  | 'artifacts'
  | 'obstaclePercent'
  | 'movementPerTurn'
  | 'visionRadius'
  | 'turnsPerWeek'
type ResourceKey = 'startingResources' | 'dailyIncome'
/** One resource of a pair; each has its own row. */
type AmountKey = `${ResourceKey}.${ResourceType}`
type ChoiceKey = 'resourcePiles' | 'guardedObjects' | 'guardStrength'
type SettingKey = NumberKey | AmountKey | ChoiceKey
type SettingValue = number | string
type Range = { minimum: number; maximum: number; step?: number }

const amounts: Record<AmountKey, [ResourceKey, ResourceType]> = {
  'startingResources.gold': ['startingResources', 'gold'],
  'startingResources.wood': ['startingResources', 'wood'],
  'dailyIncome.gold': ['dailyIncome', 'gold'],
  'dailyIncome.wood': ['dailyIncome', 'wood'],
}

const isAmountKey = (key: SettingKey): key is AmountKey =>
  Object.hasOwn(amounts, key)

export interface SettingsConfig {
  limits: Record<NumberKey, Range> &
    Record<ResourceKey, Record<ResourceType, Range>> &
    Record<ChoiceKey, readonly string[]>
  defaults: MatchSettings
}

export interface SettingRow {
  key: SettingKey
  /** Starts a group of settings; null within one. */
  heading: string | null
  label: string
  value: SettingValue
  options: { value: SettingValue; label: string }[]
  /** The default and the limits, and whether the value differs. */
  hint: string
  /** The value differs from the default. */
  isChanged: boolean
  isEnabled: boolean
}

type RowSpec = { label: string; heading?: string } & (
  | { key: NumberKey | AmountKey; format: (value: number) => string }
  | { key: ChoiceKey }
)

const rows: RowSpec[] = [
  { key: 'turnLimit', heading: 'Game', label: 'Turn limit', format: String },
  { key: 'movementPerTurn', label: 'Movement per turn', format: String },
  { key: 'visionRadius', label: 'Vision radius', format: String },
  { key: 'turnsPerWeek', label: 'Turns per week', format: String },
  { key: 'startingResources.gold', label: 'Starting Gold', format: String },
  { key: 'startingResources.wood', label: 'Starting Wood', format: String },
  { key: 'dailyIncome.gold', label: 'Daily Gold', format: String },
  { key: 'dailyIncome.wood', label: 'Daily Wood', format: String },
  {
    key: 'mapSize',
    heading: 'Map',
    label: 'Map size',
    format: (size) => `${size} × ${size}`,
  },
  { key: 'artifacts', label: 'Neutral-zone artifacts', format: String },
  {
    key: 'obstaclePercent',
    label: 'Obstacles',
    format: (percent) => `${percent}%`,
  },
  { key: 'resourcePiles', label: 'Resource piles' },
  { key: 'guardedObjects', label: 'Camps and neutral groups' },
  { key: 'guardStrength', label: 'Guard strength' },
]

/** Empty until the lobby state has arrived. */
export function describeSettings(
  { status, room, pending }: AppState,
  config: SettingsConfig,
): SettingRow[] {
  if (status.kind !== 'lobby' || room === null) return []
  return rows.map((spec) => {
    const { key, label, heading = null } = spec
    const value = readValue(room.settings, key)
    const isChanged = value !== readValue(config.defaults, key)
    const { options, hint } = describeValues(spec, config)
    return {
      key,
      heading,
      label,
      value,
      options,
      hint: isChanged ? `Changed. ${hint}` : hint,
      isChanged,
      isEnabled: pending === null,
    }
  })
}

function readValue(settings: MatchSettings, key: SettingKey): SettingValue {
  if (!isAmountKey(key)) return settings[key]
  const [pair, type] = amounts[key]
  return settings[pair][type]
}

/** What to send for a new value of one row. */
export function settingChange(
  key: SettingKey,
  value: SettingValue,
): MatchSettingChanges {
  if (!isAmountKey(key)) return { [key]: value }
  const [pair, type] = amounts[key]
  return { [pair]: { [type]: value } }
}

function describeValues(
  spec: RowSpec,
  { limits, defaults }: SettingsConfig,
): Pick<SettingRow, 'options' | 'hint'> {
  if (!('format' in spec)) {
    return {
      options: limits[spec.key].map((value) => ({
        value,
        label: capitalize(value),
      })),
      hint: `Default ${capitalize(defaults[spec.key])}.`,
    }
  }
  const { key, format } = spec
  let range: Range
  if (isAmountKey(key)) {
    const [pair, type] = amounts[key]
    range = limits[pair][type]
  } else {
    range = limits[key]
  }
  const { minimum, maximum, step = 1 } = range
  const count = (maximum - minimum) / step + 1
  return {
    options: Array.from({ length: count }, (_, index) => {
      const value = minimum + index * step
      return { value, label: format(value) }
    }),
    hint: `Default ${format(Number(readValue(defaults, key)))}. From ${format(minimum)} to ${format(maximum)}.`,
  }
}

const capitalize = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1)

/** Whether "Reset to defaults" would change something now. */
export function canReset(rows: readonly SettingRow[]): boolean {
  return rows.some(({ isChanged, isEnabled }) => isChanged && isEnabled)
}
