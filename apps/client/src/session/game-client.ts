import type {
  ClientCommand,
  JoinRefusalCode,
  LocalSession,
  ServerMessage,
} from '@heroes/shared'
import {
  connectionReplacedCode,
  createRequestId,
  type GameConnection,
  type GameGateway,
  type LocalSessionStore,
} from '../network/index.js'
import {
  initialAppState,
  reduceAppState,
  type AppEvent,
  type AppState,
} from './app-state.js'
import { createStore, type ReadableStore } from './store.js'

export const retryDelayMs = 1_000
/**
 * The server starts its countdown only when it notices the lost connection, so
 * this client keeps trying a little longer than the official window.
 */
export const reconnectGraceMs = 15_000
/**
 * How long the server may need to notice a lost lobby connection. Until then,
 * our own former seat can make the lobby look full.
 */
export const seatReleaseMs = 15_000

export type SendResult = 'sent' | 'offline' | 'busy'

export type PreviewCommand = Extract<
  ClientCommand,
  { type: 'hero.previewRoute' }
>

/** What the UI may ask for. Results arrive only through the store. */
export interface GameControls {
  /** 'busy': an earlier command still waits for its confirmation. */
  send(command: ClientCommand): SendResult
  /**
   * Asks the server for a route. It changes nothing, so it may be sent while a
   * command is pending. Returns the request id, or null when offline.
   */
  requestPreview(command: PreviewCommand): string | null
  /** After a refusal. */
  tryAgain(): void
  /** After another tab or device took over the seat. */
  takeSeatBack(): void
  /** After the end of a match. */
  returnToLobby(): void
  dismissRejection(): void
  dismissCombat(): void
  dismissBattleResult(): void
}

export interface GameClientOptions {
  gateway: GameGateway
  sessions: LocalSessionStore
  reconnectWindowMs: number
}

type Goal =
  /**
   * Until `seatFreeAt`, a full lobby may still contain our own former seat. If
   * the match starts with it, only the `former` session leads back.
   */
  | { kind: 'join'; seatFreeAt: number; former: LocalSession | null }
  /** Without `giveUpAt` there is no match on screen, so there is no hurry. */
  | {
      kind: 'resume'
      session: LocalSession
      giveUpAt: number | null
      seatFreeAt: number
    }

