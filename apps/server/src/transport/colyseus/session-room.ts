import { Room } from 'colyseus'

export class SessionRoom extends Room {
  override maxClients = 2
}
