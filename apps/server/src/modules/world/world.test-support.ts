import type { Coord, MapObject } from '@heroes/shared'
import type { Tile, World } from './model.js'

/** Freezes the whole value, so that any attempt to mutate it throws. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

/**
 * A frozen square world: '.' is open, '#' is blocked, and a letter is an
 * object: Town, Camp, Neutral group, Resource, or Item. The id of an object is
 * its letter and position, for example 'C1,2'.
 */
export function drawWorld(...rows: string[]): World {
  const objects: Record<string, MapObject> = {}
  const tiles = rows.map((row, y) =>
    [...row].map((symbol, x): Tile => {
      const blocked = symbol === '#'
      // Open tiles are grassland, which costs one point, so that drawn worlds
      // behave like the default map unless a test changes a cost.
      const tile: Tile = {
        coord: { x, y },
        terrain: blocked ? 'mountain' : 'grassland',
        blocked,
        zoneId: blocked ? null : 'start-a',
        biome: blocked ? null : 'grassland',
        movementCost: blocked ? null : 1,
      }
      if (symbol === '#' || symbol === '.') {
        return tile
      }
      const objectId = `${symbol}${x},${y}`
      objects[objectId] = createObject(symbol, objectId)
      return { ...tile, objectId }
    }),
  )
  return deepFreeze({ size: rows.length, tiles, objects })
}

function createObject(symbol: string, id: string): MapObject {
  const army = { stacks: [{ unitTypeId: 'militia', count: 6 }] }
  switch (symbol) {
    case 'T':
      return { kind: 'town', townId: id }
    case 'C':
      return { kind: 'camp', guard: army, reward: army, cleared: false }
    case 'N':
      return { kind: 'neutral', army, reward: { gold: 8 }, defeated: false }
    case 'R':
      return { kind: 'resource', resource: 'gold', amount: 5, collected: false }
    case 'I':
      return { kind: 'item', itemId: id }
    default:
      throw new Error(`Unknown map symbol "${symbol}"`)
  }
}

/** Coordinates written as pairs, for example at([0, 1], [1, 2]). */
export function at(...pairs: [number, number][]): Coord[] {
  return deepFreeze(pairs.map(([x, y]) => ({ x, y })))
}
