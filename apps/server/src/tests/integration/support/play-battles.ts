import type { BattleAction, BattleView, Coord } from '@heroes/shared'
import type { MatchEngine } from '../../../application/game/index.js'
import { defaultBalance } from '../../../config/balance.js'
import { setTimeout as delay } from 'node:timers/promises'
import type { TestServer } from './test-server.js'
import type { TestClient } from './test-client.js'
import { eventually } from './eventually.js'

const MAX_ROUNDS = 300
/** The room accepts at most 30 messages a second from a client. */
const ROUND_PAUSE_MS = 50

/**
 * Plays every running battle through the wire until none is left. Each client
 * commands only its own stacks, using nothing but its own battle view. The
 * clock advances only while no command can be given.
 */
export async function playBattlesOverWire(
  server: TestServer<MatchEngine>,
  clients: readonly TestClient[],
): Promise<void> {
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const active = clients.flatMap((client) => {
      const battle = battleOf(client)
      return battle === undefined ? [] : [{ client, battle }]
    })
    if (active.length === 0) return refusalsAreStale(clients)
    const before = clients.map((client) => client.view?.viewVersion ?? 0)
    // One command per round: every command carries the view version it was
    // decided on, and the first accepted one makes the other stale.
    const next = active.find(({ battle }) => battle.canAct.length > 0)
    const stackId = next?.battle.canAct[0]
    if (next !== undefined && stackId !== undefined) {
      next.client.send({
        type: 'battle.act',
        battleId: next.battle.battleId,
        stackId,
        action: planAction(next.battle, stackId),
      })
      await delay(ROUND_PAUSE_MS)
    } else {
      // Only the tick can change the view now, so the wait below also proves
      // that the room used this advance. An advance next to a command would
      // stay pending and move a hero right after the caller's next route.
      server.clock.advance(defaultBalance.stepIntervalMs)
    }
    // Every client must see the change: a command is stale for a client
    // that still shows the old version.
    await eventually('the battle moves on', () =>
      clients.every(
        (client, index) => (client.view?.viewVersion ?? 0) !== before[index],
      ),
    )
  }
  throw new Error('The battle did not end')
}

/**
 * A command decided on an old view is refused as stale, and the driver takes
 * no harm from it. Any other refusal means the driver played wrongly.
 */
function refusalsAreStale(clients: readonly TestClient[]): void {
  for (const client of clients) {
    for (const message of client.messages) {
      if (
        message.type === 'command.rejected' &&
        message.error.code !== 'STALE_STATE'
      ) {
        throw new Error(`A battle command was refused: ${message.error.code}`)
      }
    }
  }
}

export function battleOf(client: TestClient): BattleView | undefined {
  const json = client.view?.battle
  return json ? (JSON.parse(json) as BattleView) : undefined
}

/**
 * Test policy, not game rules: archers shoot what is in range, every other
 * stack walks to the nearest enemy and attacks it.
 */
export function planAction(battle: BattleView, stackId: string): BattleAction {
  const stack = battle.stacks.find((candidate) => candidate.id === stackId)
  const legal = battle.legal[stackId]
  if (stack === undefined || legal === undefined) return { kind: 'wait' }
  const enemies = battle.stacks.filter((other) => other.side !== stack.side)
  const target = enemies.find((enemy) => legal.targets.includes(enemy.id))
  if (target !== undefined) {
    if (stack.unitTypeId === 'archer') {
      return { kind: 'shoot', targetStackId: target.id }
    }
    if (distance(stack.position, target.position) === 1) {
      return { kind: 'attack', targetStackId: target.id, path: [] }
    }
    const path = pathTo(stack.position, legal.moves, (hex) =>
      isAdjacent(hex, target.position),
    )
    if (path !== undefined) {
      return { kind: 'attack', targetStackId: target.id, path }
    }
  }
  const nearest = nearestMove(
    legal.moves,
    enemies.map((enemy) => enemy.position),
  )
  if (nearest !== undefined) {
    const path = pathTo(stack.position, legal.moves, (hex) =>
      sameCoord(hex, nearest),
    )
    if (path !== undefined) return { kind: 'move', path }
  }
  return { kind: 'wait' }
}

function nearestMove(moves: readonly Coord[], enemies: readonly Coord[]) {
  let best: Coord | undefined
  let bestDistance = Number.POSITIVE_INFINITY
  for (const move of moves) {
    for (const enemy of enemies) {
      const d = distance(move, enemy)
      if (d < bestDistance) {
        bestDistance = d
        best = move
      }
    }
  }
  return best
}

/** Breadth-first search over the hexes a stack may enter, within its speed. */
function pathTo(
  start: Coord,
  moves: readonly Coord[],
  isGoal: (hex: Coord) => boolean,
): Coord[] | undefined {
  const allowed = new Set(moves.map(key))
  const parent = new Map<string, Coord>()
  const queue: Coord[] = [start]
  const seen = new Set([key(start)])
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index]
    if (current === undefined) break
    if (current !== start && isGoal(current)) {
      const path: Coord[] = []
      let step: Coord | undefined = current
      while (step !== undefined && key(step) !== key(start)) {
        path.unshift(step)
        step = parent.get(key(step))
      }
      return path
    }
    for (const next of neighboursOf(current)) {
      const nextKey = key(next)
      if (seen.has(nextKey) || !allowed.has(nextKey)) continue
      seen.add(nextKey)
      parent.set(nextKey, current)
      queue.push(next)
    }
  }
  return undefined
}

/** Axial neighbours, where x is q and y is r. */
function neighboursOf(hex: Coord): Coord[] {
  return [
    { x: hex.x + 1, y: hex.y },
    { x: hex.x - 1, y: hex.y },
    { x: hex.x, y: hex.y + 1 },
    { x: hex.x, y: hex.y - 1 },
    { x: hex.x + 1, y: hex.y - 1 },
    { x: hex.x - 1, y: hex.y + 1 },
  ]
}

function isAdjacent(a: Coord, b: Coord): boolean {
  return distance(a, b) === 1
}

function distance(a: Coord, b: Coord): number {
  const dq = a.x - b.x
  const dr = a.y - b.y
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2
}

function sameCoord(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y
}

function key(hex: Coord): string {
  return `${hex.x},${hex.y}`
}
