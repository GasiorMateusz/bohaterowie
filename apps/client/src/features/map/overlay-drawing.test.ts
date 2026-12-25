import { describe, expect, it } from 'vitest'
import { aPendingCommand, inMatch } from '../../dev/app-state.js'
import { sketchView } from '../../dev/sketch-view.js'
import { basisOf } from '../../session/index.js'
import { noInteraction, select } from './map-interaction.js'
import { drawOverlay } from './overlay-drawing.js'

const view = sketchView(['1....', '....T'], { movement: 2 })
const app = inMatch(view)
const heroSelected = select({ kind: 'hero', heroId: 'hero-1' }).interaction

describe('drawOverlay', () => {
  it('shows the range of the selected hero and the server route', () => {
    const path = [1, 2, 3, 4].map((x) => ({ x, y: 0 }))
    const interaction = {
      ...heroSelected,
      preview: {
        heroId: 'hero-1',
        target: { x: 4, y: 0 },
        path,
        totalCost: 4,
        basis: basisOf(view),
      },
    }
    const drawing = drawOverlay(app, interaction)
    expect(drawing.selected).toEqual({ x: 0, y: 0 })
    expect(drawing.range).toHaveLength(5)
    expect(drawing.routes).toEqual([
      { kind: 'preview', from: { x: 0, y: 0 }, path, reachable: 4 },
    ])
  })

  it('shows confirmed routes without any selection', () => {
    const [hero] = view.ownPlayer.heroes
    if (hero === undefined) throw new Error('The sketch has no hero')
    const activePath = [1, 2, 3].map((x) => ({ x, y: 0 }))
    const moving = {
      ...view,
      ownPlayer: { ...view.ownPlayer, heroes: [{ ...hero, activePath }] },
    }
    expect(drawOverlay(inMatch(moving), noInteraction)).toEqual({
      selected: null,
      range: [],
      routes: [
        {
          kind: 'active',
          from: { x: 0, y: 0 },
          path: activePath,
          reachable: 2,
        },
      ],
    })
    expect(drawOverlay(inMatch(moving), heroSelected).range).toEqual([])
  })

  it('keeps the range during the short wait for a confirmation', () => {
    const waiting = inMatch(view, { pending: aPendingCommand })
    expect(drawOverlay(waiting, heroSelected).range).toHaveLength(5)
  })
})
