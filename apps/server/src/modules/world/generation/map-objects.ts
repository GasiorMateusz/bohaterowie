import type {
  Army,
  ItemId,
  MapObject,
  ResourceType,
  UnitTypeId,
} from '@heroes/shared'
import type { RandomSource } from '../../../kernel/index.js'
import type { ZoneContents, ZoneRole } from './layout.js'
import type { MapRules } from './map-rules.js'
import { armiesOfStrength } from './armies.js'
import { pickOne, shuffled } from './random-choice.js'

type ArtifactLevel = 1 | 2 | 3

/** The catalogue type ids of each artifact level. */
export type ArtifactTypeIds = Readonly<Record<ArtifactLevel, readonly string[]>>

export function artifactTypesByLevel(
  catalogue: Readonly<Record<string, { level: ArtifactLevel }>>,
): ArtifactTypeIds {
  const ofLevel = (level: ArtifactLevel): string[] =>
    Object.entries(catalogue)
      .filter(([, type]) => type.level === level)
      .map(([typeId]) => typeId)
  return { 1: ofLevel(1), 2: ofLevel(2), 3: ofLevel(3) }
}

type UnitAmounts = Readonly<Record<UnitTypeId, number>>
type Range = { minimum: number; maximum: number }

/**
 * What a zone holds, decided once per zone. Start zones are drawn once and
 * realized twice, so that both towns get the same amounts and rewards.
 */
export type ContentSpec =
  | { kind: 'resource'; resource: ResourceType; amount: number }
  | {
      kind: 'camp'
      guardStrength: number
      reward: UnitAmounts
      /** A camp with an artifact gives no units. */
      artifactTypeId?: string
    }
  | { kind: 'neutral'; strength: number }
  | { kind: 'item'; typeId: string }

/** Draws the amounts, strengths and rewards of one zone's objects. */
export function drawContents(
  random: RandomSource,
  rules: MapRules,
  zone: { role: ZoneRole; contents: ZoneContents },
  neutralStrength: Range,
  artifactTypes: ArtifactTypeIds,
): ContentSpec[] {
  const { role, contents } = zone
  const isStart = role === 'start'
  const lying = shuffled(random, artifactTypes[isStart ? 1 : 2]).slice(
    0,
    isStart ? rules.artifacts.perStartZone : rules.artifacts.perNeutralZone,
  )
  return [
    ...pileSpecs(random, 'gold', contents.gold, rules.goldPiles.amount),
    ...pileSpecs(random, 'wood', contents.wood, rules.woodPiles.amount),
    ...Array.from({ length: contents.camps }, () =>
      campSpec(random, rules, isStart ? [] : artifactTypes[3]),
    ),
    ...Array.from({ length: contents.neutralGroups }, (): ContentSpec => ({
      kind: 'neutral',
      strength: random.integer(
        neutralStrength.minimum,
        neutralStrength.maximum,
      ),
    })),
    ...lying.map((typeId): ContentSpec => ({ kind: 'item', typeId })),
  ]
}

export interface PlacedContent {
  object: MapObject
  /** The artifact that the object holds, to be listed by the world. */
  item?: { id: ItemId; typeId: string }
}

/**
 * Turns one drawn content into a map object. A guard is an army of the
 * drawn strength, chosen at random among those of that strength. An artifact gets
 * its id here, so that a spec used twice still give distinct items.
 */
export function realizeContent(
  random: RandomSource,
  spec: ContentSpec,
  unitStrength: Readonly<Record<UnitTypeId, number>>,
  rules: MapRules,
  nextItemId: () => ItemId,
): PlacedContent {
  switch (spec.kind) {
    case 'resource':
      return {
        object: {
          kind: 'resource',
          resource: spec.resource,
          amount: spec.amount,
          collected: false,
        },
      }
    case 'camp': {
      const camp = {
        kind: 'camp' as const,
        guard: pickOne(
          random,
          armiesOfStrength(spec.guardStrength, unitStrength),
        ),
        reward: toArmy(spec.reward),
        cleared: false,
      }
      if (spec.artifactTypeId === undefined) return { object: camp }
      const item = { id: nextItemId(), typeId: spec.artifactTypeId }
      return { object: { ...camp, artifactId: item.id }, item }
    }
    case 'neutral':
      return {
        object: {
          kind: 'neutral',
          army: pickOne(random, armiesOfStrength(spec.strength, unitStrength)),
          reward: { ...rules.neutralGroups.reward },
          defeated: false,
        },
      }
    case 'item': {
      const item = { id: nextItemId(), typeId: spec.typeId }
      return { object: { kind: 'item', itemId: item.id }, item }
    }
  }
}

/** What a zone with these specs is worth, in the terms of `rewardValue`. */
export function specsValue(
  specs: readonly ContentSpec[],
  unitStrength: Readonly<Record<UnitTypeId, number>>,
  rules: MapRules,
): number {
  return specs.reduce((sum, spec) => {
    switch (spec.kind) {
      case 'resource':
        return sum + spec.amount
      case 'camp':
        return sum + armyValue(toArmy(spec.reward), unitStrength)
      case 'neutral':
        return sum + resourceValue(rules.neutralGroups.reward)
      case 'item':
        return sum
    }
  }, 0)
}

/**
 * What an object is worth to the player who takes it: resource amounts, and
 * the strength of the units a camp gives. Items and other objects count as zero.
 */
export function rewardValue(
  object: MapObject,
  unitStrength: Readonly<Record<UnitTypeId, number>>,
): number {
  switch (object.kind) {
    case 'resource':
      return object.amount
    case 'camp':
      return armyValue(object.reward, unitStrength)
    case 'neutral':
      return resourceValue(object.reward)
    default:
      return 0
  }
}

/** `artifactTypes` is empty for a camp that can only give units. */
function campSpec(
  random: RandomSource,
  rules: MapRules,
  artifactTypes: readonly string[],
): ContentSpec {
  const camp = {
    kind: 'camp' as const,
    guardStrength: random.integer(
      rules.camps.guardStrength.minimum,
      rules.camps.guardStrength.maximum,
    ),
  }
  const givesArtifact =
    artifactTypes.length > 0 &&
    random.integer(1, 100) <= rules.artifacts.campPercent
  return givesArtifact
    ? { ...camp, reward: {}, artifactTypeId: pickOne(random, artifactTypes) }
    : { ...camp, reward: pickOne(random, rules.camps.rewards) }
}

function armyValue(
  army: Army,
  unitStrength: Readonly<Record<UnitTypeId, number>>,
): number {
  return army.stacks.reduce(
    (sum, { unitTypeId, count }) =>
      sum + count * (unitStrength[unitTypeId] ?? 0),
    0,
  )
}

function resourceValue(
  amounts: Readonly<Partial<Record<ResourceType, number>>>,
): number {
  return Object.values(amounts).reduce((sum, amount) => sum + (amount ?? 0), 0)
}

function pileSpecs(
  random: RandomSource,
  resource: ResourceType,
  count: number,
  amount: Range,
): ContentSpec[] {
  return Array.from({ length: count }, (): ContentSpec => ({
    kind: 'resource',
    resource,
    amount: random.integer(amount.minimum, amount.maximum),
  }))
}

function toArmy(units: UnitAmounts): Army {
  return {
    stacks: Object.entries(units)
      .filter(([, count]) => count > 0)
      .map(([unitTypeId, count]) => ({ unitTypeId, count })),
  }
}
