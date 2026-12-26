import type { Army, ResourceType, Town } from '@heroes/shared'
import { expect, it } from 'vitest'
import { defaultBalance } from '../../config/balance.js'
import { createRandom } from '../../kernel/index.js'
import {
  deepFreeze,
  drawMatch,
  testRules,
} from '../../tests/support/match-fixture.js'
import { tick } from '../../tests/support/play-match.js'
import { randomCommand } from '../../tests/support/random-command.js'
import {
  executeCommand,
  projectPlayer,
  type GameState,
  type MatchCommand,
  type PrivateMessage,
} from './index.js'

let fights = 0
const rules = { ...testRules, createId: () => `fight-${++fights}` }

const drawn = drawMatch({
  map: [
    'A.I.W..I',
    '..#.I.C.',
    'I...R.#.',
    '.RN.I..W',
    'W..I.NR.',
    '.#.R...I',
    '.K.I.#..',
    'I..W.I.B',
  ],
  heroes: { a1: [0, 0], b1: [7, 7] },
  reserves: ['a2', 'b2'],
})
// Without the knight building, so that the walk also builds a first level.
const start: GameState = deepFreeze({
  ...drawn,
  towns: Object.fromEntries(
    Object.values(drawn.towns).map((town) => [
      town.id,
      {
        ...town,
        buildings: { ...town.buildings, knight: 0 },
        weeklyGrowth: { ...town.weeklyGrowth, knight: 0 },
        availableRecruits: { ...town.availableRecruits, knight: 0 },
      },
    ]),
  ),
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
  return Object.values(state.towns).reduce((sum, town) => {
    const weekly = town.weeklyGrowth[unitTypeId] ?? 0
    return sum + Math.min(weekly, 2 * weekly - poolOf(town, unitTypeId))
  }, 0)
}

/** Losses as reported; those of neutral units are known from the attacker. */
function lossesIn(messages: PrivateMessage[], unitTypeId: string): number {
  // A battle reports the losses of both sides; the attacker's copy carries them once.
  const battles = messages.flatMap(({ playerId, message }) =>
    message.type === 'battle.ended' && playerId === 'a'
      ? [message.ownLosses, message.enemyLosses]
      : [],
  )
  const combat = messages.flatMap(({ message }) =>
    message.type === 'combat.resolved' ? [message] : [],
  )
  const reportsOf = (combatId: string) =>
    combat.filter((message) => message.combatId === combatId).length
  return (
    combat
      .flatMap((message) =>
        reportsOf(message.combatId) === 1
          ? [message.ownLosses, message.enemyLosses ?? []]
          : [message.ownLosses],
      )
      .reduce((sum, stacks) => sum + countOf({ stacks }, unitTypeId), 0) +
    battles.reduce((sum, stacks) => sum + countOf({ stacks }, unitTypeId), 0)
  )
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
  const onMap = Object.values(state.world.objects).flatMap((object) => {
    if (object.kind === 'item') return [object.itemId]
    return object.kind === 'camp' && object.artifactId !== undefined
      ? [object.artifactId]
      : []
  })
  const carried = Object.values(state.heroes).flatMap(
    ({ inventory, equipment }) => [...inventory, ...Object.values(equipment)],
  )
  return [...onMap, ...carried].sort()
}

/** The level that a build command buys, read from the state before it. */
function boughtLevel(before: GameState, command: MatchCommand) {
  if (command.type !== 'town.build') return undefined
  const level = before.towns[command.townId]?.buildings[command.buildingId] ?? 0
  const { townhall, units } = defaultBalance.buildings
  if (command.buildingId === 'townhall') {
    return {
      level,
      unitTypeId: undefined,
      weeklyGrowth: 0,
      ...townhall[level]!,
    }
  }
  const unit = units[command.buildingId]![level]!
  return { level, unitTypeId: command.buildingId, ...unit }
}

function costOf(
  before: GameState,
  command: MatchCommand,
  resource: ResourceType,
): number {
  const built = boughtLevel(before, command)
  if (built !== undefined) return built.cost[resource]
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
    const townhalls = Object.values(before.towns).reduce((sum, town) => {
      const level = town.buildings.townhall ?? 0
      const built = defaultBalance.buildings.townhall[level - 1]
      return sum + (resource === 'gold' ? (built?.dailyGold ?? 0) : 0)
    }, 0)
    const income = turnChanged
      ? 2 * defaultBalance.dailyIncome[resource] + townhalls
      : 0
    const cost = spent.reduce(
      (sum, item) => sum + costOf(before, item, resource),
      0,
    )
    expect(totalOf(after, resource)).toBe(
      totalOf(before, resource) + income - cost,
    )
  }
  const weekStarted = after.turns.week > before.turns.week
  for (const unitTypeId of unitTypes) {
    const growth = weekStarted ? growthAfter(before, unitTypeId) : 0
    // A first level puts half a week of recruits into the pool.
    const atOnce = spent.reduce((sum, item) => {
      const built = boughtLevel(before, item)
      return built?.unitTypeId === unitTypeId && built.level === 0
        ? sum + Math.ceil(built.weeklyGrowth / 2)
        : sum
    }, 0)
    expect(unitsOf(after, unitTypeId)).toBe(
      unitsOf(before, unitTypeId) +
        growth +
        atOnce -
        lossesIn(messages, unitTypeId),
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
    expect(inventory.length).toBeLessThanOrEqual(6)
    expect(movementRemaining).toBeGreaterThanOrEqual(0)
  }
}

/** The outcome for the attacker, which is always player a. */
function outcomeOfBattle(winner: 'attacker' | 'defender' | null): string {
  if (winner === 'attacker') return 'win'
  return winner === 'defender' ? 'loss' : 'draw'
}

function count(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1)
}

// Thousands of steps, which take seconds on a busy computer.
it(
  'neither creates nor loses anything in random matches',
  { timeout: 120_000 },
  () => {
    const accepted = new Map<string, number>()
    const outcomes = new Map<string, number>()
    const endings = new Map<string, number>()
    const exchangedItems = new Set<string>()
    let duels = 0
    let collected = 0
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = createRandom(seed)
      let state = start
      for (
        let round = 0;
        round < 1500 && state.phase === 'active';
        round += 1
      ) {
        const before = state
        if (random.integer(0, 2) === 0) {
          const update = tick(state, rules)
          state = update.state
          checkStep(before, state, [], update.messages)
          for (const { playerId, message } of update.messages) {
            if (message.type === 'combat.resolved') {
              count(outcomes, message.outcome)
            }
            if (message.type === 'battle.ended' && playerId === 'a') {
              count(outcomes, outcomeOfBattle(message.winner))
            }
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
      'hero.equip',
      'hero.move',
      'hero.unequip',
      'town.build',
      'town.recruit',
      'turn.ready',
    ])
    expect(Math.min(...accepted.values())).toBeGreaterThan(5)
    expect(accepted.get('army.exchange')).toBeGreaterThan(40)
    expect(exchangedItems.size).toBeGreaterThan(2)
    expect(collected).toBeGreaterThan(20)
    for (const outcome of ['win', 'loss']) {
      expect(outcomes.get(outcome), outcome).toBeGreaterThan(5)
    }
    // A battle is a draw only at the round limit, so draws are rare here;
    // the battle rules test them directly.
    expect(outcomes.get('draw')).toBeGreaterThan(0)
    expect(duels).toBeGreaterThan(10)
    // A capture now needs a battle against the garrison, which a random walk
    // rarely wins; the match tests cover captures directly.
    expect(endings.get('town')).toBeGreaterThan(0)
  },
)
