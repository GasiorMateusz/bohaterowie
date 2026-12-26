import type { Hero, PlayerView, PublicSeat } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  displayMatchSettings,
  matchDisplayBalance,
} from '../../app/display-balance.js'
import { aPendingCommand, inMatch } from '../../dev/app-state.js'
import { createFixtureView } from '../../dev/fixture-view.js'
import type { AppState } from '../../session/index.js'
import { artifacts } from '../../dev/artifact-fixture.js'
import {
  describeBottomHud,
  describeTopHud,
  describeTurnNotice,
  pressReady,
  readyConfirmationMs,
} from './hud-view-model.js'

const view = createFixtureView()

function own(
  ready: boolean,
  activePath: Hero['activePath'] = null,
): PlayerView {
  const { ownPlayer } = view
  const heroes = ownPlayer.heroes.map((hero) => ({ ...hero, activePath }))
  return { ...view, ownPlayer: { ...ownPlayer, ready, heroes } }
}

describe('describeTopHud', () => {
  const top = (app: AppState) => describeTopHud(app, { turnLimit: 15 })

  it('shows resources and the turn', () => {
    expect(top(inMatch(view))).toMatchObject({
      resources: 'Gold 23 · Wood 11',
      turn: 'Turn 3/15 · Week 1',
      connection: { text: 'Connected' },
    })
  })

  it.each<[boolean, Partial<PublicSeat>, string]>([
    [false, {}, 'playing'],
    [false, { ready: true }, 'ready'],
    [true, {}, 'playing'],
    [true, { ready: true }, 'ready'],
    [false, { connected: false }, 'disconnected'],
    [true, { connected: false, ready: true }, 'disconnected'],
  ])('own ready %s, opponent %o: %s', (ready, opponent, expected) => {
    const app = inMatch(own(ready), {}, opponent)
    expect(top(app)?.opponent.text).toBe(`Opponent: ${expected}`)
  })

  it('claims nothing about the opponent while disconnected', () => {
    const app = inMatch(view, { status: { kind: 'reconnecting' } })
    expect(top(app)).toMatchObject({
      connection: { text: 'Not connected', isProblem: true },
      opponent: { text: 'Opponent: unknown' },
    })
  })
})

describe('pressReady', () => {
  const first = pressReady(null, 1_000)

  it('asks first and confirms with a second, deliberate press', () => {
    expect(first).toEqual({
      confirmation: { since: 1_000 },
      isConfirmed: false,
    })
    expect(pressReady(first.confirmation, 1_800)).toEqual({
      confirmation: null,
      isConfirmed: true,
    })
  })

  it('does not take a double tap for a confirmation', () => {
    expect(pressReady(first.confirmation, 1_150)).toEqual(first)
  })

  it('asks again when the question is old', () => {
    const now = 1_001 + readyConfirmationMs
    expect(pressReady(first.confirmation, now)).toEqual({
      confirmation: { since: now },
      isConfirmed: false,
    })
  })
})

describe('describeBottomHud', () => {
  const route = [{ x: 6, y: 13 }]
  const bottom = (app: AppState, isAsking = false) => {
    const model = describeBottomHud(
      app,
      { kind: 'hero', heroId: 'hero-2' },
      isAsking ? { since: 0 } : null,
      null,
      { movementPerTurn: 8, artifacts },
    )
    if (model === null) throw new Error('There is no HUD')
    return model
  }

  it('shows both heroes with their movement', () => {
    expect(bottom(inMatch(view)).heroes).toMatchObject([
      { name: 'Hero 1', detail: '5/8 moves', isSelected: false },
      { name: 'Hero 2', detail: '8/8 moves', isSelected: true },
    ])
  })

  it('counts the movement of worn boots, for that hero only', () => {
    const { ownPlayer } = view
    const heroes = ownPlayer.heroes.map((hero, index) =>
      index === 0 ? { ...hero, equipment: { boots: 'b' } } : hero,
    )
    const booted = {
      ...view,
      ownPlayer: { ...ownPlayer, heroes, artifacts: { b: 'worn-boots' } },
    }
    expect(bottom(inMatch(booted)).heroes).toMatchObject([
      { detail: '5/9 moves' },
      { detail: '8/8 moves' },
    ])
  })

  it('shows the experience of a hero on the board without opening it', () => {
    const { ownPlayer } = view
    const [first, second] = ownPlayer.heroes
    if (!first || !second) throw new Error('the fixture needs two heroes')
    const heroes = [
      { ...first, experience: 180, level: 3 },
      { ...second, status: 'defeated' as const, position: null },
    ]
    const changed = { ...view, ownPlayer: { ...ownPlayer, heroes } }
    expect(bottom(inMatch(changed)).heroes).toMatchObject([
      { level: 'Level 3', experience: '180 XP' },
      { level: null, experience: null },
    ])
  })

  it('leads through the end of a turn', () => {
    expect(bottom(inMatch(view)).ready).toEqual({
      label: 'Ready',
      isEnabled: true,
      isAsking: false,
    })
    expect(bottom(inMatch(view), true).ready.label).toBe('End turn?')
    expect(bottom(inMatch(own(true)), true).ready).toEqual({
      label: 'Turn ended',
      isEnabled: false,
      isAsking: false,
    })
  })

  it.each<[string, AppState, string]>([
    ['the opponent', inMatch(own(true)), 'Waiting for the opponent'],
    ['an own route', inMatch(own(true, route)), 'still finishing its route'],
    [
      'the last routes',
      inMatch(own(true), {}, { ready: true }),
      'last routes are finishing',
    ],
  ])('says that the turn waits for %s', (_, app, message) => {
    expect(bottom(app).message).toContain(message)
  })

  it.each<[string, Partial<AppState>]>([
    ['disconnected', { status: { kind: 'reconnecting' } }],
    ['waiting for a confirmation', { pending: aPendingCommand }],
  ])('disables Ready while %s', (_, change) => {
    expect(bottom(inMatch(view, change)).ready.isEnabled).toBe(false)
  })
})

describe('the values of the match', () => {
  const app = inMatch(view)
  const balance = matchDisplayBalance(
    app.room && {
      ...app.room,
      settings: {
        ...displayMatchSettings.defaults,
        turnLimit: 25,
        movementPerTurn: 12,
      },
    },
  )

  it('appear in the in-game screens instead of the defaults', () => {
    expect(describeTopHud(app, balance)?.turn).toBe('Turn 3/25 · Week 1')
    expect(describeTurnNotice(app, null, balance)?.title).toBe('Turn 3 of 25')
    expect(
      describeBottomHud(app, null, null, null, balance)?.heroes[0]?.detail,
    ).toBe('5/12 moves')
  })
})
