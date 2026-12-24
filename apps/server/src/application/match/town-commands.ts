import type { PlayerId } from '@heroes/shared'
import { accept, type Result } from '../../kernel/index.js'
import { hireHero, recruit } from '../../modules/settlement/index.js'
import { exploreAround } from './explore.js'
import type { GameState } from './game-state.js'
import type { MatchCommand, MatchRules } from './match-types.js'
import { checkTurnIsOpen, ownHero, ownTown } from './ownership.js'
import {
  heroesOf,
  requirePlayer,
  updateHero,
  updatePlayer,
  updateTown,
} from './state-access.js'

export function recruitUnits(
  state: GameState,
  playerId: PlayerId,
  { townId, ...order }: Extract<MatchCommand, { type: 'town.recruit' }>,
  { balance }: MatchRules,
): Result<GameState> {
  const town = ownTown(state, playerId, townId)
  if (!town.ok) return town
  const turn = checkTurnIsOpen(state, playerId)
  if (!turn.ok) return turn

  const player = requirePlayer(state, playerId)
  const bought = recruit(town.value, player.resources, order, balance.units)
  if (!bought.ok) return bought
  const { resources } = bought.value
  return accept(
    updateTown(
      updatePlayer(state, { ...player, resources }),
      bought.value.town,
    ),
  )
}

/** The hero arrives on the town tile and looks around at once. */
export function hire(
  state: GameState,
  playerId: PlayerId,
  { townId, heroId }: Extract<MatchCommand, { type: 'hero.buyBack' }>,
  rules: MatchRules,
): Result<GameState> {
  const town = ownTown(state, playerId, townId)
  if (!town.ok) return town
  const owned = ownHero(state, playerId, heroId)
  if (!owned.ok) return owned
  const turn = checkTurnIsOpen(state, playerId)
  if (!turn.ok) return turn

  const { balance } = rules
  const player = requirePlayer(state, playerId)
  const hired = hireHero(
    town.value,
    heroesOf(state, player),
    heroId,
    player.resources,
    {
      price: balance.heroPrice,
      activeHeroLimit: balance.activeHeroLimit,
      movementPerTurn: balance.movementPerTurn,
    },
  )
  if (!hired.ok) return hired
  const { hero, resources } = hired.value
  const paid = updatePlayer(state, { ...player, resources })
  const { position } = town.value
  return accept(
    exploreAround(updateHero(paid, hero), playerId, position, rules),
  )
}
