import type { Coord } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  drawMatch,
  path,
  testRules as rules,
} from '../../tests/support/match-fixture.js'
import { advance, move } from '../../tests/support/play-match.js'
import { executeCommand, type GameState } from './index.js'

/** A '~' tile is swamp: entering it costs two points. */
const swampAhead = [
  'A......',
  '.......',
  '..~....',
  '.......',
  '.......',
  '.......',
  '......B',
]

function heroAt(state: GameState, heroId: string) {
  const hero = state.heroes[heroId]
  return {
    at: hero?.position ? [hero.position.x, hero.position.y] : null,
    movement: hero?.movementRemaining,
    walking: hero?.activePath !== null && hero?.activePath !== undefined,
  }
}

describe('terrain costs', () => {
  it('charges the tile entered, also for a diagonal step', () => {
    const start = drawMatch({ map: swampAhead, heroes: { a1: [1, 1] } })
    const after = advance(move(start, 'a1', path([2, 2])))
    expect(heroAt(after, 'a1')).toEqual({
      at: [2, 2],
      movement: 6,
      walking: false,
    })
  })

  it('spends the points of each tile on a route that crosses terrain of two costs', () => {
    const start = drawMatch({
      map: swampAhead,
      heroes: { a1: [1, 1] },
      movement: 3,
    })
    const route = path([2, 2], [3, 2])
    const first = advance(move(start, 'a1', route))
    expect(heroAt(first, 'a1')).toEqual({
      at: [2, 2],
      movement: 1,
      walking: true,
    })
    expect(heroAt(advance(first), 'a1')).toEqual({
      at: [3, 2],
      movement: 0,
      walking: false,
    })
  })

  it('does not enter a tile it cannot pay for, and keeps the points', () => {
    const start = drawMatch({
      map: swampAhead,
      heroes: { a1: [1, 1] },
      movement: 1,
    })
    const after = advance(move(start, 'a1', path([2, 2])))
    expect(heroAt(after, 'a1')).toEqual({
      at: [1, 1],
      movement: 1,
      walking: false,
    })
  })

  it('accepts a route whatever the cost of its undiscovered tiles', () => {
    // The last tile of the route is more than four tiles away: not explored.
    const route: Coord[] = path([2, 2], [3, 3], [4, 4], [5, 5], [6, 6])
    const state = drawMatch({ map: openMap(12), heroes: { a1: [1, 1] } })
    const costly = withCost(state, { x: 6, y: 6 }, 2)
    const acceptedPath = (game: GameState) => {
      const result = executeCommand(
        game,
        'a',
        { type: 'hero.move', heroId: 'a1', path: route },
        rules,
      )
      if (!result.ok) throw new Error(result.violation.code)
      return result.value.state.heroes.a1?.activePath
    }
    expect(acceptedPath(state)).toEqual(route)
    expect(acceptedPath(costly)).toEqual(route)
  })
})

/** Open ground with each town in an opposite corner. */
function openMap(size: number): string[] {
  return Array.from({ length: size }, (_, y) =>
    y === 0
      ? `A${'.'.repeat(size - 2)}.`
      : y === size - 1
        ? `${'.'.repeat(size - 1)}B`
        : '.'.repeat(size),
  )
}

/** The same match with one tile's movement cost changed. */
function withCost(state: GameState, at: Coord, cost: number): GameState {
  return {
    ...state,
    world: {
      ...state.world,
      tiles: state.world.tiles.map((row) =>
        row.map((tile) =>
          tile.coord.x === at.x && tile.coord.y === at.y
            ? { ...tile, movementCost: cost }
            : tile,
        ),
      ),
    },
  }
}
