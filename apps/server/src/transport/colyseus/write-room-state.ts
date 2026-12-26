import type { PublicRoomState } from '@heroes/shared'
import type { SerializedPlayerView } from '../../application/game/index.js'
import {
  SeatSchema,
  type PlayerViewSchema,
  type RoomStateSchema,
} from './room-state.js'

/*
 * Colyseus ignores an assignment of an equal value to a schema field, so only
 * real changes are sent. Elements of an array are compared here.
 */

export function writePublicState(
  target: RoomStateSchema,
  { phase, playerCount, seats, settings, settingsRevision }: PublicRoomState,
): void {
  target.phase = phase
  target.playerCount = playerCount
  target.settings = JSON.stringify(settings)
  target.settingsRevision = settingsRevision
  seats.forEach((seat, index) => {
    const entry = target.seats[index]
    if (entry === undefined) {
      target.seats.push(new SeatSchema().assign(seat))
    } else {
      entry.assign(seat)
    }
  })
  while (target.seats.length > seats.length) target.seats.pop()
}

export function writePlayerView(
  target: PlayerViewSchema,
  view: SerializedPlayerView,
): void {
  target.matchId = view.matchId
  target.phase = view.phase
  target.turn = view.turn
  target.week = view.week
  target.viewVersion = view.viewVersion
  target.ownPlayer = view.ownPlayer
  target.visibleEnemies = view.visibleEnemies
  target.result = view.result
  target.battle = view.battle
  view.tiles.forEach((tile, index) => {
    if (target.tiles[index] !== tile) target.tiles[index] = tile
  })
}
