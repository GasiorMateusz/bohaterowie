export {
  hexDistance,
  isInBounds,
  neighbours,
  sameHex,
  type HexCoord,
} from './hex-geometry.js'
export { isPassable, type Battlefield } from './battlefield.js'
export {
  generateBattlefield,
  type GeneratedBattlefield,
  type StartHexes,
} from './generate-battlefield.js'
export {
  createStack,
  damageStack,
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
