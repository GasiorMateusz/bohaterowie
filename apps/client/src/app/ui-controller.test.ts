import type { Coord, PlayerView } from '@heroes/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inMatch } from '../dev/app-state.js'
import {
  createFixtureView,
  createHero,
  fixtureTownPosition,
} from '../dev/fixture-view.js'
import { createStore, type AppState } from '../session/index.js'
import { initialUiState, UiController } from './ui-controller.js'

const heroes = [
  createHero('hero-1', { x: 3, y: 16 }, 8),
  createHero('hero-2', fixtureTownPosition, 8),
]
const start = createFixtureView({ ownPlayer: { heroes } })
const target: Coord = { x: 5, y: 15 }
const toHero = { kind: 'hero', heroId: 'hero-2' } as const

describe('UiController', () => {
  const send = vi.fn(() => 'sent' as const)
  let app: ReturnType<typeof createStore<AppState, AppState>>
  let ui: UiController

  beforeEach(() => {
    vi.useFakeTimers()
    send.mockClear()
    app = createStore<AppState, AppState>((_, next) => next, inMatch(start))
    ui = new UiController(app, {
      send,
      tryAgain: () => {},
      takeSeatBack: () => {},
      returnToLobby: () => {},
      dismissRejection: () => {},
      dismissCombat: () => {},
    })
  })
  afterEach(() => vi.useRealTimers())

  const state = () => ui.store.getState()
  const showView = (change: Partial<PlayerView>, viewVersion = 99) =>
    app.dispatch(inMatch({ ...start, ...change, viewVersion }))

  it('sends exactly one move for two taps, also after a third tap', () => {
    ui.pressHeroSlot('hero-1')
    ui.tapTile(target)
    expect(send).not.toHaveBeenCalled()
    ui.tapTile(target)
    ui.tapTile(target)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('opens the town with the second press of its shortcut', () => {
    ui.pressTownShortcut()
    expect(state()).toMatchObject({
      interaction: { selection: { kind: 'town' } },
      town: null,
    })
    ui.pressTownShortcut()
    expect(state().town).toEqual({ tab: 'garrison', counts: {} })
  })

  it('leads from the slot of a missing hero to hiring', () => {
    const defeated = {
      ...createHero('hero-2', target, 0),
      status: 'defeated' as const,
      position: null,
    }
    const ownPlayer = { ...start.ownPlayer, heroes: [defeated] }
    showView({ ownPlayer })
    ui.pressHeroSlot('hero-2')
    expect(state().town?.tab).toBe('heroes')
  })

  it('sends Ready only after a second press in time', () => {
    ui.pressReady()
    vi.advanceTimersByTime(5_000)
    expect(state().readyConfirmation).toBeNull()
    ui.pressReady()
    vi.advanceTimersByTime(1_000)
    expect(send).not.toHaveBeenCalled()
    ui.pressReady()
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'turn.ready' })
  })

  it('sends surrender only after a deliberate second press', () => {
    ui.pressSurrender()
    vi.advanceTimersByTime(1_000)
    expect(send).not.toHaveBeenCalled()
    ui.pressSurrender()
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'match.surrender' })
  })

  it('withdraws the Ready question when the connection is lost', () => {
    ui.pressReady()
    app.dispatch(inMatch(start, { status: { kind: 'reconnecting' } }))
    expect(state().readyConfirmation).toBeNull()
  })

  it('keeps open forms while reconnecting', () => {
    ui.openTown('recruitment')
    ui.openExchange('hero-1', toHero)
    ui.moveUnits('militia', 2)
    app.dispatch(inMatch(start, { status: { kind: 'reconnecting' } }))
    expect(state().town?.tab).toBe('recruitment')
    expect(state().exchange?.units).toEqual({ militia: 2 })
  })

  it('remembers the turn the player has acknowledged', () => {
    ui.acknowledgeTurn()
    expect(state().seenTurn).toBe(start.turn)
    showView({ turn: start.turn + 1 })
    expect(state().seenTurn).toBe(start.turn)
  })

  it('closes an exchange whose heroes have moved apart', () => {
    ui.openExchange('hero-1', toHero)
    const apart = [createHero('hero-1', { x: 9, y: 9 }, 1), ...heroes.slice(1)]
    showView({ ownPlayer: { ...start.ownPlayer, heroes: apart } })
    expect(state().exchange).toBeNull()
  })

  it.each<[string, AppState]>([
    [
      'the match has ended',
      inMatch(start, { status: { kind: 'ended', result: null } }),
    ],
    ['another match has started', inMatch({ ...start, matchId: 'match-2' })],
  ])('forgets every local choice when %s', (_, next) => {
    ui.openTown()
    ui.openExchange('hero-1', toHero)
    ui.pressReady()
    app.dispatch(next)
    expect(state()).toEqual(initialUiState)
  })
})
