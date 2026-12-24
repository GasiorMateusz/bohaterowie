import type {
  Army,
  Coord,
  ItemId,
  MapObject,
  TownId,
  UnitTypeId,
} from '@heroes/shared'
import { createRandom, type RandomSource } from '../../../kernel/index.js'
import { coordKey, type World } from '../model.js'
import { armiesByStrength } from './armies.js'
import { createMapContents } from './map-objects.js'
import type { MapRules } from './map-rules.js'
import { shuffled } from './random-choice.js'
import { isEverythingReachable } from './reachability.js'

const forestPercent = 30

export interface GeneratedWorld {
  world: World
  /** The seed that produced the map; differs from the first one after retries. */
  seed: number
  rngState: string
  /** In the order of the given town ids. */
  townPositions: readonly [Coord, Coord]
  items: readonly { id: ItemId; typeId: string }[]
}

interface PlacedObject {
  coord: Coord
  value: MapObject
}

/**
 * Tries up to `maxSeeds` seeds, starting with `firstSeed`, and throws when none
 * produces a valid map. On a valid map every object and both towns can be
 * reached from each town without crossing a guarded or town tile.
 */
export function generateWorld(options: {
  rules: MapRules
  firstSeed: number
  townIds: readonly [TownId, TownId]
  unitStrength: Readonly<Record<UnitTypeId, number>>
}): GeneratedWorld {
  const { rules, firstSeed, townIds, unitStrength } = options
  const guards = armiesByStrength(rules.camps.guardStrength, unitStrength)
  const neutrals = armiesByStrength(rules.neutralGroups.strength, unitStrength)

  for (let attempt = 0; attempt < rules.maxSeeds; attempt += 1) {
    const seed = (firstSeed + attempt) >>> 0
    const generated = tryGenerate(seed, rules, townIds, guards, neutrals)
    if (generated !== null && isEverythingReachable(generated.world)) {
      return generated
    }
  }
  throw new Error(`No valid map found in ${rules.maxSeeds} attempts`)
}

/** Null when the objects do not fit on the map. */
function tryGenerate(
  seed: number,
  rules: MapRules,
  townIds: readonly [TownId, TownId],
  guards: readonly (readonly Army[])[],
  neutralArmies: readonly (readonly Army[])[],
): GeneratedWorld | null {
  const random = createRandom(seed)
  const corners = pickOppositeCorners(random, rules.size)
  const townPositions = [
    pickNearCorner(random, corners[0], rules.townCornerSize),
    pickNearCorner(random, corners[1], rules.townCornerSize),
  ] as const
  const townKeys = new Set(townPositions.map(coordKey))

  const candidates = shuffled(
    random,
    allCoords(rules.size).filter((coord) => !townKeys.has(coordKey(coord))),
  )
  const obstacleCount = Math.round(
    (rules.size ** 2 * rules.obstaclePercent) / 100,
  )
  const obstacles = candidates.slice(0, obstacleCount)
  const open = candidates.slice(obstacleCount)

  const { objectsByKind, items } = createMapContents(
    random,
    rules,
    guards,
    neutralArmies,
  )
  const placed = placeInHalves(objectsByKind, open, corners)
  if (obstacles.length < obstacleCount || placed === null) {
    return null
  }

  const world = buildWorld(random, rules.size, obstacles, [
    { coord: townPositions[0], value: { kind: 'town', townId: townIds[0] } },
    { coord: townPositions[1], value: { kind: 'town', townId: townIds[1] } },
    ...placed,
  ])
  return { world, seed, rngState: random.state(), townPositions, items }
}

function pickOppositeCorners(
  random: RandomSource,
  size: number,
): readonly [Coord, Coord] {
  const last = size - 1
  const x = random.integer(0, 1) * last
  const y = random.integer(0, 1) * last
  return [
    { x, y },
    { x: last - x, y: last - y },
  ]
}

function pickNearCorner(
  random: RandomSource,
  corner: Coord,
  cornerSize: number,
): Coord {
  return {
    x: Math.abs(corner.x - random.integer(0, cornerSize - 1)),
    y: Math.abs(corner.y - random.integer(0, cornerSize - 1)),
  }
}

function allCoords(size: number): Coord[] {
  return Array.from({ length: size ** 2 }, (_, index) => ({
    x: index % size,
    y: Math.floor(index / size),
  }))
}

/** Gives each half the same number of objects of every kind. */
function placeInHalves(
  objectsByKind: readonly (readonly MapObject[])[],
  open: readonly Coord[],
  corners: readonly [Coord, Coord],
): PlacedObject[] | null {
  const firstHalf = open.filter((coord) => cornerBalance(coord, corners) < 0)
  const secondHalf = open.filter((coord) => cornerBalance(coord, corners) > 0)
  const placed: PlacedObject[] = []
  for (const objects of objectsByKind) {
    for (const [index, value] of objects.entries()) {
      const coord = (index % 2 === 0 ? firstHalf : secondHalf).pop()
      if (coord === undefined) {
        return null
      }
      placed.push({ coord, value })
    }
  }
  return placed
}

/**
 * Negative on the first corner's side of the diagonal between the other two
 * corners, positive on the second corner's side, and zero on the diagonal.
 * Only the Manhattan distance is equal exactly on that diagonal.
 */
function cornerBalance(
  coord: Coord,
  [first, second]: readonly [Coord, Coord],
): number {
  return manhattanDistance(coord, first) - manhattanDistance(coord, second)
}

function manhattanDistance(a: Coord, b: Coord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

function buildWorld(
  random: RandomSource,
  size: number,
  obstacles: readonly Coord[],
  placed: readonly PlacedObject[],
): World {
  const blockedKeys = new Set(obstacles.map(coordKey))
  // Numbered in random order, so that an id says nothing about its object.
  const objects = shuffled(random, placed).map(({ coord, value }, index) => ({
    id: `object-${index + 1}`,
    key: coordKey(coord),
    value,
  }))
  const objectIdByKey = new Map(objects.map(({ id, key }) => [key, id]))

  return {
    size,
    tiles: Array.from({ length: size }, (_row, y) =>
      Array.from({ length: size }, (_tile, x) => {
        const coord = { x, y }
        const blocked = blockedKeys.has(coordKey(coord))
        const objectId = objectIdByKey.get(coordKey(coord))
        return {
          coord,
          terrain: blocked ? 'mountain' : openTerrain(random),
          blocked,
          ...(objectId === undefined ? {} : { objectId }),
        }
      }),
    ),
    objects: Object.fromEntries(objects.map(({ id, value }) => [id, value])),
  }
}

function openTerrain(random: RandomSource): string {
  return random.integer(1, 100) <= forestPercent ? 'forest' : 'grass'
}
