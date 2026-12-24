import { gain } from '../../modules/economy/index.js'
import { renewMovement } from '../../modules/heroes/index.js'
import { growRecruits } from '../../modules/settlement/index.js'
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
        players: mapValues(state.players, (player) => ({
          ...player,
          resources: gain(player.resources, balance.dailyIncome),
        })),
        heroes: mapValues(state.heroes, (hero) =>
          renewMovement(hero, balance.movementPerTurn),
        ),
        towns: change.weekStarted
          ? mapValues(state.towns, (town) =>
              growRecruits(town, balance.recruitPoolWeeks.maximum),
            )
          : state.towns,
      }
    case 'limitReached':
      // P11 decides by score; until then the match at least ends.
      return endMatch(state, { winnerId: null, reason: 'turn_limit' })
  }
}

function mapValues<T>(
  record: Readonly<Record<string, T>>,
  change: (value: T) => T,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key, change(value)]),
  )
}
