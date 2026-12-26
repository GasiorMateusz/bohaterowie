import { describe, expect, it } from 'vitest'
import {
  deepFreeze,
  drawMatch,
  path,
  testRules as rules,
} from '../../tests/support/match-fixture.js'
import {
  advanceRoutes,
  endByDisconnect,
  executeCommand,
  projectPlayer,
  type GameState,
} from './index.js'

/** Wide enough for two heroes that do not see each other (radius 4). */
const wideMap = [
  'A.............',
  ...Array<string>(12).fill('..............'),
  '.............B',
]

function walk(
  state: GameState,
  playerId: string,
  heroId: string,
  ...steps: [number, number][]
): GameState[] {
  const ordered = executeCommand(
    state,
    playerId,
    { type: 'hero.move', heroId, path: path(...steps) },
    rules,
  )
  if (!ordered.ok) throw new Error(ordered.violation.message)
  const states = [ordered.value.state]
  for (let current = ordered.value.state; current.routeOrder.length > 0;) {
    current = deepFreeze(advanceRoutes(current, rules).state)
    states.push(current)
  }
  return states
}

function viewOf(state: GameState, playerId: string): string {
  return JSON.stringify(projectPlayer(state, playerId, rules))
}

function enemiesOf(state: GameState, playerId: string) {
  return projectPlayer(state, playerId, rules).visibleEnemies
}

describe('what the opponent does out of sight', () => {
  it('leaves the view byte-identical at every step', () => {
    const start = drawMatch({
      map: wideMap,
      heroes: { a1: [1, 1], b1: [12, 12] },
    })
    const steps = walk(start, 'a', 'a1', [2, 1], [3, 2], [4, 3])
    expect(steps).toHaveLength(4)
    for (const state of steps) {
      expect(viewOf(state, 'b')).toBe(viewOf(start, 'b'))
      expect(viewOf(state, 'a')).not.toBe(viewOf(start, 'a'))
    }
  })

  it('hides a collision with an obstacle', () => {
    const map = wideMap.map((row, y) => (y === 1 ? '......#.......' : row))
    const start = drawMatch({ map, heroes: { a1: [1, 1], b1: [12, 12] } })
    const steps = walk(
      start,
      'a',
      'a1',
      ...([2, 3, 4, 5, 6, 7].map((x) => [x, 1]) as [number, number][]),
    )
    expect(steps.at(-1)?.heroes.a1?.position).toEqual({ x: 5, y: 1 })
    for (const state of steps) {
      expect(viewOf(state, 'b')).toBe(viewOf(start, 'b'))
    }
  })

  it('hides movement over tiles that the player explored earlier', () => {
    const drawn = drawMatch({
      map: wideMap,
      heroes: { a1: [1, 1], b1: [12, 12] },
    })
    const everything = new Set(
      drawn.world.tiles.flat().map(({ coord }) => `${coord.x},${coord.y}`),
    )
    const start = deepFreeze({
      ...drawn,
      players: {
        ...drawn.players,
        b: { ...drawn.players.b!, explored: everything },
      },
    })
    for (const state of walk(start, 'a', 'a1', [2, 1], [3, 1])) {
      expect(viewOf(state, 'b')).toBe(viewOf(start, 'b'))
    }
  })

  it('does not remember objects on tiles that are out of sight', () => {
    const map = wideMap.map((row, y) => (y === 1 ? '.R............' : row))
    const start = drawMatch({ map, heroes: { a1: [5, 1], b1: [12, 12] } })
    const tileAt = (state: GameState) =>
      projectPlayer(state, 'a', rules).tiles[1 * 14 + 1]
    expect(tileAt(start)).toMatchObject({
      visibility: 'visible',
      visibleObject: { kind: 'resource' },
    })
    const left = walk(start, 'a', 'a1', [6, 1]).at(-1)!
    expect(tileAt(left)).toEqual({
      coord: { x: 1, y: 1 },
      visibility: 'explored',
      terrain: 'grassland',
      blocked: false,
      movementCost: 1,
    })
  })
})

