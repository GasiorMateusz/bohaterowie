import type { BattleEndedMessage, BattleView } from '@heroes/shared'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, expect, it } from 'vitest'
import {
  createMatchEngine,
  type MatchEngine,
} from '../../application/game/index.js'
import { defaultBalance } from '../../config/balance.js'
import { drawMatch, path, withMilitia } from '../support/match-fixture.js'
import { eventually } from './support/eventually.js'
import { playBattlesOverWire } from './support/play-battles.js'
import { joinGame, startMatch, type TestClient } from './support/test-client.js'
import { startServerWith, type TestServer } from './support/test-server.js'

let server: TestServer<MatchEngine>
afterEach(() => server.stop())

const realEngine = createMatchEngine({
  balance: defaultBalance,
  createId: randomUUID,
  createSeed: () => 7,
})

function battleOf(client: TestClient): BattleView | undefined {
  const json = client.view?.battle
  return json ? (JSON.parse(json) as BattleView) : undefined
}

function endedOf(client: TestClient): BattleEndedMessage[] {
  return client.messages.filter(
    (message): message is BattleEndedMessage => message.type === 'battle.ended',
  )
}

/** Starts a hero fight of 40 militia against 10 and waits for both views. */
async function startBattle(): Promise<[TestClient, TestClient]> {
  server = await startServerWith({
    ...realEngine,
    start: (playerIds) =>
      withMilitia(
        drawMatch({
          map: ['A.....', '......', '......', '......', '......', '.....B'],
          heroes: { a1: [2, 2], b1: [3, 3] },
          playerIds,
        }),
        { a1: 40, b1: 10 },
      ),
  })
  const [first, second] = await startMatch(server.port)
  const heroId = first.ownPlayer.heroes[0]?.id
  if (heroId === undefined) throw new Error('The attacker has no hero')
  first.send({ type: 'hero.move', heroId, path: path([3, 3]) })
  await eventually('the route is accepted', () =>
    Boolean(first.ownPlayer.heroes[0]?.activePath),
  )
  // The step onto the enemy hero starts the battle; the hero does not move.
  server.clock.advance(defaultBalance.stepIntervalMs)
  await eventually(
    'both players see the battle',
    () => battleOf(first) !== undefined && battleOf(second) !== undefined,
  )
  return [first, second]
}

/** The attacker's first stack that may act, with a wait that changes the view. */
async function waitWithFirstStack(client: TestClient): Promise<string> {
  const battle = battleOf(client)
  const battleId = battle?.battleId
  const stackId = battle?.canAct[0]
  if (battleId === undefined || stackId === undefined) {
    throw new Error('The client has no stack to command')
  }
  const version = client.view?.viewVersion ?? 0
  const requestId = client.send({
    type: 'battle.act',
    battleId,
    stackId,
    action: { kind: 'wait' },
  })
  await eventually(
    'the wait is applied',
    () => (client.view?.viewVersion ?? 0) !== version,
  )
  return requestId
}

it('shows the same battlefield to both players and ends it for both', async () => {
  const [first, second] = await startBattle()
  const before = battleOf(first)
  expect(before).toBeDefined()
  expect(battleOf(second)).toMatchObject({
    battleId: before?.battleId,
    round: before?.round,
    level: before?.level,
    battlefield: before?.battlefield,
    stacks: before?.stacks,
  })

  await playBattlesOverWire(server, [first, second])
  await eventually(
    'both players receive the battle result',
    () => endedOf(first).length === 1 && endedOf(second).length === 1,
  )
  const [ownFight] = endedOf(first)
  const [enemyFight] = endedOf(second)
  expect(ownFight?.battleId).toBe(before?.battleId)
  expect(enemyFight?.battleId).toBe(before?.battleId)
  expect(enemyFight?.winner).toBe(ownFight?.winner)
  expect(ownFight?.ownLosses).toEqual(enemyFight?.enemyLosses)
  expect(ownFight?.enemyLosses).toEqual(enemyFight?.ownLosses)
  // The wire sends an empty string, not an absent field, when no battle runs.
  await eventually(
    'the battle leaves both views',
    () => battleOf(first) === undefined && battleOf(second) === undefined,
  )
})

it('applies a repeated request id only once', async () => {
  const [first, second] = await startBattle()
  const battleId = battleOf(first)?.battleId
  const stackId = battleOf(first)?.canAct[0]
  if (battleId === undefined || stackId === undefined) {
    throw new Error('The attacker has no stack to command')
  }
  const command = {
    type: 'battle.act' as const,
    battleId,
    stackId,
    action: { kind: 'wait' as const },
  }
  const requestId = await waitWithFirstStack(first)
  await eventually(
    'the other player sees the wait',
    () =>
      battleOf(second)?.stacks.some(
        (stack) => stack.id === stackId && stack.hasActed,
      ) === true,
  )
  const applied = first.view?.battle
  const version = first.view?.viewVersion

  // The same request id again, with the same command: the room must not
  // decide it a second time, so the state stays and nothing is refused.
  first.send(command, requestId)
  await delay(100)
  expect(first.view?.battle).toBe(applied)
  expect(first.view?.viewVersion).toBe(version)
  expect(first.rejections(requestId)).toEqual([])
})

it('gives a reconnecting player the same round, level and stacks', async () => {
  const [first, second] = await startBattle()
  await waitWithFirstStack(first)
  await eventually(
    'the other player sees the wait',
    () => battleOf(second)?.stacks.some((stack) => stack.hasActed) === true,
  )
  const before = battleOf(first)
  if (before === undefined) throw new Error('The battle is missing')

  await first.leave(false)
  await eventually(
    'the second player sees the disconnect',
    () => second.room.state.seats[0]?.connected === false,
  )
  const returned = await joinGame(server.port, {
    method: 'joinById',
    roomId: first.room.roomId,
    options: { resumeToken: first.resumeToken },
  })
  await eventually('the view arrives', () => battleOf(returned) !== undefined)
  expect(battleOf(returned)).toMatchObject({
    battleId: before.battleId,
    round: before.round,
    level: before.level,
    stacks: before.stacks,
  })

  await playBattlesOverWire(server, [returned, second])
  await eventually(
    'both players receive the battle result',
    () => endedOf(returned).length === 1 && endedOf(second).length === 1,
  )
  expect(endedOf(returned)[0]?.battleId).toBe(before.battleId)
})
