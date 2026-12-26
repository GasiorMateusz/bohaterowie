import type { MatchSettings, PublicRoomState } from '@heroes/shared'
import type {
  BalanceConfig,
  UnitBalance,
} from '../../../server/src/config/balance.js'
import type { matchSettingLimits } from '../../../server/src/config/match-settings.js'

/** Replaced at build time; see `define` in vite.config.ts. */
declare const __BALANCE__: BalanceConfig

/** For labels, prices, and limits in the UI only; the server decides. */
export const displayBalance: BalanceConfig = __BALANCE__

declare const __MATCH_SETTINGS__: {
  limits: typeof matchSettingLimits
  defaults: MatchSettings
}

/** What the lobby shows about the settings; the server decides. */
export const displayMatchSettings = __MATCH_SETTINGS__

/** The balance for the in-game screens: the match may differ from the default. */
export function matchDisplayBalance(
  room: PublicRoomState | null,
): BalanceConfig {
  if (room === null) return displayBalance
  const { turnLimit, turnsPerWeek, movementPerTurn, dailyIncome } =
    room.settings
  return {
    ...displayBalance,
    turnLimit,
    turnsPerWeek,
    movementPerTurn,
    dailyIncome,
  }
}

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
