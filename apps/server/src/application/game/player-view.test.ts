import { describe, expect, it } from 'vitest'
import type { PlayerProjection } from '../match/index.js'
import { nextPlayerView } from './player-view.js'

const projection: PlayerProjection = {
  matchId: 'match',
  phase: 'active',
  turn: 5,
  week: 1,
  tiles: [
    { coord: { x: 0, y: 0 }, visibility: 'unknown' },
    { coord: { x: 1, y: 0 }, visibility: 'unknown' },
  ],
  ownPlayer: {
    id: 'a',
    ready: false,
    resources: { gold: 20, wood: 10 },
    heroes: [],
    artifacts: {},
    town: {
      id: 'town',
      ownerId: 'a',
      position: { x: 0, y: 0 },
      garrison: { stacks: [] },
      buildings: {},
      weeklyGrowth: {},
      availableRecruits: {},
      builtToday: false,
    },
  },
  visibleEnemies: [],
}
const first = nextPlayerView(undefined, projection)

describe('the version of a view', () => {
  it('stays, with the view itself, when the player sees no difference', () => {
    expect(first.viewVersion).toBe(1)
    expect(nextPlayerView(first, structuredClone(projection))).toBe(first)
  })

  const changes: Partial<PlayerProjection>[] = [
    { phase: 'ended' },
    { turn: 6 },
    { week: 2 },
    {
      tiles: [
        { coord: { x: 0, y: 0 }, visibility: 'unknown' },
        { coord: { x: 1, y: 0 }, visibility: 'explored', terrain: 'grass' },
      ],
    },
    { ownPlayer: { ...projection.ownPlayer, ready: true } },
    { visibleEnemies: [{ playerId: 'b', heroes: [] }] },
    { result: { winnerId: null, reason: 'disconnect' } },
  ]

  it.each(changes)('rises when only this changes: %j', (change) => {
    const next = nextPlayerView(first, { ...projection, ...change })
    expect(next).not.toEqual({ ...first, viewVersion: 2 })
    expect(next.viewVersion).toBe(2)
  })
})
