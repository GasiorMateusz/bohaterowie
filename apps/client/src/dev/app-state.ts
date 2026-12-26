import type { PlayerView, PublicSeat } from '@heroes/shared'
import { displayMatchSettings } from '../app/display-balance.js'
import { initialAppState, type AppState } from '../session/app-state.js'

export const aPendingCommand = {
  requestId: 'request-1',
  command: { type: 'turn.ready' },
  viewVersion: 1,
} as const

export function inMatch(
  view: PlayerView,
  change: Partial<AppState> = {},
  opponent: Partial<PublicSeat> = {},
): AppState {
  return {
    ...initialAppState,
    status: { kind: 'match' },
    view,
    room: {
      phase: view.phase,
      playerCount: 2,
      seats: [
        { seat: 0, connected: true, ready: false, ...opponent },
        { seat: 1, connected: true, ready: view.ownPlayer.ready },
      ],
      settings: displayMatchSettings.defaults,
      settingsRevision: 0,
    },
    ...change,
  }
}
