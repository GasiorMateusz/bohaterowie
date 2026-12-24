import type {
  ClientCommandEnvelope,
  ClientSynchronizedState,
  ConnectionReplacedCloseCode,
  JoinRefusalCode,
  LocalSession,
  ServerMessage,
} from '@heroes/shared'

export const connectionReplacedCode: ConnectionReplacedCloseCode = 4100

export type ConnectRequest =
  { kind: 'join' } | { kind: 'resume'; session: LocalSession }

export type ConnectResult =
  | { kind: 'connected'; connection: GameConnection }
  /** The server answered no; asking again would not help. */
  | { kind: 'refused'; code: JoinRefusalCode }
  /** No usable answer: network failure, timeout, or a server that is starting. */
  | { kind: 'unreachable' }

export interface ConnectionEvents {
  onState(state: ClientSynchronizedState): void
  onMessage(message: ServerMessage): void
  /** Called at most once; nothing follows it. */
  onClose(code: number): void
}

export interface GameConnection {
  /** Stored by the caller to resume this seat later. */
  readonly session: LocalSession
  readonly isOpen: boolean
  /** Must be called in the same task that delivered the connection. */
  listen(events: ConnectionEvents): void
  send(envelope: ClientCommandEnvelope): void
  /** Finds out whether an apparently open connection still works. */
  checkHealth(): void
  leave(): void
}

export interface GameGateway {
  /** Always settles within a few seconds. */
  connect(request: ConnectRequest): Promise<ConnectResult>
}
