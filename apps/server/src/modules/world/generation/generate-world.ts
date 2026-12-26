import type {
  Coord,
  ItemId,
  MapObject,
  TownId,
  UnitTypeId,
} from '@heroes/shared'
import { createRandom, type RandomSource } from '../../../kernel/index.js'
import type { World, ZoneId } from '../model.js'
import type { Attempt } from './attempt.js'
import { choosePassages } from './passages.js'
import {
  checkMap,
  obstacleShareRange,
  type PlannedMap,
} from './fairness-check.js'
import { drawPassageStrength, passageGuard } from './guards.js'
import { indexOf, coordAt } from './grid.js'
import {
  builtInLayout,
  zoneContents,
  type LayoutZone,
  type MapLayout,
} from './layout.js'
import {
  drawContents,
  realizeContent,
  specsValue,
  type ArtifactTypeIds,
  type ContentSpec,
} from './map-objects.js'
import type { MapRules } from './map-rules.js'
import { placeObstacles } from './obstacles.js'
import { shuffled } from './random-choice.js'
import { pickInQuadrant, pickTown } from './seeds.js'
import { buildWorld } from './world-builder.js'
import { carveZones, unclaimed } from './zone-carving.js'

export interface GeneratedWorld {
  world: World
  /** The seed that produced the map; differs from the first one after retries. */
  seed: number
  rngState: string
  /** In the order of the given town ids. */
  townPositions: readonly [Coord, Coord]
  items: readonly { id: ItemId; typeId: string }[]
}

interface GenerationContext {
  rules: MapRules
  layout: MapLayout
  townIds: readonly [TownId, TownId]
  unitStrength: Readonly<Record<UnitTypeId, number>>
  artifactTypes: ArtifactTypeIds
}

/** How often a neutral zone's contents are drawn before its seed fails. */
const maxContentDraws = 20

/** No seed gave a valid map; the rules may allow none at all. */
export class MapGenerationError extends Error {
  override name = 'MapGenerationError'
}

/**
 * Tries up to `rules.maxSeeds` seeds, starting with `firstSeed`, and returns the
 * first map that passes the final check. Throws a `MapGenerationError` when no
 * seed does, naming the limit and the last failure. A map is never returned
 * unchecked.
 */
export function generateWorld(options: {
  rules: MapRules
  firstSeed: number
  townIds: readonly [TownId, TownId]
  unitStrength: Readonly<Record<UnitTypeId, number>>
  artifactTypes: ArtifactTypeIds
}): GeneratedWorld {
  const context: GenerationContext = {
    rules: options.rules,
    layout: builtInLayout,
    townIds: options.townIds,
    unitStrength: options.unitStrength,
    artifactTypes: options.artifactTypes,
  }
  let lastFailure = 'no seed was tried'
  for (let attempt = 0; attempt < context.rules.maxSeeds; attempt += 1) {
    const seed = (options.firstSeed + attempt) >>> 0
    const result = tryGenerate(seed, context)
    if (result.ok) {
      return result.value
    }
    lastFailure = result.reason
  }
  throw new MapGenerationError(
    `No valid map found within ${context.rules.maxSeeds} seeds; the last one failed: ${lastFailure}`,
  )
}

