import type { MatchResult } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { createFixtureView } from '../../dev/fixture-view.js'
import { initialAppState } from '../../session/app-state.js'
import {
  describeBattleDrop,
  describeMatchStatusDialog,
  describeRejection,
} from './match-status-view-model.js'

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

  it('names the scores from the point of view of the player', () => {
    const scoreByPlayer = { 'player-2': 58, 'player-1': 74 }
    const dialog = dialogFor({
      winnerId: 'player-1',
      reason: 'turn_limit',
      scoreByPlayer,
    })
    expect(dialog?.scores).toEqual([
      { name: 'You', score: '74' },
      { name: 'Opponent', score: '58' },
    ])
  })
})

describe('describeBattleDrop', () => {
  it('names the reason the queued attack was dropped', () => {
    expect(describeBattleDrop(initialAppState)).toBeNull()
    expect(
      describeBattleDrop({ ...initialAppState, battleDrop: 'targetEmpty' }),
    ).toContain('no units left')
  })
})

describe('describeRejection', () => {
  const rejectionOf = (code: 'STALE_STATE' | 'HERO_LIMIT') =>
    describeRejection({
      ...initialAppState,
      rejection: { code, message: 'From the server', requestId: 'request-1' },
    })

  it('shows the message and the code', () => {
    expect(rejectionOf('HERO_LIMIT')).toEqual({
      text: 'From the server',
      code: 'HERO_LIMIT',
    })
    expect(rejectionOf('STALE_STATE')?.text).toContain('has changed')
    expect(describeRejection(initialAppState)).toBeNull()
  })
})
