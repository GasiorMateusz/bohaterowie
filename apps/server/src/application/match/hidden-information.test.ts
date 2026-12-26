import type { Army, Hero, OwnTown } from '@heroes/shared'
import { expect, it } from 'vitest'
import { createRandom, type RandomSource } from '../../kernel/index.js'
import {
  cellsAround,
  deepFreeze,
  drawMatch,
  testRules as rules,
} from '../../tests/support/match-fixture.js'
import { tick } from '../../tests/support/play-match.js'
import { randomCommand } from '../../tests/support/random-command.js'
import { executeCommand, projectPlayer, type GameState } from './index.js'

const size = 12
const start = drawMatch({
  map: [
    'A..R....I...',
    '..#....W....',
    '.C...I......',
    '....N....#..',
    'I......R....',
    '..R.#.....C.',
    '.C.....#.R..',
    '....W......I',
    '..#....N....',
    '......I...C.',
    '....R....#..',
    '...I....W..B',
  ],
  heroes: { a1: [3, 4], b1: [8, 7] },
  reserves: ['a2', 'b2'],
})

/** What a player sees, computed without the code under test. */
function sightOf(state: GameState, playerId: string): Set<string> {
  const centres = Object.values(state.heroes).flatMap(
    ({ ownerId, position }): [number, number][] =>
      ownerId === playerId && position ? [[position.x, position.y]] : [],
  )
  return cellsAround(size, 4, ...centres)
}

const isIn = (cells: Set<string>, at: { x: number; y: number } | null) =>
  at !== null && cells.has(`${at.x},${at.y}`)

/** The same units, stored in another order. */
const reordered = ({ stacks }: Army): Army => ({
  stacks: [...stacks].reverse(),
})

/** The same match for the player, but with everything else changed. */
function changeHidden(
  state: GameState,
  playerId: string,
  random: RandomSource,
): GameState {
  const sight = sightOf(state, playerId)
  const { explored } = state.players[playerId]!
  const objects = { ...state.world.objects }
  const tiles = state.world.tiles.map((row) =>
    row.map((tile) => {
      const { coord, objectId } = tile
      const isTown =
        objectId !== undefined && objects[objectId]?.kind === 'town'
      if (isTown || isIn(sight, coord)) return tile
      const secretId = `secret-${coord.x}-${coord.y}`
      const hasSecret = random.integer(0, 2) === 0
      if (hasSecret) objects[secretId] = { kind: 'item', itemId: secretId }
      const isKnown = explored.has(`${coord.x},${coord.y}`)
      const blocked = isKnown ? tile.blocked : random.integer(0, 1) === 0
      return {
        coord,
        terrain: isKnown ? tile.terrain : 'secret',
        blocked,
        zoneId: null,
        biome: null,
        movementCost: blocked ? null : 1,
        ...(hasSecret ? { objectId: secretId } : {}),
      }
    }),
  )
  const hideouts = tiles
    .flat()
    .filter(
      ({ coord, blocked, objectId }) =>
        !blocked && objectId === undefined && !isIn(sight, coord),
    )
    .map(({ coord }) => coord)

  const heroes = Object.values(state.heroes).map((hero): Hero => {
    if (hero.ownerId === playerId) return hero
    const secrets = { movementRemaining: 1, inventory: ['secret'] }
    if (isIn(sight, hero.position)) {
      return { ...hero, ...secrets, army: reordered(hero.army) }
    }
    const [position = null] = hideouts.splice(
      random.integer(0, Math.max(0, hideouts.length - 1)),
      1,
    )
    return {
      ...hero,
      ...secrets,
      status: position === null ? 'defeated' : 'active',
      position,
      army: { stacks: [{ unitTypeId: 'knight', count: 77 }] },
    }
  })
  const towns = Object.values(state.towns).map((town): OwnTown => {
    if (town.ownerId === playerId) return town
    const reversed = <T extends object>(counts: T) =>
      Object.fromEntries(Object.entries(counts).reverse()) as T
    // Whether the enemy built today is never part of a view.
    const builtToday = !town.builtToday
    return isIn(sight, town.position)
      ? {
          ...town,
          garrison: reordered(town.garrison),
          buildings: reversed(town.buildings),
          weeklyGrowth: reversed(town.weeklyGrowth),
          availableRecruits: reversed(town.availableRecruits),
          builtToday,
        }
      : {
          ...town,
          garrison: { stacks: [] },
          buildings: { townhall: 3 },
          weeklyGrowth: {},
          availableRecruits: {},
          builtToday,
        }
  })
  const players = Object.values(state.players).map((player) =>
    player.id === playerId
      ? player
      : {
          ...player,
          resources: { gold: 1234, wood: 4321 },
          explored: new Set<string>(),
        },
  )
  return deepFreeze({
    ...state,
    world: { ...state.world, tiles, objects },
    heroes: Object.fromEntries(heroes.map((hero) => [hero.id, hero])),
    towns: Object.fromEntries(towns.map((town) => [town.id, town])),
    players: Object.fromEntries(players.map((player) => [player.id, player])),
  })
}

