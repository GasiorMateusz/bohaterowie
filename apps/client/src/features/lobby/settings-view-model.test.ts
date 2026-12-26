import { describe, expect, it } from 'vitest'
import { displayMatchSettings } from '../../app/display-balance.js'
import { initialAppState, type AppState } from '../../session/app-state.js'
import { describeLobby } from './lobby-view-model.js'
import {
  canReset,
  describeSettings,
  settingChange,
} from './settings-view-model.js'

const { defaults } = displayMatchSettings

function inLobby(change: Partial<AppState> = {}): AppState {
  return {
    ...initialAppState,
    status: { kind: 'lobby' },
    room: {
      phase: 'lobby',
      playerCount: 1,
      seats: [{ seat: 0, connected: true, ready: false }],
      settings: { ...defaults, turnLimit: 25 },
      settingsRevision: 1,
    },
    ...change,
  }
}

const describeRows = (state: AppState) =>
  describeSettings(state, displayMatchSettings)

describe('describeSettings', () => {
  it('shows the value, the limits and the default of each setting', () => {
    const rows = describeRows(inLobby())
    const turns = rows.find(({ key }) => key === 'turnLimit')
    const size = rows.find(({ key }) => key === 'mapSize')

    expect(turns).toMatchObject({
      key: 'turnLimit',
      label: 'Turn limit',
      value: 25,
      hint: 'Changed. Default 15. From 5 to 60.',
      isChanged: true,
    })
    expect(turns?.options).toHaveLength(56)
    expect(turns?.options[0]).toEqual({ value: 5, label: '5' })
    expect(turns?.options.at(-1)).toEqual({ value: 60, label: '60' })
    expect(size).toMatchObject({
      key: 'mapSize',
      value: 20,
      isChanged: false,
      hint: 'Default 20 × 20. From 20 × 20 to 32 × 32.',
    })
    expect(size?.options.at(-1)).toEqual({ value: 32, label: '32 × 32' })
  })

  it('lists the game and the map settings under their headings', () => {
    const rows = describeRows(inLobby())
    const row = (key: string) => rows.find((other) => other.key === key)

    expect(
      rows.map(({ key, heading }) => (heading ? `${heading}: ${key}` : key)),
    ).toEqual([
      'Game: turnLimit',
      'movementPerTurn',
      'visionRadius',
      'turnsPerWeek',
      'startingResources.gold',
      'startingResources.wood',
      'dailyIncome.gold',
      'dailyIncome.wood',
      'Map: mapSize',
      'artifacts',
      'obstaclePercent',
      'resourcePiles',
      'guardedObjects',
      'guardStrength',
    ])
    expect(row('artifacts')?.options.map(({ value }) => value)).toEqual([
      0, 2, 4, 6, 8, 10, 12,
    ])
    expect(row('obstaclePercent')?.options[0]).toEqual({
      value: 25,
      label: '25%',
    })
    expect(row('resourcePiles')).toMatchObject({
      value: 'normal',
      hint: 'Default Normal.',
      options: [
        { value: 'low', label: 'Low' },
        { value: 'normal', label: 'Normal' },
        { value: 'high', label: 'High' },
      ],
    })
    expect(row('guardStrength')?.options.map(({ label }) => label)).toEqual([
      'Weak',
      'Normal',
      'Strong',
    ])
  })

  it('shows one resource of a pair in each row', () => {
    const state = inLobby()
    const rows = describeRows({
      ...state,
      room: state.room && {
        ...state.room,
        settings: { ...defaults, startingResources: { gold: 20, wood: 35 } },
      },
    })
    const row = (key: string) => rows.find((other) => other.key === key)

    expect(row('startingResources.wood')).toMatchObject({
      label: 'Starting Wood',
      value: 35,
      hint: 'Changed. Default 10. From 0 to 100.',
      isChanged: true,
    })
    expect(row('startingResources.gold')?.isChanged).toBe(false)
    expect(row('dailyIncome.wood')).toMatchObject({
      label: 'Daily Wood',
      value: 2,
      hint: 'Default 2. From 0 to 20.',
    })
  })

  it('sends only the edited setting, or resource of a pair', () => {
    expect(settingChange('mapSize', 28)).toEqual({ mapSize: 28 })
    expect(settingChange('guardStrength', 'weak')).toEqual({
      guardStrength: 'weak',
    })
    expect(settingChange('dailyIncome.wood', 4)).toEqual({
      dailyIncome: { wood: 4 },
    })
  })

  it('cannot change while a command waits for its confirmation', () => {
    const pending = {
      requestId: 'request-1',
      command: { type: 'lobby.configure', changes: { turnLimit: 30 } } as const,
      viewVersion: 0,
    }
    const rows = describeRows(inLobby({ pending }))

    expect(rows.some(({ isEnabled }) => isEnabled)).toBe(false)
    // Only confirmed values are shown.
    expect(rows[0]?.value).toBe(25)
  })

  it('can restore the defaults only when something differs from them', () => {
    expect(canReset(describeRows(inLobby()))).toBe(true)

    const state = inLobby()
    const unchanged = {
      ...state,
      room: state.room && { ...state.room, settings: defaults },
    }
    expect(canReset(describeRows(unchanged))).toBe(false)
  })

  it('has nothing to show outside the lobby', () => {
    expect(describeRows(initialAppState)).toEqual([])
  })

  it('leaves the readiness of the player as it is', () => {
    const state = inLobby({ lobbyReady: true })
    describeRows(state)

    expect(describeLobby(state)?.button).toMatchObject({
      label: 'Cancel ready',
    })
  })
})
