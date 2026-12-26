import type { Army, MapObject } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { countUnits, createArmy } from '../../modules/heroes/index.js'
import {
  cellsAround,
  deepFreeze,
  drawMatch,
  path,
  testRules as rules,
  withHero,
  withMilitia,
} from '../../tests/support/match-fixture.js'
import { playBattles } from '../../tests/support/battle-play.js'
import {
  advance,
  execute,
  move,
  ready,
  tick,
} from '../../tests/support/play-match.js'
import {
  endByDisconnect,
  executeCommand,
  projectPlayer,
  type GameState,
  type MatchUpdate,
  type PrivateMessage,
} from './index.js'

const size = 14

/** An empty map with the towns in two corners and symbols at some tiles. */
function mapWith(symbols: Record<string, string> = {}): string[] {
  const all: Record<string, string> = { '0,0': 'A', '13,13': 'B', ...symbols }
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => all[`${x},${y}`] ?? '.').join(''),
  )
}

const militia = (count: number): Army => createArmy({ militia: count })
const lost = (count: number) => militia(count).stacks

/** Position and number of units; `null` for a hero that is off the board. */
function standing(state: GameState, heroId: string) {
  const hero = state.heroes[heroId]!
  return hero.position === null
    ? null
    : [hero.position.x, hero.position.y, countUnits(hero.army)]
}

function objectOn(state: GameState, x: number, y: number) {
  const id = state.world.tiles[y]?.[x]?.objectId
  return id === undefined ? undefined : state.world.objects[id]
}

/** Coordinates of every item on the map, by item id. */
function itemsOnMap(state: GameState): Record<string, string> {
  return Object.fromEntries(
    state.world.tiles.flat().flatMap(({ coord, objectId }) => {
      const object =
        objectId === undefined ? undefined : state.world.objects[objectId]
      return object?.kind === 'item'
        ? [[object.itemId, `${coord.x},${coord.y}`]]
        : []
    }),
  )
}

/** Outcomes that one player sees, from its own side; `a` is always the attacker. */
function outcomesFor(messages: PrivateMessage[], playerId: string) {
  return messages
    .filter((message) => message.playerId === playerId)
    .map(({ message }) => {
      if (message.type === 'combat.resolved') return message.outcome
      if (message.type !== 'battle.ended') return 'other'
      const won = message.winner === 'attacker'
      const lost = message.winner === 'defender'
      const fromA = won ? 'win' : lost ? 'loss' : 'draw'
      if (playerId === 'a') return fromA
      return fromA === 'win' ? 'loss' : fromA === 'loss' ? 'win' : 'draw'
    })
}

/** Plays out any battle that the update started; keeps the messages of both. */
function resolve(update: MatchUpdate): MatchUpdate {
  const played = playBattles(update.state, rules)
  return {
    state: played.state,
    messages: [...update.messages, ...played.messages],
  }
}

/** Advances once, so that a route reaches its target, then plays the battle out. */
function fought(state: GameState): GameState {
  return playBattles(advance(state), rules).state
}

const opposite = { win: 'loss', loss: 'win', draw: 'draw' } as const

/** Attacker, defender, outcome, and the units left; null means defeated. */
const pairings = [
  [5, 3, 'win', 3, null],
  [3, 5, 'loss', null, 3],
  [4, 4, 'draw', 2, 2],
  [1, 1, 'draw', 0, 0],
  [0, 0, 'draw', 0, 0],
  [0, 1, 'loss', null, 1],
  [1, 0, 'win', 1, null],
] as const

