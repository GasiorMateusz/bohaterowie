import type {
  ArmyEndpoint,
  ArtifactSlot,
  BattleAction,
  ClientCommand,
  ClientCommandEnvelope,
  Coord,
  ItemTransfer,
  MatchSettingChanges,
  MatchSettings,
  TransferDirection,
  UnitTransfer,
} from '@heroes/shared'
import {
  isAllowedResourceAmount,
  isAllowedSetting,
  resourceSettings,
  resourceTypes,
  singleValueSettings,
  type ResourceSetting,
  type SingleValueSetting,
} from '../../config/match-settings.js'
import { readFields } from './read-fields.js'

export interface EnvelopeLimits {
  maxPathLength: number
}

export type ParsedEnvelope =
  | { ok: true; envelope: ClientCommandEnvelope }
  /** The request id is an empty string when the client sent no usable one. */
  | { ok: false; requestId: string }

const maxIdLength = 64
const artifactSlots: readonly ArtifactSlot[] = [
  'helmet',
  'chestplate',
  'trousers',
  'boots',
  'leftArm',
  'rightArm',
]
/** Far above the few unit types and items that two armies can hold. */
const maxTransfers = 32

/**
 * Checks only the shape of a message; whether the command is legal is up to the
 * rules. The result is built from scratch with a fixed key order, so unknown
 * keys are dropped and equal commands serialize to equal JSON.
 */
export function parseEnvelope(
  payload: unknown,
  limits: EnvelopeLimits,
): ParsedEnvelope {
  const fields = readFields(payload)
  const requestId = readId(fields?.requestId)
  const expectedViewVersion = readCount(fields?.expectedViewVersion)
  const command = readCommand(fields?.command, limits)
  if (
    requestId === undefined ||
    expectedViewVersion === undefined ||
    command === undefined
  ) {
    return { ok: false, requestId: requestId ?? '' }
  }
  return { ok: true, envelope: { requestId, expectedViewVersion, command } }
}

function readCommand(
  value: unknown,
  { maxPathLength }: EnvelopeLimits,
): ClientCommand | undefined {
  const fields = readFields(value)
  switch (fields?.type) {
    case 'lobby.ready': {
      const { ready } = fields
      const settingsRevision = readCount(fields.settingsRevision)
      return typeof ready === 'boolean' && settingsRevision !== undefined
        ? { type: 'lobby.ready', ready, settingsRevision }
        : undefined
    }
    case 'lobby.configure': {
      const changes = readSettingChanges(fields.changes)
      return changes === undefined
        ? undefined
        : { type: 'lobby.configure', changes }
    }
    case 'lobby.resetSettings':
      return { type: 'lobby.resetSettings' }
    case 'turn.ready':
      return { type: 'turn.ready' }
    case 'match.surrender':
      return { type: 'match.surrender' }
    case 'hero.move': {
      const heroId = readId(fields.heroId)
      const path = readList(fields.path, maxPathLength, readCoord)
      return heroId !== undefined && path !== undefined
        ? { type: 'hero.move', heroId, path }
        : undefined
    }
    case 'hero.previewRoute': {
      const heroId = readId(fields.heroId)
      const target = readCoord(fields.target)
      return heroId !== undefined && target !== undefined
        ? { type: 'hero.previewRoute', heroId, target }
        : undefined
    }
    case 'army.exchange': {
      const source = readEndpoint(fields.source)
      const target = readEndpoint(fields.target)
      const units = readList(fields.units, maxTransfers, readUnitTransfer)
      const items = readList(fields.items, maxTransfers, readItemTransfer)
      return source !== undefined &&
        target !== undefined &&
        units !== undefined &&
        items !== undefined
        ? { type: 'army.exchange', source, target, units, items }
        : undefined
    }
    case 'town.recruit': {
      const townId = readId(fields.townId)
      const unitTypeId = readId(fields.unitTypeId)
      const count = readCount(fields.count)
      return townId !== undefined &&
        unitTypeId !== undefined &&
        count !== undefined
        ? { type: 'town.recruit', townId, unitTypeId, count }
        : undefined
    }
    case 'town.build': {
      const townId = readId(fields.townId)
      const buildingId = readId(fields.buildingId)
      return townId !== undefined && buildingId !== undefined
        ? { type: 'town.build', townId, buildingId }
        : undefined
    }
    case 'hero.buyBack': {
      const townId = readId(fields.townId)
      const heroId = readId(fields.heroId)
      return townId !== undefined && heroId !== undefined
        ? { type: 'hero.buyBack', townId, heroId }
        : undefined
    }
    case 'hero.assignPoints': {
      const heroId = readId(fields.heroId)
      const damage = readCount(fields.damage)
      const defense = readCount(fields.defense)
      return heroId !== undefined &&
        damage !== undefined &&
        defense !== undefined
        ? { type: 'hero.assignPoints', heroId, damage, defense }
        : undefined
    }
    case 'hero.equip': {
      const heroId = readId(fields.heroId)
      const itemId = readId(fields.itemId)
      return heroId !== undefined && itemId !== undefined
        ? { type: 'hero.equip', heroId, itemId }
        : undefined
    }
    case 'hero.unequip': {
      const heroId = readId(fields.heroId)
      const slot = readSlot(fields.slot)
      return heroId !== undefined && slot !== undefined
        ? { type: 'hero.unequip', heroId, slot }
        : undefined
    }
    case 'battle.act': {
      const battleId = readId(fields.battleId)
      const stackId = readId(fields.stackId)
      const action = readBattleAction(fields.action, maxPathLength)
      return battleId !== undefined &&
        stackId !== undefined &&
        action !== undefined
        ? { type: 'battle.act', battleId, stackId, action }
        : undefined
    }
    default:
      return undefined
  }
}

