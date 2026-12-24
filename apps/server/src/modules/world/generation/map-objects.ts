import type {
  Army,
  ItemId,
  MapObject,
  ResourceType,
  UnitTypeId,
} from '@heroes/shared'
import type { RandomSource } from '../../../kernel/index.js'
import type { MapRules } from './map-rules.js'
import { pickOne, shuffled } from './random-choice.js'

const itemTypes = ['amulet', 'ring', 'banner', 'horn']

export interface MapContents {
  /** One list for each kind of object. */
  objectsByKind: readonly (readonly MapObject[])[]
  items: readonly { id: ItemId; typeId: string }[]
}

export function createMapContents(
  random: RandomSource,
  rules: MapRules,
  guards: readonly (readonly Army[])[],
  neutralArmies: readonly (readonly Army[])[],
): MapContents {
  const items = Array.from({ length: rules.items.count }, (_, index) => ({
    id: `item-${index + 1}`,
    typeId: pickOne(random, itemTypes),
  }))

  function pile(
    resource: ResourceType,
    { count, amount }: MapRules['goldPiles'],
  ): MapObject[] {
    return Array.from({ length: count }, () => ({
      kind: 'resource',
      resource,
      amount: random.integer(amount.minimum, amount.maximum),
      collected: false,
    }))
  }

  return {
    objectsByKind: [
      pile('gold', rules.goldPiles),
      pile('wood', rules.woodPiles),
      Array.from({ length: rules.camps.count }, () => ({
        kind: 'camp',
        guard: pickOne(random, pickOne(random, guards)),
        reward: toArmy(pickOne(random, rules.camps.rewards)),
        cleared: false,
      })),
      Array.from({ length: rules.neutralGroups.count }, () => ({
        kind: 'neutral',
        army: pickOne(random, pickOne(random, neutralArmies)),
        reward: { ...rules.neutralGroups.reward },
        defeated: false,
      })),
      // Shuffled, so that an item id says nothing about the item's position.
      shuffled(random, items).map(({ id }) => ({ kind: 'item', itemId: id })),
    ],
    items,
  }
}

function toArmy(units: Readonly<Record<UnitTypeId, number>>): Army {
  return {
    stacks: Object.entries(units)
      .filter(([, count]) => count > 0)
      .map(([unitTypeId, count]) => ({ unitTypeId, count })),
  }
}
