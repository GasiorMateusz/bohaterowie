import type { Coord, MapObject } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { inMatch } from '../../dev/app-state.js'
import {
  createFixtureView,
  createHero,
  fixtureTownPosition,
} from '../../dev/fixture-view.js'
import { artifacts } from '../../dev/artifact-fixture.js'
import { basisOf, type AppState } from '../../session/index.js'
import { select, type Selection } from '../map/index.js'
import { describeSelection } from './selection-view-model.js'

const rules = { movementPerTurn: 8, artifacts }
const app = inMatch(createFixtureView())
const show = (selection: Selection, state: AppState = app) =>
  describeSelection(state, select(selection).interaction, rules)
const showTile = (x: number, y: number) =>
  show({ kind: 'tile', coord: { x, y } })

describe('describeSelection', () => {
  it('describes an own hero', () => {
    expect(show({ kind: 'hero', heroId: 'hero-1' })).toMatchObject({
      title: 'Hero 1',
      lines: [
        'Movement: 5 of 8',
        'Army: 10 Militia, 3 Archer',
        'Level: 1',
        'Experience: 0',
      ],
      actions: [{ kind: 'openHero', label: 'Hero', isEnabled: true }],
    })
  })

  it('shows level points only while some are unassigned', () => {
    const hero = {
      ...createHero('hero-1', { x: 3, y: 16 }, 8),
      level: 3,
      statPoints: 4,
    }
    const view = createFixtureView({ ownPlayer: { heroes: [hero] } })
    const lines = show({ kind: 'hero', heroId: 'hero-1' }, inMatch(view))?.lines
    expect(lines).toContain('Level: 3')
    expect(lines).toContain('Unassigned points: 4')
    expect(show({ kind: 'hero', heroId: 'hero-1' })?.lines).not.toContain(
      'Unassigned points: 0',
    )
  })

  function withProgress(change: { statPoints: number; damageBonus: number }) {
    const hero = { ...createHero('hero-1', { x: 3, y: 16 }, 8), ...change }
    return createFixtureView({ ownPlayer: { heroes: [hero] } })
  }
  const selected = { kind: 'hero', heroId: 'hero-1' } as const

  it('offers to assign one point of damage or defense', () => {
    const view = withProgress({ statPoints: 2, damageBonus: 1 })
    const model = show(selected, inMatch(view))
    expect(model?.lines).toContain('Bonus: +1 damage, +0 defense')
    expect(model?.actions).toMatchObject([
      { kind: 'assignPoints', damage: 1, defense: 0, isEnabled: true },
      { kind: 'assignPoints', damage: 0, defense: 1, isEnabled: true },
      { kind: 'openHero' },
    ])
  })

  it('offers nothing to assign without unassigned points', () => {
    const view = withProgress({ statPoints: 0, damageBonus: 2 })
    expect(show(selected, inMatch(view))?.actions).toMatchObject([
      { kind: 'openHero' },
    ])
  })

  it('still offers points after the turn has ended, but not offline', () => {
    const view = withProgress({ statPoints: 2, damageBonus: 0 })
    const ended = {
      ...view,
      ownPlayer: { ...view.ownPlayer, ready: true },
    }
    expect(show(selected, inMatch(ended))?.actions[0]?.isEnabled).toBe(true)
    const offline = inMatch(view, { status: { kind: 'reconnecting' } })
    expect(show(selected, offline)?.actions[0]?.isEnabled).toBe(false)
  })

  it('shows the experience that a hero has earned', () => {
    const hero = {
      ...createHero('hero-1', { x: 3, y: 16 }, 8),
      experience: 180,
    }
    const view = createFixtureView({ ownPlayer: { heroes: [hero] } })
    expect(
      show({ kind: 'hero', heroId: 'hero-1' }, inMatch(view))?.lines,
    ).toContain('Experience: 180')
  })

  it('shows the route the server priced, and that a route is being asked for', () => {
    const selected = select({ kind: 'hero', heroId: 'hero-1' }).interaction
    const basis = basisOf(app.view ?? createFixtureView())
    const path: Coord[] = [
      { x: 4, y: 15 },
      { x: 5, y: 14 },
    ]
    const priced = {
      ...selected,
      preview: {
        heroId: 'hero-1',
        target: { x: 5, y: 14 },
        path,
        totalCost: 3,
        basis,
      },
    }
    expect(describeSelection(app, priced, rules)?.lines).toContain(
      'Route: 2 steps, cost 3. Tap the target again to go.',
    )
    const asking = {
      ...selected,
      planning: { requestId: 'r', heroId: 'hero-1', target: { x: 5, y: 14 } },
    }
    expect(describeSelection(app, asking, rules)?.lines).toContain(
      'Asking the server for a route…',
    )
  })

  it('offers exchanges, but not while nothing can be sent', () => {
    const heroes = [
      createHero('hero-1', { x: 3, y: 16 }, 8),
      createHero('hero-2', fixtureTownPosition, 8),
    ]
    const view = createFixtureView({ ownPlayer: { heroes } })
    const actions = (state: AppState) =>
      show({ kind: 'hero', heroId: 'hero-2' }, state)?.actions.map(
        ({ label, isEnabled }) => [label, isEnabled],
      )
    expect(actions(inMatch(view))).toEqual([
      ['Exchange with Hero 1', true],
      ['Exchange with Garrison', true],
      ['Hero', true],
    ])
    const status = { kind: 'reconnecting' } as const
    expect(actions(inMatch(view, { status }))).toEqual([
      ['Exchange with Hero 1', false],
      ['Exchange with Garrison', false],
      ['Hero', true],
    ])
  })

  it.each([
    ['Gold', 3, 13, 'Contains 7 Gold.'],
    ['Wood', 7, 15, 'Contains 4 Wood.'],
    ['Camp', 7, 11, 'Reward: 3 Archer'],
    ['Neutral group', 3, 10, 'Reward: 8 Gold, 4 Wood'],
    ['Artifact', 6, 17, 'A hero can pick it up.'],
    ['Enemy hero', 8, 13, 'Army: 10 Militia'],
  ])('describes what is in sight: %s', (title, x, y, line) => {
    const model = showTile(x, y)
    expect(model?.title).toBe(title)
    expect(model?.lines).toContain(line)
  })

  it('says nothing about a tile without anything in sight', () => {
    expect(showTile(17, 2)).toBeNull()
  })
})

