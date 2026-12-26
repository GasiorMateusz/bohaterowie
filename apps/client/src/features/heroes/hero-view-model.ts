import type { ArtifactSlot, HeroId, ItemId } from '@heroes/shared'
import { describeActionBlock, type AppState } from '../../session/index.js'
import {
  describeKind,
  describeModifiers,
  slotNames,
  wornChanges,
  type ArtifactCatalogue,
} from '../../ui/artifacts.js'
import { heroName } from '../../ui/labels.js'

export interface HeroScreenArtifact {
  name: string
  /** Slot, level and every change. */
  detail: string
}

export interface HeroSlotView {
  slot: ArtifactSlot
  name: string
  artifact: HeroScreenArtifact | null
  canUnequip: boolean
}

export interface HeroScreenModel {
  title: string
  slots: HeroSlotView[]
  carried: (HeroScreenArtifact & { key: ItemId; canEquip: boolean })[]
  /** Level points and worn artifacts together. */
  total: string
  /** Why something cannot be done now. */
  note: string | null
}

const slots: readonly ArtifactSlot[] = [
  'helmet',
  'chestplate',
  'trousers',
  'boots',
  'leftArm',
  'rightArm',
]

/** Null when the hero is not on the board. */
export function describeHeroScreen(
  app: AppState,
  heroId: HeroId,
  rules: { artifacts: ArtifactCatalogue; inventoryLimit: number },
): HeroScreenModel | null {
  const { view } = app
  if (view === null) return null
  const index = view.ownPlayer.heroes.findIndex(({ id }) => id === heroId)
  const hero = view.ownPlayer.heroes[index]
  if (hero === undefined || hero.status !== 'active') return null

  const typeIds = view.ownPlayer.artifacts
  const describe = (itemId: ItemId): HeroScreenArtifact => {
    const type = rules.artifacts[typeIds[itemId] ?? '']
    return type === undefined
      ? { name: 'Unknown artifact', detail: '' }
      : {
          name: type.name,
          detail: `${describeKind(type)}: ${describeModifiers(type.modifiers)}`,
        }
  }
  const block = describeActionBlock(app)
  // Equipment is not an action of the turn: it stays open after Ready.
  const canChange = block === null || block.kind === 'turnEnded'
  const isFull = hero.inventory.length >= rules.inventoryLimit
  const worn = wornChanges(hero, typeIds, rules.artifacts)
  return {
    title: heroName(index),
    slots: slots.map((slot) => {
      const itemId = hero.equipment[slot]
      return {
        slot,
        name: slotNames[slot],
        artifact: itemId === undefined ? null : describe(itemId),
        canUnequip: itemId !== undefined && canChange && !isFull,
      }
    }),
    carried: hero.inventory.map((itemId) => ({
      key: itemId,
      ...describe(itemId),
      canEquip: canChange,
    })),
    total: describeModifiers({
      ...worn,
      damage: worn.damage + hero.damageBonus,
      defense: worn.defense + hero.defenseBonus,
    }),
    note: !canChange
      ? (block?.text ?? null)
      : isFull && Object.keys(hero.equipment).length > 0
        ? `Nothing can be taken off: the hero carries ${hero.inventory.length} of ${rules.inventoryLimit}.`
        : null,
  }
}
