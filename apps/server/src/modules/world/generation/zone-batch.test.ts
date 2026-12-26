import { describe, expect, it } from 'vitest'
import { defaultMapRules } from '../../../tests/support/map-defaults.js'
import type { World } from '../model.js'
import { checkMap } from './fairness-check.js'
import { generateWorld, type GeneratedWorld } from './generate-world.js'
import {
  artifactTypes,
  planFor,
  unitStrength,
} from './map-plan.test-support.js'

/** A fixed batch, so that the result is the same on every run (SC-001 to SC-003). */
const batchSize = 1000
const timeout = 120_000

interface Batch {
  maps: GeneratedWorld[]
  failures: number
}

let cached: Batch | undefined
function batch(): Batch {
  cached ??= generateBatch()
  return cached
}

function generateBatch(): Batch {
  const maps: GeneratedWorld[] = []
  let failures = 0
  for (let seed = 1; seed <= batchSize; seed += 1) {
    try {
      maps.push(
        generateWorld({
          rules: structuredClone(defaultMapRules),
          firstSeed: seed * 7919,
          townIds: ['town-a', 'town-b'],
          unitStrength,
          artifactTypes,
        }),
      )
    } catch (error) {
      // Only the explicit "no valid map" error counts as a failed seed batch entry.
      if (
        !(error instanceof Error) ||
        !error.message.startsWith('No valid map found')
      ) {
        throw error
      }
      failures += 1
    }
  }
  return { maps, failures }
}

/** Whether a walker can leave its zone without using a passage. */
function leaksBetweenZones(world: World): boolean {
  const passage = new Set(
    world.tiles
      .flat()
      .filter((tile) => tile.terrain === 'passage')
      .map(({ coord }) => `${coord.x},${coord.y}`),
  )
  const start = world.tiles
    .flat()
    .find((tile) => tile.zoneId === 'start-a' && !tile.blocked)
  if (start === undefined) return true
  const reached = new Set([`${start.coord.x},${start.coord.y}`])
  const queue = [start]
  for (const current of queue) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const tile = world.tiles[current.coord.y + dy]?.[current.coord.x + dx]
        if (tile === undefined || tile.blocked) continue
        const key = `${tile.coord.x},${tile.coord.y}`
        if (reached.has(key) || passage.has(key)) continue
        reached.add(key)
        queue.push(tile)
      }
    }
  }
  return queue.some((tile) => tile.zoneId !== 'start-a')
}

describe('zone batch', () => {
  it(
    'never lets a walker leave a zone except through a passage (SC-001)',
    () => {
      const { maps } = batch()
      expect(maps.filter(({ world }) => leaksBetweenZones(world))).toEqual([])
    },
    timeout,
  )

  it(
    'passes the final check on every map it returns (SC-002)',
    () => {
      const { maps } = batch()
      const failures = maps
        .map((generated) => checkMap(planFor(generated)))
        .filter((verdict) => !verdict.ok)
      expect(failures).toEqual([])
    },
    timeout,
  )

  it(
    'finds a valid map within the seed limit for at least 999 of 1,000 seeds (SC-003)',
    () => {
      const { maps, failures } = batch()
      expect(maps.length + failures).toBe(batchSize)
      expect(maps.length).toBeGreaterThanOrEqual(999)
    },
    timeout,
  )
})
