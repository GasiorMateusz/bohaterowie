import type {
  ArtifactSlot,
  ArtifactStat,
  ArtifactType,
  Hero,
  ItemId,
} from '@heroes/shared'

/** The display balance and the view's `artifacts`, which name what heroes hold. */
export type ArtifactCatalogue = Readonly<Record<string, ArtifactType>>
export type ArtifactTypeIds = Readonly<Record<ItemId, string>>

export const slotNames: Readonly<Record<ArtifactSlot, string>> = {
  helmet: 'Helmet',
  chestplate: 'Chestplate',
  trousers: 'Trousers',
  boots: 'Boots',
  leftArm: 'Left arm',
  rightArm: 'Right arm',
}

const statNames: readonly ArtifactStat[] = [
  'damage',
  'defense',
  'health',
  'speed',
  'initiative',
  'movement',
]

export function describeKind({ slot, level }: ArtifactType): string {
  return `${slotNames[slot]}, level ${level}`
}

/** Name, slot and level: all that shows before a hero holds the artifact. */
export function describeArtifact(type: ArtifactType): string {
  return `${type.name} (${describeKind(type)})`
}

export function describeModifiers(
  modifiers: ArtifactType['modifiers'],
): string {
  const parts = statNames.flatMap((stat) => {
    const value = modifiers[stat] ?? 0
    return value === 0 ? [] : [`${value > 0 ? '+' : ''}${value} ${stat}`]
  })
  return parts.length === 0 ? 'No changes' : parts.join(', ')
}

export function wornChanges(
  { equipment }: Hero,
  typeIds: ArtifactTypeIds,
  catalogue: ArtifactCatalogue,
): Record<ArtifactStat, number> {
  const total = {
    damage: 0,
    defense: 0,
    health: 0,
    speed: 0,
    initiative: 0,
    movement: 0,
  }
  for (const itemId of Object.values(equipment)) {
    const modifiers = catalogue[typeIds[itemId] ?? '']?.modifiers
    for (const stat of statNames) total[stat] += modifiers?.[stat] ?? 0
  }
  return total
}

/** The hero's movement at the next renewal. */
export function movementMaximum(
  hero: Hero,
  typeIds: ArtifactTypeIds,
  rules: { movementPerTurn: number; artifacts: ArtifactCatalogue },
): number {
  const worn = wornChanges(hero, typeIds, rules.artifacts)
  return Math.max(1, rules.movementPerTurn + worn.movement)
}
