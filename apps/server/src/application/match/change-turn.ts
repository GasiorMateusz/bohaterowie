import { renewMovement } from '../../modules/heroes/index.js'
import { changeTurn } from '../../modules/turns/index.js'
import { endMatch } from './end-match.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'

/**
 * Starts the next turn once both players are ready and no hero is on its way;
 * otherwise returns the same state. Call it after everything that can make one
 * of these conditions true.
 */
export function changeTurnWhenDone(
  state: GameState,
  { balance }: MatchRules,
): GameState {
  if (state.phase === 'ended') return state
  const change = changeTurn(state.turns, state.routeOrder.length > 0, balance)
  switch (change.kind) {
    case 'waiting':
      return state
    case 'next':
      return {
        ...state,
        turns: change.state,
        heroes: Object.fromEntries(
          Object.entries(state.heroes).map(([id, hero]) => [
            id,
            renewMovement(hero, balance.movementPerTurn),
          ]),
        ),
      }
    case 'limitReached':
      // P11 decides by score; until then the match at least ends.
      return endMatch(state, { winnerId: null, reason: 'turn_limit' })
  }
}
