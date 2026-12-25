import type { Army, Coord, MapObject, UnitTypeId } from '@heroes/shared'
import {
  coordKey,
  tileAt,
  tilesWithin,
  type Tile,
  type World,
  type ZoneId,
} from '../model.js'
import { objectAt } from '../objects.js'
import type { Attempt } from './attempt.js'
import { rewardValue } from './map-objects.js'
import type { LayoutZone, MapLayout } from './layout.js'
import type { MapRules } from './map-rules.js'
import { reachableCells } from './reachability.js'

/** Barriers plus inner obstacles, as a percentage of the map (docs/08 section 1.4). */
export const obstacleShareRange = { minimum: 25, maximum: 35 } as const

/** Start zones may differ in size by at most this share of the larger one (FR-008). */
const startSizeTolerance = 0.1

export interface PlannedMap {
  world: World
  layout: MapLayout
  rules: MapRules
  unitStrength: Readonly<Record<UnitTypeId, number>>
  /** The passage tile of each layout connection, in layout order. */
  passages: readonly Coord[]
  /** The town tile of each start zone, in layout order. */
  towns: readonly Coord[]
  /** The guard strength that every passage on this map holds. */
  passageStrength: number
}

type Rule = (plan: PlannedMap) => string | null

/**
 * The single final check (FR-010). Returns the first rule the map breaks, named
 * in words, so that a failed seed can be explained. The checks run in order,
 * and each assumes the ones before it passed.
 */
export function checkMap(plan: PlannedMap): Attempt<null> {
  for (const rule of rules) {
    const failure = rule(plan)
    if (failure !== null) {
      return { ok: false, reason: failure }
    }
  }
  return { ok: true, value: null }
}

const rules: readonly Rule[] = [
  zonesAreConnected,
  zonesOnlyMeetAtPassages,
  passagesJoinTheirZones,
  passageGuardsMatch,
  startGuardsAreWeaker,
  startObjectsWithoutGuards,
  everythingReachableOnceGuardsFall,
  objectsStandOnOpenTiles,
  startZonesAreSameSize,
  startZonesHoldTheSameContents,
  neutralZonesAreRicher,
  obstacleShareIsInRange,
]

function zonesAreConnected(plan: PlannedMap): string | null {
  for (const zone of plan.layout.zones) {
    const open = tilesOf(plan.world, zone.id, (tile) => !tile.blocked)
    const first = open[0]
    if (first === undefined) {
      return `zone ${zone.id} has no open tile`
    }
    const reached = flood(plan.world, first.coord, (tile) =>
      isOpenZoneTile(tile, zone.id),
    )
    if (reached.length !== open.length) {
      return `zone ${zone.id} is split into parts`
    }
  }
  return null
}

/** Walks every open tile except the passages: a walker must not leave its zone. */
function zonesOnlyMeetAtPassages(plan: PlannedMap): string | null {
  const passages = new Set(plan.passages.map(coordKey))
  for (const zone of plan.layout.zones) {
    const first = tilesOf(plan.world, zone.id, (tile) => !tile.blocked)[0]
    if (first === undefined) continue
    const reached = flood(
      plan.world,
      first.coord,
      (tile) => !tile.blocked && !passages.has(coordKey(tile.coord)),
    )
    const leak = reached.find((tile) => tile.zoneId !== zone.id)
    if (leak !== undefined) {
      return leak.zoneId === null
        ? `zone ${zone.id} reaches an open tile outside every zone`
        : `zone ${zone.id} reaches zone ${leak.zoneId} without a passage`
    }
  }
  return null
}

function passagesJoinTheirZones(plan: PlannedMap): string | null {
  for (const [index, { zoneA, zoneB }] of plan.layout.connections.entries()) {
    const cell = plan.passages[index]
    const tile = cell === undefined ? undefined : tileAt(plan.world, cell)
    if (tile === undefined || tile.blocked) {
      return `passage ${index} is not an open tile`
    }
    const touched = new Set(
      neighbourTiles(plan.world, tile.coord)
        .map((next) => next.zoneId)
        .filter((zone): zone is ZoneId => zone !== null),
    )
    if (touched.size !== 2 || !touched.has(zoneA) || !touched.has(zoneB)) {
      return `passage between ${zoneA} and ${zoneB} touches other zones`
    }
  }
  return null
}

function passageGuardsMatch(plan: PlannedMap): string | null {
  for (const [index, cell] of plan.passages.entries()) {
    const object = objectAt(plan.world, cell)
    if (object?.value.kind !== 'neutral') {
      return `passage ${index} has no neutral guard`
    }
    const strength = armyStrength(object.value.army, plan.unitStrength)
    if (strength !== plan.passageStrength) {
      return `passage ${index} guard has strength ${strength}, not ${plan.passageStrength}`
    }
  }
  return null
}

function startGuardsAreWeaker(plan: PlannedMap): string | null {
  const guards = startZones(plan.layout).flatMap((zone) =>
    objectsIn(plan.world, zone).flatMap(({ value }) =>
      value.kind === 'camp'
        ? [armyStrength(value.guard, plan.unitStrength)]
        : value.kind === 'neutral'
          ? [armyStrength(value.army, plan.unitStrength)]
          : [],
    ),
  )
  const strongest = Math.max(0, ...guards)
  const passageStrength = plan.passageStrength
  return strongest < passageStrength
    ? null
    : `a start zone guard has strength ${strongest}, not below the passages' ${passageStrength}`
}

function startObjectsWithoutGuards(plan: PlannedMap): string | null {
  for (const [index, zone] of startZones(plan.layout).entries()) {
    const town = plan.towns[index]
    if (town === undefined) {
      return `start zone ${zone.id} has no town`
    }
    const reached = reachableCells(plan.world, town, { guardsStop: true })
    for (const { coord } of objectsIn(plan.world, zone)) {
      if (!reached.has(coordKey(coord))) {
        return `an object in start zone ${zone.id} is behind a guard`
      }
    }
  }
  return null
}

