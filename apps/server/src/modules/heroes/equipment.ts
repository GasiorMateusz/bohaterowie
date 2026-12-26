import type {
  ArtifactSlot,
  ArtifactStat,
  ArtifactType,
  Hero,
  ItemId,
} from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'

/** The match's items and the artifact catalogue that their types come from. */
export interface ArtifactRegistry {
  items: Readonly<Record<ItemId, { typeId: string }>>
  catalogue: Readonly<Record<string, ArtifactType>>
}

/** Wears a carried artifact; one already in the slot goes to the inventory. */
export function equip(
  hero: Hero,
  itemId: ItemId,
  registry: ArtifactRegistry,
): Result<Hero> {
  if (!hero.inventory.includes(itemId)) {
    return reject('ILLEGAL_ACTION', 'The hero does not carry that artifact')
  }
  const { slot } = typeOf(itemId, registry)
  const worn = hero.equipment[slot]
  const rest = hero.inventory.filter((id) => id !== itemId)
  return accept({
    ...hero,
    inventory: worn === undefined ? rest : [...rest, worn],
    equipment: { ...hero.equipment, [slot]: itemId },
  })
}

export function unequip(
  hero: Hero,
  slot: ArtifactSlot,
  inventoryLimit: number,
): Result<Hero> {
  const { [slot]: worn, ...equipment } = hero.equipment
  if (worn === undefined) {
    return reject('ILLEGAL_ACTION', 'That slot is empty')
  }
  if (hero.inventory.length >= inventoryLimit) {
    return reject('INVENTORY_FULL', 'The hero cannot carry more items')
  }
  return accept({
    ...hero,
    inventory: [...hero.inventory, worn],
    equipment,
  })
}

/** The summed changes of the worn artifacts; carried ones have no effect. */
export function wornModifiers(
  hero: Hero,
  registry: ArtifactRegistry,
): Record<ArtifactStat, number> {
  const total: Record<ArtifactStat, number> = {
    damage: 0,
    defense: 0,
    health: 0,
    speed: 0,
    initiative: 0,
    movement: 0,
  }
  for (const itemId of Object.values(hero.equipment)) {
    const { modifiers } = typeOf(itemId, registry)
    for (const stat of Object.keys(total) as ArtifactStat[]) {
      total[stat] += modifiers[stat] ?? 0
    }
  }
  return total
}

function typeOf(
  itemId: ItemId,
  { items, catalogue }: ArtifactRegistry,
): ArtifactType {
  const typeId = items[itemId]?.typeId
  const type = typeId === undefined ? undefined : catalogue[typeId]
  if (type === undefined) {
    throw new Error(`The item "${itemId}" is not in the artifact catalogue`)
  }
  return type
}
