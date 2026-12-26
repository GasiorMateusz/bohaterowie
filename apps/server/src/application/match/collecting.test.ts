import { describe, expect, it } from 'vitest'
import {
  drawMatch,
  path,
  testRules as rules,
  withHero,
  withMilitia,
} from '../../tests/support/match-fixture.js'
import { advance, move } from '../../tests/support/play-match.js'
import { projectPlayer, type GameState } from './index.js'

const map = [
  'A.............',
  '..R...........',
  'W.I...........',
  ...Array<string>(10).fill('..............'),
  '.............B',
]
const start = drawMatch({ map, heroes: { a1: [1, 1], b1: [12, 12] } })

function objectOn(state: GameState, x: number, y: number) {
  const id = state.world.tiles[y]?.[x]?.objectId
  return id === undefined ? undefined : state.world.objects[id]
}

function viewOf(state: GameState, playerId: string): string {
  return JSON.stringify(projectPlayer(state, playerId, rules))
}

describe('collecting', () => {
  it('gains a resource once and removes it', () => {
    const collected = advance(move(start, 'a1', path([2, 1], [3, 1])))
    expect(collected.players.a?.resources).toEqual({ gold: 25, wood: 10 })
    expect(objectOn(collected, 2, 1)).toBeUndefined()
    expect(collected.heroes.a1).toMatchObject({
      position: { x: 2, y: 1 },
      activePath: null,
    })
    const again = advance(move(collected, 'a1', path([1, 1], [2, 1])), 2)
    expect(again.players.a?.resources).toEqual({ gold: 25, wood: 10 })
  })

  it('gains Wood as Wood and ends the route', () => {
    const collected = advance(move(start, 'a1', path([0, 2], [0, 3])), 2)
    expect(collected.players.a?.resources).toEqual({ gold: 20, wood: 13 })
    expect(objectOn(collected, 0, 2)).toBeUndefined()
    expect(collected.heroes.a1).toMatchObject({
      position: { x: 0, y: 2 },
      movementRemaining: 7,
    })
  })

  it('picks up an item', () => {
    const collected = advance(move(start, 'a1', path([2, 2])))
    expect(collected.heroes.a1?.inventory).toEqual(['item-2-2'])
    expect(objectOn(collected, 2, 2)).toBeUndefined()
    expect(collected.items).toHaveProperty('item-2-2')
  })

  it('leaves an item that does not fit on the map', () => {
    const inventory = ['u', 'v', 'w', 'x', 'y', 'z']
    const full = withHero(start, 'a1', { inventory })
    const entered = advance(move(full, 'a1', path([2, 2], [2, 3])))
    expect(entered.heroes.a1).toMatchObject({
      position: { x: 2, y: 2 },
      movementRemaining: 7,
      activePath: null,
      inventory,
    })
    expect(objectOn(entered, 2, 2)).toEqual({
      kind: 'item',
      itemId: 'item-2-2',
    })
  })

  it.each([
    ['a1', 'a', 'b1', 'b'],
    ['b1', 'b', 'a1', 'a'],
  ])(
    'gives an object to %s, which enters first',
    (first, winner, second, loser) => {
      const race = drawMatch({ map, heroes: { a1: [1, 1], b1: [3, 1] } })
      const target = path([2, 1])
      const result = advance(move(move(race, first, target), second, target))
      expect(result.players[winner]?.resources.gold).toBe(25)
      expect(result.players[loser]?.resources.gold).toBe(20)
    },
  )

  it('is hidden from an opponent who cannot see it', () => {
    for (const target of path([2, 1], [2, 2])) {
      const collected = advance(move(start, 'a1', [target]))
      expect(viewOf(collected, 'b')).toBe(viewOf(start, 'b'))
      expect(viewOf(collected, 'a')).not.toBe(viewOf(start, 'a'))
    }
  })

  it('removes the object from the view of an opponent who sees it', () => {
    const watched = drawMatch({ map, heroes: { a1: [1, 1], b1: [5, 1] } })
    const seen = (state: GameState) =>
      projectPlayer(state, 'b', rules).tiles[1 * 14 + 2]?.visibleObject
    expect(seen(watched)).toMatchObject({ kind: 'resource' })
    const collected = advance(move(watched, 'a1', path([2, 1])))
    expect(seen(collected)).toBeUndefined()
  })
})

describe('a camp with an artifact', () => {
  const camp = drawMatch({
    map: [
      'A.............',
      '..K...........',
      ...Array<string>(11).fill('..............'),
      '.............B',
    ],
    heroes: { a1: [1, 1], b1: [12, 12] },
  })

  it('gives the artifact and no units', () => {
    const cleared = advance(move(camp, 'a1', path([2, 1])))
    expect(cleared.heroes.a1).toMatchObject({
      position: { x: 2, y: 1 },
      inventory: ['item-2-1'],
    })
    const units = cleared.heroes.a1?.army.stacks.map(
      (stack) => stack.unitTypeId,
    )
    expect(units).toEqual(['militia', 'archer'])
    expect(objectOn(cleared, 2, 1)).toBeUndefined()
  })

  it('leaves the artifact on the tile when the inventory is full', () => {
    const inventory = ['u', 'v', 'w', 'x', 'y', 'z']
    const full = withHero(camp, 'a1', { inventory })
    const cleared = advance(move(full, 'a1', path([2, 1])))
    expect(cleared.heroes.a1).toMatchObject({
      position: { x: 2, y: 1 },
      inventory,
    })
    expect(objectOn(cleared, 2, 1)).toEqual({
      kind: 'item',
      itemId: 'item-2-1',
    })
  })

  it.each([
    ['a draw', 6],
    ['a defeat', 1],
  ])('keeps the camp and its artifact after %s', (_name, militia) => {
    const weak = withMilitia(camp, { a1: militia })
    const fought = advance(move(weak, 'a1', path([2, 1])))
    expect(objectOn(fought, 2, 1)).toMatchObject({
      kind: 'camp',
      artifactId: 'item-2-1',
    })
    expect(fought.heroes.a1?.inventory).toEqual([])
  })
})
