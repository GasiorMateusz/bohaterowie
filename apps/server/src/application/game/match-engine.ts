import type { PlayerId } from '@heroes/shared'
import type { Result } from '../../kernel/index.js'
import {
  advanceRoutes,
  createMatch,
  endByDisconnect,
  executeCommand,
  previewRoute,
  projectPlayer,
  type GameState,
  type MatchCommand,
  type MatchRules,
  type MatchUpdate,
  type PlayerProjection,
  type RoutePreview,
} from '../match/index.js'

/** The match rules as the game session uses them; tests can replace them. */
export interface MatchEngine {
  /** Players are given in seat order. Throws when no map can be generated. */
  start(playerIds: readonly [PlayerId, PlayerId]): GameState
  execute(
    state: GameState,
    playerId: PlayerId,
    command: MatchCommand,
  ): Result<MatchUpdate>
  /** Answers a route preview; changes no state. */
  preview(
    state: GameState,
    playerId: PlayerId,
    command: Extract<MatchCommand, { type: 'hero.previewRoute' }>,
  ): Result<RoutePreview>
  /** Returns the same state when nothing moved. */
  advance(state: GameState): MatchUpdate
  endByDisconnect(state: GameState): GameState
  project(state: GameState, playerId: PlayerId): PlayerProjection
}

export function createMatchEngine(
  rules: MatchRules & { createSeed: () => number },
): MatchEngine {
  return {
    start: (playerIds) =>
      createMatch(
        { matchId: rules.createId(), playerIds, firstSeed: rules.createSeed() },
        rules,
      ),
    execute: (state, playerId, command) =>
      executeCommand(state, playerId, command, rules),
    preview: (state, playerId, { heroId, target }) =>
      previewRoute(state, playerId, { heroId, target }, rules),
    advance: (state) => advanceRoutes(state, rules),
    endByDisconnect,
    project: (state, playerId) => projectPlayer(state, playerId, rules),
  }
}