describe('unit levels of an own army', () => {
  it('shows each level and the experience still needed', () => {
    const hero = {
      ...createHero('hero-1', { x: 3, y: 16 }, 8),
      army: {
        stacks: [
          {
            unitTypeId: 'militia',
            count: 10,
            level: 1,
            experienceToNext: 29,
          },
          {
            unitTypeId: 'archer',
            count: 3,
            level: 3,
            experienceToNext: null,
          },
        ],
      },
    }
    const view = createFixtureView({ ownPlayer: { heroes: [hero] } })
    expect(
      show({ kind: 'hero', heroId: 'hero-1' }, inMatch(view))?.lines,
    ).toContain('Army: 10 Militia (level 1, 29 XP to next), 3 Archer (level 3)')
  })
})

describe('artifacts in the selection', () => {
  it('shows the movement that the worn boots give', () => {
    const hero = {
      ...createHero('hero-1', { x: 3, y: 16 }, 8),
      equipment: { boots: 'b' },
    }
    const view = createFixtureView({
      ownPlayer: { heroes: [hero], artifacts: { b: 'worn-boots' } },
    })
    expect(
      show({ kind: 'hero', heroId: 'hero-1' }, inMatch(view))?.lines,
    ).toContain('Movement: 8 of 9')
  })

  const onTile = (visibleObject: MapObject & object) => {
    const view = createFixtureView()
    const tiles = view.tiles.map((tile) =>
      tile.coord.x === 5 && tile.coord.y === 13
        ? { ...tile, visibility: 'visible' as const, visibleObject }
        : tile,
    )
    return show(
      { kind: 'tile', coord: { x: 5, y: 13 } },
      inMatch({ ...view, tiles }),
    )
  }

  it('names an artifact on a tile without its changes', () => {
    const model = onTile({
      kind: 'item',
      itemId: 'i',
      artifactType: 'horned-helm',
    })
    expect(model).toMatchObject({
      title: 'Horned Helm',
      lines: ['Helmet, level 2', 'A hero can pick it up.'],
    })
  })

  it('names the artifact that a camp gives', () => {
    const model = onTile({
      kind: 'camp',
      guard: { stacks: [{ unitTypeId: 'militia', count: 6 }] },
      reward: { stacks: [] },
      cleared: false,
      artifactId: 'i',
      artifactType: 'horned-helm',
    })
    expect(model?.lines).toContain('Reward: Horned Helm (Helmet, level 2)')
  })
})
