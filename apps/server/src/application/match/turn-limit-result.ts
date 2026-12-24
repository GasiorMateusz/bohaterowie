import type { MatchResult } from '@heroes/shared'
import { countUnits } from '../../modules/heroes/index.js'
import type { GameState, MatchPlayer } from './game-state.js'
import { heroesOf, townOf } from './state-access.js'

/** The higher score wins after the last turn; equal scores are a draw. */
export function turnLimitResult(state: GameState): MatchResult {
  const scores = Object.values(state.players).map(
    (player) => [player.id, scoreOf(state, player)] as const,
  )
  const best = Math.max(...scores.map(([, score]) => score))
  const leaders = scores.filter(([, score]) => score === best)
  const [leader] = leaders
  return {
    winnerId: leaders.length === 1 && leader ? leader[0] : null,
    reason: 'turn_limit',
    scoreByPlayer: Object.fromEntries(scores),
  }
}

/** Gold, Wood, and units on the board; recruits still in the pool are not. */
function scoreOf(state: GameState, player: MatchPlayer): number {
  const { gold, wood } = player.resources
  const armies = [
    townOf(state, player).garrison,
    ...heroesOf(state, player)
      .filter(({ status }) => status === 'active')
      .map(({ army }) => army),
  ]
  return armies.reduce((sum, army) => sum + countUnits(army), gold + wood)
}
