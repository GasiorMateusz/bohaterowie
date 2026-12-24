import type { Coord, Hero, PlayerView } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { aPendingCommand, inMatch } from '../../dev/app-state.js'
import { sketchView } from '../../dev/sketch-view.js'
import type { AppState } from '../../session/index.js'
import {
  noInteraction,
  reconcileInteraction,
  select,
  tapTile,
  type MapInteraction,
} from './map-interaction.js'

const rows = ['1....', '.$.#.', '..T.2', 'E....']
const view = sketchView(rows)
const app = inMatch(view)
const heroSelected = select({ kind: 'hero', heroId: 'hero-1' }).interaction

function tap(interaction: MapInteraction, x: number, y: number, state = app) {
  return tapTile(interaction, state, { x, y })
}

function changeHero(base: PlayerView, id: string, change: Partial<Hero>) {
  const { ownPlayer } = base
  const heroes = ownPlayer.heroes.map((hero) =>
    hero.id === id ? { ...hero, ...change } : hero,
  )
  return { ...base, ownPlayer: { ...ownPlayer, heroes } }
}

function newer(base: PlayerView): PlayerView {
  return { ...base, viewVersion: base.viewVersion + 1 }
}

describe('tapping without a selected hero', () => {
  it.each([
    ['an own hero', 0, 0, { kind: 'hero', heroId: 'hero-1' }],
    ['the own town', 2, 2, { kind: 'town' }],
    ['an object', 1, 1, { kind: 'tile', coord: { x: 1, y: 1 } }],
    ['an enemy hero', 0, 3, { kind: 'tile', coord: { x: 0, y: 3 } }],
    ['an empty tile', 3, 0, null],
  ])('selects %s', (_, x, y, selection) => {
    const town = select({ kind: 'town' }).interaction
    for (const before of [noInteraction, town]) {
      expect(tap(before, x, y)).toEqual({
        interaction: { selection, preview: null, hint: null },
        command: null,
      })
    }
  })
})

describe('tapping with a selected hero', () => {
  it('previews first and sends the previewed path second', () => {
    const first = tap(heroSelected, 2, 0)
    expect(first.command).toBeNull()
    expect(first.interaction.preview?.path).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ])

    const second = tap(first.interaction, 2, 0)
    expect(second.command).toEqual({
      type: 'hero.move',
      heroId: 'hero-1',
      path: first.interaction.preview?.path,
    })
    expect(second.interaction).toEqual(heroSelected)
  })

  it('replaces the preview when another tile is tapped', () => {
    const first = tap(heroSelected, 2, 0)
    const second = tap(first.interaction, 0, 2)
    expect(second.command).toBeNull()
    expect(second.interaction.preview?.target).toEqual({ x: 0, y: 2 })
  })

  it('previews a way to objects, enemies, and the own town', () => {
    for (const [x, y] of [
      [1, 1],
      [0, 3],
      [2, 2],
    ] as const) {
      expect(tap(heroSelected, x, y).interaction.preview?.target).toEqual({
        x,
        y,
      })
    }
  })

  it('selects another own hero instead of walking into it', () => {
    const { preview } = tap(heroSelected, 2, 0).interaction
    const result = tap({ ...heroSelected, preview }, 4, 2)
    expect(result.command).toBeNull()
    expect(result.interaction).toEqual(
      select({ kind: 'hero', heroId: 'hero-2' }).interaction,
    )
  })

  it('switches between a hero and the town below it', () => {
    const state = inMatch(
      changeHero(view, 'hero-1', { position: { x: 2, y: 2 } }),
    )
    const town = tap(heroSelected, 2, 2, state).interaction
    expect(town.selection).toEqual({ kind: 'town' })
    expect(tap(town, 2, 2, state).interaction.selection).toEqual({
      kind: 'hero',
      heroId: 'hero-1',
    })
  })

  const ownReady = {
    ...view,
    ownPlayer: { ...view.ownPlayer, ready: true },
  }
  const onItsWay: Coord[] = [{ x: 1, y: 0 }]
  it.each<[string, AppState, string]>([
    ['an obstacle', app, 'obstacle'],
    [
      'no movement',
      inMatch(changeHero(view, 'hero-1', { movementRemaining: 0 })),
      'no movement left',
    ],
    [
      'an active route',
      inMatch(changeHero(view, 'hero-1', { activePath: onItsWay })),
      'already on its way',
    ],
    ['a finished turn', inMatch(ownReady), 'ended your turn'],
    [
      'no connection',
      inMatch(view, { status: { kind: 'reconnecting' } }),
      'not connected',
    ],
    [
      'a pending command',
      inMatch(view, { pending: aPendingCommand }),
      'Waiting for the server',
    ],
  ])('explains that %s prevents a route', (_, state, reason) => {
    const { interaction, command } = tap(heroSelected, 3, 1, state)
    expect(command).toBeNull()
    expect(interaction.preview).toBeNull()
    expect(interaction.hint).toContain(reason)
    expect(interaction.selection).toEqual(heroSelected.selection)
  })

  it('does not confirm a route while a command is pending, but keeps it', () => {
    const { interaction } = tap(heroSelected, 2, 0)
    const state = inMatch(view, { pending: aPendingCommand })
    const result = tap(interaction, 2, 0, state)
    expect(result.command).toBeNull()
    expect(result.interaction.preview).toEqual(interaction.preview)
  })
})

