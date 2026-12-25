import type {
  ClientCommand,
  ClientCommandEnvelope,
  GamePhase,
  PlayerId,
  PublicRoomState,
  SeatIndex,
  ServerMessage,
} from '@heroes/shared'
import type { BalanceConfig } from '../../config/balance.js'
import {
  accept,
  reject,
  type Clock,
  type Result,
  type RuleViolation,
} from '../../kernel/index.js'
import {
  canStartMatch,
  createSession,
  disconnect,
  endMatch,
  hasExpiredSeat,
  join,
  resume,
  seatOfConnection,
  setLobbyReady,
  startMatch,
  type ConnectionId,
  type Seat,
  type Session,
} from '../../modules/session/index.js'
import type { GameState } from '../match/index.js'
import type { MatchEngine } from './match-engine.js'
import { parseEnvelope, type EnvelopeLimits } from './parse-envelope.js'
import { nextPlayerView, type SerializedPlayerView } from './player-view.js'
import { readFields } from './read-fields.js'
import { RequestHistory } from './request-history.js'
import type { CommandLogEntry, ServerLog } from './server-log.js'

export interface GameSessionOptions {
  balance: BalanceConfig
  clock: Clock
  engine: MatchEngine
  log: ServerLog
  createPlayerId: () => PlayerId
  /** Must be unpredictable: the token is all that a player needs to return. */
  createResumeToken: () => string
}

export interface Admission {
  resumeToken: string
  /** A connection that lost this seat and must now be closed. */
  replacedConnectionId: ConnectionId | null
}

/** A private message; players who are not connected get none. */
export interface Delivery {
  connectionId: ConnectionId
  message: ServerMessage
}

interface RunningMatch {
  state: GameState
  views: ReadonlyMap<PlayerId, SerializedPlayerView>
}

/** Everything that one step changes; it takes effect as a whole or not at all. */
interface Transition {
  session: Session
  match: RunningMatch | null
  messages: { playerId: PlayerId; message: ServerMessage }[]
}

const maxTokenLength = 128

/**
 * One lobby and the one match that it leads to, independent of the network
 * framework. The caller reports connections, messages, and the passing of time,
 * and afterwards reads the public state and the private views.
 */
export class GameSession {
  private session: Session = createSession()
  private match: RunningMatch | null = null
  private nextStepAt = 0
  private readonly histories = new Map<PlayerId, RequestHistory>()
  private readonly limits: EnvelopeLimits

  constructor(private readonly options: GameSessionOptions) {
    this.limits = { maxPathLength: options.balance.map.size ** 2 }
  }

  get phase(): GamePhase {
    return this.session.phase
  }

  get publicState(): PublicRoomState {
    const { phase, seats } = this.session
    return {
      phase,
      playerCount: seats.length,
      seats: seats.map((seat) => ({
        seat: seat.seat,
        connected: seat.connectionId !== null,
        ready:
          this.match === null
            ? seat.lobbyReady
            : (this.match.state.turns.ready[seat.playerId] ?? false),
      })),
    }
  }

  /** Undefined for a connection without a seat, such as a replaced one. */
  seatOf(connectionId: ConnectionId): SeatIndex | undefined {
    return seatOfConnection(this.session, connectionId)?.seat
  }

  /** Undefined until a match starts. */
  viewOf(seat: SeatIndex): SerializedPlayerView | undefined {
    const player = this.session.seats.find((other) => other.seat === seat)
    return player && this.match?.views.get(player.playerId)
  }

  /** Takes a free seat or, with a token, returns to an occupied one. */
  admit(connectionId: ConnectionId, joinOptions: unknown): Result<Admission> {
    const resumeToken = readResumeToken(joinOptions)
    if (resumeToken === 'malformed') {
      return reject('PLAYER_NOT_FOUND', 'The resume token is malformed')
    }

    if (resumeToken !== undefined) {
      const resumed = resume(this.session, {
        resumeToken: resumeToken.value,
        connectionId,
        now: this.options.clock.now(),
      })
      if (!resumed.ok) return resumed
      const { session, seat, replacedConnectionId } = resumed.value
      this.session = session
      return accept({ resumeToken: seat.resumeToken, replacedConnectionId })
    }

    const joined = join(this.session, {
      playerId: this.options.createPlayerId(),
      resumeToken: this.options.createResumeToken(),
      connectionId,
    })
    if (!joined.ok) return joined
    this.session = joined.value.session
    return accept({
      resumeToken: joined.value.seat.resumeToken,
      replacedConnectionId: null,
    })
  }

