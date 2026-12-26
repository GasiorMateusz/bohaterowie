export {
  hexDistance,
  isInBounds,
  neighbours,
  sameHex,
  type HexCoord,
} from './hex-geometry.js'
export { isPassable, type Battlefield } from './battlefield.js'
export { occupiedBy } from './battle-state.js'
export {
  generateBattlefield,
  type GeneratedBattlefield,
  type StartHexes,
} from './generate-battlefield.js'
export { act, type StackAction, type StackCommand } from './actions.js'
export { advanceBattle } from './advance-battle.js'
export { isValidPath, pathNextTo, reachableHexes } from './movement.js'
export { strikeDamage, type StrikeRules } from './damage.js'
export { createBattle, type BattleRules } from './battle.js'
export {
  createStack,
  damageStack,
  effectiveProfile,
  type BattleSide,
  type BattleStack,
  type StackRoute,
  type UnitCombatProfile,
} from './stack.js'
export {
  actableStacks,
  advanceSchedule,
  initiativeOf,
  startSchedule,
  type Schedule,
} from './initiative.js'
export type {
  Battle,
  BattleAttacker,
  BattleDefender,
  BattleResult,
} from './battle.js'
export type { Profiles } from './battle-state.js'