describe('a newer view', () => {
  const { interaction } = tap(heroSelected, 2, 0)

  it('leaves everything alone while the view is the same', () => {
    expect(reconcileInteraction(interaction, app)).toBe(interaction)
  })

  it('plans the route again around what has appeared', () => {
    const next = newer(sketchView(['1$...', '.$.#.', '..T.2', 'E....']))
    const { preview } = reconcileInteraction(interaction, inMatch(next))
    expect(preview?.target).toEqual({ x: 2, y: 0 })
    expect(preview?.basis.viewVersion).toBe(next.viewVersion)
    expect(preview?.path).not.toContainEqual({ x: 1, y: 0 })
  })

  it('drops a route whose target turned out to be blocked, with a reason', () => {
    const next = newer(sketchView(['1.#..', '.$.#.', '..T.2', 'E....']))
    const result = reconcileInteraction(interaction, inMatch(next))
    expect(result.preview).toBeNull()
    expect(result.hint).toContain('obstacle')
  })

  it.each<[string, AppState]>([
    [
      'the hero has started to move',
      inMatch(
        newer(changeHero(view, 'hero-1', { activePath: [{ x: 1, y: 1 }] })),
      ),
    ],
    [
      'an own hero stands on the target',
      inMatch(newer(changeHero(view, 'hero-2', { position: { x: 2, y: 0 } }))),
    ],
    [
      'the turn has ended',
      inMatch(
        newer({ ...view, ownPlayer: { ...view.ownPlayer, ready: true } }),
      ),
    ],
    [
      'the connection is lost',
      inMatch(view, { status: { kind: 'reconnecting' } }),
    ],
  ])('drops the route but not the selection when %s', (_, state) => {
    const result = reconcileInteraction(interaction, state)
    expect(result).toEqual({ ...interaction, preview: null })
  })

  it('drops the selection of a defeated hero', () => {
    const defeated = newer(
      changeHero(view, 'hero-1', { status: 'defeated', position: null }),
    )
    expect(reconcileInteraction(interaction, inMatch(defeated))).toEqual(
      noInteraction,
    )
  })

  it('forgets an enemy as soon as it is out of sight', () => {
    const enemy = tap(noInteraction, 0, 3).interaction
    const next = newer({ ...view, visibleEnemies: [] })
    expect(reconcileInteraction(enemy, inMatch(next))).toEqual(noInteraction)
  })
})