describe('what the player sees of the enemy', () => {
  const start = drawMatch({
    map: wideMap,
    heroes: { a1: [2, 6], a2: [2, 1], b1: [7, 6] },
  })

  it('shows a hero only while it is in sight', () => {
    expect(enemiesOf(start, 'b')).toEqual([])
    const [, near, away] = [
      start,
      walk(start, 'a', 'a1', [3, 6]).at(-1)!,
      walk(start, 'a', 'a1', [3, 6], [2, 6]).at(-1)!,
    ]
    expect(enemiesOf(near, 'b')).toEqual([
      {
        playerId: 'a',
        heroes: [
          {
            id: 'a1',
            position: { x: 3, y: 6 },
            army: start.heroes.a1?.army,
          },
        ],
      },
    ])
    expect(enemiesOf(away, 'b')).toEqual([])
    expect(viewOf(away, 'b')).toBe(viewOf(start, 'b'))
  })

  it('shows a town in sight, but not from the own town', () => {
    const besieged = drawMatch({
      map: wideMap,
      heroes: { a1: [6, 6], b1: [4, 4] },
    })
    expect(enemiesOf(besieged, 'b')).toMatchObject([
      { heroes: [{ id: 'a1' }], town: { id: 'town-a' } },
    ])

    const unattended = drawMatch({
      map: wideMap,
      heroes: { a1: [11, 11], b1: [1, 9] },
    })
    // Player B has a town next to this hero, but no hero that sees it.
    expect(enemiesOf(unattended, 'b')).toEqual([])
    expect(enemiesOf(unattended, 'a')).toMatchObject([
      { heroes: [], town: { id: 'town-b' } },
    ])
  })
})

it('shows both players the first result only', () => {
  const start = drawMatch({ map: wideMap, heroes: { a1: [1, 1] } })
  const ended = endByDisconnect(start)
  const result = { winnerId: null, reason: 'disconnect' }
  for (const playerId of ['a', 'b']) {
    expect(projectPlayer(ended, playerId, rules)).toMatchObject({
      phase: 'ended',
      result,
    })
  }
  expect(endByDisconnect(ended)).toBe(ended)
})

describe('what a player learns during a battle', () => {
  it('adds only the battle to the view and names no player in it', () => {
    const state = {
      ...drawMatch({
        map: ['A.....', '......', '......', '......', '......', '.....B'],
        heroes: { a1: [2, 2], b1: [3, 2] },
      }),
      rngState: '0000002a',
    }
    const attackerId = state.heroes.a1?.ownerId ?? ''
    const defenderId = state.heroes.b1?.ownerId ?? ''
    const [last] = walk(state, attackerId, 'a1', [3, 2]).slice(-1)
    if (last === undefined) throw new Error('no state')
    const during = projectPlayer(last, attackerId, rules)
    expect(during.battle).toBeDefined()
    const { battle, ...rest } = during
    // Without the battle, the same state gives exactly the same view.
    expect(rest).toEqual(
      projectPlayer({ ...last, battle: null }, attackerId, rules),
    )

    // Whole strings only: short player ids also occur inside words.
    const wire = JSON.stringify(battle)
    const strings = wire.split('"')
    expect(strings).not.toContain(attackerId)
    expect(strings).not.toContain(defenderId)
    expect(wire).not.toMatch(/resources|ownerId|garrison/)
  })
})

describe('unit levels in the view', () => {
  const start = drawMatch({
    map: wideMap,
    heroes: { a1: [5, 5], b1: [6, 5] },
  })
  const hero = start.heroes.a1!
  const army = {
    stacks: [{ unitTypeId: 'militia', count: 10, experience: 160 }],
  }
  const state = deepFreeze({
    ...start,
    heroes: { ...start.heroes, a1: { ...hero, army } },
  })

  it('tells the owner the level and the experience still needed', () => {
    const view = projectPlayer(state, 'a', rules)
    expect(view.ownPlayer.heroes[0]?.army.stacks).toEqual([
      {
        unitTypeId: 'militia',
        count: 10,
        experience: 160,
        level: 1,
        experienceToNext: 29,
      },
    ])
    expect(view.ownPlayer.town.garrison.stacks[0]).toMatchObject({
      level: 0,
      experienceToNext: 15,
    })
  })

  it('tells the opponent neither', () => {
    const [enemy] = projectPlayer(state, 'b', rules).visibleEnemies
    expect(enemy?.heroes[0]?.army.stacks).toStrictEqual([
      { unitTypeId: 'militia', count: 10 },
    ])
  })
})
