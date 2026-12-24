import type { Coord, Hero, MapObject, PlayerId } from '@heroes/shared'
import type {
  GameState,
  MatchPlayer,
  MatchRules,
} from '../../application/match/index.js'
import { defaultBalance } from '../../config/balance.js'
import {
  activateHero,
  createArmy,
  createHero,
} from '../../modules/heroes/index.js'
import { createTown } from '../../modules/settlement/index.js'
import { startTurns } from '../../modules/turns/index.js'
import { visibleCells, type World } from '../../modules/world/index.js'

export const testRules: MatchRules = {
  balance: defaultBalance,
  createId: () => 'created-id',
}

export interface MatchDrawing {
  /**
   * A square map: '.' is open, '#' is blocked, 'A' and 'B' are the towns of the
   * two players and must both appear. Other letters: Resource, Item, Camp,
   * Neutral group.
   */
  map: readonly string[]
  /** An active hero for each entry; `a…` belongs to player A, `b…` to B. */
  heroes: Readonly<Record<string, readonly [number, number]>>
  movement?: number
  playerIds?: readonly [PlayerId, PlayerId]
}

/** A deep-frozen match in its first turn, with every hero in place. */
export function drawMatch({
  map,
  heroes: positions,
  movement = defaultBalance.movementPerTurn,
  playerIds = ['a', 'b'],
}: MatchDrawing): GameState {
  const world = drawWorld(map)
  const heroes = Object.entries(positions).map(([id, [x, y]]): Hero => {
    const ownerId = playerIds[id.startsWith('a') ? 0 : 1]
    const army = createArmy(defaultBalance.startingHeroArmy)
    return activateHero(
      { ...createHero(id, ownerId), army },
      { x, y },
      movement,
    )
  })
  const players = playerIds.map((id, index): MatchPlayer => {
    const own = heroes.filter(({ ownerId }) => ownerId === id)
    return {
      id,
      seat: index === 0 ? 0 : 1,
      resources: { ...defaultBalance.startingResources },
      heroIds: own.map((hero) => hero.id),
      townId: townIds[index === 0 ? 0 : 1],
      explored: visibleCells(
        world,
        own.flatMap(({ position }) => (position === null ? [] : [position])),
        defaultBalance.visionRadius,
      ),
    }
  })
  const towns = players.map(({ id, townId }) =>
    createTown({
      id: townId,
      ownerId: id,
      position: positionOf(world, townId),
      garrison: createArmy(defaultBalance.startingGarrison),
      units: defaultBalance.units,
      startingPoolWeeks: defaultBalance.recruitPoolWeeks.starting,
    }),
  )
  return deepFreeze({
    matchId: 'match',
    phase: 'active',
    mapSeed: 0,
    rngState: '',
    world,
    turns: startTurns(playerIds),
    players: Object.fromEntries(players.map((player) => [player.id, player])),
    heroes: Object.fromEntries(heroes.map((hero) => [hero.id, hero])),
    towns: Object.fromEntries(towns.map((town) => [town.id, town])),
    items: {},
    routeOrder: [],
    result: null,
  })
}

/** Freezes the whole value, so that any attempt to mutate it throws. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

/** Coordinates written as pairs, for example `path([0, 1], [1, 2])`. */
export function path(...pairs: [number, number][]): Coord[] {
  return pairs.map(([x, y]) => ({ x, y }))
}

const townIds = ['town-a', 'town-b'] as const

function drawWorld(rows: readonly string[]): World {
  const objects: Record<string, MapObject> = {}
  const tiles = rows.map((row, y) =>
    [...row].map((symbol, x) => {
      const blocked = symbol === '#'
      const terrain = blocked ? 'mountain' : 'grass'
      const object = objectOf(symbol)
      if (object === null) return { coord: { x, y }, terrain, blocked }
      const objectId = `object-${x}-${y}`
      objects[objectId] = object
      return { coord: { x, y }, terrain, blocked, objectId }
    }),
  )
  if (tiles.some((row) => row.length !== rows.length)) {
    throw new Error('The map must be square')
  }
  return { size: rows.length, tiles, objects }
}

function objectOf(symbol: string): MapObject | null {
  const army = createArmy({ militia: 6 })
  switch (symbol) {
    case '.':
    case '#':
      return null
    case 'A':
      return { kind: 'town', townId: townIds[0] }
    case 'B':
      return { kind: 'town', townId: townIds[1] }
    case 'R':
      return { kind: 'resource', resource: 'gold', amount: 5, collected: false }
    case 'I':
      return { kind: 'item', itemId: 'item-1' }
    case 'C':
      return {
        kind: 'camp',
        guard: army,
        reward: createArmy({ archer: 3 }),
        cleared: false,
      }
    case 'N':
      return {
        kind: 'neutral',
        army,
        reward: { gold: 8, wood: 4 },
        defeated: false,
      }
    default:
      throw new Error(`Unknown map symbol "${symbol}"`)
  }
}

function positionOf({ tiles, objects }: World, townId: string): Coord {
  const tile = tiles.flat().find(({ objectId }) => {
    const object = objectId === undefined ? undefined : objects[objectId]
    return object?.kind === 'town' && object.townId === townId
  })
  if (tile === undefined) throw new Error(`The map has no ${townId}`)
  return tile.coord
}
