import type { MatchResult } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { createFixtureView } from '../../dev/fixture-view.js'
import { initialAppState } from '../../session/app-state.js'
import { describeMatchStatusDialog } from './match-status-view-model.js'

function dialogFor(result: MatchResult | null) {
  return describeMatchStatusDialog({
    ...initialAppState,
    status: { kind: 'ended', result },
    view: createFixtureView(),
  })
}

describe('describeMatchStatusDialog', () => {
  it.each([
    ['Victory', { winnerId: 'player-1', reason: 'town' }],
    ['Defeat', { winnerId: 'player-2', reason: 'town' }],
    ['Draw', { winnerId: null, reason: 'disconnect' }],
    ['Disconnected', null],
  ] satisfies [string, MatchResult | null][])(
    'announces %s and offers the lobby',
    (title, result) => {
      expect(dialogFor(result)).toMatchObject({
        title,
        button: { action: 'returnToLobby', label: 'Return to lobby' },
      })
    },
  )

  it('stays closed while the client is only reconnecting', () => {
    const status = { kind: 'reconnecting' } as const
    expect(describeMatchStatusDialog({ ...initialAppState, status })).toBeNull()
  })
})
