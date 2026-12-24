import type {
  Army,
  ArmyEndpoint,
  Coord,
  ItemTransfer,
  ResourceType,
  Town,
} from '@heroes/shared'
import { expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import { createRandom, type RandomSource } from '../../kernel/index.js'
import {
  deepFreeze,
  drawMatch,
  testRules,
} from '../../tests/support/match-fixture.js'
import { tick } from '../../tests/support/play-match.js'
import {
  executeCommand,
  projectPlayer,
  type GameState,
  type MatchCommand,
  type PrivateMessage,
} from './index.js'

let fights = 0
const rules = { ...testRules, createId: () => `fight-${++fights}` }

const start = drawMatch({
  map: [
    'A.I.R..I',
    '..#.I.C.',
    'I...R.#.',
    '.RN.I..R',
    'R..I.NR.',
    '.#.R...I',
    '.C.I.#..',
    'I..R.I.B',
  ],
  heroes: { a1: [0, 0], b1: [7, 7] },
  reserves: ['a2', 'b2'],
})
const unitTypes = Object.keys(defaultBalance.units)
const resourceTypes: ResourceType[] = ['gold', 'wood']

const countOf = (army: Army, unitTypeId: string) =>
  army.stacks.find((stack) => stack.unitTypeId === unitTypeId)?.count ?? 0

/** Every unit of a type that exists: armies, pools, guards, and rewards. */
function unitsOf(state: GameState, unitTypeId: string): number {
  const towns = Object.values(state.towns)
  const armies = [
    ...Object.values(state.heroes).map(({ army }) => army),
    ...towns.map(({ garrison }) => garrison),
    ...Object.values(state.world.objects).flatMap((object) => {
      if (object.kind === 'camp') return [object.guard, object.reward]
      return object.kind === 'neutral' ? [object.army] : []
    }),
  ]
  return (
    armies.reduce((sum, army) => sum + countOf(army, unitTypeId), 0) +
    towns.reduce((sum, town) => sum + poolOf(town, unitTypeId), 0)
  )
}

const poolOf = (town: Town, unitTypeId: string) =>
  town.availableRecruits[unitTypeId] ?? 0

/** What the new week adds to the pools of both towns. */
function growthAfter(state: GameState, unitTypeId: string): number {
  const weekly = defaultBalance.units[unitTypeId]!.weeklyGrowth
  return Object.values(state.towns).reduce(
    (sum, town) =>
      sum + Math.min(weekly, 2 * weekly - poolOf(town, unitTypeId)),
    0,
  )
}

/** Losses as reported; those of neutral units are known from the attacker. */
function lossesIn(messages: PrivateMessage[], unitTypeId: string): number {
  const reportsOf = (combatId: string) =>
    messages.filter(({ message }) => message.combatId === combatId).length
  return messages
    .flatMap(({ message }) =>
      reportsOf(message.combatId) === 1
        ? [message.ownLosses, message.enemyLosses ?? []]
        : [message.ownLosses],
    )
    .reduce((sum, stacks) => sum + countOf({ stacks }, unitTypeId), 0)
}

function totalOf(state: GameState, resource: ResourceType): number {
  const piles = Object.values(state.world.objects).map((object) => {
    if (object.kind === 'neutral') return object.reward[resource] ?? 0
    return object.kind === 'resource' && object.resource === resource
      ? object.amount
      : 0
  })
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
  const enemyTown = { x: 7 - home.x, y: 7 - home.y }
  // Aimless heroes would rarely meet, reach their garrison, or attack.
  const goal = pick([home, enemyTown, null])
  const path: Coord[] = []
  let at = state.heroes[heroId]?.position ?? home
  for (let step = random.integer(1, 4); step > 0; step -= 1) {
    at =
      goal === null
        ? pick(openNeighbours(state, at))
        : {
            x: at.x + Math.sign(goal.x - at.x),
            y: at.y + Math.sign(goal.y - at.y),
          }
    path.push(at)
    if (at.x === goal?.x && at.y === goal.y) break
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
function checkStep(
  before: GameState,
  after: GameState,
  spent: MatchCommand[],
  messages: PrivateMessage[],
) {
  const turnChanged = after.turns.turn > before.turns.turn
  for (const resource of resourceTypes) {
    const income = turnChanged ? 2 * defaultBalance.dailyIncome[resource] : 0
    const cost = spent.reduce((sum, item) => sum + costOf(item, resource), 0)
    expect(totalOf(after, resource)).toBe(
      totalOf(before, resource) + income - cost,
    )
  }
  const weekStarted = after.turns.week > before.turns.week
  for (const unitTypeId of unitTypes) {
    const growth = weekStarted ? growthAfter(before, unitTypeId) : 0
    expect(unitsOf(after, unitTypeId)).toBe(
      unitsOf(before, unitTypeId) + growth - lossesIn(messages, unitTypeId),
    )
  }
  for (const { resources } of Object.values(after.players)) {
    expect(Math.min(resources.gold, resources.wood)).toBeGreaterThanOrEqual(0)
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

function count(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1)
}

// Thousands of steps, which take seconds on a busy computer.
it(
  'neither creates nor loses anything in random matches',
  { timeout: 30_000 },
  () => {
    const accepted = new Map<string, number>()
    const outcomes = new Map<string, number>()
    const endings = new Map<string, number>()
    const exchangedItems = new Set<string>()
    let duels = 0
    let collected = 0
    for (let seed = 1; seed <= 25; seed += 1) {
      const random = createRandom(seed)
      let state = start
      for (let round = 0; round < 600 && state.phase === 'active'; round += 1) {
        const before = state
        if (random.integer(0, 2) === 0) {
          const update = tick(state, rules)
          state = update.state
          checkStep(before, state, [], update.messages)
          for (const { message } of update.messages) {
            count(outcomes, message.outcome)
          }
          if (update.messages.length > 1) duels += 1
        } else {
          const playerId = random.integer(0, 1) === 0 ? 'a' : 'b'
          const command = randomCommand(random, state, playerId)
          const result = executeCommand(state, playerId, command, rules)
          if (!result.ok) continue
          state = deepFreeze(result.value.state)
          count(accepted, command.type)
          checkStep(before, state, [command], [])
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
      count(endings, state.result?.reason ?? 'none')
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
    for (const outcome of ['win', 'loss', 'draw']) {
      expect(outcomes.get(outcome), outcome).toBeGreaterThan(5)
    }
    expect(duels).toBeGreaterThan(10)
    expect(endings.get('town')).toBeGreaterThan(2)
  },
)
