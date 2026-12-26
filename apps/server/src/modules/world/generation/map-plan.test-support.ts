import type { Coord } from '@heroes/shared'
import {
  defaultArtifactTypes,
  defaultMapRules,
  defaultUnitStrength,
} from '../../../tests/support/map-defaults.js'
import type { World, ZoneId } from '../model.js'
import { objectAt } from '../objects.js'
import type { PlannedMap } from './fairness-check.js'
import type { GeneratedWorld } from './generate-world.js'
import { builtInLayout } from './layout.js'

export const unitStrength = defaultUnitStrength
export const artifactTypes = defaultArtifactTypes

/** The checker's input for a generated map, rebuilt from the map itself. */
export function planFor(
  generated: GeneratedWorld,
  passageStrength?: number,
): PlannedMap {
  const { world } = generated
  const passages = builtInLayout.connections.map(({ zoneA, zoneB }) => {
    const found = world.tiles
      .flat()
      .find(
        (tile) =>
          tile.terrain === 'passage' &&
          neighboursZones(world, tile.coord).has(zoneA) &&
          neighboursZones(world, tile.coord).has(zoneB),
      )
    if (found === undefined)
      throw new Error(`No passage for ${zoneA} and ${zoneB}`)
    return found.coord
  })
  const strength = passageStrength ?? strengthOfPassage(world, passages[0])
  return {
    world,
    layout: builtInLayout,
    rules: defaultMapRules,
    unitStrength,
    passages,
    towns: generated.townPositions,
    passageStrength: strength,
  }
}

function neighboursZones(world: World, coord: Coord): Set<ZoneId> {
  const zones = new Set<ZoneId>()
  for (let y = coord.y - 1; y <= coord.y + 1; y += 1) {
    for (let x = coord.x - 1; x <= coord.x + 1; x += 1) {
      const zone = world.tiles[y]?.[x]?.zoneId
      if (zone !== undefined && zone !== null) zones.add(zone)
    }
  }
  return zones
}

function strengthOfPassage(world: World, coord: Coord | undefined): number {
  const object = coord === undefined ? null : objectAt(world, coord)
  if (object?.value.kind !== 'neutral')
    throw new Error('A passage has no guard')
  return object.value.army.stacks.reduce(
    (sum, { unitTypeId, count }) =>
      sum + count * (unitStrength[unitTypeId] ?? 0),
    0,
  )
}
