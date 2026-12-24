import type { SeatIndex } from '@heroes/shared'
import type { AppState } from '../../session/index.js'

export interface SeatRow {
  title: string
  status: string
  tone: 'empty' | 'waiting' | 'ready'
}

export type LobbyButton =
  | { action: 'toggleReady'; ready: boolean; label: string; isEnabled: boolean }
  | { action: 'tryAgain'; label: string; isEnabled: true }

export interface LobbyViewModel {
  message: string
  isBusy: boolean
  seats: SeatRow[]
  button: LobbyButton | null
  error: string | null
}

const seatIndexes: readonly SeatIndex[] = [0, 1]

/** Null while another screen is shown. */
export function describeLobby(state: AppState): LobbyViewModel | null {
  const { status } = state
  switch (status.kind) {
    case 'connecting':
      return {
        message: connectingMessage(status),
        isBusy: true,
        seats: [],
        button: null,
        error: null,
      }
    case 'refused':
      return {
        message: 'The game is full. Two players are already in it.',
        isBusy: false,
        seats: [],
        button: { action: 'tryAgain', label: 'Try again', isEnabled: true },
        error: null,
      }
    case 'lobby':
      return {
        message: lobbyMessage(state),
        isBusy: false,
        seats: seatIndexes.map((seat) => describeSeat(state, seat)),
        button: {
          action: 'toggleReady',
          ready: !state.lobbyReady,
          label: state.lobbyReady ? 'Cancel ready' : 'Ready',
          isEnabled: state.pending === null,
        },
        error:
          state.rejection === null
            ? null
            : `${state.rejection.message} (${state.rejection.code})`,
      }
    case 'match':
    case 'reconnecting':
    case 'replaced':
    case 'ended':
      return null
  }
}

function connectingMessage(status: {
  resuming: boolean
  unreachable: boolean
}): string {
  if (status.unreachable) return 'Cannot reach the server. Trying again…'
  return status.resuming ? 'Returning to your match…' : 'Connecting…'
}

function lobbyMessage({ room, lobbyReady }: AppState): string {
  if (room === null || room.seats.length < 2) {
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