/** Owns the connection and turns everything that happens to it into state. */
export class GameClient implements GameControls {
  readonly #store = createStore<AppState, AppEvent>(
    reduceAppState,
    initialAppState,
  )
  readonly #options: GameClientOptions
  #connection: GameConnection | null = null
  #session: LocalSession | null = null
  #scheduled: { timer: ReturnType<typeof setTimeout>; goal: Goal } | null = null

  constructor(options: GameClientOptions) {
    this.#options = options
  }

  get store(): ReadableStore<AppState> {
    return this.#store
  }

  start(): void {
    const session = this.#options.sessions.load()
    if (session === null) this.#joinAfresh()
    else this.#resumeWithoutMatch(session)
  }

  send(command: ClientCommand): SendResult {
    const { status, view, pending } = this.#store.getState()
    const connection = this.#connection
    if (
      connection === null ||
      !connection.isOpen ||
      (status.kind !== 'lobby' && status.kind !== 'match')
    ) {
      return 'offline'
    }
    if (pending !== null) return 'busy'

    const requestId = createRequestId()
    const viewVersion = view?.viewVersion ?? 0
    connection.send({ requestId, expectedViewVersion: viewVersion, command })
    this.#store.dispatch({
      type: 'commandSent',
      pending: { requestId, command, viewVersion },
    })
    return 'sent'
  }

  requestPreview(command: PreviewCommand): string | null {
    const { status, view } = this.#store.getState()
    const connection = this.#connection
    if (connection === null || !connection.isOpen || status.kind !== 'match') {
      return null
    }
    const requestId = createRequestId()
    // A refusal of an earlier request is no longer about what is on screen.
    this.#store.dispatch({ type: 'rejectionDismissed' })
    connection.send({
      requestId,
      expectedViewVersion: view?.viewVersion ?? 0,
      command,
    })
    return requestId
  }

  /** Call when the network or the page comes back. */
  checkConnection(): void {
    if (this.#scheduled !== null) {
      const { timer, goal } = this.#scheduled
      clearTimeout(timer)
      void this.#pursue(goal)
      return
    }
    this.#connection?.checkHealth()
  }

  tryAgain(): void {
    if (this.#store.getState().status.kind === 'refused') this.#joinAfresh()
  }

  takeSeatBack(): void {
    if (
      this.#store.getState().status.kind === 'replaced' &&
      this.#session !== null
    ) {
      this.#resumeWithoutMatch(this.#session)
    }
  }

  returnToLobby(): void {
    if (this.#store.getState().status.kind !== 'ended') return
    const previous = this.#connection
    this.#connection = null
    previous?.leave()
    this.#joinAfresh()
  }

  dismissRejection(): void {
    this.#store.dispatch({ type: 'rejectionDismissed' })
  }

  dismissCombat(): void {
    this.#store.dispatch({ type: 'combatDismissed' })
  }

  dismissBattleResult(): void {
    this.#store.dispatch({ type: 'battleResultDismissed' })
  }

  #joinAfresh(): void {
    this.#store.dispatch({ type: 'connecting', resuming: false })
    void this.#pursue({ kind: 'join', seatFreeAt: 0, former: null })
  }

  #resumeWithoutMatch(session: LocalSession): void {
    this.#store.dispatch({ type: 'connecting', resuming: true })
    void this.#pursue({
      kind: 'resume',
      session,
      giveUpAt: null,
      seatFreeAt: Date.now() + seatReleaseMs,
    })
  }

  /** Only one attempt runs at a time; the next one starts from its result. */
  async #pursue(goal: Goal): Promise<void> {
    this.#scheduled = null
    const result = await this.#options.gateway.connect(
      goal.kind === 'join'
        ? { kind: 'join' }
        : { kind: 'resume', session: goal.session },
    )
    switch (result.kind) {
      case 'connected':
        this.#adopt(result.connection)
        return
      case 'refused':
        this.#handleRefusal(goal, result.code)
        return
      case 'unreachable':
        this.#handleUnreachable(goal)
    }
  }

  #adopt(connection: GameConnection): void {
    this.#connection = connection
    this.#session = connection.session
    this.#options.sessions.save(connection.session)
    this.#store.dispatch({ type: 'joined' })

    // An old connection can still deliver events after a new one replaced it.
    const ifCurrent = (action: () => void) => {
      if (this.#connection === connection) action()
    }
    connection.listen({
      onState: (state) =>
        ifCurrent(() => {
          this.#store.dispatch({ type: 'synchronized', state })
          this.#forgetEndedMatch()
        }),
      onMessage: (message) => ifCurrent(() => this.#handleMessage(message)),
      onClose: (code) => ifCurrent(() => this.#handleClose(code)),
    })
  }

  #handleMessage(message: ServerMessage): void {
    switch (message.type) {
      case 'command.rejected':
        this.#store.dispatch({
          type: 'commandRejected',
          error: { ...message.error, requestId: message.requestId },
        })
        return
      case 'combat.resolved':
        this.#store.dispatch({ type: 'combatResolved', combat: message })
        return
      case 'battle.ended':
        this.#store.dispatch({ type: 'battleEnded', battle: message })
        return
      case 'route.preview':
        this.#store.dispatch({ type: 'routePreviewed', preview: message })
        return
      case 'battle.dropped':
        this.#store.dispatch({
          type: 'battleDropped',
          reason: message.reason,
        })
        return
      case 'match.startFailed':
        this.#store.dispatch({ type: 'matchStartFailed' })
        return
      case 'match.ended':
        this.#store.dispatch({ type: 'matchEnded', result: message.result })
        this.#forgetEndedMatch()
    }
  }

  #handleClose(code: number): void {
    this.#connection = null
    const { status, room, view } = this.#store.getState()
    if (status.kind === 'ended') return
    if (code === connectionReplacedCode) {
      // Reconnecting would take the seat back, and two tabs would fight for it.
      this.#store.dispatch({ type: 'replaced' })
      return
    }

    const session = this.#session
    if (session === null) throw new Error('A connection had no session')
    const now = Date.now()
    if (view !== null || (room !== null && room.phase !== 'lobby')) {
      this.#store.dispatch({ type: 'connectionLost' })
      const giveUpAt = now + this.#options.reconnectWindowMs + reconnectGraceMs
      this.#schedule({ kind: 'resume', session, giveUpAt, seatFreeAt: 0 })
      return
    }

    // The match may have started just before the connection broke, so the old
    // seat is tried first. In a lobby, the server refuses and we join afresh.
    this.#store.dispatch({ type: 'connecting', resuming: false })
    this.#schedule({
      kind: 'resume',
      session,
      giveUpAt: null,
      seatFreeAt: now + seatReleaseMs,
    })
  }

  #handleRefusal(goal: Goal, code: JoinRefusalCode): void {
    if (goal.kind === 'resume') {
      const { session, giveUpAt, seatFreeAt } = goal
      if (
        giveUpAt === null &&
        code === 'PLAYER_NOT_FOUND' &&
        Date.now() < seatFreeAt
      ) {
        // The room still exists. In its lobby, the token is not valid yet.
        this.#store.dispatch({ type: 'connecting', resuming: false })
        void this.#pursue({ kind: 'join', seatFreeAt, former: session })
        return
      }
      this.#options.sessions.clear()
      if (giveUpAt === null) this.#joinAfresh()
      else this.#store.dispatch({ type: 'matchEnded', result: null })
      return
    }
    // The other codes mean that the server is between two rooms.
    if (code !== 'MATCH_FULL') {
      this.#schedule(goal)
      return
    }
    const { former, seatFreeAt } = goal
    if (former !== null) {
      this.#schedule({
        kind: 'resume',
        session: former,
        giveUpAt: null,
        seatFreeAt,
      })
      return
    }
    this.#store.dispatch({ type: 'refused', code })
  }

  #handleUnreachable(goal: Goal): void {
    if (
      goal.kind === 'resume' &&
      goal.giveUpAt !== null &&
      Date.now() >= goal.giveUpAt
    ) {
      this.#options.sessions.clear()
      this.#store.dispatch({ type: 'matchEnded', result: null })
      return
    }
    this.#store.dispatch({ type: 'unreachable' })
    this.#schedule(goal)
  }

  #schedule(goal: Goal): void {
    const timer = setTimeout(() => void this.#pursue(goal), retryDelayMs)
    this.#scheduled = { timer, goal }
  }

  /** The resume token stops working when the match ends. */
  #forgetEndedMatch(): void {
    if (this.#store.getState().status.kind === 'ended') {
      this.#options.sessions.clear()
    }
  }
}