function everythingReachableOnceGuardsFall(plan: PlannedMap): string | null {
  for (const town of plan.towns) {
    const reached = reachableCells(plan.world, town, { guardsStop: false })
    for (const object of allObjects(plan.world)) {
      if (!reached.has(coordKey(object.coord))) {
        return `an object at ${coordKey(object.coord)} cannot be reached from a town`
      }
    }
  }
  return null
}

function objectsStandOnOpenTiles(plan: PlannedMap): string | null {
  return allObjects(plan.world).some(
    ({ coord }) => tileAt(plan.world, coord)?.blocked,
  )
    ? 'an object stands on a barrier or obstacle'
    : null
}

function startZonesAreSameSize(plan: PlannedMap): string | null {
  const [first, second] = startZones(plan.layout).map(
    (zone) => tilesOf(plan.world, zone.id, () => true).length,
  )
  if (first === undefined || second === undefined) {
    return 'the layout has no two start zones'
  }
  const larger = Math.max(first, second)
  return Math.abs(first - second) > larger * startSizeTolerance
    ? `start zones differ in size: ${first} and ${second} tiles`
    : null
}

function startZonesHoldTheSameContents(plan: PlannedMap): string | null {
  const [first, second] = startZones(plan.layout).map((zone) =>
    contentsOf(plan, zone),
  )
  if (first === undefined || second === undefined) {
    return 'the layout has no two start zones'
  }
  if (!sameCounts(first.counts, second.counts)) {
    return 'start zones hold different objects'
  }
  return first.reward === second.reward
    ? null
    : `start zones hold different rewards: ${first.reward} and ${second.reward}`
}

function neutralZonesAreRicher(plan: PlannedMap): string | null {
  const startReward = Math.max(
    ...startZones(plan.layout).map((zone) => contentsOf(plan, zone).reward),
  )
  for (const zone of plan.layout.zones.filter(
    ({ role }) => role === 'neutral',
  )) {
    if (contentsOf(plan, zone).reward <= startReward) {
      return `neutral zone ${zone.id} offers no more than a start zone`
    }
  }
  return null
}

function obstacleShareIsInRange(plan: PlannedMap): string | null {
  const blocked = plan.world.tiles.flat().filter((tile) => tile.blocked).length
  const percent = (blocked * 100) / (plan.world.size * plan.world.size)
  const { minimum, maximum } = obstacleShareRange
  return percent >= minimum && percent <= maximum
    ? null
    : `barriers and obstacles cover ${percent.toFixed(1)}% of the map, outside ${minimum}% to ${maximum}%`
}

function startZones(layout: MapLayout): LayoutZone[] {
  return layout.zones.filter(({ role }) => role === 'start')
}

function contentsOf(
  plan: PlannedMap,
  zone: LayoutZone,
): {
  counts: Record<string, number>
  reward: number
} {
  const counts: Record<string, number> = {}
  let reward = 0
  for (const { value } of objectsIn(plan.world, zone)) {
    const key = countKey(value)
    counts[key] = (counts[key] ?? 0) + 1
    reward += rewardValue(value, plan.unitStrength)
  }
  return { counts, reward }
}

function countKey(object: MapObject): string {
  return object.kind === 'resource'
    ? `resource:${object.resource}`
    : object.kind
}

function sameCounts(
  first: Record<string, number>,
  second: Record<string, number>,
): boolean {
  const keys = new Set([...Object.keys(first), ...Object.keys(second)])
  return [...keys].every((key) => first[key] === second[key])
}

function armyStrength(
  army: Army,
  unitStrength: Readonly<Record<UnitTypeId, number>>,
): number {
  return army.stacks.reduce(
    (sum, { unitTypeId, count }) =>
      sum + count * (unitStrength[unitTypeId] ?? 0),
    0,
  )
}

function isOpenZoneTile(tile: Tile, zone: ZoneId): boolean {
  return tile.zoneId === zone && !tile.blocked
}

function tilesOf(
  world: World,
  zone: ZoneId,
  keep: (tile: Tile) => boolean,
): Tile[] {
  return world.tiles.flat().filter((tile) => tile.zoneId === zone && keep(tile))
}

function allObjects(world: World): { coord: Coord; value: MapObject }[] {
  return world.tiles.flat().flatMap((tile) => {
    const object = objectAt(world, tile.coord)
    return object === null ? [] : [{ coord: tile.coord, value: object.value }]
  })
}

function objectsIn(
  world: World,
  zone: LayoutZone,
): { coord: Coord; value: MapObject }[] {
  return allObjects(world).filter(
    ({ coord }) => tileAt(world, coord)?.zoneId === zone.id,
  )
}

function neighbourTiles(world: World, coord: Coord): Tile[] {
  return tilesWithin(world, coord, 1).filter(
    (tile) => coordKey(tile.coord) !== coordKey(coord),
  )
}

/** Every tile reachable from `start` over tiles that pass `allowed`, in eight directions. */
function flood(
  world: World,
  start: Coord,
  allowed: (tile: Tile) => boolean,
): Tile[] {
  const origin = tileAt(world, start)
  const reached = new Set([coordKey(start)])
  const found: Tile[] = origin === undefined ? [] : [origin]
  const queue = [start]
  for (const current of queue) {
    for (const tile of tilesWithin(world, current, 1)) {
      const key = coordKey(tile.coord)
      if (!reached.has(key) && allowed(tile)) {
        reached.add(key)
        found.push(tile)
        queue.push(tile.coord)
      }
    }
  }
  return found
}
