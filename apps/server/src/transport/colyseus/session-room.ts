import { StateView } from '@colyseus/schema'
import type {
  CommandMessageName,
  ConnectionReplacedCloseCode,
  GameRoomName,
} from '@heroes/shared'
import {
  ClientState,
  ErrorCode,
  Room,
  ServerError,
  type Client,
} from 'colyseus'
import {
  GameSession,
  type Delivery,
  type GameSessionOptions,
} from '../../application/game/index.js'
import { PlayerViewSchema, RoomStateSchema } from './room-state.js'
import { suppressEmptyPatches } from './suppress-empty-patches.js'
import { writePlayerView, writePublicState } from './write-room-state.js'

export const gameRoomName: GameRoomName = 'game'
const commandMessage: CommandMessageName = 'command'
const connectionReplaced: ConnectionReplacedCloseCode = 4100

export interface SessionRoomContext {
  session: GameSessionOptions
  /** How often the room looks at the clock, in real milliseconds. */
  pollIntervalMs: number
  /** Creates the room for the next match. */
  openLobby: () => Promise<void>
}

/** Connects one GameSession to Colyseus; it decides nothing about the game. */
export abstract class SessionRoom extends Room<{ state: RoomStateSchema }> {
  protected abstract readonly context: SessionRoomContext

  override state = new RoomStateSchema()
  /** The server owns the room, so it must survive while nobody is in it. */
  override autoDispose = false
  /** Patches are sent by `synchronize`, so that a message follows its state change. */
  override patchRate = null
  /**
   * Seconds in which a device must connect after it was given a place. An
   * unused place delays a shutdown for as long.
   */
  override seatReservationTimeout = 5
  /** Far above what a person can do; a faster client is disconnected. */
  override maxMessagesPerSecond = 30

  private game!: GameSession
  private closing: Promise<void> | null = null

  override onCreate(): void {
    this.game = new GameSession(this.context.session)
    writePublicState(this.state, this.game.publicState)

    this.onMessage(commandMessage, (client, payload: unknown) => {
      this.publish(this.game.receive(client.sessionId, payload))
    })
    // Colyseus disconnects the sender of a message that nobody handles.
    this.onMessage('*', () => undefined)
    this.setTimestep(
      () => this.publish(this.game.tick()),
      this.context.pollIntervalMs,
    )
  }

  /**
   * Admission happens here and not in `onAuth`: a client that vanishes between
   * the two is never reported to `onLeave`, which would leak its seat. A client
   * refused here has not received any state yet, either.
   */
  override onJoin(client: Client, options?: unknown): void {
    suppressEmptyPatches(client)
    const admission = this.game.admit(client.sessionId, options)
    if (!admission.ok) {
      throw new ServerError(ErrorCode.AUTH_FAILED, admission.violation.code)
    }

    const { resumeToken, replacedConnectionId } = admission.value
    client.reconnectionToken = resumeToken
    if (replacedConnectionId !== null) this.replace(replacedConnectionId)
    this.publish([])
  }

  override onLeave(client: Client): void {
    hidePrivateView(client)
    this.game.drop(client.sessionId)
    this.publish([])
  }

  private replace(connectionId: string): void {
    const client = this.clients.get(connectionId)
    if (client === undefined) return
    hidePrivateView(client)
    client.leave(connectionReplaced)
  }

  /**
   * Shows the current game to the clients. The result of a match waits until
   * the next lobby is open, so nobody can look for a lobby that is not there.
   */
  private publish(deliveries: Delivery[]): void {
    if (this.game.phase !== 'ended') {
      this.synchronize(deliveries)
      return
    }
    this.closing ??= this.closeToNewcomers()
    void this.closing.then(() => this.synchronize(deliveries))
  }

  /** The room stays only for the players who are still reading the result. */
  private async closeToNewcomers(): Promise<void> {
    try {
      await this.context.openLobby()
    } catch (error) {
      this.context.session.log.failure('opening the next lobby', error)
    }
    // Not `lock()`: a locked room would refuse a late token without a code.
    await this.setPrivate()
    this.autoDispose = true
  }

  private synchronize(deliveries: Delivery[]): void {
    writePublicState(this.state, this.game.publicState)
    this.writePrivateViews()
    this.broadcastPatch()
    for (const { connectionId, message } of deliveries) {
      this.clients.get(connectionId)?.send(message.type, message)
    }
  }

  private writePrivateViews(): void {
    const views = [this.game.viewOf(0), this.game.viewOf(1)] as const
    if (views[0] === undefined || views[1] === undefined) return

    // Both slots appear together, at a moment that both players know about.
    this.state.playerView0 ??= new PlayerViewSchema()
    this.state.playerView1 ??= new PlayerViewSchema()
    const slots = [this.state.playerView0, this.state.playerView1] as const
    writePlayerView(slots[0], views[0])
    writePlayerView(slots[1], views[1])

    for (const client of this.clients) {
      const seat = this.game.seatOf(client.sessionId)
      if (seat !== undefined && client.view === undefined) {
        client.view = new StateView()
        client.view.add(slots[seat])
        // The full state that answers the acknowledgement of a join contains
        // this view already. Colyseus would still send the queued additions
        // with the next patch, and an addition at a used index of `tiles`
        // inserts an element there when its value has changed since.
        if (client.state !== ClientState.JOINED) client.view.changes.clear()
      }
    }
  }
}

/** Leaves the client with a view of nothing but the public state. */
function hidePrivateView(client: Client): void {
  client.view?.dispose()
  client.view = new StateView()
}
