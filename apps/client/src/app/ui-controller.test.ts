import type { BattleView, Coord, PlayerView } from '@heroes/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inMatch } from '../dev/app-state.js'
import {
  createFixtureView,
  createHero,
  fixtureTownPosition,
} from '../dev/fixture-view.js'
import type { AttackTypeOf } from '../features/battle/index.js'
import { createStore, type AppState } from '../session/index.js'
import { initialUiState, UiController } from './ui-controller.js'

const attackTypeOf: AttackTypeOf = (unitTypeId) =>
  unitTypeId === 'archer' ? 'ranged' : 'melee'

const heroes = [
  createHero('hero-1', { x: 3, y: 16 }, 8),
  createHero('hero-2', fixtureTownPosition, 8),
]
const start = createFixtureView({ ownPlayer: { heroes } })
const target: Coord = { x: 5, y: 15 }
const toHero = { kind: 'hero', heroId: 'hero-2' } as const

describe('UiController', () => {
  const send = vi.fn((): 'sent' | 'busy' => 'sent')
  const requestPreview = vi.fn((): string | null => 'preview-1')
  let app: ReturnType<typeof createStore<AppState, AppState>>
  let ui: UiController

  beforeEach(() => {
    vi.useFakeTimers()
    send.mockClear()
    requestPreview.mockClear()
    app = createStore<AppState, AppState>((_, next) => next, inMatch(start))
    ui = new UiController(
      app,
      {
        send,
        requestPreview,
        tryAgain: () => {},
        takeSeatBack: () => {},
        returnToLobby: () => {},
        dismissRejection: () => {},
        dismissCombat: () => {},
        dismissBattleResult: () => {},
      },
      attackTypeOf,
    )
  })
  afterEach(() => vi.useRealTimers())

  const state = () => ui.store.getState()
  const showView = (change: Partial<PlayerView>, viewVersion = 99) =>
    app.dispatch(inMatch({ ...start, ...change, viewVersion }))

  it('asks the server for the route first and sends the answered path on the second tap', () => {
    const path = [{ x: 4, y: 16 }, target]
    ui.pressHeroSlot('hero-1')
    ui.tapTile(target)
    expect(requestPreview).toHaveBeenCalledWith({
      type: 'hero.previewRoute',
      heroId: 'hero-1',
      target,
    })
    expect(send).not.toHaveBeenCalled()

    app.dispatch({
      ...app.getState(),
      routePreview: {
        type: 'route.preview',
        requestId: 'preview-1',
        heroId: 'hero-1',
        target,
        path,
        totalCost: 2,
      },
    })
    expect(state().interaction.preview).toMatchObject({ path, totalCost: 2 })
    expect(send).not.toHaveBeenCalled()

    ui.tapTile(target)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith({
      type: 'hero.move',
      heroId: 'hero-1',
      path,
    })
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

  it('sends a building only after a confirmation, and only once', () => {
    ui.openTown('recruitment')
    ui.askBuild('militia')
    expect(state().town?.pendingBuild).toBe('militia')
    expect(send).not.toHaveBeenCalled()
    ui.confirmBuild()
    ui.confirmBuild()
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'town.build',
      townId: start.ownPlayer.town.id,
      buildingId: 'militia',
    })
    expect(state().town?.pendingBuild).toBeUndefined()
  })

  it.each<[string, () => void]>([
    ['cancelling', () => ui.cancelBuild()],
    ['closing the town', () => ui.closeTown()],
    ['switching the tab', () => ui.showTownTab('garrison')],
  ])('drops the build question on %s', (_, leave) => {
    ui.openTown('recruitment')
    ui.askBuild('militia')
    leave()
    ui.confirmBuild()
    expect(send).not.toHaveBeenCalled()
    expect(state().town?.pendingBuild).toBeUndefined()
  })

  it('keeps the question while the send is refused', () => {
    send.mockReturnValueOnce('busy')
    ui.openTown('recruitment')
    ui.askBuild('militia')
    ui.confirmBuild()
    expect(state().town?.pendingBuild).toBe('militia')
  })

  it('opens the hero screen and sends equipment changes', () => {
    ui.openHero('hero-1')
    expect(state().hero).toBe('hero-1')
    ui.equip('item-1')
    expect(send).toHaveBeenLastCalledWith({
      type: 'hero.equip',
      heroId: 'hero-1',
      itemId: 'item-1',
    })
    ui.unequip('boots')
    expect(send).toHaveBeenLastCalledWith({
      type: 'hero.unequip',
      heroId: 'hero-1',
      slot: 'boots',
    })
    ui.closeHero()
    expect(state().hero).toBeNull()
  })

  it('closes the hero screen of a hero that left the board', () => {
    ui.openHero('hero-1')
    const gone = {
      ...createHero('hero-1', target, 0),
      status: 'defeated' as const,
      position: null,
    }
    showView({ ownPlayer: { ...start.ownPlayer, heroes: [gone] } })
    expect(state().hero).toBeNull()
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

describe('UiController in a battle', () => {
  const send = vi.fn((): 'sent' | 'busy' => 'sent')
  const requestPreview = vi.fn((): string | null => 'preview-1')
  let app: ReturnType<typeof createStore<AppState, AppState>>
  let ui: UiController

  /** Our militia `A` may step to (2,1) or wait; the enemy `B` stands at (3,1). */
  const fight: BattleView = {
    battleId: 'battle-1',
    round: 1,
    level: 5,
    status: 'active',
    viewerSide: 'attacker',
    log: [],
    heroLevels: {},
    battlefield: { size: 6, impassable: [] },
    stacks: [
      {
        id: 'A',
        side: 'attacker',
        unitTypeId: 'militia',
        level: 0,
        damage: 2,
        defense: 1,
        unitHealth: 10,
        speed: 3,
        initiative: 1,
        count: 5,
        health: 10,
        position: { x: 1, y: 1 },
        hasActed: false,
        isDefending: false,
      },
      {
        id: 'B',
        side: 'defender',
        unitTypeId: 'militia',
        level: 0,
        damage: 2,
        defense: 1,
        unitHealth: 10,
        speed: 3,
        initiative: 1,
        count: 5,
        health: 10,
        position: { x: 3, y: 1 },
        hasActed: false,
        isDefending: false,
      },
    ],
    canAct: ['A'],
    pendingOpponentStackIds: ['B'],
    legal: { A: { moves: [{ x: 2, y: 1 }], targets: [] } },
  }
  const withBattle = (battle: BattleView | undefined): AppState => {
    const view = createFixtureView()
    return inMatch(battle === undefined ? view : { ...view, battle })
  }

  beforeEach(() => {
    send.mockClear()
    requestPreview.mockClear()
    send.mockImplementation(() => 'sent')
    app = createStore<AppState, AppState>((_, next) => next, withBattle(fight))
    ui = new UiController(
      app,
      {
        send,
        requestPreview,
        tryAgain: () => {},
        takeSeatBack: () => {},
        returnToLobby: () => {},
        dismissRejection: () => {},
        dismissCombat: () => {},
        dismissBattleResult: () => {},
      },
      attackTypeOf,
    )
  })

  const state = () => ui.store.getState()

  it('confirms a move when the same hex is tapped twice quickly', () => {
    vi.useFakeTimers()
    try {
      ui.tapBattleStack('A')
      ui.tapBattleHex({ x: 2, y: 1 })
      expect(send).not.toHaveBeenCalled()
      vi.advanceTimersByTime(150)
      ui.tapBattleHex({ x: 2, y: 1 })
      expect(send).toHaveBeenCalledTimes(1)
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'battle.act' }),
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the move pending when the second tap comes too late', () => {
    vi.useFakeTimers()
    try {
      ui.tapBattleStack('A')
      ui.tapBattleHex({ x: 2, y: 1 })
      vi.advanceTimersByTime(1000)
      ui.tapBattleHex({ x: 2, y: 1 })
      expect(send).not.toHaveBeenCalled()
      expect(state().battle.draft).toEqual({
        kind: 'move',
        path: [{ x: 2, y: 1 }],
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('sends nothing until the chosen move is confirmed', () => {
    ui.tapBattleStack('A')
    ui.tapBattleHex({ x: 2, y: 1 })
    expect(state().battle.draft).toEqual({
      kind: 'move',
      path: [{ x: 2, y: 1 }],
    })
    expect(send).not.toHaveBeenCalled()

    ui.confirmBattleAction()
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith({
      type: 'battle.act',
      battleId: 'battle-1',
      stackId: 'A',
      action: { kind: 'move', path: [{ x: 2, y: 1 }] },
    })
    expect(state().battle.draft).toBeNull()
  })

  it('keeps the chosen action when the send is refused', () => {
    send.mockImplementation(() => 'busy')
    ui.tapBattleStack('A')
    ui.chooseBattleAction('wait')
    ui.confirmBattleAction()
    expect(state().battle.draft).toEqual({ kind: 'wait' })
  })

  it('cancels the chosen action without sending it', () => {
    ui.tapBattleStack('A')
    ui.chooseBattleAction('wait')
    ui.cancelBattleAction()
    ui.confirmBattleAction()
    expect(send).not.toHaveBeenCalled()
    expect(state().battle.stackId).toBe('A')
  })

  it('forgets the selection when its stack may no longer act', () => {
    ui.tapBattleStack('A')
    app.dispatch(withBattle({ ...fight, canAct: [] }))
    expect(state().battle).toEqual({
      stackId: null,
      draft: null,
      attackChoice: null,
      inspectedStackId: 'A',
    })
  })

  it('forgets the selection when the battle ends', () => {
    ui.tapBattleStack('A')
    app.dispatch(withBattle(undefined))
    expect(state().battle.stackId).toBeNull()
    expect(state().battle.inspectedStackId).toBeNull()
  })

  it('keeps the details of an enemy stack that may not act', () => {
    ui.tapBattleStack('B')
    expect(state().battle).toMatchObject({
      stackId: null,
      inspectedStackId: 'B',
    })
  })

  it('closes the details without changing the selection', () => {
    ui.tapBattleStack('A')
    ui.tapBattleStack('B')
    ui.closeBattleDetails()
    expect(state().battle).toMatchObject({
      stackId: 'A',
      inspectedStackId: null,
    })
  })

  it('drops the details when the inspected stack leaves the battle', () => {
    ui.tapBattleStack('B')
    app.dispatch(
      withBattle({
        ...fight,
        stacks: fight.stacks.filter(({ id }) => id !== 'B'),
      }),
    )
    expect(state().battle.inspectedStackId).toBeNull()
  })
})
