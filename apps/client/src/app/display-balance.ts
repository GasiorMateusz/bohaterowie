import type { BalanceConfig } from '../../../server/src/config/balance.js'

/** Replaced at build time; see `define` in vite.config.ts. */
declare const __BALANCE__: BalanceConfig

/** For labels, prices, and limits in the UI only; the server decides. */
export const displayBalance: BalanceConfig = __BALANCE__
