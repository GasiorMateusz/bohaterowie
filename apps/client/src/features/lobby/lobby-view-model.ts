import type { SeatIndex } from '@heroes/shared'
import type { AppState } from '../../session/index.js'
import type { SettingRow } from './settings-view-model.js'

export interface SeatRow {
  title: string
  status: string
  tone: 'empty' | 'waiting' | 'ready'
}

export type LobbyButton =
  | {
      action: 'toggleReady'
      ready: boolean
      /** That of the settings on screen. */
      settingsRevision: number
      label: string
      isEnabled: boolean
    }
  | { action: 'tryAgain'; label: string; isEnabled: true }

export interface LobbyViewModel {
  message: string
  isBusy: boolean
  seats: SeatRow[]
  button: LobbyButton | null
  error: string | null
  notice: string | null
  /** Whether the join code is useful: a seat is still free. */
  showJoinCode: boolean
}

const seatIndexes: readonly SeatIndex[] = [0, 1]

/** Null while another screen is shown. */
export function describeLobby(
  state: AppState,
  settings: readonly SettingRow[] = [],
): LobbyViewModel | null {
  const { status } = state
  switch (status.kind) {
    case 'connecting':
      return {
        message: connectingMessage(status),
        isBusy: true,
        seats: [],
        button: null,
        error: null,
        notice: null,
        showJoinCode: false,
      }
    case 'refused':
      return {
        message: 'The game is full. Two players are already in it.',
        isBusy: false,
        seats: [],
        button: { action: 'tryAgain', label: 'Try again', isEnabled: true },
        error: null,
        notice: null,
        showJoinCode: false,
      }
    case 'lobby':
      return {
        message: lobbyMessage(state),
        isBusy: false,
        seats: seatIndexes.map((seat) => describeSeat(state, seat)),
        button: {
          action: 'toggleReady',
          ready: !state.lobbyReady,
          settingsRevision: state.room?.settingsRevision ?? 0,
          label: state.lobbyReady ? 'Cancel ready' : 'Ready',
          isEnabled: state.pending === null,
        },
        error:
          state.rejection === null
            ? null
            : `${state.rejection.message} (${state.rejection.code})`,
        notice: lobbyNotice(state, settings),
        showJoinCode: !isTwoPlayerRoom(state),
      }
    case 'match':
    case 'reconnecting':
    case 'replaced':
    case 'ended':
      return null
  }
}

function lobbyNotice(
  { startFailed, settingsChanged }: AppState,
  settings: readonly SettingRow[],
): string | null {
  if (startFailed) {
    return 'No map could be made with these settings. Change them and try again.'
  }
  if (settingsChanged) {
    return 'Settings changed. Check them before you press Ready.'
  }
  // A newcomer saw no change happen, and the Players tab shows no values.
  return settings.some(({ isChanged }) => isChanged)
    ? 'Settings differ from the defaults. Check them before you press Ready.'
    : null
}

function connectingMessage(status: {
  resuming: boolean
  unreachable: boolean
}): string {
  if (status.unreachable) return 'Cannot reach the server. Trying again…'
  return status.resuming ? 'Returning to your match…' : 'Connecting…'
}

function isTwoPlayerRoom({ room }: AppState): boolean {
  return room !== null && room.seats.length >= 2
}

function lobbyMessage(state: AppState): string {
  const { lobbyReady } = state
  if (!isTwoPlayerRoom(state)) {
    return 'Waiting for another player to join.'
  }
  return lobbyReady
    ? 'Waiting for the other player to be ready.'
    : 'Press Ready to start. The match begins when both players are ready.'
}

function describeSeat({ room }: AppState, index: SeatIndex): SeatRow {
  const title = `Player ${index + 1}`
  const seat = room?.seats.find((candidate) => candidate.seat === index)
  if (seat === undefined) return { title, status: 'Empty', tone: 'empty' }
  if (!seat.connected) return { title, status: 'Disconnected', tone: 'empty' }
  return seat.ready
    ? { title, status: 'Ready', tone: 'ready' }
    : { title, status: 'Not ready', tone: 'waiting' }
}
