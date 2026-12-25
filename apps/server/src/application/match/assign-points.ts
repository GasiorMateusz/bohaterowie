import type { ClientCommand, PlayerId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { assignPoints } from '../../modules/heroes/index.js'
import { lockedHeroIds } from '../battle/index.js'
import type { GameState } from './game-state.js'
import { ownHero } from './ownership.js'
import { updateHero } from './state-access.js'

type AssignPoints = Extract<ClientCommand, { type: 'hero.assignPoints' }>

/** Level points can be spent at any time outside a battle. */
export function assignHeroPoints(
  state: GameState,
  playerId: PlayerId,
  { heroId, damage, defense }: AssignPoints,
): Result<GameState> {
  const hero = ownHero(state, playerId, heroId)
  if (!hero.ok) return hero
  if (hero.value.status !== 'active') {
    return reject('ILLEGAL_ACTION', 'This hero is not on the map')
  }
  if (lockedHeroIds(state).has(heroId)) {
    return reject('ILLEGAL_ACTION', 'This hero is in a battle')
  }
  const raised = assignPoints(hero.value, damage, defense)
  return raised.ok ? accept(updateHero(state, raised.value)) : raised
}
