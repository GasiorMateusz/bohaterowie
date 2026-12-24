import type {
  Army,
  ArmyEndpoint,
  Coord,
  ItemTransfer,
  ResourceType,
} from '@heroes/shared'
import { expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import { createRandom, type RandomSource } from '../../kernel/index.js'
import {
  deepFreeze,
  drawMatch,
  testRules as rules,
} from '../../tests/support/match-fixture.js'
import {
  advanceRoutes,
  executeCommand,
  projectPlayer,
  type GameState,
  type MatchCommand,
} from './index.js'

const start = drawMatch({
  map: [
    'A.I.R..I',
    '..#.I...',
    'I...R.#.',
    '.R..I..R',
    'R..I..R.',
    '.#.R...I',
    '...I.#..',
    'I..R.I.B',
  ],
  heroes: { a1: [0, 0], b1: [7, 7] },
  reserves: ['a2', 'b2'],
})
const unitTypes = Object.keys(defaultBalance.units)
const resourceTypes: ResourceType[] = ['gold', 'wood']

const countOf = (army: Army, unitTypeId: string) =>
  army.stacks.find((stack) => stack.unitTypeId === unitTypeId)?.count ?? 0

/** Units of one player and type that exist; the pool is counted separately. */
function unitsOf(state: GameState, playerId: string, unitTypeId: string) {
  const town = Object.values(state.towns).find(
    ({ ownerId }) => ownerId === playerId,
  )!
  const armies = Object.values(state.heroes)
    .filter(({ ownerId }) => ownerId === playerId)
    .map(({ army }) => army)
  return {
    owned: [town.garrison, ...armies].reduce(
      (sum, army) => sum + countOf(army, unitTypeId),
      0,
    ),
    pool: town.availableRecruits[unitTypeId] ?? 0,
  }
}

function totalOf(state: GameState, resource: ResourceType): number {
  const piles = Object.values(state.world.objects).map((object) =>
    object.kind === 'resource' && object.resource === resource
      ? object.amount
      : 0,
  )
  const owned = Object.values(state.players).map(
    ({ resources }) => resources[resource],
  )
  return [...piles, ...owned].reduce((sum, amount) => sum + amount, 0)
}

function itemsOf(state: GameState): string[] {
  const onMap = Object.values(state.world.objects).flatMap((object) =>
    object.kind === 'item' ? [object.itemId] : [],
  )
  const carried = Object.values(state.heroes).flatMap(
    ({ inventory }) => inventory,
  )
  return [...onMap, ...carried].sort()
}

function openNeighbours({ world }: GameState, { x, y }: Coord): Coord[] {
  return world.tiles.flat().flatMap(({ coord, blocked }) => {
    const distance = Math.max(Math.abs(coord.x - x), Math.abs(coord.y - y))
    return !blocked && distance === 1 ? [coord] : []
  })
}

function randomCommand(
  random: RandomSource,
  state: GameState,
  playerId: string,
): MatchCommand {
  const pick = <T>(values: readonly T[]): T =>
    values[random.integer(0, values.length - 1)]!
  const heroIds = [`${playerId}1`, `${playerId}2`]
  const townId = `town-${playerId}`
  const direction = () => pick(['sourceToTarget', 'targetToSource'] as const)
  const garrison: ArmyEndpoint = { kind: 'townGarrison', townId }
  const [first, second] = [1, 2].map((index): ArmyEndpoint => ({
    kind: 'hero',
    heroId: `${playerId}${index}`,
  }))
  const pairs: [ArmyEndpoint, ArmyEndpoint][] = [
    [first!, second!],
    [garrison, first!],
    [second!, garrison],
  ]

  const choice = random.integer(0, 99)
  if (choice < 10) return { type: 'turn.ready' }
  if (choice < 17) {
    const unitTypeId = pick(unitTypes)
    const count = random.integer(0, 4)
    return { type: 'town.recruit', townId, unitTypeId, count }
  }
  if (choice < 25) {
    return { type: 'hero.buyBack', townId, heroId: pick(heroIds) }
  }
  if (choice < 50) {
    const [source, target] = pick(pairs)
    const carriedBy = (side: ArmyEndpoint) =>
      side.kind === 'hero' ? (state.heroes[side.heroId]?.inventory ?? []) : []
    const possible: ItemTransfer[] = [
      ...carriedBy(source).map((itemId) => ({
        itemId,
        direction: 'sourceToTarget' as const,
      })),
      ...carriedBy(target).map((itemId) => ({
        itemId,
        direction: 'targetToSource' as const,
      })),
    ]
    const items = possible.filter(() => random.integer(0, 2) === 0)
    return {
      type: 'army.exchange',
      source,
      target,
      units: Array.from(
        { length: items.length === 0 ? 1 : random.integer(0, 1) },
        () => ({
          unitTypeId: pick(unitTypes),
          count: random.integer(1, 3),
          direction: direction(),
        }),
      ),
      items,
    }
  }
  const heroId = pick(heroIds)
  const home = playerId === 'a' ? { x: 0, y: 0 } : { x: 7, y: 7 }
  // Heroes meet, and reach their garrison, only if they return at times.
  const goesHome = random.integer(0, 1) === 0
  const path: Coord[] = []
  let at = state.heroes[heroId]?.position ?? home
  for (let step = random.integer(1, 4); step > 0; step -= 1) {
    at = goesHome
      ? {
          x: at.x + Math.sign(home.x - at.x),
          y: at.y + Math.sign(home.y - at.y),
        }
      : pick(openNeighbours(state, at))
    path.push(at)
    if (at.x === home.x && at.y === home.y) break
  }
  return { type: 'hero.move', heroId, path }
}

function costOf(command: MatchCommand, resource: ResourceType): number {
  if (command.type === 'hero.buyBack') return defaultBalance.heroPrice[resource]
  return command.type === 'town.recruit'
    ? defaultBalance.units[command.unitTypeId]!.cost[resource] * command.count
    : 0
}

/** Everything that must hold between two consecutive states. */
function checkStep(before: GameState, after: GameState, spent: MatchCommand[]) {
  const turnChanged = after.turns.turn > before.turns.turn
  for (const resource of resourceTypes) {
    const income = turnChanged ? 2 * defaultBalance.dailyIncome[resource] : 0
    const cost = spent.reduce((sum, item) => sum + costOf(item, resource), 0)
    expect(totalOf(after, resource)).toBe(
      totalOf(before, resource) + income - cost,
    )
  }
  for (const playerId of ['a', 'b']) {
    for (const unitTypeId of unitTypes) {
      const old = unitsOf(before, playerId, unitTypeId)
      const now = unitsOf(after, playerId, unitTypeId)
      const weekly = defaultBalance.units[unitTypeId]!.weeklyGrowth
      const pool =
        after.turns.week > before.turns.week
          ? Math.min(old.pool + weekly, 2 * weekly)
          : old.pool
      expect(now.owned + now.pool).toBe(old.owned + pool)
      expect(Math.min(now.owned, now.pool)).toBeGreaterThanOrEqual(0)
    }
    const { gold, wood } = after.players[playerId]!.resources
    expect(Math.min(gold, wood)).toBeGreaterThanOrEqual(0)
  }

  expect(itemsOf(after)).toEqual(Object.keys(start.items).sort())
  const heroes = Object.values(after.heroes)
  const occupied = heroes.flatMap(({ position }) =>
    position === null ? [] : [`${position.x},${position.y}`],
  )
  expect(new Set(occupied).size).toBe(occupied.length)
  expect(
    heroes
      .filter(({ activePath }) => activePath !== null)
      .map(({ id }) => id)
      .sort(),
  ).toEqual([...after.routeOrder].sort())
  for (const { inventory, movementRemaining } of heroes) {
    expect(inventory.length).toBeLessThanOrEqual(3)
    expect(movementRemaining).toBeGreaterThanOrEqual(0)
  }
}

it('neither creates nor loses anything in random matches', () => {
  const accepted = new Map<string, number>()
  const exchangedItems = new Set<string>()
  let collected = 0
  for (let seed = 1; seed <= 10; seed += 1) {
    const random = createRandom(seed)
    let state = start
    for (let round = 0; round < 600 && state.phase === 'active'; round += 1) {
      const before = state
      if (random.integer(0, 2) === 0) {
        state = deepFreeze(advanceRoutes(state, rules).state)
        checkStep(before, state, [])
      } else {
        const playerId = random.integer(0, 1) === 0 ? 'a' : 'b'
        const command = randomCommand(random, state, playerId)
        const result = executeCommand(state, playerId, command, rules)
        if (!result.ok) continue
        state = deepFreeze(result.value.state)
        accepted.set(command.type, (accepted.get(command.type) ?? 0) + 1)
        checkStep(before, state, [command])
        if (command.type === 'army.exchange') {
          for (const { itemId } of command.items) exchangedItems.add(itemId)
        }
        expect(projectPlayer(state, playerId, rules)).not.toEqual(
          projectPlayer(before, playerId, rules),
        )
      }
      collected +=
        Object.keys(before.world.objects).length -
        Object.keys(state.world.objects).length
    }
  }
  // The random walk is only worth something if it reached every rule.
  expect([...accepted.keys()].sort()).toEqual([
    'army.exchange',
    'hero.buyBack',
    'hero.move',
    'town.recruit',
    'turn.ready',
  ])
  expect(Math.min(...accepted.values())).toBeGreaterThan(5)
  expect(accepted.get('army.exchange')).toBeGreaterThan(40)
  expect(exchangedItems.size).toBeGreaterThan(2)
  expect(collected).toBeGreaterThan(20)
})