describe('a fight between two heroes', () => {
  const field = drawMatch({
    map: mapWith(),
    heroes: { a1: [5, 5], b1: [6, 6] },
  })
  const challenge = (start: GameState) => tick(move(start, 'a1', path([6, 6])))

  it('starts a battle and keeps both heroes where they stand', () => {
    const update = challenge(withMilitia(field, { a1: 4, b1: 4 }))
    const { state } = update
    expect(state.battle).toMatchObject({
      status: 'active',
      attacker: { heroId: 'a1', playerId: 'a' },
      defender: { kind: 'hero', heroId: 'b1', playerId: 'b' },
    })
    expect(standing(state, 'a1')).toEqual([5, 5, 4])
    expect(standing(state, 'b1')).toEqual([6, 6, 4])
    expect(state.heroes.a1).toMatchObject({
      status: 'active',
      movementRemaining: 7,
      activePath: null,
    })
    expect(state.routeOrder).toEqual([])
    expect(update.messages).toEqual([])
  })

  it('keeps a hero that is in a battle from taking orders', () => {
    const started = challenge(withMilitia(field, { a1: 4, b1: 4 })).state
    const order = executeCommand(
      started,
      'b',
      { type: 'hero.move', heroId: 'b1', path: path([7, 7]) },
      rules,
    )
    expect(order).toEqual({
      ok: false,
      violation: {
        code: 'ILLEGAL_ACTION',
        message: 'This hero is in a battle',
      },
    })
  })

  it('lets the stronger hero win, take the tile, and tells both players the losses', () => {
    const { state, messages } = resolve(
      challenge(withMilitia(field, { a1: 10, b1: 1 })),
    )
    expect(state.battle).toBeNull()
    expect(standing(state, 'a1')).toEqual([6, 6, 10])
    expect(state.heroes.b1?.status).toBe('defeated')
    expect(state.routeOrder).toEqual([])
    expect(messages).toEqual([
      {
        playerId: 'a',
        message: {
          type: 'battle.ended',
          battleId: 'created-id',
          winner: 'attacker',
          reason: 'annihilation',
          ownLosses: [],
          enemyLosses: lost(1),
          ownExperience: 12,
          enemyExperience: 0,
          ownUnitExperience: 12,
        },
      },
      {
        playerId: 'b',
        message: {
          type: 'battle.ended',
          battleId: 'created-id',
          winner: 'attacker',
          reason: 'annihilation',
          ownLosses: lost(1),
          enemyLosses: [],
          ownExperience: 0,
          enemyExperience: 12,
        },
      },
    ])
  })

  it('lets the weaker hero fall and the winner stay on its tile', () => {
    const { state, messages } = resolve(
      challenge(withMilitia(field, { a1: 1, b1: 10 })),
    )
    expect(state.heroes.a1?.status).toBe('defeated')
    expect(standing(state, 'b1')).toEqual([6, 6, 10])
    expect(outcomesFor(messages, 'a')).toEqual(['loss'])
    expect(outcomesFor(messages, 'b')).toEqual(['win'])
  })

  it('stops the route of a defender that is attacked, but no other', () => {
    const start = withMilitia(
      drawMatch({
        map: mapWith(),
        heroes: { a1: [5, 5], b1: [6, 6], b2: [9, 9] },
      }),
      { a1: 4, b1: 4 },
    )
    const walk = move(
      move(move(start, 'a1', path([6, 6])), 'b1', path([7, 7], [8, 8])),
      'b2',
      path([10, 9], [11, 9]),
    )
    const { state } = tick(walk)
    expect(state.battle).not.toBeNull()
    expect(state.heroes.b1?.activePath).toBeNull()
    expect(state.heroes.b2).toMatchObject({
      position: { x: 10, y: 9 },
      activePath: path([11, 9]),
    })
    expect(state.routeOrder).toEqual(['b2'])
  })

  describe('of three around one tile', () => {
    const crowd = drawMatch({
      map: mapWith(),
      heroes: { a1: [4, 5], a2: [6, 5], b1: [5, 5] },
    })
    const target = path([5, 5])
    const both = (state: GameState) =>
      tick(move(move(state, 'a1', target), 'a2', target))

    it('queues the second attacker behind the running battle', () => {
      const { state, messages } = both(
        withMilitia(crowd, { a1: 4, b1: 10, a2: 4 }),
      )
      expect(state.battle).not.toBeNull()
      expect(state.battleQueue).toEqual([
        {
          id: 'created-id',
          attackerPlayerId: 'a',
          attackerHeroId: 'a2',
          target: { kind: 'hero', heroId: 'b1' },
        },
      ])
      expect(state.heroes.a2).toMatchObject({
        status: 'active',
        movementRemaining: 7,
        activePath: null,
      })
      expect(messages).toEqual([])
    })

    it('lets the queued attacker fight the survivor when the first battle ends', () => {
      const { state, messages } = resolve(
        both(withMilitia(crowd, { a1: 1, b1: 10, a2: 4 })),
      )
      expect(state.battle).toBeNull()
      expect(state.battleQueue).toEqual([])
      expect(state.heroes.a1?.status).toBe('defeated')
      expect(messages).toHaveLength(4)
      expect(outcomesFor(messages, 'a')).toHaveLength(2)
    })

    it('drops the queued attack when the target fell first', () => {
      const { state, messages } = resolve(
        both(withMilitia(crowd, { a1: 10, b1: 1, a2: 4 })),
      )
      expect(state.battle).toBeNull()
      expect(state.battleQueue).toEqual([])
      expect(standing(state, 'a1')).toEqual([5, 5, 10])
      expect(state.heroes.a2).toMatchObject({
        status: 'active',
        position: { x: 6, y: 5 },
      })
      expect(messages).toHaveLength(3)
      expect(
        messages.filter(({ message }) => message.type === 'battle.dropped'),
      ).toEqual([
        {
          playerId: 'a',
          message: { type: 'battle.dropped', reason: 'targetGone' },
        },
      ])
    })
  })
})

