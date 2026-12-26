import { describe, expect, it } from 'vitest'
import type { ZoneId } from '../model.js'
import { removeObject, replaceObject } from '../objects.js'
import type { World } from '../model.js'
import { checkMap, type PlannedMap } from './fairness-check.js'
import { generateWorld } from './generate-world.js'
import { defaultMapRules } from '../../../tests/support/map-defaults.js'
import {
  artifactTypes,
  planFor,
  unitStrength,
} from './map-plan.test-support.js'

function generatedPlan(seed: number): PlannedMap {
  const generated = generateWorld({
    rules: structuredClone(defaultMapRules),
    firstSeed: seed,
    townIds: ['town-a', 'town-b'],
    unitStrength,
    artifactTypes,
  })
  return planFor(generated)
}

/** The id of the first gold pile on a zone's tiles. */
function goldPileIn(world: World, zone: ZoneId): string {
  const id = world.tiles.flat().find((tile) => {
    if (tile.zoneId !== zone || tile.objectId === undefined) return false
    return world.objects[tile.objectId]?.kind === 'resource'
  })?.objectId
  if (id === undefined) throw new Error(`no pile in ${zone}`)
  return id
}

describe('checkMap', () => {
  it.each([1, 2, 3])('accepts a generated map (seed %i)', (seed) => {
    expect(checkMap(generatedPlan(seed))).toEqual({ ok: true, value: null })
  })

  it('refuses a passage whose guard differs from the map strength', () => {
    const plan = generatedPlan(2)
    const [passage] = plan.passages
    const id =
      passage === undefined
        ? undefined
        : plan.world.tiles[passage.y]?.[passage.x]?.objectId
    const guard = id === undefined ? undefined : plan.world.objects[id]
    if (id === undefined || guard?.kind !== 'neutral')
      throw new Error('no guard')
    const weaker = replaceObject(plan.world, id, {
      ...guard,
      army: { stacks: [{ unitTypeId: 'militia', count: 1 }] },
    })
    expect(checkMap({ ...plan, world: weaker })).toEqual({
      ok: false,
      reason: expect.stringMatching(/^passage 0 guard has strength 1, not /),
    })
  })

  it('refuses start zones with different objects', () => {
    const plan = generatedPlan(3)
    const world = removeObject(plan.world, goldPileIn(plan.world, 'start-b'))
    expect(checkMap({ ...plan, world })).toEqual({
      ok: false,
      reason: 'start zones hold different objects',
    })
  })

  it('refuses start zones with different rewards', () => {
    const plan = generatedPlan(4)
    const id = goldPileIn(plan.world, 'start-b')
    const pile = plan.world.objects[id]
    if (pile?.kind !== 'resource') throw new Error('no pile')
    const world = replaceObject(plan.world, id, {
      ...pile,
      amount: pile.amount + 1,
    })
    expect(checkMap({ ...plan, world })).toEqual({
      ok: false,
      reason: expect.stringMatching(/^start zones hold different rewards/),
    })
  })
})
