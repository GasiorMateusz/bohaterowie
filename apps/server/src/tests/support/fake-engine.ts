import type { PlayerId } from '@heroes/shared'
import type { MatchEngine } from '../../application/game/index.js'
import type { GameState, MatchPlayer } from '../../application/match/index.js'
import { accept, reject } from '../../kernel/index.js'
import { markReady, startTurns } from '../../modules/turns/index.js'
import { MapGenerationError } from '../../modules/world/index.js'

/**
 * A small match with real state types, to test everything around the rules:
 * - `town.recruit` spends Gold, which only its sender may notice;
 * - `hero.move` starts a route that brings one Wood in the next step;
 * - `army.exchange` wins the match;
 * - `hero.buyBack` breaks the server.
 */
export interface FakeEngine extends MatchEngine {
  startedMatches: number
  steps: number
  /** Makes the next start fail, like a broken server. */
  failNextStart: boolean
  /** Makes the next start fail as a map that cannot be generated does. */
  failNextMap: boolean
  failNextProjection: boolean
}

export const startingGold = 1_000
const mapSize = 20

/** Appears only in the private view of this player. */
export function secretOf(playerId: PlayerId): string {
  return `secret-town-of-${playerId}`
}

export function createFakeEngine(): FakeEngine {
  const engine: FakeEngine = {
    startedMatches: 0,
    steps: 0,
    failNextStart: false,
    failNextMap: false,
    failNextProjection: false,

    start(playerIds) {
      if (engine.failNextMap) {
        engine.failNextMap = false
        throw new MapGenerationError('internal detail: no valid map')
      }
      if (engine.failNextStart) {
        engine.failNextStart = false
        throw new Error('internal detail: no valid map')
      }
      engine.startedMatches += 1
      return createState(`match-${engine.startedMatches}`, playerIds)
    },

    execute(state, playerId, command) {
      switch (command.type) {
        case 'match.surrender': {
          const winnerId = Object.keys(state.players).find(
            (id) => id !== playerId,
          )
          return accept({
            state:
              winnerId === undefined
                ? state
                : end(state, { winnerId, reason: 'surrender' }),
            messages: [],
          })
        }
        case 'turn.ready': {
          const turns = markReady(state.turns, playerId)
          return turns.ok
            ? accept({ state: { ...state, turns: turns.value }, messages: [] })
            : turns
        }
        case 'town.recruit': {
          const { gold } = playerOf(state, playerId).resources
          return command.count > gold
            ? reject('INSUFFICIENT_RESOURCES', 'Not enough Gold')
            : accept({
                state: withResources(state, playerId, { gold: -command.count }),
                messages: [],
              })
        }
        case 'hero.move':
          return accept({
            state: { ...state, routeOrder: [...state.routeOrder, playerId] },
            messages: [],
          })
        case 'army.exchange':
          return accept({
            state: end(state, { winnerId: playerId, reason: 'town' }),
            messages: [],
          })
        case 'hero.buyBack':
          throw new Error('internal detail: broken rule')
        case 'battle.act':
          return reject('INVALID_PHASE', 'No battle is running')
        case 'town.build':
          return reject('ILLEGAL_ACTION', 'The fake engine has no buildings')
        case 'hero.assignPoints':
        case 'hero.equip':
        case 'hero.unequip':
          return reject('ILLEGAL_ACTION', 'The fake engine has no heroes')
        case 'hero.previewRoute':
          return reject('INVALID_PHASE', 'Previews are not executed')
      }
    },

    preview(_state, _playerId, { heroId, target }) {
      return accept({ heroId, target, path: [target], totalCost: 1 })
    },

    advance(state) {
      engine.steps += 1
      const moved = state.routeOrder.reduce(
        (current, playerId) => withResources(current, playerId, { wood: 1 }),
        state,
      )
      return {
        state: moved === state ? state : { ...moved, routeOrder: [] },
        messages: [],
      }
    },

    endByDisconnect: (state) =>
      end(state, { winnerId: null, reason: 'disconnect' }),

    project(state, playerId) {
      if (engine.failNextProjection) {
        engine.failNextProjection = false
        throw new Error('internal detail: broken projection')
      }
      const { resources, townId } = playerOf(state, playerId)
      return {
        matchId: state.matchId,
        phase: state.phase,
        turn: state.turns.turn,
        week: state.turns.week,
        tiles: Array.from({ length: mapSize ** 2 }, (_, index) => ({
          coord: { x: index % mapSize, y: Math.floor(index / mapSize) },
          visibility: 'explored' as const,
          terrain: index === resources.wood ? `${townId}-tile` : 'grass',
        })),
        ownPlayer: {
          id: playerId,
          ready: state.turns.ready[playerId] ?? false,
          resources,
          heroes: [],
          artifacts: {},
          town: {
            id: townId,
            ownerId: playerId,
            position: { x: 0, y: 0 },
            garrison: { stacks: [] },
            buildings: {},
            weeklyGrowth: {},
            availableRecruits: {},
            builtToday: false,
          },
        },
        visibleEnemies: [],
        ...(state.result === null ? {} : { result: state.result }),
      }
    },
  }
  return engine
}

function createState(
  matchId: string,
  playerIds: readonly [PlayerId, PlayerId],
): GameState {
  const createPlayer = (id: PlayerId, seat: 0 | 1): MatchPlayer => ({
    id,
    seat,
    resources: { gold: startingGold, wood: 0 },
    heroIds: [],
    townId: secretOf(id),
    explored: new Set(),
  })
  return {
    matchId,
    phase: 'active',
    mapSeed: 1,
    rngState: '00000001',
    world: { size: mapSize, tiles: [], objects: {} },
    turns: startTurns(playerIds),
    players: {
      [playerIds[0]]: createPlayer(playerIds[0], 0),
      [playerIds[1]]: createPlayer(playerIds[1], 1),
    },
    heroes: {},
    towns: {},
    items: {},
    routeOrder: [],
    battle: null,
    battleQueue: [],
    trails: {},
    result: null,
  }
}

function playerOf(state: GameState, playerId: PlayerId): MatchPlayer {
  const player = state.players[playerId]
  if (player === undefined) throw new Error(`Unknown player ${playerId}`)
  return player
}

function withResources(
  state: GameState,
  playerId: PlayerId,
  change: { gold?: number; wood?: number },
): GameState {
  const player = playerOf(state, playerId)
  const resources = {
    gold: player.resources.gold + (change.gold ?? 0),
    wood: player.resources.wood + (change.wood ?? 0),
  }
  return {
    ...state,
    players: { ...state.players, [playerId]: { ...player, resources } },
  }
}

function end(
  state: GameState,
  result: NonNullable<GameState['result']>,
): GameState {
  return { ...state, phase: 'ended', result }
}
