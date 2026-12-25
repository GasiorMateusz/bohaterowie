import type { ArmyEndpoint, TransferDirection } from '@heroes/shared'
import { expect, it } from 'vitest'
import {
  drawMatch,
  path,
  testRules as rules,
} from '../../tests/support/match-fixture.js'
import { playBattles } from '../../tests/support/battle-play.js'
import { advance, execute, move, tick } from '../../tests/support/play-match.js'
import { projectPlayer, type GameState } from './index.js'

const map = [
  'A.............',
  ...Array<string>(12).fill('..............'),
  '.............B',
]
const hero = (heroId: string): ArmyEndpoint => ({ kind: 'hero', heroId })
const garrison: ArmyEndpoint = { kind: 'townGarrison', townId: 'town-a' }

/** Gives all militia away and takes them back: the same units as before. */
function giveAndTakeBack(
  state: GameState,
  source: ArmyEndpoint,
  target: ArmyEndpoint,
  count: number,
): GameState {
  const directions: TransferDirection[] = ['sourceToTarget', 'targetToSource']
  return directions.reduce(
    (current, direction) =>
      execute(current, 'a', {
        type: 'army.exchange',
        source,
        target,
        units: [{ unitTypeId: 'militia', count, direction }],
        items: [],
      }),
    state,
  )
}

function viewOf(state: GameState, playerId: string): string {
  return JSON.stringify(projectPlayer(state, playerId, rules))
}

it('hides an exchange that a hero made out of sight', () => {
  const start = drawMatch({
    map,
    heroes: { a1: [2, 6], a2: [1, 6], b1: [7, 6] },
  })
  const comeIntoSight = (state: GameState) =>
    advance(move(state, 'a1', path([3, 6])))
  const quiet = comeIntoSight(start)
  const busy = comeIntoSight(giveAndTakeBack(start, hero('a1'), hero('a2'), 10))
  expect(projectPlayer(quiet, 'b', rules).visibleEnemies).toHaveLength(1)
  expect(viewOf(busy, 'b')).toBe(viewOf(quiet, 'b'))
})

it('hides that a garrison was emptied and refilled out of sight', () => {
  const start = drawMatch({ map, heroes: { a1: [0, 0], b1: [5, 5] } })
  const comeIntoSight = (state: GameState) =>
    advance(move(state, 'b1', path([4, 4])))
  const quiet = comeIntoSight(start)
  const busy = comeIntoSight(giveAndTakeBack(start, garrison, hero('a1'), 5))
  expect(
    projectPlayer(quiet, 'b', rules).visibleEnemies[0]?.town,
  ).toMatchObject({ id: 'town-a' })
  expect(viewOf(busy, 'b')).toBe(viewOf(quiet, 'b'))
})

it('hides an earlier exchange in the losses of a fight', () => {
  const start = drawMatch({
    map,
    heroes: { a1: [5, 5], a2: [4, 5], b1: [6, 6] },
  })
  // The fight is a battle, so its report comes when the battle has been played out.
  const messagesToB = (state: GameState) =>
    playBattles(tick(move(state, 'b1', path([5, 5]))).state).messages.filter(
      ({ playerId }) => playerId === 'b',
    )
  const quiet = messagesToB(start)
  expect(quiet[0]?.message).toMatchObject({ type: 'battle.ended' })
  expect(quiet[0]?.message).toMatchObject({ enemyLosses: expect.any(Array) })
  expect(
    quiet[0]?.message.type === 'battle.ended' &&
      quiet[0].message.enemyLosses.length,
  ).toBeGreaterThan(0)
  const busy = messagesToB(giveAndTakeBack(start, hero('a1'), hero('a2'), 10))
  expect(JSON.stringify(busy)).toBe(JSON.stringify(quiet))
})
