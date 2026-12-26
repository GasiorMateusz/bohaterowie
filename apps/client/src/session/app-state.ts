import type {
  BattleDropReason,
  BattleEndedMessage,
  ClientCommand,
  ClientSynchronizedState,
  CombatResolvedMessage,
  GameError,
  JoinRefusalCode,
  MatchResult,
  PlayerView,
  PublicRoomState,
  RoutePreviewMessage,
} from '@heroes/shared'

export type AppStatus =
  /** No seat yet. `resuming`: trying to return to an earlier match. */
  | { kind: 'connecting'; resuming: boolean; unreachable: boolean }
  | { kind: 'refused'; code: JoinRefusalCode }
  | { kind: 'lobby' }
  | { kind: 'match' }
  /** The connection was lost during a match; the last view stays visible. */
  | { kind: 'reconnecting' }
  /** Another tab or device continues with this seat. */
  | { kind: 'replaced' }
  /** Null: this client could not return in time and does not know the result. */
  | { kind: 'ended'; result: MatchResult | null }

export interface PendingCommand {
  requestId: string
  command: ClientCommand
  /** The view version when the command was sent; 0 without a view. */
  viewVersion: number
}

/**
 * Everything the UI displays. `room` and `view` hold only what the server
 * confirmed; a command that waits for confirmation appears in `pending` alone.
 */
export interface AppState {
  status: AppStatus
  room: PublicRoomState | null
  view: PlayerView | null
  /**
   * The lobby state does not say which seat is ours, so this follows our own
   * confirmed commands. During a match, use `view.ownPlayer.ready`.
   */
  lobbyReady: boolean
  /** The settings changed and this player has not pressed Ready since. */
  settingsChanged: boolean
  /** No map could be made; until the next command or change of settings. */
  startFailed: boolean
  pending: PendingCommand | null
  rejection: GameError | null
  /** Battles that the player has not dismissed yet, oldest first. */
  combatResults: readonly CombatResolvedMessage[]
  /** Battles with a result that the player has not dismissed yet, oldest first. */
  battleResults: readonly BattleEndedMessage[]
  /** Why this player's queued attack did not start; cleared by the next command. */
  battleDrop: BattleDropReason | null
  /** The latest answer to a route preview request; the UI matches it by request id. */
  routePreview: RoutePreviewMessage | null
}

export type AppEvent =
  | { type: 'connecting'; resuming: boolean }
  | { type: 'unreachable' }
  | { type: 'refused'; code: JoinRefusalCode }
  | { type: 'joined' }
  | { type: 'synchronized'; state: ClientSynchronizedState }
  | { type: 'commandSent'; pending: PendingCommand }
  | { type: 'commandRejected'; error: GameError }
  | { type: 'combatResolved'; combat: CombatResolvedMessage }
  | { type: 'battleEnded'; battle: BattleEndedMessage }
  | { type: 'battleDropped'; reason: BattleDropReason }
  | { type: 'routePreviewed'; preview: RoutePreviewMessage }
  | { type: 'matchEnded'; result: MatchResult | null }
  | { type: 'matchStartFailed' }
  | { type: 'connectionLost' }
  | { type: 'replaced' }
  | { type: 'rejectionDismissed' }
  | { type: 'combatDismissed' }
  | { type: 'battleResultDismissed' }

export const initialAppState: AppState = {
  status: { kind: 'connecting', resuming: false, unreachable: false },
  room: null,
  view: null,
  lobbyReady: false,
  settingsChanged: false,
  startFailed: false,
  pending: null,
  rejection: null,
  combatResults: [],
  battleResults: [],
  battleDrop: null,
  routePreview: null,
}

