import type {
  Army,
  ArmyEndpoint,
  ClientCommand,
  Coord,
  Hero,
  HeroId,
  ItemId,
  PlayerView,
  UnitTypeId,
} from '@heroes/shared'
import { basisOf, isStale, type ViewBasis } from '../../session/index.js'
import { describeArtifact, type ArtifactCatalogue } from '../../ui/artifacts.js'
import { heroName, unitName } from '../../ui/labels.js'

/** A local plan for one `army.exchange`; nothing happens until it is sent. */
export interface ExchangeForm {
  sourceId: HeroId
  target: ArmyEndpoint
  /** Net amounts: positive goes to the target, negative to the source. */
  units: Readonly<Record<UnitTypeId, number>>
  /** Items that change sides. */
  items: readonly ItemId[]
  basis: ViewBasis
  /** Tells the player why the input is gone. */
  notice: string | null
}

export interface ExchangePartner {
  target: ArmyEndpoint
  name: string
}

interface Side {
  name: string
  army: Army
  /** Null for a garrison, which cannot hold items. */
  inventory: readonly ItemId[] | null
}

/** Everyone the hero can exchange with where it stands now. */
export function findExchangePartners(
  view: PlayerView,
  heroId: HeroId,
): ExchangePartner[] {
  const { heroes, town } = view.ownPlayer
  const hero = heroes.find(({ id }) => id === heroId)
  if (hero === undefined || !canMeet(hero)) return []
  const partners = heroes.flatMap((other, index): ExchangePartner[] =>
    other.id !== hero.id &&
    canMeet(other) &&
    distance(hero.position, other.position) === 1
      ? [{ target: { kind: 'hero', heroId: other.id }, name: heroName(index) }]
      : [],
  )
  if (distance(hero.position, town.position) === 0) {
    partners.push({
      target: { kind: 'townGarrison', townId: town.id },
      name: 'Garrison',
    })
  }
  return partners
}

export function openExchange(
  view: PlayerView,
  sourceId: HeroId,
  target: ArmyEndpoint,
): ExchangeForm {
  return {
    sourceId,
    target,
    units: {},
    items: [],
    basis: basisOf(view),
    notice: null,
  }
}

/** A positive amount goes to the target. Ignores what a side does not have. */
export function moveUnits(
  form: ExchangeForm,
  view: PlayerView,
  unitTypeId: UnitTypeId,
  amount: number,
): ExchangeForm {
  const sides = readSides(form, view)
  if (sides === null) return form
  const net = (form.units[unitTypeId] ?? 0) + amount
  if (!holdsUnits(sides, unitTypeId, net)) return form
  return {
    ...form,
    units: { ...form.units, [unitTypeId]: net },
    notice: null,
  }
}

export function moveItem(form: ExchangeForm, itemId: ItemId): ExchangeForm {
  const items = form.items.includes(itemId)
    ? form.items.filter((id) => id !== itemId)
    : [...form.items, itemId]
  return { ...form, items, notice: null }
}

/**
 * Null when the two no longer meet. Input that the newer view still allows is
 * kept; otherwise the form starts again and says so.
 */
export function reconcileExchange(
  form: ExchangeForm,
  view: PlayerView,
): ExchangeForm | null {
  if (!isStale(form.basis, view)) return form
  const sides = readSides(form, view)
  if (sides === null) return null
  const isStillPossible =
    Object.entries(form.units).every(([unitTypeId, net]) =>
      holdsUnits(sides, unitTypeId, net),
    ) &&
    form.items.every((itemId) =>
      [sides.source, sides.target].some(({ inventory }) =>
        inventory?.includes(itemId),
      ),
    )
  return isStillPossible
    ? { ...form, basis: basisOf(view) }
    : {
        ...openExchange(view, form.sourceId, form.target),
        notice: 'The armies have changed, so your changes were reset.',
      }
}

export interface ExchangeRow {
  key: string
  name: string
  /** After the exchange. */
  source: string
  target: string
  canGive: boolean
  canTake: boolean
}

export interface ExchangeModel {
  sourceName: string
  targetName: string
  units: ExchangeRow[]
  items: ExchangeRow[]
  itemsNote: string | null
  notice: string | null
  problem: string | null
  /** Null while there is nothing valid to send. */
  command: ClientCommand | null
}