function tryGenerate(
  seed: number,
  { rules, layout, townIds, unitStrength, artifactTypes }: GenerationContext,
): Attempt<GeneratedWorld> {
  const random = createRandom(seed)
  const size = rules.size
  // The first zone takes a random quadrant; the others follow in ring order.
  const rotation = random.integer(0, 3)
  const quadrantOf = (index: number): number => (rotation + index) % 4
  const seeds = layout.zones.map((zone, index) =>
    zone.role === 'start'
      ? pickTown(random, size, quadrantOf(index), rules.townCornerSize)
      : pickInQuadrant(random, size, quadrantOf(index)),
  )
  const zoneIds = layout.zones.map(({ id }) => id)
  const zoneIndex = (id: ZoneId): number => zoneIds.indexOf(id)

  const owner = carveZones(random, {
    size,
    seeds,
    weights: layout.zones.map(({ id }) => rules.zones[id].relativeSize),
  })

  const connections = layout.connections.map(
    ({ zoneA, zoneB }): [number, number] => [
      zoneIndex(zoneA),
      zoneIndex(zoneB),
    ],
  )
  const names = layout.connections.map(
    ({ zoneA, zoneB }) => `${zoneA} and ${zoneB}`,
  )
  const passageChoice = choosePassages(
    random,
    size,
    owner,
    connections,
    (index) => names[index] ?? `connection ${index}`,
  )
  if (!passageChoice.ok) {
    return passageChoice
  }
  const passageCells = passageChoice.value
  const passageSet = new Set(passageCells)
  const barrierCells = owner.flatMap((zone, cell) =>
    zone === unclaimed && !passageSet.has(cell) ? [cell] : [],
  )

  const startZoneSeeds = layout.zones.flatMap((zone, index) => {
    const seed = seeds[index]
    return zone.role === 'start' && seed !== undefined ? [seed] : []
  })
  const [townA, townB] = startZoneSeeds
  if (townA === undefined || townB === undefined) {
    throw new Error('The layout must have two start zones')
  }
  const townCells = [townA, townB].map((coord) => indexOf(size, coord))
  const reserved = new Set([...townCells, ...passageCells])

  const targetBlocked = blockedTileCount(size, rules.obstaclePercent)
  const innerObstacles = targetBlocked - barrierCells.length
  if (innerObstacles < 0) {
    return {
      ok: false,
      reason: `barriers alone cover ${barrierCells.length} of ${size * size} tiles, above the ${rules.obstaclePercent}% share`,
    }
  }
  const obstacles = placeObstacles(
    random,
    size,
    owner,
    reserved,
    innerObstacles,
  )
  if (!obstacles.ok) {
    return obstacles
  }
  const blocked = new Set([...barrierCells, ...obstacles.value])

  // Both start zones draw one set of contents, so their amounts and rewards match.
  const contents = drawAllContents(
    random,
    rules,
    layout,
    unitStrength,
    artifactTypes,
  )
  const placed: { coord: Coord; value: MapObject }[] = []
  const items: { id: ItemId; typeId: string }[] = []
  const nextItemId = (): ItemId => `item-${items.length + 1}`
  for (const [index, zone] of layout.zones.entries()) {
    const cells = shuffled(
      random,
      owner.flatMap((value, cell) =>
        value === index && !blocked.has(cell) && !reserved.has(cell)
          ? [cell]
          : [],
      ),
    )
    const specs = contents.get(zone.id) ?? []
    if (cells.length < specs.length) {
      return {
        ok: false,
        reason: `zone ${zone.id} has ${cells.length} free tiles for ${specs.length} objects`,
      }
    }
    for (const [position, spec] of specs.entries()) {
      const cell = cells[position]
      if (cell === undefined) continue
      const { object, item } = realizeContent(
        random,
        spec,
        unitStrength,
        rules,
        nextItemId,
      )
      placed.push({ coord: coordAt(size, cell), value: object })
      if (item !== undefined) items.push(item)
    }
  }

  const passageStrength = drawPassageStrength(
    random,
    rules.passageGuardStrength,
  )
  for (const cell of passageCells) {
    placed.push({
      coord: coordAt(size, cell),
      value: passageGuard(
        random,
        passageStrength,
        unitStrength,
        rules.neutralGroups.reward,
      ),
    })
  }
  placed.push(
    { coord: townA, value: { kind: 'town', townId: townIds[0] } },
    { coord: townB, value: { kind: 'town', townId: townIds[1] } },
  )

  const world = buildWorld(random, {
    size,
    owner,
    zoneIds,
    rules,
    blocked,
    passages: passageSet,
    placed,
  })
  const plan: PlannedMap = {
    world,
    layout,
    rules,
    unitStrength,
    passages: passageCells.map((cell) => coordAt(size, cell)),
    towns: [townA, townB],
    passageStrength,
  }
  const verdict = checkMap(plan)
  if (!verdict.ok) {
    return verdict
  }
  return {
    ok: true,
    value: {
      world,
      seed,
      rngState: random.state(),
      townPositions: [townA, townB],
      items,
    },
  }
}

/** Rounding alone can leave the allowed share, and then every seed fails. */
function blockedTileCount(size: number, percent: number): number {
  const area = size * size
  const { minimum, maximum } = obstacleShareRange
  return Math.min(
    Math.floor((area * maximum) / 100),
    Math.max(
      Math.ceil((area * minimum) / 100),
      Math.round((area * percent) / 100),
    ),
  )
}

/**
 * The contents of every zone. Both start zones share one list, so the same
 * amounts, rewards and strengths are drawn once and used twice. At low levels a
 * neutral zone holds no more objects than a start zone, so it is drawn again
 * until it is worth more; the final check fails the seed if none is.
 */
function drawAllContents(
  random: RandomSource,
  rules: MapRules,
  layout: MapLayout,
  unitStrength: Readonly<Record<UnitTypeId, number>>,
  artifactTypes: ArtifactTypeIds,
): Map<ZoneId, ContentSpec[]> {
  const draw = (zone: LayoutZone): ContentSpec[] =>
    drawContents(
      random,
      rules,
      { role: zone.role, contents: zoneContents(zone, rules) },
      rules.zones[zone.id].neutralGroupStrength,
      artifactTypes,
    )
  const contents = new Map<ZoneId, ContentSpec[]>()
  let startContents: ContentSpec[] | undefined
  for (const zone of layout.zones) {
    if (zone.role === 'start') {
      startContents ??= draw(zone)
      contents.set(zone.id, startContents)
      continue
    }
    // Every neutral zone follows a start zone in the ring.
    if (startContents === undefined) {
      throw new Error('The layout must begin with a start zone')
    }
    const startValue = specsValue(startContents, unitStrength, rules)
    let specs = draw(zone)
    for (
      let draws = 1;
      draws < maxContentDraws &&
      specsValue(specs, unitStrength, rules) <= startValue;
      draws += 1
    ) {
      specs = draw(zone)
    }
    contents.set(zone.id, specs)
  }
  return contents
}
