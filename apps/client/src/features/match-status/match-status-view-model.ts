import type { AppState } from '../../session/index.js'

/** Shown above the map without blocking it. */
export function describeConnectionBanner({ status }: AppState): string | null {
  return status.kind === 'reconnecting'
    ? 'Connection lost. Reconnecting…'
    : null
}

export interface MatchStatusDialog {
  title: string
  text: string
  button: { action: 'returnToLobby' | 'takeSeatBack'; label: string }
}

/** Covers the map when this client can no longer play. */
export function describeMatchStatusDialog({
  status,
  view,
}: AppState): MatchStatusDialog | null {
  if (status.kind === 'replaced') {
    return {
      title: 'Opened elsewhere',
      text: 'Your game continues in another tab or on another device.',
      button: { action: 'takeSeatBack', label: 'Continue here' },
    }
  }
  if (status.kind !== 'ended') return null

  const button = {
    action: 'returnToLobby',
    label: 'Return to lobby',
  } as const
  const { result } = status
  if (result === null) {
    return {
      title: 'Disconnected',
      text: 'You could not return to the match in time.',
      button,
    }
  }
  const outcome =
    result.winnerId === null
      ? 'draw'
      : result.winnerId === view?.ownPlayer.id
        ? 'victory'
        : 'defeat'
  return {
    title: { draw: 'Draw', victory: 'Victory', defeat: 'Defeat' }[outcome],
    text: {
      town:
        outcome === 'victory'
          ? 'You captured the enemy town.'
          : 'Your town was captured.',
      turn_limit: 'The turn limit was reached.',
      disconnect: 'A player was disconnected for too long.',
    }[result.reason],
    button,
  }
}