export function describeExchange(
  form: ExchangeForm,
  view: PlayerView,
  rules: {
    unitTypeIds: readonly UnitTypeId[]
    inventoryLimit: number
    artifacts: ArtifactCatalogue
  },
): ExchangeModel | null {
  const sides = readSides(form, view)
  if (sides === null) return null
  const { source, target } = sides

  const units = rules.unitTypeIds
    .filter(
      (id) => countOf(source.army, id) > 0 || countOf(target.army, id) > 0,
    )
    .map((id): ExchangeRow => {
      const net = form.units[id] ?? 0
      const left = countOf(source.army, id) - net
      const right = countOf(target.army, id) + net
      return {
        key: id,
        name: unitName(id),
        source: String(left),
        target: String(right),
        canGive: left > 0,
        canTake: right > 0,
      }
    })

  const isWithSource = (itemId: ItemId) =>
    source.inventory?.includes(itemId) !== form.items.includes(itemId)
  const allItems = [...(source.inventory ?? []), ...(target.inventory ?? [])]
  const canHoldItems = target.inventory !== null
  const items = allItems.map((itemId): ExchangeRow => {
    const isLeft = isWithSource(itemId)
    const type = rules.artifacts[view.ownPlayer.artifacts[itemId] ?? '']
    return {
      key: itemId,
      name: type === undefined ? 'Unknown artifact' : describeArtifact(type),
      source: isLeft ? '1' : '0',
      target: isLeft ? '0' : '1',
      canGive: isLeft && canHoldItems,
      canTake: !isLeft && canHoldItems,
    }
  })

  const sourceItems = allItems.filter(isWithSource).length
  const overloaded = [
    { name: source.name, count: sourceItems },
    { name: target.name, count: allItems.length - sourceItems },
  ].find(({ count }) => canHoldItems && count > rules.inventoryLimit)
  return {
    sourceName: source.name,
    targetName: target.name,
    units,
    items,
    itemsNote:
      !canHoldItems && allItems.length > 0
        ? 'A garrison cannot hold items.'
        : null,
    notice: form.notice,
    problem:
      overloaded === undefined
        ? null
        : `${overloaded.name} can carry only ${rules.inventoryLimit} items.`,
    command: overloaded === undefined ? toCommand(form, isWithSource) : null,
  }
}

function toCommand(
  { sourceId, target, units, items }: ExchangeForm,
  isWithSource: (itemId: ItemId) => boolean,
): ClientCommand | null {
  const unitTransfers = Object.entries(units).flatMap(([unitTypeId, net]) =>
    net === 0
      ? []
      : [
          {
            unitTypeId,
            count: Math.abs(net),
            direction:
              net > 0
                ? ('sourceToTarget' as const)
                : ('targetToSource' as const),
          },
        ],
  )
  // The server refuses an exchange that changes nothing.
  if (unitTransfers.length === 0 && items.length === 0) return null
  return {
    type: 'army.exchange',
    source: { kind: 'hero', heroId: sourceId },
    target,
    units: unitTransfers,
    items: items.map((itemId) => ({
      itemId,
      direction: isWithSource(itemId) ? 'targetToSource' : 'sourceToTarget',
    })),
  }
}

/** Null when the two cannot exchange in this view. */
function readSides(
  { sourceId, target }: ExchangeForm,
  view: PlayerView,
): { source: Side; target: Side } | null {
  const { heroes, town } = view.ownPlayer
  const index = heroes.findIndex(({ id }) => id === sourceId)
  const source = heroes[index]
  const partner = findExchangePartners(view, sourceId).find(
    (candidate) => endpointId(candidate.target) === endpointId(target),
  )
  if (source === undefined || partner === undefined) return null
  const other =
    target.kind === 'hero'
      ? heroes.find(({ id }) => id === target.heroId)
      : { army: town.garrison, inventory: null }
  if (other === undefined) return null
  return {
    source: {
      name: heroName(index),
      army: source.army,
      inventory: source.inventory,
    },
    target: {
      name: partner.name,
      army: other.army,
      inventory: other.inventory,
    },
  }
}

function endpointId(endpoint: ArmyEndpoint): string {
  return endpoint.kind === 'hero'
    ? `hero:${endpoint.heroId}`
    : `town:${endpoint.townId}`
}

function holdsUnits(
  { source, target }: { source: Side; target: Side },
  unitTypeId: UnitTypeId,
  net: number,
): boolean {
  return (
    net <= countOf(source.army, unitTypeId) &&
    -net <= countOf(target.army, unitTypeId)
  )
}

function countOf({ stacks }: Army, unitTypeId: UnitTypeId): number {
  return stacks.find((stack) => stack.unitTypeId === unitTypeId)?.count ?? 0
}

function canMeet(hero: Hero): hero is Hero & { position: Coord } {
  return (
    hero.status === 'active' &&
    hero.position !== null &&
    hero.activePath === null
  )
}

function distance(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
}
