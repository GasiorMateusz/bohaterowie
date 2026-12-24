import type { Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { inMatch } from '../../dev/app-state.js'
import {
  createFixtureView,
  createHero,
  fixtureTownPosition,
} from '../../dev/fixture-view.js'
import type { AppState } from '../../session/index.js'
import { select, tapTile, type Selection } from '../map/index.js'
import { describeSelection } from './selection-view-model.js'

const rules = { movementPerTurn: 8 }
const app = inMatch(createFixtureView())
const show = (selection: Selection, state: AppState = app) =>
  describeSelection(state, select(selection).interaction, rules)
const showTile = (x: number, y: number) =>
  show({ kind: 'tile', coord: { x, y } })

describe('describeSelection', () => {
  it('describes an own hero', () => {
    expect(show({ kind: 'hero', heroId: 'hero-1' })).toMatchObject({
      title: 'Hero 1',
      lines: ['Movement: 5 of 8', 'Army: 10 Militia, 3 Archer'],
      actions: [],
    })
  })

  it('says how much of a route this turn covers', () => {
    const selected = select({ kind: 'hero', heroId: 'hero-1' }).interaction
    const linesTo = (coord: Coord) =>
      describeSelection(app, tapTile(selected, app, coord).interaction, rules)
        ?.lines
    expect(linesTo({ x: 5, y: 14 })).toContain(
      'Route: 1 step. Tap the target again to go.',
    )
    expect(linesTo({ x: 5, y: 5 })).toContain(
      'Route: 8 steps, 5 of them this turn. Tap the target again to go.',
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
    ])
    const status = { kind: 'reconnecting' } as const
    expect(actions(inMatch(view, { status }))).toEqual([
      ['Exchange with Hero 1', false],
      ['Exchange with Garrison', false],
    ])
  })

  it.each([
    ['Gold', 3, 13, 'Contains 7 Gold.'],
    ['Wood', 7, 15, 'Contains 4 Wood.'],
    ['Camp', 7, 11, 'Reward: 3 Archer'],
    ['Neutral group', 3, 10, 'Reward: 8 Gold, 4 Wood'],
    ['Item', 6, 17, 'A hero can pick it up.'],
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