describe('a fight against a guard', () => {
  function guardOf(object: MapObject | undefined): number | null {
    if (object?.kind === 'camp') return countUnits(object.guard)
    return object?.kind === 'neutral' ? countUnits(object.army) : null
  }

  function guardedBy(object: MapObject, army: Army): MapObject {
    if (object.kind === 'camp') return { ...object, guard: army }
    return object.kind === 'neutral' ? { ...object, army } : object
  }

  function withGuard(state: GameState, count: number): GameState {
    const objects = Object.fromEntries(
      Object.entries(state.world.objects).map(([id, object]) => [
        id,
        guardedBy(object, militia(count)),
      ]),
    )
    return deepFreeze({ ...state, world: { ...state.world, objects } })
  }

  const cases = (['C', 'N'] as const).flatMap((symbol) =>
    pairings.map((pairing) => [symbol, ...pairing] as const),
  )

  it.each(cases)(
    '%s: %i against %i units is a %s',
    (symbol, attacking, guarding, outcome, attackersLeft, guardsLeft) => {
      const field = drawMatch({
        map: mapWith({ '6,6': symbol }),
        heroes: { a1: [5, 5], b1: [12, 12] },
      })
      const start = withGuard(withMilitia(field, { a1: attacking }), guarding)
      // The attack is the last step: a route may not pass a guard (FR-016).
      const update = tick(move(start, 'a1', path([6, 6])))
      const { state } = update
      const hero = state.heroes.a1!

      expect(guardOf(objectOn(state, 6, 6))).toBe(guardsLeft)
      if (attackersLeft === null) {
        expect(hero.status).toBe('defeated')
      } else {
        const position = outcome === 'win' ? { x: 6, y: 6 } : { x: 5, y: 5 }
        expect(hero).toMatchObject({
          position,
          movementRemaining: 7,
          activePath: null,
        })
        const joined = outcome === 'win' && symbol === 'C' ? 3 : 0
        const units = hero.army.stacks.map(({ unitTypeId, count }) => ({
          unitTypeId,
          count,
        }))
        // The reward brings no experience of its own.
        expect(
          hero.army.stacks.find(({ unitTypeId }) => unitTypeId === 'archer')
            ?.experience,
        ).toBeUndefined()
        expect(units).toEqual(
          createArmy({ militia: attackersLeft, archer: joined }).stacks,
        )
      }
      expect(state.players.a?.resources).toEqual(
        outcome === 'win' && symbol === 'N'
          ? { gold: 28, wood: 14 }
          : { gold: 20, wood: 10 },
      )

      expect(update.messages).toEqual([
        {
          playerId: 'a',
          message: {
            type: 'combat.resolved',
            combatId: 'created-id',
            outcome,
            winnerId: outcome === 'win' ? 'a' : null,
            ownLosses: lost(attacking - (attackersLeft ?? 0)),
            enemyLosses: lost(guarding - (guardsLeft ?? 0)),
            // The values are covered by experience.test.ts.
            ownExperience: expect.any(Number) as number,
            ...((attackersLeft ?? 0) > 0
              ? { ownUnitExperience: expect.any(Number) as number }
              : {}),
            continuation: 'stopped',
          },
        },
      ])
      // The opponent is far away and must not notice anything.
      expect(JSON.stringify(projectPlayer(state, 'b', rules))).toBe(
        JSON.stringify(projectPlayer(start, 'b', rules)),
      )
    },
  )

  it.each(['C', 'N'])(
    'lets the winner explore from its tile (%s)',
    (symbol) => {
      const start = drawMatch({
        map: mapWith({ '6,6': symbol }),
        heroes: { a1: [5, 5], b1: [12, 12] },
      })
      const won = advance(move(start, 'a1', path([6, 6])))
      expect(won.heroes.a1?.position).toEqual({ x: 6, y: 6 })
      expect(won.players.a?.explored).toEqual(
        cellsAround(size, 4, [5, 5], [6, 6]),
      )
    },
  )

  it('leaves an empty guard to the next hero with units', () => {
    const field = drawMatch({
      map: mapWith({ '6,6': 'C' }),
      heroes: { a1: [5, 5], a2: [7, 7], b1: [12, 12] },
    })
    const start = withGuard(withMilitia(field, { a1: 1, a2: 1 }), 1)
    const drawn = advance(move(start, 'a1', path([6, 6])))
    expect(guardOf(objectOn(drawn, 6, 6))).toBe(0)
    const cleared = advance(move(drawn, 'a2', path([6, 6])))
    expect(cleared.heroes.a2?.army).toEqual(
      createArmy({ militia: 1, archer: 3 }),
    )
    expect(objectOn(cleared, 6, 6)).toBeUndefined()
  })
})

