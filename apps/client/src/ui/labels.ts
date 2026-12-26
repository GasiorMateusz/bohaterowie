import type { Army, UnitStack, UnitTypeId } from '@heroes/shared'

/** The protocol has ids only; an id such as "militia" is readable as it is. */
export function unitName(unitTypeId: UnitTypeId): string {
  return unitTypeId.charAt(0).toUpperCase() + unitTypeId.slice(1)
}

/** Null for a stack whose level we are not told. */
export function describeRank({
  level,
  experienceToNext,
}: UnitStack): string | null {
  if (level === undefined) return null
  return experienceToNext == null
    ? `level ${level}`
    : `level ${level}, ${experienceToNext} XP to next`
}

export function describeStacks(stacks: readonly UnitStack[]): string {
  return stacks
    .map((stack) => {
      const rank = describeRank(stack)
      const units = `${stack.count} ${unitName(stack.unitTypeId)}`
      return rank === null ? units : `${units} (${rank})`
    })
    .join(', ')
}

export function describeArmy({ stacks }: Army): string {
  return stacks.length === 0 ? 'No units' : describeStacks(stacks)
}

export function describeResources(
  resources: Partial<Record<'gold' | 'wood', number>>,
): string {
  const parts = [
    resources.gold ? `${resources.gold} Gold` : '',
    resources.wood ? `${resources.wood} Wood` : '',
  ].filter((part) => part !== '')
  return parts.length === 0 ? 'Free' : parts.join(', ')
}

/** Heroes have no names; the number is the same as on the map. */
export function heroName(index: number): string {
  return `Hero ${index + 1}`
}

/** Null for a side without a hero, or one that we could not see. */
export function describeExperience(gained: number | undefined): string | null {
  return gained === undefined ? null : `Experience gained: ${gained}`
}

/** Null when no own unit survived to gain it. */
export function describeUnitExperience(
  gained: number | undefined,
): string | null {
  return gained === undefined ? null : `Your units gained: ${gained}`
}
