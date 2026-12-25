import type { GamePhase, MatchId } from '@heroes/shared'
import type { PlayerProjection } from '../match/index.js'

/**
 * One player's view in the form in which it is synchronized: see WirePlayerView
 * in @heroes/shared. Never mutated.
 */
export interface SerializedPlayerView {
  matchId: MatchId
  phase: GamePhase
  turn: number
  week: number
  viewVersion: number
  tiles: readonly string[]
  ownPlayer: string
  visibleEnemies: string
  /** An empty string until the match ends. */
  result: string
  /** JSON-encoded BattleView; an empty string without a battle. */
  battle: string
}

/**
 * Raises the version only when the player can see a difference. Otherwise
 * returns the previous view itself, so a hidden change leaves no trace.
 */
export function nextPlayerView(
  previous: SerializedPlayerView | undefined,
  projection: PlayerProjection,
): SerializedPlayerView {
  const next: SerializedPlayerView = {
    matchId: projection.matchId,
    phase: projection.phase,
    turn: projection.turn,
    week: projection.week,
    viewVersion: (previous?.viewVersion ?? 0) + 1,
    tiles: projection.tiles.map((tile) => JSON.stringify(tile)),
    ownPlayer: JSON.stringify(projection.ownPlayer),
    visibleEnemies: JSON.stringify(projection.visibleEnemies),
    result: projection.result ? JSON.stringify(projection.result) : '',
    battle: projection.battle ? JSON.stringify(projection.battle) : '',
  }
  return previous !== undefined && looksTheSame(previous, next)
    ? previous
    : next
}

function looksTheSame(
  a: SerializedPlayerView,
  b: SerializedPlayerView,
): boolean {
  return (
    a.matchId === b.matchId &&
    a.phase === b.phase &&
    a.turn === b.turn &&
    a.week === b.week &&
    a.ownPlayer === b.ownPlayer &&
    a.visibleEnemies === b.visibleEnemies &&
    a.result === b.result &&
    a.battle === b.battle &&
    a.tiles.length === b.tiles.length &&
    a.tiles.every((tile, index) => tile === b.tiles[index])
  )
}
