import type { AppState } from './app-state.js'

export interface ActionBlock {
  kind: 'offline' | 'turnEnded' | 'pending'
  text: string
}

/** Why no command of a match can be sent now; null when one can. */
export function describeActionBlock({
  status,
  view,
  pending,
}: AppState): ActionBlock | null {
  if (status.kind !== 'match' || view === null) {
    return { kind: 'offline', text: 'You are not connected.' }
  }
  if (view.ownPlayer.ready) {
    return {
      kind: 'turnEnded',
      text: 'You have ended your turn. Wait for the next one.',
    }
  }
  return pending === null
    ? null
    : { kind: 'pending', text: 'Waiting for the server…' }
}
