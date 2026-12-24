import type {
  ClientCommandEnvelope,
  ClientSynchronizedState,
  LocalSession,
  ServerMessage,
} from '@heroes/shared'
import type {
  ConnectionEvents,
  ConnectRequest,
  ConnectResult,
  GameConnection,
  GameGateway,
} from '../network/index.js'

export interface FakeAttempt {
  readonly request: ConnectRequest
  settle(result: ConnectResult): void
}

/** Stands in for the server in tests and in the fixture mode. */
export class FakeGateway implements GameGateway {
  readonly attempts: FakeAttempt[] = []

  connect(request: ConnectRequest): Promise<ConnectResult> {
    return new Promise((settle) => {
      this.attempts.push({ request, settle })
    })
  }
}

export class FakeConnection implements GameConnection {
  readonly session: LocalSession
  readonly sent: ClientCommandEnvelope[] = []
  isOpen = true
  hasLeft = false
  healthChecks = 0
  onSend: ((envelope: ClientCommandEnvelope) => void) | null = null
  #events: ConnectionEvents | null = null

  constructor(name: string) {
    this.session = {
      sessionId: `session-${name}`,
      roomId: `room-${name}`,
      resumeToken: `token-${name}`,
    }
  }

  listen(events: ConnectionEvents): void {
    this.#events = events
  }

  send(envelope: ClientCommandEnvelope): void {
    this.sent.push(envelope)
    this.onSend?.(envelope)
  }

  checkHealth(): void {
    this.healthChecks += 1
  }

  leave(): void {
    this.hasLeft = true
  }

  receiveState(state: ClientSynchronizedState): void {
    this.#listener().onState(state)
  }

  receiveMessage(message: ServerMessage): void {
    this.#listener().onMessage(message)
  }

  close(code: number): void {
    this.isOpen = false
    this.#listener().onClose(code)
  }

  #listener(): ConnectionEvents {
    if (this.#events === null) throw new Error('Nobody listens yet')
    return this.#events
  }
}
