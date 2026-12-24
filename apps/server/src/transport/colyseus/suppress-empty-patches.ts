import { Protocol, type Client } from 'colyseus'

/**
 * Colyseus sends a state patch to every client whenever any part of the state
 * changes. If the change is hidden from a client, its patch has no content, yet
 * its arrival still reveals that the opponent did something. Such frames are
 * dropped here. Call this once for each client, before it can receive patches.
 */
export function suppressEmptyPatches(client: Client): void {
  const send = client.raw.bind(client)
  client.raw = (data, options, callback) => {
    if (data.length === 1 && data[0] === Protocol.ROOM_STATE_PATCH) return
    send(data, options, callback)
  }
}
