import type { ClientCommand, GameErrorCode, PlayerId } from '@heroes/shared'

export interface CommandLogEntry {
  /** Empty when the request was malformed and carried no usable id. */
  requestId: string
  playerId: PlayerId
  /** Null outside a match. */
  turn: number | null
  /** Null for a malformed request. */
  command: ClientCommand['type'] | null
  /** `REPEATED`: the request was already decided and had no second effect. */
  decision: 'ACCEPTED' | 'REPEATED' | GameErrorCode
}

/** For the server operator only; entries contain data hidden from players. */
export interface ServerLog {
  command(entry: CommandLogEntry): void
  failure(activity: string, error: unknown): void
}