/** The enemy stands still, so that only the player causes something. */
function withoutEnemyRoutes(state: GameState, playerId: string): GameState {
  const heroes = Object.values(state.heroes).map((hero) =>
    hero.ownerId === playerId ? hero : { ...hero, activePath: null },
  )
  return {
    ...state,
    heroes: Object.fromEntries(heroes.map((hero) => [hero.id, hero])),
    routeOrder: state.routeOrder.filter(
      (id) => state.heroes[id]?.ownerId === playerId,
    ),
  }
}

const viewOf = (state: GameState, playerId: string) =>
  JSON.stringify(projectPlayer(state, playerId, rules))

// Thousands of projections, which take seconds on a busy computer.
it(
  'nothing that a player receives depends on what is hidden',
  { timeout: 120_000 },
  () => {
    const seen = { heroes: 0, towns: 0, fights: 0, accepted: 0, rejected: 0 }
    for (let seed = 1; seed <= 30; seed += 1) {
      const random = createRandom(seed)
      let state = start
      for (let round = 0; round < 300 && state.phase === 'active'; round += 1) {
        const playerId = random.integer(0, 1) === 0 ? 'a' : 'b'
        // Longer than the sight of a hero, so routes lead into the unknown.
        const command = randomCommand(random, state, playerId, 8)
        const original = withoutEnemyRoutes(state, playerId)
        const changed = changeHidden(original, playerId, random)

        const view = viewOf(original, playerId)
        expect(viewOf(changed, playerId)).toBe(view)
        const [enemy] = projectPlayer(state, playerId, rules).visibleEnemies
        if (enemy !== undefined && enemy.heroes.length > 0) seen.heroes += 1
        if (enemy?.town !== undefined) {
          expect(enemy.town).not.toHaveProperty('builtToday')
          seen.towns += 1
        }

        // A step leads to a neighbouring tile, which the player can see.
        const reports = [original, changed].map((variant) =>
          JSON.stringify(
            tick(variant).messages.filter(
              (message) => message.playerId === playerId,
            ),
          ),
        )
        expect(reports[1]).toBe(reports[0])
        if (reports[0] !== '[]') seen.fights += 1

        const [answer, other] = [original, changed].map((variant) =>
          executeCommand(variant, playerId, command, rules),
        )
        if (answer?.ok && other?.ok) {
          seen.accepted += 1
          // A new turn waits for hidden routes; a hired hero sees new tiles.
          if (
            command.type !== 'turn.ready' &&
            command.type !== 'hero.buyBack'
          ) {
            expect(viewOf(other.value.state, playerId)).toBe(
              viewOf(answer.value.state, playerId),
            )
          }
        } else {
          seen.rejected += 1
          expect(other).toEqual(answer)
        }

        if (random.integer(0, 1) === 0) state = tick(state).state
        else {
          const result = executeCommand(state, playerId, command, rules)
          if (result.ok) state = deepFreeze(result.value.state)
        }
      }
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(20)
  },
)

it('tells nothing about the progress of an enemy hero outside a battle', () => {
  const near = drawMatch({
    map: ['A.....', '......', '......', '......', '......', '.....B'],
    heroes: { a1: [2, 2], b1: [3, 2] },
  })
  const veteran = deepFreeze({
    ...near,
    heroes: {
      ...near.heroes,
      b1: {
        ...near.heroes.b1!,
        experience: 4321,
        level: 13,
        statPoints: 5,
        damageBonus: 11,
        defenseBonus: 8,
      },
    },
  })
  expect(projectPlayer(veteran, 'a', rules).visibleEnemies[0]?.heroes).toEqual([
    { id: 'b1', position: { x: 3, y: 2 }, army: near.heroes.b1!.army },
  ])
  expect(viewOf(veteran, 'a')).toBe(viewOf(near, 'a'))
})

it('tells nothing about the experience of enemy units', () => {
  const near = drawMatch({
    map: ['A.....', '......', '......', '......', '......', '.....B'],
    heroes: { a1: [2, 2], b1: [3, 2] },
  })
  const trained = ({ stacks }: Army): Army => ({
    stacks: stacks.map((stack) => ({ ...stack, experience: 500 })),
  })
  const town = Object.values(near.towns).find(
    ({ ownerId }) => ownerId === 'b',
  ) as OwnTown
  const hero = near.heroes.b1 as Hero
  const veteran = deepFreeze({
    ...near,
    heroes: { ...near.heroes, b1: { ...hero, army: trained(hero.army) } },
    towns: {
      ...near.towns,
      [town.id]: { ...town, garrison: trained(town.garrison) },
    },
  })
  expect(viewOf(veteran, 'a')).toBe(viewOf(near, 'a'))
})
