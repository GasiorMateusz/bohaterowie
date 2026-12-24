import type { Coord } from '@heroes/shared'
import {
  advanceRoutes,
  executeCommand,
  type GameState,
  type MatchCommand,
  type MatchUpdate,
} from '../../application/match/index.js'
import { deepFreeze, testRules } from './match-fixture.js'

/** Fails the test when the command is rejected. */
export function execute(
  state: GameState,
  playerId: string,
  command: MatchCommand,
): GameState {
  const result = executeCommand(state, playerId, command, testRules)
  if (!result.ok) throw new Error(result.violation.message)
  return deepFreeze(result.value.state)
}

/** Orders a route for the owner of a hero from the fixture. */
export function move(
  state: GameState,
  heroId: string,
  route: Coord[],
): GameState {
  const owner = heroId.startsWith('a') ? 'a' : 'b'
  return execute(state, owner, { type: 'hero.move', heroId, path: route })
}

export function ready(state: GameState, playerId: string): GameState {
  return execute(state, playerId, { type: 'turn.ready' })
}

/** Both players end the turn; every route must have ended before. */
export function nextTurn(state: GameState): GameState {
  return ready(ready(state, 'a'), 'b')
}

/** One movement step, with the messages that it causes. */
export function tick(state: GameState, rules = testRules): MatchUpdate {
  return deepFreeze(advanceRoutes(state, rules))
}

export function advance(state: GameState, ticks = 1): GameState {
  let current = state
  for (let done = 0; done < ticks; done += 1) {
    current = tick(current).state
  }
  return current
}
