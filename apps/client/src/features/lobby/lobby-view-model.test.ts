import type { PublicSeat } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { displayMatchSettings } from '../../app/display-balance.js'
import { initialAppState, type AppState } from '../../session/app-state.js'
import { describeLobby } from './lobby-view-model.js'
import { describeSettings } from './settings-view-model.js'

function inLobby(seats: PublicSeat[], change: Partial<AppState> = {}) {
  return describeLobby({
    ...initialAppState,
    status: { kind: 'lobby' },
    room: {
      phase: 'lobby',
      playerCount: seats.length,
      seats,
      settings: displayMatchSettings.defaults,
      settingsRevision: 3,
    },
    ...change,
  })
}

describe('describeLobby', () => {
  it('shows an empty seat by its number, not by its position', () => {
    const model = inLobby([{ seat: 1, connected: true, ready: true }])
    expect(model?.seats.map(({ status }) => status)).toEqual(['Empty', 'Ready'])
    expect(model?.message).toContain('Waiting for another player')
  })

  it('offers the opposite of the confirmed readiness', () => {
    const seats: PublicSeat[] = [{ seat: 0, connected: true, ready: false }]
    expect(inLobby(seats)?.button).toMatchObject({
      label: 'Ready',
      ready: true,
    })
    expect(inLobby(seats, { lobbyReady: true })?.button).toMatchObject({
      label: 'Cancel ready',
      ready: false,
    })
  })

  it('shows the join code only while a seat is still free', () => {
    expect(inLobby([])?.showJoinCode).toBe(true)
    expect(
      inLobby([{ seat: 0, connected: true, ready: false }])?.showJoinCode,
    ).toBe(true)
    const full: PublicSeat[] = [
      { seat: 0, connected: true, ready: false },
      { seat: 1, connected: true, ready: false },
    ]
    expect(inLobby(full)?.showJoinCode).toBe(false)
  })

  it('disables the button while a command is pending', () => {
    const pending = {
      requestId: 'request-1',
      command: {
        type: 'lobby.ready',
        ready: true,
        settingsRevision: 3,
      } as const,
      viewVersion: 0,
    }
    expect(inLobby([], { pending })?.button).toMatchObject({
      label: 'Ready',
      isEnabled: false,
    })
  })

  it('sends the revision that is on screen with Ready', () => {
    expect(inLobby([])?.button).toMatchObject({ settingsRevision: 3 })
  })

  it('says when the settings have changed', () => {
    expect(inLobby([])?.notice).toBeNull()
    expect(inLobby([], { settingsChanged: true })?.notice).toContain(
      'Settings changed',
    )
  })

  it('warns a newcomer that the settings are not the defaults', () => {
    const state: AppState = {
      ...initialAppState,
      status: { kind: 'lobby' },
      room: {
        phase: 'lobby',
        playerCount: 0,
        seats: [],
        settings: { ...displayMatchSettings.defaults, turnLimit: 60 },
        settingsRevision: 0,
      },
    }
    const rows = describeSettings(state, displayMatchSettings)
    expect(describeLobby(state, rows)?.notice).toContain(
      'differ from the defaults',
    )
  })

  it('makes way for the match', () => {
    const status = { kind: 'match' } as const
    expect(describeLobby({ ...initialAppState, status })).toBeNull()
  })
})