/** Undefined when a value is not allowed or no known setting is named. */
function readSettingChanges(value: unknown): MatchSettingChanges | undefined {
  const fields = readFields(value)
  const changes: MatchSettingChanges = {}
  for (const name of singleValueSettings) {
    const setting = fields?.[name]
    if (setting === undefined) continue
    if (!copySetting(changes, name, setting)) return undefined
  }
  for (const name of resourceSettings) {
    const setting = fields?.[name]
    if (setting === undefined) continue
    const amounts = readAmounts(name, setting)
    if (amounts === undefined) return undefined
    changes[name] = amounts
  }
  return Object.keys(changes).length === 0 ? undefined : changes
}

/** False, and no change, when the value is not allowed. */
function copySetting<Field extends SingleValueSetting>(
  changes: Partial<Pick<MatchSettings, Field>>,
  field: Field,
  value: unknown,
): boolean {
  if (!isAllowedSetting(field, value)) return false
  changes[field] = value
  return true
}

/** Undefined when an amount is not allowed or no resource is named. */
function readAmounts(
  field: ResourceSetting,
  value: unknown,
): MatchSettingChanges[ResourceSetting] {
  const fields = readFields(value)
  const amounts: MatchSettingChanges[ResourceSetting] = {}
  for (const type of resourceTypes) {
    const amount = fields?.[type]
    if (amount === undefined) continue
    if (!isAllowedResourceAmount(field, type, amount)) return undefined
    amounts[type] = amount
  }
  return Object.keys(amounts).length === 0 ? undefined : amounts
}

function readBattleAction(
  value: unknown,
  maxPathLength: number,
): BattleAction | undefined {
  const fields = readFields(value)
  switch (fields?.kind) {
    case 'move': {
      const path = readList(fields.path, maxPathLength, readCoord)
      return path === undefined ? undefined : { kind: 'move', path }
    }
    case 'attack': {
      const targetStackId = readId(fields.targetStackId)
      const path = readList(fields.path, maxPathLength, readCoord)
      return targetStackId !== undefined && path !== undefined
        ? { kind: 'attack', targetStackId, path }
        : undefined
    }
    case 'shoot': {
      const targetStackId = readId(fields.targetStackId)
      return targetStackId === undefined
        ? undefined
        : { kind: 'shoot', targetStackId }
    }
    case 'wait':
      return { kind: 'wait' }
    case 'defend':
      return { kind: 'defend' }
    case 'retreat':
      return { kind: 'retreat' }
    default:
      return undefined
  }
}

function readSlot(value: unknown): ArtifactSlot | undefined {
  return artifactSlots.find((slot) => slot === value)
}

function readEndpoint(value: unknown): ArmyEndpoint | undefined {
  const fields = readFields(value)
  switch (fields?.kind) {
    case 'hero': {
      const heroId = readId(fields.heroId)
      return heroId === undefined ? undefined : { kind: 'hero', heroId }
    }
    case 'townGarrison': {
      const townId = readId(fields.townId)
      return townId === undefined ? undefined : { kind: 'townGarrison', townId }
    }
    default:
      return undefined
  }
}

function readCoord(value: unknown): Coord | undefined {
  const fields = readFields(value)
  const x = readCount(fields?.x)
  const y = readCount(fields?.y)
  return x === undefined || y === undefined ? undefined : { x, y }
}

function readUnitTransfer(value: unknown): UnitTransfer | undefined {
  const fields = readFields(value)
  const unitTypeId = readId(fields?.unitTypeId)
  const count = readCount(fields?.count)
  const direction = readDirection(fields?.direction)
  return unitTypeId === undefined ||
    count === undefined ||
    direction === undefined
    ? undefined
    : { unitTypeId, count, direction }
}

function readItemTransfer(value: unknown): ItemTransfer | undefined {
  const fields = readFields(value)
  const itemId = readId(fields?.itemId)
  const direction = readDirection(fields?.direction)
  return itemId === undefined || direction === undefined
    ? undefined
    : { itemId, direction }
}

function readDirection(value: unknown): TransferDirection | undefined {
  return value === 'sourceToTarget' || value === 'targetToSource'
    ? value
    : undefined
}

function readId(value: unknown): string | undefined {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= maxIdLength
    ? value
    : undefined
}

function readCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined
}

function readList<T>(
  value: unknown,
  maxLength: number,
  readItem: (item: unknown) => T | undefined,
): T[] | undefined {
  if (!Array.isArray(value) || value.length > maxLength) return undefined
  const items: T[] = []
  for (const element of value) {
    const item = readItem(element)
    if (item === undefined) return undefined
    items.push(item)
  }
  return items
}
