import { gain } from '../../modules/economy/index.js'
import { isBattleBusy } from '../battle/index.js'
import { renewMovement } from '../../modules/heroes/index.js'
import { growRecruits, townhallGold } from '../../modules/settlement/index.js'
import { changeTurn } from '../../modules/turns/index.js'
import { endMatch } from './end-match.js'
import { artifactModifiers } from './equipment.js'
import type { GameState } from './game-state.js'
import type { MatchRules } from './match-types.js'
import { turnLimitResult } from './turn-limit-result.js'

/**
 * Starts the next turn once both players are ready and no hero is on its way;
 * otherwise returns the same state. Call it after everything that can make one
 * of these conditions true.
 */
export function changeTurnWhenDone(
  state: GameState,
  rules: MatchRules,
): GameState {
  const { balance } = rules
  if (state.phase === 'ended') return state
  const busy = state.routeOrder.length > 0 || isBattleBusy(state)
  const change = changeTurn(state.turns, busy, balance)
  switch (change.kind) {
    case 'waiting':
      return state
    case 'next':
      return {
        ...state,
        turns: change.state,
        trails: {},
        players: mapValues(state.players, (player) => ({
          ...player,
          resources: gain(player.resources, {
            ...balance.dailyIncome,
            gold:
              balance.dailyIncome.gold +
              townhallGold(state.towns[player.townId]!, balance.buildings),
          }),
        })),
        heroes: mapValues(state.heroes, (hero) =>
          renewMovement(
            hero,
            Math.max(
              1,
              balance.movementPerTurn +
                artifactModifiers(state, hero, rules).movement,
            ),
          ),
        ),
        towns: mapValues(state.towns, (town) => {
          const rested = { ...town, builtToday: false }
          return change.weekStarted
            ? growRecruits(rested, balance.recruitPoolWeeks.maximum)
            : rested
        }),
      }
    case 'limitReached':
      return endMatch(state, turnLimitResult(state))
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