describe('dropped items', () => {
  const inventory = ['i1', 'i2', 'i3']

  function defeatAt(
    symbols: Record<string, string>,
    winnerItems: string[],
    others: Record<string, [number, number]> = {},
  ): GameState {
    const field = drawMatch({
      map: mapWith(symbols),
      heroes: { a1: [5, 5], b1: [6, 6], ...others },
    })
    const start = withHero(
      withHero(withMilitia(field, { a1: 9, b1: 1 }), 'b1', { inventory }),
      'a1',
      { inventory: winnerItems },
    )
    return fought(move(start, 'a1', path([6, 6])))
  }

  it('fall around the tile before the winner enters and takes one', () => {
    const state = defeatAt({}, ['own'])
    expect(state.heroes.a1?.inventory).toEqual(['own', 'i1'])
    expect(state.heroes.b1?.inventory).toEqual([])
    // The winner still stood on 5,5 when they fell.
    expect(itemsOnMap(state)).toEqual({ i2: '6,5', i3: '7,5' })
  })

  it('stay on the map when the winner has no room', () => {
    const full = ['u', 'v', 'w', 'x', 'y', 'z']
    const state = defeatAt({}, full)
    expect(state.heroes.a1?.inventory).toEqual(full)
    expect(itemsOnMap(state)).toEqual({ i1: '6,6', i2: '6,5', i3: '7,5' })
  })

  it('skip obstacles, objects, and heroes', () => {
    const state = defeatAt(
      { '6,5': '#', '7,5': 'R' },
      ['u', 'v', 'w', 'x', 'y', 'z'],
      {
        b2: [5, 6],
      },
    )
    expect(itemsOnMap(state)).toEqual({ i1: '6,6', i2: '7,6', i3: '5,7' })
  })

  it('give way to an item that already lay under the loser', () => {
    const state = defeatAt({ '6,6': 'I' }, [])
    expect(state.heroes.a1?.inventory).toEqual(['item-6-6'])
    expect(itemsOnMap(state)).toEqual({ i1: '6,5', i2: '7,5', i3: '5,6' })
  })

  it('fall from a defeated attacker around its own tile', () => {
    const field = drawMatch({
      map: mapWith(),
      heroes: { a1: [5, 5], b1: [6, 6] },
    })
    const start = withHero(withMilitia(field, { a1: 1, b1: 9 }), 'a1', {
      inventory,
    })
    const state = fought(move(start, 'a1', path([6, 6])))
    expect(itemsOnMap(state)).toEqual({ i1: '5,5', i2: '4,4', i3: '5,4' })
  })

  it('are destroyed when no tile is free', () => {
    const field = drawMatch({
      map: ['ARR', 'RRR', 'RRB'],
      heroes: { a1: [0, 0], b1: [1, 1] },
    })
    const start = withHero(withMilitia(field, { a1: 9, b1: 1 }), 'b1', {
      inventory,
    })
    const state = fought(move(start, 'a1', path([1, 1])))
    expect(itemsOnMap(state)).toEqual({})
    expect(state.heroes.a1?.inventory).toEqual([])
  })
})

