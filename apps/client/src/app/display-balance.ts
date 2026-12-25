import type {
  BalanceConfig,
  UnitBalance,
} from '../../../server/src/config/balance.js'

/** Replaced at build time; see `define` in vite.config.ts. */
declare const __BALANCE__: BalanceConfig

/** For labels, prices, and limits in the UI only; the server decides. */
export const displayBalance: BalanceConfig = __BALANCE__

const unitBalances: Readonly<Record<string, UnitBalance | undefined>> =
  displayBalance.units

/**
 * Whether a unit shoots or strikes in melee, so that a tap builds the right
 * command. The server still checks every command against its own balance.
 */
export function attackTypeOf(
  unitTypeId: string,
): 'melee' | 'ranged' | undefined {
  return unitBalances[unitTypeId]?.battle.attackType
}

/** The battle stats of a unit type, for the details of a stack. */
export function unitBattleOf(
  unitTypeId: string,
): UnitBalance['battle'] | undefined {
  return unitBalances[unitTypeId]?.battle
}
