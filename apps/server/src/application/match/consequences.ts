/**
 * The match operations that a battle may call when it settles. The battle
 * application code imports only this file from the match, so that the match
 * never imports the battle back (plan decision 5).
 */
export { enterTile } from './enter-tile.js'
export { endMatch } from './end-match.js'
export { loseHero } from './lose-hero.js'
export { artifactModifiers } from './equipment.js'
export { retreatHero } from './retreat.js'
export {
  heroesOf,
  heroPositions,
  requireHero,
  requirePlayer,
  requireTown,
  townOf,
  updateHero,
  updatePlayer,
  updateTown,
} from './state-access.js'
export type { BattleTarget, GameState, WaitingBattle } from './game-state.js'
export type { MatchRules, MatchUpdate, PrivateMessage } from './match-types.js'
