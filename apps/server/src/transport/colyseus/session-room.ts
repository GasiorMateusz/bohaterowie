import type { GameRoomName } from '@heroes/shared'
import { Room, type Client } from 'colyseus'
import { RoomStateSchema } from './room-state.js'
import { suppressEmptyPatches } from './suppress-empty-patches.js'

export const gameRoomName: GameRoomName = 'game'

export class SessionRoom extends Room<{ state: RoomStateSchema }> {
  override state = new RoomStateSchema()
  /** The server owns the room, so it must survive while nobody is in it. */
  override autoDispose = false

  override onCreate(): void {
    this.state.phase = 'lobby'
    this.state.playerCount = 0
  }

  override onJoin(client: Client): void {
    suppressEmptyPatches(client)
    this.state.playerCount = this.clients.length
  }

  override onLeave(): void {
    this.state.playerCount = this.clients.length
  }
}