describe('an attack on a town', () => {
  function siege(
    attacking: number,
    defending: number | null,
    garrison: number,
    others: Record<string, [number, number]> = {},
  ): GameState {
    const field = drawMatch({
      map: mapWith(),
      heroes: {
        a1: [12, 12],
        ...(defending === null ? {} : { b1: [13, 13] }),
        ...others,
      },
    })
    const start = withMilitia(field, {
      a1: attacking,
      ...(defending === null ? {} : { b1: defending }),
    })
    const town = { ...start.towns['town-b']!, garrison: militia(garrison) }
    return deepFreeze({ ...start, towns: { ...start.towns, 'town-b': town } })
  }
  const strike = (state: GameState) =>
    resolve(tick(move(state, 'a1', path([13, 13], [12, 13]))))

  /**
   * Attacker, hero on the tile, garrison; the outcome of each battle for the
   * attacker; and whether the town falls.
   */
  const cases: [
    number,
    number | null,
    number,
    ('win' | 'loss')[],
    'captured' | 'held',
  ][] = [
    [10, null, 3, ['win'], 'captured'],
    [1, null, 5, ['loss'], 'held'],
    [10, 5, 3, ['win', 'win'], 'captured'],
    [1, 5, 6, ['loss'], 'held'],
    [10, 5, 0, ['win'], 'captured'],
    [5, null, 0, [], 'captured'],
  ]

  it.each(cases)(
    '%i against hero %s and garrison %i: %j',
    (attacking, defending, garrison, outcomes, end) => {
      const { state, messages } = strike(siege(attacking, defending, garrison))
      if (end === 'captured') {
        expect(state.heroes.a1).toMatchObject({
          status: 'active',
          position: { x: 13, y: 13 },
        })
        expect(state.phase).toBe('ended')
        expect(state.result).toEqual({ winnerId: 'a', reason: 'town' })
      } else {
        expect(state.heroes.a1?.status).toBe('defeated')
        expect(state.phase).toBe('active')
        expect(state.result).toBeNull()
      }
      expect(outcomesFor(messages, 'a')).toEqual(outcomes)
      expect(outcomesFor(messages, 'b')).toEqual(
        outcomes.map((outcome) => opposite[outcome]),
      )
    },
  )

  it('drops the items of a defeated attacker around its own tile', () => {
    const start = withHero(
      withHero(siege(1, 5, 6), 'a1', { inventory: ['i1'] }),
      'b1',
      { inventory: ['i2'] },
    )
    const { state } = strike(start)
    expect(state.heroes.a1?.status).toBe('defeated')
    expect(state.heroes.b1?.inventory).toEqual(['i2'])
    expect(itemsOnMap(state)).toEqual({ i1: '12,12' })
  })

  it('gives each battle its own id, shared by both players', () => {
    let ids = 0
    const counting = { ...rules, createId: () => `fight-${++ids}` }
    const started = tick(move(siege(10, 5, 3), 'a1', path([13, 13])), counting)
    const played = playBattles(started.state, counting)
    const battleIds = (playerId: string) =>
      [...started.messages, ...played.messages]
        .filter((message) => message.playerId === playerId)
        .flatMap(({ message }) =>
          message.type === 'battle.ended' ? [message.battleId] : [],
        )
    expect(battleIds('a')).toHaveLength(2)
    expect(new Set(battleIds('a')).size).toBe(2)
    expect(battleIds('b')).toEqual(battleIds('a'))
  })

  it('tells both players the losses of both sides at the end of the battle', () => {
    const { messages } = strike(siege(10, null, 3))
    const forA = messages.find((message) => message.playerId === 'a')?.message
    const forB = messages.find((message) => message.playerId === 'b')?.message
    expect(forA).toMatchObject({ type: 'battle.ended', enemyLosses: lost(3) })
    expect(forB).toMatchObject({ type: 'battle.ended', ownLosses: lost(3) })
    expect(forA).toMatchObject({
      ownLosses: forB?.type === 'battle.ended' ? forB.enemyLosses : undefined,
    })
  })
})

