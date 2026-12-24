import type { GameErrorCode } from '@heroes/shared'

export interface RuleViolation {
  code: GameErrorCode
  /** Shown to the player who sent the command; must not contain hidden data. */
  message: string
}

export type Result<T> =
  { ok: true; value: T } | { ok: false; violation: RuleViolation }

export function accept<T>(value: T): Result<T> {
  return { ok: true, value }
}

export function reject(code: GameErrorCode, message: string): Result<never> {
  return { ok: false, violation: { code, message } }
}