  /** Has no effect for a connection without a seat. */
  drop(connectionId: ConnectionId): void {
    const seat = seatOfConnection(this.session, connectionId)
    if (seat === undefined) return
    this.session = disconnect(this.session, connectionId, {
      now: this.options.clock.now(),
      reconnectWindowMs: this.options.balance.reconnectWindowMs,
    })
    if (this.phase === 'lobby') this.histories.delete(seat.playerId)
  }

  /** Decides on a command; a connection without a seat gets no answer. */
  receive(connectionId: ConnectionId, payload: unknown): Delivery[] {
    const seat = seatOfConnection(this.session, connectionId)
    if (seat === undefined) return []

    const parsed = parseEnvelope(payload, this.limits)
    if (!parsed.ok) {
      const violation: RuleViolation = {
        code: 'INVALID_REQUEST',
        message: 'The request is malformed',
      }
      this.record(seat, parsed.requestId, null, violation.code)
      return this.refuse(seat, parsed.requestId, violation)
    }

    const { requestId, command } = parsed.envelope
    // A preview changes nothing, so it is answered afresh each time and is not
    // kept in the request history, where a repeated id would get no answer.
    if (command.type === 'hero.previewRoute') {
      return this.answerPreview(seat, requestId, command)
    }
    const history = this.historyOf(seat.playerId)
    const earlier = history.find(requestId, command)
    if (earlier === 'REUSED') {
      this.record(seat, requestId, command, 'REQUEST_ID_REUSED')
      return this.refuse(seat, requestId, {
        code: 'REQUEST_ID_REUSED',
        message: 'This request id belongs to another command',
      })
    }
    if (earlier !== undefined) {
      this.record(seat, requestId, command, 'REPEATED')
      return earlier.rejection === null
        ? []
        : this.refuse(seat, requestId, earlier.rejection)
    }

    const decision = this.decide(seat, parsed.envelope)
    const rejection = decision.ok ? null : decision.violation
    history.remember(requestId, command, rejection)
    this.record(seat, requestId, command, rejection?.code ?? 'ACCEPTED')
    return decision.ok
      ? this.commit(decision.value)
      : this.refuse(seat, requestId, decision.violation)
  }

  /** Ends a match whose reconnect window ran out; otherwise moves the heroes. */
  tick(): Delivery[] {
    if (this.match === null || this.phase !== 'active') return []
    const { clock, engine, log } = this.options
    const now = clock.now()
    const { state } = this.match
    try {
      if (hasExpiredSeat(this.session, now)) {
        const ended = engine.endByDisconnect(state)
        return this.commit(this.follow(this.session, ended))
      }

      if (now < this.nextStepAt) return []
      this.scheduleNextStep(now)
      const update = engine.advance(state)
      return update.state === state
        ? []
        : this.commit(this.follow(this.session, update.state, update.messages))
    } catch (error) {
      log.failure('advancing the match', error)
      return []
    }
  }

  private decide(
    seat: Seat,
    { command, expectedViewVersion }: ClientCommandEnvelope,
  ): Result<Transition> {
    const currentVersion = this.viewVersionOf(seat.playerId)
    if (expectedViewVersion > currentVersion) {
      return reject('INVALID_REQUEST', 'The view version does not exist yet')
    }
    try {
      const outcome = this.execute(seat.playerId, command)
      return !outcome.ok && expectedViewVersion < currentVersion
        ? reject('STALE_STATE', 'The game has changed since this decision')
        : outcome
    } catch (error) {
      this.options.log.failure(`executing ${command.type}`, error)
      return reject('INTERNAL_ERROR', 'The server could not run this command')
    }
  }

  private execute(
    playerId: PlayerId,
    command: ClientCommand,
  ): Result<Transition> {
    const { engine } = this.options
    if (command.type === 'lobby.ready') {
      const session = setLobbyReady(this.session, playerId, command.ready)
      if (!session.ok) return session
      return accept(
        canStartMatch(session.value)
          ? this.start(session.value)
          : { session: session.value, match: null, messages: [] },
      )
    }

    if (this.match === null || this.phase !== 'active') {
      return reject('INVALID_PHASE', 'No match is running')
    }
    const update = engine.execute(this.match.state, playerId, command)
    if (!update.ok) return update
    const { state, messages } = update.value
    return accept(this.follow(this.session, state, messages))
  }

