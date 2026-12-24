import type { HeroId, MapObject, ObjectId } from '@heroes/shared'
import { gain } from '../../modules/economy/index.js'
import { pickUpItem } from '../../modules/heroes/index.js'
import { removeObject } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'
import {
  requireHero,
  requirePlayer,
  updateHero,
  updatePlayer,
} from './state-access.js'

/**
 * What a hero gets from an object on the tile that it has just entered. An item
 * that does not fit in the inventory and a town stay on the map.
 */
export function collectObject(
  state: GameState,
  heroId: HeroId,
  { id, value }: { id: ObjectId; value: MapObject },
  { balance }: MatchRules,
): GameState {
  const hero = requireHero(state, heroId)
  switch (value.kind) {
    case 'resource': {
      const player = requirePlayer(state, hero.ownerId)
      const richer = updatePlayer(state, {
        ...player,
        resources: gain(player.resources, { [value.resource]: value.amount }),
      })
      return { ...richer, world: removeObject(state.world, id) }
    }
    case 'item': {
      const loaded = pickUpItem(hero, value.itemId, balance.inventoryLimit)
      return loaded.ok
        ? {
            ...updateHero(state, loaded.value),
            world: removeObject(state.world, id),
          }
        : state
    }
    case 'town':
      return state
    case 'camp':
    case 'neutral':
      throw new Error(`A ${value.kind} must be defeated, not collected`)
  }
}
