import type { Coord, Hero, MapObject, OwnTown, PlayerId } from '@heroes/shared'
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
import {
  visibleCells,
  type Tile,
  type World,
} from '../../modules/world/index.js'

export const testRules: MatchRules = {
  balance: defaultBalance,
  createId: () => 'created-id',
}

export interface MatchDrawing {
  /**
   * A square map: '.' is open, '#' is blocked, 'A' and 'B' are the towns of the
   * two players and must both appear. Other letters: Resource (5 Gold),
   * Wood (3), Item (`item-x-y`), Camp, camp with an artifact (`K`, `item-x-y`),
   * Neutral group.
   */
  map: readonly string[]
  /** An active hero for each entry; `a…` belongs to player A, `b…` to B. */
  heroes: Readonly<Record<string, readonly [number, number]>>
  /** Heroes that wait to be hired, named like the active ones. */
  reserves?: readonly string[]
  movement?: number
  playerIds?: readonly [PlayerId, PlayerId]
}

/** A deep-frozen match in its first turn, with every hero in place. */
export function drawMatch({
  map,
  heroes: positions,
  reserves = [],
  movement = defaultBalance.movementPerTurn,
  playerIds = ['a', 'b'],
}: MatchDrawing): GameState {
  const world = drawWorld(map)
  const ownerOf = (heroId: string) => playerIds[heroId.startsWith('a') ? 0 : 1]
  const active = Object.entries(positions).map(([id, [x, y]]): Hero => {
    const army = createArmy(defaultBalance.startingHeroArmy)
    return activateHero(
      { ...createHero(id, ownerOf(id)), army },
      { x, y },
      movement,
    )
  })
  const heroes = [
    ...active,
    ...reserves.map((id) => createHero(id, ownerOf(id))),
  ]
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
    stockedTown(
      createTown({
        id: townId,
        ownerId: id,
        position: positionOf(world, townId),
        garrison: createArmy(defaultBalance.startingGarrison),
        unitTypeIds: Object.keys(defaultBalance.units),
      }),
    ),
  )
  return deepFreeze({
    matchId: 'match',
    phase: 'active',
    mapSeed: 0,
    rngState: '00000001',
    world,
    turns: startTurns(playerIds),
    players: Object.fromEntries(players.map((player) => [player.id, player])),
    heroes: Object.fromEntries(heroes.map((hero) => [hero.id, hero])),
    towns: Object.fromEntries(towns.map((town) => [town.id, town])),
    items: Object.fromEntries(
      Object.values(world.objects).flatMap((object) => {
        const id =
          object.kind === 'item'
            ? object.itemId
            : object.kind === 'camp'
              ? object.artifactId
              : undefined
        if (id === undefined) return []
        const typeId = object.kind === 'camp' ? 'sunblade' : 'leather-cap'
        return [[id, { id, typeId }]]
      }),
    ),
    routeOrder: [],
    battle: null,
    battleQueue: [],
    trails: {},
    result: null,
  })
}

/** The town with every unit building at level 1 and one week of recruits. */
export function stockedTown(town: OwnTown): OwnTown {
  const levels = Object.entries(defaultBalance.buildings.units)
  const weekly = Object.fromEntries(
    levels.map(([id, [first]]) => [id, first?.weeklyGrowth ?? 0]),
  )
  return {
    ...town,
    buildings: {
      ...town.buildings,
      ...Object.fromEntries(levels.map(([id]) => [id, 1])),
    },
    weeklyGrowth: weekly,
    availableRecruits: { ...weekly },
  }
}

/** The same match with a changed hero. */
export function withHero(
  state: GameState,
  heroId: string,
  change: Partial<Hero>,
): GameState {
  const hero = state.heroes[heroId]
  if (hero === undefined) throw new Error(`The match has no hero ${heroId}`)
  return deepFreeze({
    ...state,
    heroes: { ...state.heroes, [heroId]: { ...hero, ...change } },
  })
}

/** The same match with armies of militia, which have strength 1 each. */
export function withMilitia(
  state: GameState,
  counts: Readonly<Record<string, number>>,
): GameState {
  return Object.entries(counts).reduce(
    (current, [heroId, militia]) =>
      withHero(current, heroId, { army: createArmy({ militia }) }),
    state,
  )
}

/** Freezes the whole value, so that any attempt to mutate it throws. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

/** The keys of all cells within the radius of a centre, without the map's help. */
export function cellsAround(
  size: number,
  radius: number,
  ...centres: [number, number][]
): Set<string> {
  const cells = new Set<string>()
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const isNear = centres.some(
        ([cx, cy]) => Math.abs(cx - x) <= radius && Math.abs(cy - y) <= radius,
      )
      if (isNear) cells.add(`${x},${y}`)
    }
  }
  return cells
}

/** Coordinates written as pairs, for example `path([0, 1], [1, 2])`. */
export function path(...pairs: [number, number][]): Coord[] {
  return pairs.map(([x, y]) => ({ x, y }))
}

const townIds = ['town-a', 'town-b'] as const

function drawWorld(rows: readonly string[]): World {
  const objects: Record<string, MapObject> = {}
  const tiles = rows.map((row, y) =>
    [...row].map((symbol, x): Tile => {
      const blocked = symbol === '#'
      // Plain tiles are grassland and cost one point, as on the default map;
      // '~' is swamp, which costs two.
      const swamp = symbol === '~'
      const open: Tile = {
        coord: { x, y },
        terrain: blocked ? 'mountain' : swamp ? 'swamp' : 'grassland',
        blocked,
        zoneId: blocked ? null : 'start-a',
        biome: blocked ? null : swamp ? 'swamp' : 'grassland',
        movementCost: blocked ? null : swamp ? 2 : 1,
      }
      const object = objectOf(symbol, `item-${x}-${y}`)
      if (object === null) return open
      const objectId = `object-${x}-${y}`
      objects[objectId] = object
      return { ...open, objectId }
    }),
  )
  if (tiles.some((row) => row.length !== rows.length)) {
    throw new Error('The map must be square')
  }
  return { size: rows.length, tiles, objects }
}

function objectOf(symbol: string, itemId: string): MapObject | null {
  const army = createArmy({ militia: 6 })
  switch (symbol) {
    case '.':
    case '#':
    case '~':
      return null
    case 'A':
      return { kind: 'town', townId: townIds[0] }
    case 'B':
      return { kind: 'town', townId: townIds[1] }
    case 'R':
      return { kind: 'resource', resource: 'gold', amount: 5, collected: false }
    case 'W':
      return { kind: 'resource', resource: 'wood', amount: 3, collected: false }
    case 'I':
      return { kind: 'item', itemId }
    case 'C':
      return {
        kind: 'camp',
        guard: army,
        reward: createArmy({ archer: 3 }),
        cleared: false,
      }
    case 'K':
      return {
        kind: 'camp',
        guard: army,
        reward: { stacks: [] },
        cleared: false,
        artifactId: itemId,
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