  private start(lobby: Session): Transition {
    const [first, second] = lobby.seats
    if (first === undefined || second === undefined) {
      throw new Error('A match needs two players')
    }
    const state = this.options.engine.start([first.playerId, second.playerId])
    return this.follow(startMatch(lobby), state)
  }

  /** The transition to a new match state, with a new view for each player. */
  private follow(
    session: Session,
    state: GameState,
    messages: Transition['messages'] = [],
  ): Transition {
    const views = new Map<PlayerId, SerializedPlayerView>()
    const endings: Transition['messages'] = []
    for (const { playerId } of session.seats) {
      const projection = this.options.engine.project(state, playerId)
      const previous = this.match?.views.get(playerId)
      views.set(playerId, nextPlayerView(previous, projection))
      if (projection.result) {
        endings.push({
          playerId,
          message: { type: 'match.ended', result: projection.result },
        })
      }
    }
    return {
      session: state.phase === 'ended' ? endMatch(session) : session,
      match: { state, views },
      messages: [...messages, ...endings],
    }
  }

  private commit({ session, match, messages }: Transition): Delivery[] {
    if (this.match === null && match !== null) {
      this.nextStepAt =
        this.options.clock.now() + this.options.balance.stepIntervalMs
    }
    this.session = session
    this.match = match
    return messages.flatMap(({ playerId, message }) => {
      const recipient = session.seats.find((seat) => seat.playerId === playerId)
      return recipient === undefined || recipient.connectionId === null
        ? []
        : [{ connectionId: recipient.connectionId, message }]
    })
  }

  /** Keeps the rhythm, but never catches up on steps that a delay skipped. */
  private scheduleNextStep(now: number): void {
    const { stepIntervalMs } = this.options.balance
    const onTime = this.nextStepAt + stepIntervalMs
    this.nextStepAt = onTime > now ? onTime : now + stepIntervalMs
  }

  /** Answers a route preview to the requester only; a rejection changes nothing. */
  private answerPreview(
    seat: Seat,
    requestId: string,
    command: Extract<ClientCommand, { type: 'hero.previewRoute' }>,
  ): Delivery[] {
    if (this.match === null || this.phase !== 'active') {
      return this.refuse(seat, requestId, {
        code: 'INVALID_PHASE',
        message: 'No match is running',
      })
    }
    const outcome = this.options.engine.preview(
      this.match.state,
      seat.playerId,
      command,
    )
    if (!outcome.ok) {
      return this.refuse(seat, requestId, outcome.violation)
    }
    if (seat.connectionId === null) return []
    return [
      {
        connectionId: seat.connectionId,
        message: { type: 'route.preview', requestId, ...outcome.value },
      },
    ]
  }

  private refuse(
    seat: Seat,
    requestId: string,
    { code, message }: RuleViolation,
  ): Delivery[] {
    if (seat.connectionId === null) return []
    const currentViewVersion = this.viewVersionOf(seat.playerId)
    return [
      {
        connectionId: seat.connectionId,
        message: {
          type: 'command.rejected',
          requestId,
          error: { code, message, requestId, currentViewVersion },
        },
      },
    ]
  }

  private record(
    { playerId }: Seat,
    requestId: string,
    command: ClientCommand | null,
    decision: CommandLogEntry['decision'],
  ): void {
    this.options.log.command({
      requestId,
      playerId,
      turn: this.match?.state.turns.turn ?? null,
      command: command?.type ?? null,
      decision,
    })
  }

  private viewVersionOf(playerId: PlayerId): number {
    return this.match?.views.get(playerId)?.viewVersion ?? 0
  }

  private historyOf(playerId: PlayerId): RequestHistory {
    const known = this.histories.get(playerId)
    if (known !== undefined) return known
    const created = new RequestHistory()
    this.histories.set(playerId, created)
    return created
  }
}

/** Undefined when the newcomer asks for a free seat. */
function readResumeToken(
  joinOptions: unknown,
): { value: string } | 'malformed' | undefined {
  const token = readFields(joinOptions)?.resumeToken
  if (token === undefined) return undefined
  return typeof token === 'string' &&
    token.length > 0 &&
    token.length <= maxTokenLength
    ? { value: token }
    : 'malformed'
}