describe('after a defeat', () => {
  const field = drawMatch({
    map: mapWith(),
    heroes: { a1: [5, 5], b1: [6, 6] },
  })
  const defeated = fought(
    move(withMilitia(field, { a1: 1, b1: 9 }), 'a1', path([6, 6])),
  )
  const buyBack = (state: GameState) =>
    execute(state, 'a', {
      type: 'hero.buyBack',
      townId: 'town-a',
      heroId: 'a1',
    })

  it('the loser no longer sees what only that hero saw', () => {
    const before = projectPlayer(field, 'a', rules)
    const after = projectPlayer(defeated, 'a', rules)
    expect(before.visibleEnemies).toHaveLength(1)
    expect(after.visibleEnemies).toEqual([])
    expect(
      after.tiles.filter(({ visibility }) => visibility === 'visible'),
    ).toEqual([])
  })

  it('a hero can be bought back beside an enemy, without army or items', () => {
    const near = withHero(defeated, 'b1', { position: { x: 1, y: 1 } })
    const back = buyBack(near)
    expect(back.heroes.a1).toMatchObject({
      status: 'active',
      position: { x: 0, y: 0 },
      army: { stacks: [] },
      inventory: [],
    })
    expect(projectPlayer(back, 'b', rules).visibleEnemies).toMatchObject([
      { heroes: [{ id: 'a1', army: { stacks: [] } }] },
    ])
  })

  it('a hero that is bought back out of sight stays hidden', () => {
    expect(JSON.stringify(projectPlayer(buyBack(defeated), 'b', rules))).toBe(
      JSON.stringify(projectPlayer(defeated, 'b', rules)),
    )
  })
})

