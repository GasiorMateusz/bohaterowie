import type { BattleEndedMessage } from '@heroes/shared'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, expect, it } from 'vitest'
import {
  createMatchEngine,
  type MatchEngine,
} from '../../application/game/index.js'
import { defaultBalance } from '../../config/balance.js'
import {
  drawMatch,
  path,
  withHero,
  withMilitia,
} from '../support/match-fixture.js'
import { eventually } from './support/eventually.js'
import {
  battleOf,
  planAction,
  playBattlesOverWire,
} from './support/play-battles.js'
import { joinGame, startMatch, type TestClient } from './support/test-client.js'
import { startServerWith, type TestServer } from './support/test-server.js'

let server: TestServer<MatchEngine>
afterEach(() => server.stop())

const realEngine = createMatchEngine({
  balance: defaultBalance,
  createId: randomUUID,
  createSeed: () => 7,
})

function endedOf(client: TestClient): BattleEndedMessage[] {
  return client.messages.filter(
    (message): message is BattleEndedMessage => message.type === 'battle.ended',
  )
}

/** Starts a hero fight of 40 militia against 10 and waits for both views. */
async function startBattle(
  attackerExperience = 0,
): Promise<[TestClient, TestClient]> {
  server = await startServerWith({
    ...realEngine,
    start: (playerIds) =>
      withHero(
        withMilitia(
          drawMatch({
            map: ['A.....', '......', '......', '......', '......', '.....B'],
            heroes: { a1: [2, 2], b1: [3, 3] },
            playerIds,
          }),
          { a1: 40, b1: 10 },
        ),
        'a1',
        { experience: attackerExperience },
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

/** Plays until both sides have lost health and the attacker may act again. */
async function fightUntilDamaged(
  attacker: TestClient,
  defender: TestClient,
): Promise<void> {
  // 40 and 10 militia of 10 hit points each.
  const healthOf = (side: string) =>
    (battleOf(attacker)?.stacks ?? [])
      .filter((stack) => stack.side === side)
      .reduce((sum, stack) => sum + stack.health, 0)
  const isDamaged = () =>
    healthOf('attacker') < 400 && healthOf('defender') < 100
  for (let action = 0; action < 20; action += 1) {
    if (isDamaged() && battleOf(attacker)?.canAct.length) return
    const client = battleOf(attacker)?.canAct.length ? attacker : defender
    const battle = battleOf(client)
    const stackId = battle?.canAct[0]
    if (battle === undefined || stackId === undefined) {
      server.clock.advance(defaultBalance.stepIntervalMs)
      await delay(20)
      continue
    }
    const versions = [attacker, defender].map((c) => c.view?.viewVersion)
    client.send({
      type: 'battle.act',
      battleId: battle.battleId,
      stackId,
      action: planAction(battle, stackId),
    })
    await eventually('both see the action', () =>
      [attacker, defender].every(
        (c, index) => c.view?.viewVersion !== versions[index],
      ),
    )
  }
  throw new Error('The stacks never damaged each other')
}

it('gives a retreating hero experience and lets the player spend the points', async () => {
  // 40 experience: the retreat is enough to reach level 2.
  const [first, second] = await startBattle(40)
  await fightUntilDamaged(first, second)
  const battle = battleOf(first)
  const stackId = battle?.canAct[0]
  if (battle === undefined || stackId === undefined) {
    throw new Error('The attacker has no stack to command')
  }
  first.send({
    type: 'battle.act',
    battleId: battle.battleId,
    stackId,
    action: { kind: 'retreat' },
  })
  await eventually(
    'both players receive the battle result',
    () => endedOf(first).length === 1 && endedOf(second).length === 1,
  )
  const gained = endedOf(first)[0]?.ownExperience ?? 0
  expect(gained).toBeGreaterThanOrEqual(10)
  expect(endedOf(second)[0]?.enemyExperience).toBe(gained)

  await eventually(
    'the hero reaches level 2 and stays on the board',
    () => first.ownPlayer.heroes[0]?.statPoints === 2,
  )
  const hero = first.ownPlayer.heroes[0]
  expect(hero).toMatchObject({
    status: 'active',
    level: 2,
    experience: 40 + gained,
  })
  if (hero === undefined) throw new Error('The attacker has no hero')

  const requestId = first.send({
    type: 'hero.assignPoints',
    heroId: hero.id,
    damage: 1,
    defense: 1,
  })
  await eventually(
    'the points are spent',
    () => first.ownPlayer.heroes[0]?.statPoints === 0,
  )
  expect(first.ownPlayer.heroes[0]).toMatchObject({
    damageBonus: 1,
    defenseBonus: 1,
  })
  expect(first.rejections(requestId)).toEqual([])
})
