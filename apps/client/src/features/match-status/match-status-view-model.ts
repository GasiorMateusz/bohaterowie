import type { BattleDropReason, MatchResult, PlayerId } from '@heroes/shared'
import type { AppState } from '../../session/index.js'

const droppedText: Record<BattleDropReason, string> = {
  attackerGone: 'Your queued attack was dropped: the attacking hero is gone.',
  targetGone: 'Your queued attack was dropped: the target is gone.',
  targetEmpty: 'Your queued attack was dropped: the target has no units left.',
  notAdjacent:
    'Your queued attack was dropped: the target is no longer next to your hero.',
  noLayout: 'Your queued attack was dropped: no battlefield fits both armies.',
}

/** Says why a queued attack of this player did not start. */
export function describeBattleDrop({ battleDrop }: AppState): string | null {
  return battleDrop === null ? null : droppedText[battleDrop]
}

/** Shown above the map without blocking it. */
export function describeConnectionBanner({ status }: AppState): string | null {
  return status.kind === 'reconnecting'
    ? 'Connection lost. Reconnecting…'
    : null
}

export interface RejectionNotice {
  text: string
  code: string
}

export function describeRejection({
  rejection,
}: AppState): RejectionNotice | null {
  if (rejection === null) return null
  return {
    text:
      rejection.code === 'STALE_STATE'
        ? 'The situation has changed. Check it and try again.'
        : rejection.message,
    code: rejection.code,
  }
}

export interface MatchStatusDialog {
  title: string
  text: string
  scores: { name: string; score: string }[]
  button: { action: 'returnToLobby' | 'takeSeatBack'; label: string }
}

/** Covers the map when this client can no longer play. */
export function describeMatchStatusDialog({
  status,
  view,
  combatResults,
}: AppState): MatchStatusDialog | null {
  if (status.kind === 'replaced') {
    return {
      title: 'Opened elsewhere',
      text: 'Your game continues in another tab or on another device.',
      scores: [],
      button: { action: 'takeSeatBack', label: 'Continue here' },
    }
  }
  // The player sees the last battle before its consequence.
  if (status.kind !== 'ended' || combatResults.length > 0) return null

  const button = {
    action: 'returnToLobby',
    label: 'Return to lobby',
  } as const
  const { result } = status
  if (result === null) {
    return {
      title: 'Disconnected',
      text: 'You could not return to the match in time. The result is unknown.',
      scores: [],
      button,
    }
  }
  const ownId = view?.ownPlayer.id
  const outcome =
    result.winnerId === null
      ? 'draw'
      : result.winnerId === ownId
        ? 'victory'
        : 'defeat'
  return {
    title: { draw: 'Draw', victory: 'Victory', defeat: 'Defeat' }[outcome],
    text: {
      town:
        outcome === 'victory'
          ? 'You captured the enemy town.'
          : 'Your town was captured.',
      turn_limit:
        'The turn limit was reached. Gold, Wood, and units were counted.',
      disconnect: 'A player was disconnected for too long.',
      surrender:
        outcome === 'victory'
          ? 'Your opponent surrendered.'
          : 'You surrendered.',
    }[result.reason],
    scores: describeScores(result, ownId),
    button,
  }
}

function describeScores(
  { scoreByPlayer = {} }: MatchResult,
  ownId: PlayerId | undefined,
): MatchStatusDialog['scores'] {
  return Object.entries(scoreByPlayer)
    .map(([playerId, score]) => ({
      name: playerId === ownId ? 'You' : 'Opponent',
      score: String(score),
    }))
    .sort((a, b) => b.name.localeCompare(a.name))
}