describe('a running battle holds its heroes, its town and the turn', () => {
  const field = drawMatch({
    map: mapWith(),
    heroes: { a1: [12, 12], b2: [1, 13] },
  })
  /** The step onto the garrisoned town starts the siege; nothing is resolved yet. */
  const siegeOf = (attacking: number, garrison: number): GameState => {
    const start = withMilitia(field, { a1: attacking })
    const garrisoned = deepFreeze({
      ...start,
      towns: {
        ...start.towns,
        'town-b': { ...start.towns['town-b']!, garrison: militia(garrison) },
      },
    })
    return tick(move(garrisoned, 'a1', path([13, 13]))).state
  }
  const sieged = siegeOf(10, 3)

  it('starts the siege', () => {
    expect(sieged.battle).toMatchObject({
      status: 'active',
      defender: { kind: 'town', townId: 'town-b' },
    })
  })

  it('refuses to recruit in the town under siege', () => {
    const result = executeCommand(
      sieged,
      'b',
      {
        type: 'town.recruit',
        townId: 'town-b',
        unitTypeId: 'militia',
        count: 1,
      },
      rules,
    )
    expect(result).toEqual({
      ok: false,
      violation: {
        code: 'ILLEGAL_ACTION',
        message: 'This town is under siege',
      },
    })
  })

  it('refuses to build in the town under siege', () => {
    const result = executeCommand(
      sieged,
      'b',
      { type: 'town.build', townId: 'town-b', buildingId: 'militia' },
      rules,
    )
    expect(result).toEqual({
      ok: false,
      violation: {
        code: 'ILLEGAL_ACTION',
        message: 'This town is under siege',
      },
    })
  })

  it('refuses to exchange units with the garrison under siege', () => {
    const result = executeCommand(
      sieged,
      'b',
      {
        type: 'army.exchange',
        source: { kind: 'townGarrison', townId: 'town-b' },
        target: { kind: 'hero', heroId: 'b2' },
        units: [
          { unitTypeId: 'militia', count: 1, direction: 'sourceToTarget' },
        ],
        items: [],
      },
      rules,
    )
    expect(result.ok).toBe(false)
    expect(result.ok ? '' : result.violation.code).toBe('ILLEGAL_ACTION')
  })

  it('refuses to buy back a hero that is in the battle', () => {
    const result = executeCommand(
      sieged,
      'a',
      { type: 'hero.buyBack', townId: 'town-a', heroId: 'a1' },
      rules,
    )
    expect(result.ok).toBe(false)
    expect(result.ok ? '' : result.violation.code).toBe('ILLEGAL_ACTION')
  })

  it('keeps the turn open while the battle runs, and changes it when the battle ends', () => {
    // A lost siege, so that the match goes on: a capture would end it.
    const readied = ready(ready(siegeOf(1, 5), 'a'), 'b')
    expect(readied.battle).not.toBeNull()
    expect(readied.turns.turn).toBe(1)

    const played = playBattles(readied, rules)
    expect(played.state.battle).toBeNull()
    expect(played.state.phase).toBe('active')
    expect(played.state.turns.turn).toBe(2)
  })

  it('ends the match for the other player when one surrenders', () => {
    const state = execute(sieged, 'b', { type: 'match.surrender' })
    expect(state.phase).toBe('ended')
    expect(state.result).toEqual({ winnerId: 'a', reason: 'surrender' })
  })

  it('ends the match without a winner when a player disconnects', () => {
    const state = endByDisconnect(sieged)
    expect(state.phase).toBe('ended')
    expect(state.result).toEqual({ winnerId: null, reason: 'disconnect' })
  })
})

describe('artifacts in a formula fight', () => {
  const cursed = {
    ...rules,
    balance: {
      ...rules.balance,
      artifacts: {
        ...rules.balance.artifacts,
        cursed: {
          name: 'Cursed',
          slot: 'rightArm' as const,
          level: 1 as const,
          modifiers: { damage: -6 },
        },
      },
    },
  }

  /** `own` militia wearing one artifact against a guard of 10 militia. */
  function fightWearing(typeId: string, own: number): string | undefined {
    const field = drawMatch({
      map: mapWith({ '6,6': 'N' }),
      heroes: { a1: [5, 5], b1: [12, 12] },
    })
    const objects = Object.fromEntries(
      Object.entries(field.world.objects).map(([id, object]) => [
        id,
        object.kind === 'neutral' ? { ...object, army: militia(10) } : object,
      ]),
    )
    const armed = withHero(
      withMilitia(
        {
          ...field,
          items: { x: { id: 'x', typeId } },
          world: { ...field.world, objects },
        },
        { a1: own },
      ),
      'a1',
      { equipment: { rightArm: 'x' } },
    )
    return tick(move(armed, 'a1', path([6, 6])), cursed).state.heroes.a1?.status
  }

  it('wins with a positive change what would be a draw', () => {
    // Sunblade: damage +3, so 10 x 106 against 10 x 100.
    expect(fightWearing('sunblade', 10)).toBe('active')
  })

  it('loses strength with a negative change', () => {
    // 11 x 88 = 968 against 10 x 100 = 1000.
    expect(fightWearing('cursed', 11)).toBe('defeated')
    expect(fightWearing('scout-breeches', 11)).toBe('active')
  })

  it('ignores health changes', () => {
    // A draw halves both armies, but the hero stays.
    expect(fightWearing('padded-vest', 9)).toBe('defeated')
  })
})
