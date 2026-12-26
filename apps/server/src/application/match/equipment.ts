import type {
  ArtifactStat,
  ClientCommand,
  Hero,
  PlayerId,
} from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { equip, unequip, wornModifiers } from '../../modules/heroes/index.js'
import { lockedHeroIds } from '../battle/index.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'
import { ownHero } from './ownership.js'
import { updateHero } from './state-access.js'

type EquipmentCommand = Extract<
  ClientCommand,
  { type: 'hero.equip' | 'hero.unequip' }
>

/** Equipment can change at any time outside a battle. */
export function changeEquipment(
  state: GameState,
  playerId: PlayerId,
  command: EquipmentCommand,
  { balance }: MatchRules,
): Result<GameState> {
  const hero = ownHero(state, playerId, command.heroId)
  if (!hero.ok) return hero
  if (hero.value.status !== 'active') {
    return reject('ILLEGAL_ACTION', 'This hero is not on the map')
  }
  if (lockedHeroIds(state).has(command.heroId)) {
    return reject('ILLEGAL_ACTION', 'This hero is in a battle')
  }
  const changed =
    command.type === 'hero.equip'
      ? equip(hero.value, command.itemId, {
          items: state.items,
          catalogue: balance.artifacts,
        })
      : unequip(hero.value, command.slot, balance.inventoryLimit)
  return changed.ok ? accept(updateHero(state, changed.value)) : changed
}

/** What the hero's worn artifacts change. */
export function artifactModifiers(
  state: GameState,
  hero: Hero,
  { balance }: MatchRules,
): Record<ArtifactStat, number> {
  return wornModifiers(hero, {
    items: state.items,
    catalogue: balance.artifacts,
  })
}
