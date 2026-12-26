import type { MatchSettings } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { createMatchEngine } from '../../application/game/index.js'
import { defaultBalance } from '../../config/balance.js'
import {
  applyMatchSettings,
  defaultMatchSettings,
  matchSettingLimits as limits,
} from '../../config/match-settings.js'

/**
 * SC-004 asks for 99 of 100 matches to start. That takes minutes, so the normal
 * run starts a few matches per extreme and `SWEEP_FULL=1` runs all 100. Every
 * seed is fixed, so a run gives the same result each time.
 */
const fullSweep = process.env.SWEEP_FULL === '1'
const matches = fullSweep ? 100 : 3
const allowedFailures = fullSweep ? 1 : 0
/** Far above the seeds that one match may try, so that matches share none. */
const seedSpacing = 1000

const defaults = defaultMatchSettings(defaultBalance)

/** The settings that change which maps are valid; the others never do. */
const mapExtremes: Partial<MatchSettings>[] = [
  { mapSize: limits.mapSize.minimum },
  { mapSize: limits.mapSize.maximum },
  { artifacts: limits.artifacts.minimum },
  { artifacts: limits.artifacts.maximum },
  { obstaclePercent: limits.obstaclePercent.minimum },
  { obstaclePercent: limits.obstaclePercent.maximum },
  { resourcePiles: 'low' },
  { resourcePiles: 'high' },
  { guardedObjects: 'low' },
  { guardedObjects: 'high' },
  { guardStrength: 'weak' },
  { guardStrength: 'strong' },
]

const ruleExtremes = (['minimum', 'maximum'] as const).flatMap(
  (end): Partial<MatchSettings>[] => [
    { turnLimit: limits.turnLimit[end] },
    { movementPerTurn: limits.movementPerTurn[end] },
    { visionRadius: limits.visionRadius[end] },
    { turnsPerWeek: limits.turnsPerWeek[end] },
    {
      startingResources: {
        gold: limits.startingResources.gold[end],
        wood: limits.startingResources.wood[end],
      },
    },
    {
      dailyIncome: {
        gold: limits.dailyIncome.gold[end],
        wood: limits.dailyIncome.wood[end],
      },
    },
  ],
)

/** Throws, as in a real lobby, when none of the match's seeds gives a map. */
function startMatch(changes: Partial<MatchSettings>, firstSeed: number): void {
  let ids = 0
  createMatchEngine({
    balance: applyMatchSettings(defaultBalance, { ...defaults, ...changes }),
    createId: () => `id-${++ids}`,
    createSeed: () => firstSeed,
  }).start(['a', 'b'])
}

function failuresOf(changes: Partial<MatchSettings>): string[] {
  const failures: string[] = []
  for (let index = 0; index < matches; index += 1) {
    try {
      startMatch(changes, index * seedSpacing)
    } catch (error) {
      failures.push(String(error))
    }
  }
  return failures
}

const timeout = fullSweep ? 600_000 : 60_000

describe('every allowed setting starts a match (SC-004)', () => {
  it.each(mapExtremes)(
    'starts with %j',
    (changes) => {
      const failures = failuresOf(changes)
      if (fullSweep) {
        const started = matches - failures.length
        console.log(`${JSON.stringify(changes)}: ${started}/${matches}`)
      }
      expect(failures.length).toBeLessThanOrEqual(allowedFailures)
    },
    timeout,
  )

  // These leave the map rules alone, so one match each shows that they work.
  it.each(ruleExtremes)(
    'starts with %j',
    (changes) => {
      expect(() => startMatch(changes, 0)).not.toThrow()
    },
    timeout,
  )
})

describe('the slowest settings to generate', () => {
  const slowest: Partial<MatchSettings> = {
    mapSize: limits.mapSize.maximum,
    artifacts: limits.artifacts.minimum,
    resourcePiles: 'low',
    guardedObjects: 'low',
  }

  it.each([
    limits.obstaclePercent.minimum,
    defaults.obstaclePercent,
    limits.obstaclePercent.maximum,
  ])(
    'starts within 2 seconds with obstacle share %i (SC-005)',
    (obstaclePercent) => {
      let worst = 0
      for (let index = 0; index < matches; index += 1) {
        const before = performance.now()
        startMatch({ ...slowest, obstaclePercent }, index * seedSpacing)
        worst = Math.max(worst, performance.now() - before)
      }
      if (fullSweep) {
        console.log(`worst at ${obstaclePercent}%: ${Math.round(worst)} ms`)
      }
      expect(worst).toBeLessThan(2000)
    },
    timeout,
  )
})