export function reduceAppState(state: AppState, event: AppEvent): AppState {
  switch (event.type) {
    case 'connecting':
      return {
        ...initialAppState,
        status: {
          kind: 'connecting',
          resuming: event.resuming,
          unreachable: false,
        },
      }
    case 'unreachable':
      return state.status.kind === 'connecting'
        ? { ...state, status: { ...state.status, unreachable: true } }
        : state
    case 'refused':
      return {
        ...initialAppState,
        status: { kind: 'refused', code: event.code },
      }
    case 'joined':
      return {
        ...state,
        lobbyReady: false,
        settingsChanged: false,
        startFailed: false,
        pending: null,
      }
    case 'synchronized':
      return synchronize(state, event.state)
    case 'commandSent':
      return {
        ...state,
        pending: event.pending,
        rejection: null,
        battleDrop: null,
        startFailed: false,
        settingsChanged:
          event.pending.command.type !== 'lobby.ready' && state.settingsChanged,
      }
    case 'commandRejected':
      return {
        ...state,
        pending:
          state.pending?.requestId === event.error.requestId
            ? null
            : state.pending,
        rejection: event.error,
      }
    case 'combatResolved':
      return {
        ...state,
        combatResults: [...state.combatResults, event.combat],
      }
    case 'battleEnded':
      return {
        ...state,
        battleResults: [...state.battleResults, event.battle],
      }
    case 'battleDropped':
      return { ...state, battleDrop: event.reason }
    case 'routePreviewed':
      return { ...state, routePreview: event.preview }
    case 'battleResultDismissed':
      return { ...state, battleResults: state.battleResults.slice(1) }
    case 'matchEnded':
      return {
        ...state,
        status: { kind: 'ended', result: event.result },
        pending: null,
      }
    // The server has withdrawn all readiness. The other seat, still shown as
    // ready, may have confirmed our Ready already.
    case 'matchStartFailed':
      return {
        ...state,
        lobbyReady: false,
        startFailed: true,
        pending:
          state.pending?.command.type === 'lobby.ready' ? null : state.pending,
      }
    case 'connectionLost':
      return { ...state, status: { kind: 'reconnecting' }, pending: null }
    case 'replaced':
      return { ...state, status: { kind: 'replaced' }, pending: null }
    case 'rejectionDismissed':
      return { ...state, rejection: null }
    case 'combatDismissed':
      return { ...state, combatResults: state.combatResults.slice(1) }
  }
}

function synchronize(
  state: AppState,
  { public: room, playerView }: ClientSynchronizedState,
): AppState {
  const view = playerView ?? state.view
  const next = {
    ...state,
    room,
    view,
    status: nextStatus(state, room, playerView),
  }
  // A new revision withdraws all readiness. A lobby command that still waits is
  // then done or will be rejected, and no later state is sure to confirm it.
  if (
    state.room !== null &&
    room.settingsRevision > state.room.settingsRevision
  ) {
    return {
      ...next,
      lobbyReady: false,
      settingsChanged: true,
      startFailed: false,
      pending: null,
    }
  }
  const { pending } = state
  if (pending === null || !isConfirmed(pending, room, view)) return next
  return {
    ...next,
    pending: null,
    lobbyReady:
      pending.command.type === 'lobby.ready'
        ? pending.command.ready
        : state.lobbyReady,
  }
}

function nextStatus(
  state: AppState,
  room: PublicRoomState,
  view: PlayerView | undefined,
): AppStatus {
  if (state.status.kind === 'ended') return state.status
  if (view?.result !== undefined) return { kind: 'ended', result: view.result }
  // The view may arrive after the public phase; until then nothing changes.
  if (view !== undefined) return { kind: 'match' }
  return room.phase === 'lobby' ? { kind: 'lobby' } : state.status
}

/**
 * The protocol has no positive acknowledgement. Every accepted command changes
 * the sender's view, so a newer view is taken as confirmation. In the lobby,
 * the state must at least contain a seat with the requested readiness;
 * otherwise an opponent who joins would confirm our command. A change of
 * settings is confirmed only by a higher revision, which `synchronize` handles.
 */
function isConfirmed(
  pending: PendingCommand,
  room: PublicRoomState,
  view: PlayerView | null,
): boolean {
  const { command } = pending
  if (
    command.type === 'lobby.configure' ||
    command.type === 'lobby.resetSettings'
  ) {
    return false
  }
  if (command.type === 'lobby.ready' && room.phase === 'lobby') {
    return room.seats.some(({ ready }) => ready === command.ready)
  }
  return (view?.viewVersion ?? 0) > pending.viewVersion
}
