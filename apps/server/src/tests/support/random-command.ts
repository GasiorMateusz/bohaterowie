import type { ArmyEndpoint, Coord, ItemTransfer } from '@heroes/shared'
import type { GameState, MatchCommand } from '../../application/match/index.js'
import { defaultBalance } from '../../config/balance.js'
import type { RandomSource } from '../../kernel/index.js'

const unitTypes = Object.keys(defaultBalance.units)

function openNeighbours({ world }: GameState, { x, y }: Coord): Coord[] {
  return world.tiles.flat().flatMap(({ coord, blocked }) => {
    const distance = Math.max(Math.abs(coord.x - x), Math.abs(coord.y - y))
    return !blocked && distance === 1 ? [coord] : []
  })
}

/**
 * A command that has a fair chance to be legal. The player owns the heroes
 * `<id>1` and `<id>2` and the town `town-<id>` of the match fixture.
 */
export function randomCommand(
  random: RandomSource,
  state: GameState,
  playerId: string,
  maxSteps = 4,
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
  if (choice < 15) {
    const unitTypeId = pick(unitTypes)
    const count = random.integer(0, 4)
    return { type: 'town.recruit', townId, unitTypeId, count }
  }
  if (choice < 19) {
    const buildingId = pick(['townhall', ...unitTypes])
    return { type: 'town.build', townId, buildingId }
  }
  if (choice < 27) {
    return { type: 'hero.buyBack', townId, heroId: pick(heroIds) }
  }
  if (choice < 52) {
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
  if (choice < 56) {
    const heroId = pick(heroIds)
    const carried = state.heroes[heroId]?.inventory ?? []
    return carried.length > 0 && random.integer(0, 2) > 0
      ? { type: 'hero.equip', heroId, itemId: pick(carried) }
      : {
          type: 'hero.unequip',
          heroId,
          slot: pick(['helmet', 'boots'] as const),
        }
  }
  const heroId = pick(heroIds)
  const home = positionOfTown(state, townId)
  const enemyTown = positionOfTown(
    state,
    playerId === 'a' ? 'town-b' : 'town-a',
  )
  // Aimless heroes would rarely meet, reach their garrison, or attack.
  const goal = pick([home, enemyTown, null])
  const path: Coord[] = []
  let at = state.heroes[heroId]?.position ?? home
  for (let step = random.integer(1, maxSteps); step > 0; step -= 1) {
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

function positionOfTown(state: GameState, townId: string): Coord {
  const town = state.towns[townId]
  if (town === undefined) throw new Error(`The match has no ${townId}`)
  return town.position
}
