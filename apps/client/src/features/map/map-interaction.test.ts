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

/** The state after the server answered the request `requestId`. */
function answeredWith(
  requestId: string,
  target: Coord,
  path: Coord[],
  totalCost = path.length,
): AppState {
  return inMatch(view, {
    routePreview: {
      type: 'route.preview',
      requestId,
      heroId: 'hero-1',
      target,
      path,
      totalCost,
    },
  })
}

/** Asks for the route to `target` and settles on the server's answer. */
function routeTo(target: Coord, path: Coord[] = [target]): MapInteraction {
  const asked = tap(heroSelected, target.x, target.y)
  const planning = {
    ...asked.interaction,
    planning: { requestId: 'preview-1', heroId: 'hero-1', target },
  }
  return reconcileInteraction(planning, answeredWith('preview-1', target, path))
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
        interaction: { selection, preview: null, planning: null, hint: null },
        command: null,
        plan: null,
      })
    }
  })
})

describe('tapping with a selected hero', () => {
  it('asks the server for the route first, and does not send a move', () => {
    const first = tap(heroSelected, 2, 0)
    expect(first.command).toBeNull()
    expect(first.plan).toEqual({ heroId: 'hero-1', target: { x: 2, y: 0 } })
    expect(first.interaction.preview).toBeNull()
  })

  it('shows the answered route, and sends its path on the second tap', () => {
    const path = [
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]
    const shown = routeTo({ x: 2, y: 0 }, path)
    expect(shown.preview).toMatchObject({ target: { x: 2, y: 0 }, path })

    const second = tap(shown, 2, 0)
    expect(second.command).toEqual({
      type: 'hero.move',
      heroId: 'hero-1',
      path,
    })
    expect(second.interaction).toEqual(heroSelected)
  })

  it('shows no route when the server leaves no step, and says why', () => {
    const planning = {
      ...tap(heroSelected, 2, 0).interaction,
      planning: {
        requestId: 'preview-1',
        heroId: 'hero-1',
        target: { x: 2, y: 0 },
      },
    }
    const answered = answeredWith('preview-1', { x: 2, y: 0 }, [], 0)
    const result = reconcileInteraction(planning, answered)
    expect(result.preview).toBeNull()
    expect(result.planning).toBeNull()
    expect(result.hint).toContain('no step can be taken')
  })

  it('keeps the path and cost exactly as the server sent them', () => {
    const path = [
      { x: 0, y: 1 },
      { x: 1, y: 2 },
    ]
    const shown = routeTo({ x: 1, y: 2 }, path)
    expect(shown.preview?.path).toEqual(path)
    expect(shown.preview?.totalCost).toBe(2)
  })

  it('does not settle on an answer to another request', () => {
    const planning = {
      ...tap(heroSelected, 2, 0).interaction,
      planning: {
        requestId: 'preview-1',
        heroId: 'hero-1',
        target: { x: 2, y: 0 },
      },
    }
    const other = answeredWith('preview-9', { x: 2, y: 0 }, [{ x: 2, y: 0 }])
    const result = reconcileInteraction(planning, other)
    expect(result.preview).toBeNull()
    expect(result.planning).toEqual(planning.planning)
  })

  it('drops the plan when the server refuses it', () => {
    const planning = {
      ...tap(heroSelected, 2, 0).interaction,
      planning: {
        requestId: 'preview-1',
        heroId: 'hero-1',
        target: { x: 2, y: 0 },
      },
    }
    const refused = inMatch(view, {
      rejection: {
        requestId: 'preview-1',
        code: 'INVALID_PATH',
        message: 'No known route reaches this tile',
      },
    })
    const result = reconcileInteraction(planning, refused)
    expect(result.planning).toBeNull()
    expect(result.preview).toBeNull()
  })

  it('asks again for another tile, and replaces the shown route', () => {
    const shown = routeTo({ x: 2, y: 0 })
    const second = tap(shown, 0, 2)
    expect(second.command).toBeNull()
    expect(second.plan).toEqual({ heroId: 'hero-1', target: { x: 0, y: 2 } })
    expect(second.interaction.preview).toBeNull()
  })

  it('asks for a way to objects, enemies, and the own town', () => {
    for (const [x, y] of [
      [1, 1],
      [0, 3],
      [2, 2],
    ] as const) {
      expect(tap(heroSelected, x, y).plan?.target).toEqual({ x, y })
    }
  })

  it('selects another own hero instead of walking into it', () => {
    const shown = routeTo({ x: 2, y: 0 })
    const result = tap(shown, 4, 2)
    expect(result.command).toBeNull()
    expect(result.plan).toBeNull()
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
    const { interaction, command, plan } = tap(heroSelected, 3, 1, state)
    expect(command).toBeNull()
    expect(plan).toBeNull()
    expect(interaction.preview).toBeNull()
    expect(interaction.hint).toContain(reason)
    expect(interaction.selection).toEqual(heroSelected.selection)
  })

  it('does not ask the server for a tile outside the map', () => {
    for (const [x, y] of [
      [-1, 1],
      [1, -1],
      [5, 1],
      [1, 4],
    ] as const) {
      const { interaction, plan, command } = tap(heroSelected, x, y)
      expect(plan).toBeNull()
      expect(command).toBeNull()
      expect(interaction.hint).toBe('That tile is outside the map.')
    }
  })

  it('explains a tile that an obstacle blocks, without asking the server', () => {
    const { interaction, plan } = tap(heroSelected, 3, 1)
    expect(plan).toBeNull()
    expect(interaction.hint).toContain('obstacle')
  })

  it('does not confirm a route while a command is pending, but keeps it', () => {
    const shown = routeTo({ x: 2, y: 0 })
    const state = inMatch(view, { pending: aPendingCommand })
    const result = tap(shown, 2, 0, state)
    expect(result.command).toBeNull()
    expect(result.interaction.preview).toEqual(shown.preview)
  })
})

describe('a newer view', () => {
  const interaction = routeTo({ x: 2, y: 0 })

  it('leaves everything alone while the view is the same', () => {
    expect(reconcileInteraction(interaction, app)).toBe(interaction)
  })

  it('drops the route, so that the next tap asks again', () => {
    const next = newer(sketchView(['1$...', '.$.#.', '..T.2', 'E....']))
    const result = reconcileInteraction(interaction, inMatch(next))
    expect(result.preview).toBeNull()
    expect(result.selection).toEqual(interaction.selection)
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
