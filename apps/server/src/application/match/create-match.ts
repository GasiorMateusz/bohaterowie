import type { Hero, MatchId, PlayerId, Town } from '@heroes/shared'
import {
  activateHero,
  createArmy,
  createHero,
} from '../../modules/heroes/index.js'
import { createTown } from '../../modules/settlement/index.js'
import { startTurns } from '../../modules/turns/index.js'
import {
  artifactTypesByLevel,
  generateWorld,
  visibleCells,
} from '../../modules/world/index.js'
import type { GameState, MatchPlayer } from './game-state.js'
import type { MatchRules } from './match-types.js'

/** Players are given in seat order. Throws when no valid map is found. */
export function createMatch(
  options: {
    matchId: MatchId
    playerIds: readonly [PlayerId, PlayerId]
    firstSeed: number
  },
  { balance, createId }: MatchRules,
): GameState {
  const { matchId, playerIds, firstSeed } = options
  const townIds = [createId(), createId()] as const
  const { world, seed, rngState, townPositions, items } = generateWorld({
    rules: balance.map,
    firstSeed,
    townIds,
    artifactTypes: artifactTypesByLevel(balance.artifacts),
    unitStrength: Object.fromEntries(
      Object.entries(balance.units).map(([id, { strength }]) => [id, strength]),
    ),
  })

  function settle(seat: 0 | 1): {
    player: MatchPlayer
    town: Town
    heroes: Hero[]
  } {
    const id = playerIds[seat]
    const position = townPositions[seat]
    const town = createTown({
      id: townIds[seat],
      ownerId: id,
      position,
      garrison: createArmy(balance.startingGarrison),
      units: balance.units,
      startingPoolWeeks: balance.recruitPoolWeeks.starting,
    })
    const heroes = [
      activateHero(
        {
          ...createHero(createId(), id),
          army: createArmy(balance.startingHeroArmy),
        },
        position,
        balance.movementPerTurn,
      ),
      createHero(createId(), id),
    ]
    const player: MatchPlayer = {
      id,
      seat,
      resources: { ...balance.startingResources },
      heroIds: heroes.map((hero) => hero.id),
      townId: town.id,
      explored: visibleCells(world, [position], balance.visionRadius),
    }
    return { player, town, heroes }
  }

  const sides = [settle(0), settle(1)]
  return {
    matchId,
    phase: 'active',
    mapSeed: seed,
    rngState,
    world,
    turns: startTurns(playerIds),
    players: byId(sides.map(({ player }) => player)),
    heroes: byId(sides.flatMap(({ heroes }) => heroes)),
    towns: byId(sides.map(({ town }) => town)),
    items: byId(items),
    routeOrder: [],
    battle: null,
    battleQueue: [],
    trails: {},
    result: null,
  }
}

function byId<T extends { id: string }>(values: readonly T[]) {
  return Object.fromEntries(values.map((value) => [value.id, value]))
}
