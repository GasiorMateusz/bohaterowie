import type { Coord, MapObject } from '@heroes/shared'
import type { RandomSource } from '../../../kernel/index.js'
import { coordKey, type Tile, type World, type ZoneId } from '../model.js'
import { indexOf } from './grid.js'
import type { MapRules } from './map-rules.js'
import { shuffled } from './random-choice.js'
import { unclaimed } from './zone-carving.js'

export interface MapParts {
  size: number
  /** The zone index of each cell, or `unclaimed`. */
  owner: readonly number[]
  /** The zone id of each zone index. */
  zoneIds: readonly ZoneId[]
  rules: MapRules
  /** Barrier and obstacle cells, as indices. */
  blocked: ReadonlySet<number>
  /** Passage cells, as indices. */
  passages: ReadonlySet<number>
  placed: readonly { coord: Coord; value: MapObject }[]
}

/**
 * Turns the carved zones into tiles and objects. Object ids are numbered in
 * random order, so that an id says nothing about where its object is.
 */
export function buildWorld(random: RandomSource, parts: MapParts): World {
  const { size, placed } = parts
  const objects = shuffled(random, placed).map(({ coord, value }, index) => ({
    id: `object-${index + 1}`,
    key: coordKey(coord),
    value,
  }))
  const objectIdByKey = new Map(objects.map(({ id, key }) => [key, id]))

  return {
    size,
    tiles: Array.from({ length: size }, (_row, y) =>
      Array.from({ length: size }, (_tile, x): Tile => {
        const coord = { x, y }
        const cell = indexOf(size, coord)
        const objectId = objectIdByKey.get(coordKey(coord))
        const tile = cellTile(coord, cell, parts)
        return objectId === undefined ? tile : { ...tile, objectId }
      }),
    ),
    objects: Object.fromEntries(objects.map(({ id, value }) => [id, value])),
  }
}

function cellTile(
  coord: Coord,
  cell: number,
  { owner, zoneIds, rules, blocked, passages }: MapParts,
): Tile {
  if (passages.has(cell)) {
    return {
      coord,
      terrain: 'passage',
      blocked: false,
      zoneId: null,
      biome: null,
      movementCost: rules.passageMovementCost,
    }
  }
  const zone = owner[cell]
  if (zone === undefined || zone === unclaimed) {
    return {
      coord,
      terrain: 'mountain',
      blocked: true,
      zoneId: null,
      biome: null,
      movementCost: null,
    }
  }
  const zoneId = zoneIds[zone]
  if (zoneId === undefined) {
    throw new Error(`Zone index ${zone} has no zone id`)
  }
  const { biome } = rules.zones[zoneId]
  const isBlocked = blocked.has(cell)
  return {
    coord,
    terrain: isBlocked ? 'mountain' : biome,
    blocked: isBlocked,
    zoneId,
    biome,
    movementCost: isBlocked ? null : rules.biomes[biome].movementCost,
  }
}
