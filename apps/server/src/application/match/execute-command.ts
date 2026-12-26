import type { PlayerId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { actInBattle } from '../battle/index.js'
import { assignHeroPoints } from './assign-points.js'
import { markReady } from '../../modules/turns/index.js'
import { changeTurnWhenDone } from './change-turn.js'
import { endBySurrender } from './end-match.js'
import { changeEquipment } from './equipment.js'
import { exchangeArmies } from './exchange-armies.js'
import type { GameState } from './game-state.js'
import type { MatchCommand, MatchRules, MatchUpdate } from './match-types.js'
import { startRoute } from './start-route.js'
import { buildInTown, hire, recruitUnits } from './town-commands.js'

/** Decides on a command during an active match; a rejection changes nothing. */
export function executeCommand(
  state: GameState,
  playerId: PlayerId,
  command: MatchCommand,
  rules: MatchRules,
): Result<MatchUpdate> {
  if (command.type === 'battle.act') {
    const update = actInBattle(state, playerId, command, rules)
    return update.ok
      ? accept({
          state: changeTurnWhenDone(update.value.state, rules),
          messages: update.value.messages,
        })
      : update
  }
  const next = apply(state, playerId, command, rules)
  return next.ok ? accept({ state: next.value, messages: [] }) : next
}

function apply(
  state: GameState,
  playerId: PlayerId,
  command: MatchCommand,
  rules: MatchRules,
): Result<GameState> {
  switch (command.type) {
    case 'match.surrender':
      return accept(endBySurrender(state, playerId))
    case 'hero.move':
      return startRoute(state, playerId, command, rules)
    case 'turn.ready':
      return finishTurn(state, playerId, rules)
    case 'army.exchange':
      return exchangeArmies(state, playerId, command, rules)
    case 'town.recruit':
      return recruitUnits(state, playerId, command, rules)
    case 'town.build':
      return buildInTown(state, playerId, command, rules)
    case 'hero.buyBack':
      return hire(state, playerId, command, rules)
    case 'hero.assignPoints':
      return assignHeroPoints(state, playerId, command)
    case 'hero.equip':
    case 'hero.unequip':
      return changeEquipment(state, playerId, command, rules)
    case 'battle.act':
      return reject('INVALID_PHASE', 'Battle commands are handled separately')
    case 'hero.previewRoute':
      return reject('INVALID_PHASE', 'Route previews are answered separately')
  }
}

function finishTurn(
  state: GameState,
  playerId: PlayerId,
  rules: MatchRules,
): Result<GameState> {
  const turns = markReady(state.turns, playerId)
  return turns.ok
    ? accept(changeTurnWhenDone({ ...state, turns: turns.value }, rules))
    : turns
}
