export type GameErrorCode =
  | 'INVALID_REQUEST'
  | 'INVALID_PATH'
  | 'MATCH_NOT_FOUND'
  | 'PLAYER_NOT_FOUND'
  | 'MATCH_FULL'
  | 'STALE_STATE'
  | 'PLAYER_READY'
  | 'INVALID_PHASE'
  | 'REQUEST_ID_REUSED'
  | 'INSUFFICIENT_MOVEMENT'
  | 'ILLEGAL_ACTION'
  | 'INSUFFICIENT_RESOURCES'
  | 'HERO_LIMIT'
  | 'TOWN_OCCUPIED'
  | 'INVENTORY_FULL'
  | 'INTERNAL_ERROR'

export interface GameError {
  code: GameErrorCode
  message: string
  requestId: string
  currentViewVersion?: number
}
