import type { Army, CombatResolvedMessage, MapObject } from '@heroes/shared'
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
import { advance, execute, move, tick } from '../../tests/support/play-match.js'
import { projectPlayer, type GameState, type MatchUpdate } from './index.js'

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

function messagesTo(update: MatchUpdate, playerId: string) {
  return update.messages
    .filter((message) => message.playerId === playerId)
    .map(({ message }) => message)
    .filter(
      (message): message is CombatResolvedMessage =>
        message.type === 'combat.resolved',
    )
}

const outcomesOf = (messages: CombatResolvedMessage[]) =>
  messages.map(({ outcome }) => outcome)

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

  it.each(pairings)(
    '%i against %i units is a %s',
    (attacking, defending, outcome, attackersLeft, defendersLeft) => {
      const start = withMilitia(field, { a1: attacking, b1: defending })
      const update = tick(move(start, 'a1', path([6, 6], [7, 7])))
      const { state } = update
      const [x, y] = outcome === 'win' ? [6, 6] : [5, 5]
      expect(standing(state, 'a1')).toEqual(
        attackersLeft === null ? null : [x, y, attackersLeft],
      )
      expect(standing(state, 'b1')).toEqual(
        defendersLeft === null ? null : [6, 6, defendersLeft],
      )
      expect(state.heroes.a1).toMatchObject({
        status: attackersLeft === null ? 'defeated' : 'active',
        movementRemaining: attackersLeft === null ? 0 : 7,
        activePath: null,
      })
      if (defendersLeft !== null) {
        expect(state.heroes.b1?.movementRemaining).toBe(8)
      }
      expect(state.routeOrder).toEqual([])
      expect(state.phase).toBe('active')

      const attackerLosses = lost(attacking - (attackersLeft ?? 0))
      const defenderLosses = lost(defending - (defendersLeft ?? 0))
      const shared = {
        type: 'combat.resolved',
        combatId: 'created-id',
        winnerId: { win: 'a', loss: 'b', draw: null }[outcome],
        continuation: 'stopped',
      }
      expect(update.messages).toEqual([
        {
          playerId: 'a',
          message: {
            ...shared,
            outcome,
            ownLosses: attackerLosses,
            enemyLosses: defenderLosses,
          },
        },
        {
          playerId: 'b',
          message: {
            ...shared,
            outcome: opposite[outcome],
            ownLosses: defenderLosses,
            enemyLosses: attackerLosses,
          },
        },
      ])
    },
  )

  it('is decided by the strength of the units and not by their number', () => {
    // 2 archers and 4 knights have strength 24 against 23 militia.
    const start = withHero(withMilitia(field, { b1: 23 }), 'a1', {
      army: createArmy({ archer: 2, knight: 4 }),
    })
    const { state, messages } = tick(move(start, 'a1', path([6, 6])))
    expect(state.heroes.b1?.status).toBe('defeated')
    // Each stack loses 0.8 * 23 / 24 of its units, rounded down.
    expect(state.heroes.a1?.army).toEqual(createArmy({ archer: 1, knight: 1 }))
    expect(messages[0]?.message).toMatchObject({
      outcome: 'win',
      ownLosses: createArmy({ archer: 1, knight: 3 }).stacks,
      enemyLosses: lost(23),
    })
  })

  it.each([
    ['a1', 'b1', path([6, 6]), path([5, 5])],
    ['b1', 'a1', path([5, 5]), path([6, 6])],
  ])(
    'turns an attempt to swap into one attack by %s',
    (first, second, forward, back) => {
      const start = withMilitia(field, { a1: 4, b1: 4 })
      const swapping = move(move(start, first, forward), second, back)
      const { state, messages } = tick(swapping)
      expect(messages).toHaveLength(2)
      expect(state.heroes[first]?.movementRemaining).toBe(7)
      expect(state.heroes[second]?.movementRemaining).toBe(8)
      expect(standing(state, 'a1')).toEqual([5, 5, 2])
      expect(standing(state, 'b1')).toEqual([6, 6, 2])
      expect(state.routeOrder).toEqual([])
    },
  )

  it('stops the route of the defender, but no other', () => {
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
    expect(standing(state, 'b1')).toEqual([6, 6, 2])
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

    it('lets the second attacker meet a weakened defender', () => {
      const { state, messages } = both(
        withMilitia(crowd, { a1: 5, b1: 8, a2: 5 }),
      )
      expect(standing(state, 'a1')).toBeNull()
      expect(standing(state, 'b1')).toBeNull()
      expect(standing(state, 'a2')).toEqual([5, 5, 2])
      expect(messages).toHaveLength(4)
    })

    it('stops the second hero behind an ally that has won', () => {
      const { state, messages } = both(
        withMilitia(crowd, { a1: 5, b1: 3, a2: 5 }),
      )
      expect(standing(state, 'a1')).toEqual([5, 5, 3])
      expect(standing(state, 'a2')).toEqual([6, 5, 5])
      expect(state.heroes.a2?.movementRemaining).toBe(8)
      expect(messages).toHaveLength(2)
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
      const update = tick(move(start, 'a1', path([6, 6], [7, 7])))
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
        expect(hero.army).toEqual(
          createArmy({ militia: attackersLeft, archer: joined }),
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
    return advance(move(start, 'a1', path([6, 6])))
  }

  it('fall around the tile before the winner enters and takes one', () => {
    const state = defeatAt({}, ['own'])
    expect(state.heroes.a1?.inventory).toEqual(['own', 'i1'])
    expect(state.heroes.b1?.inventory).toEqual([])
    // The winner still stood on 5,5 when they fell.
    expect(itemsOnMap(state)).toEqual({ i2: '6,5', i3: '7,5' })
  })

  it('stay on the map when the winner has no room', () => {
    const full = ['x', 'y', 'z']
    const state = defeatAt({}, full)
    expect(state.heroes.a1?.inventory).toEqual(full)
    expect(itemsOnMap(state)).toEqual({ i1: '6,6', i2: '6,5', i3: '7,5' })
  })

  it('skip obstacles, objects, and heroes', () => {
    const state = defeatAt({ '6,5': '#', '7,5': 'R' }, ['x', 'y', 'z'], {
      b2: [5, 6],
    })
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
    const state = advance(move(start, 'a1', path([6, 6])))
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
    const state = advance(move(start, 'a1', path([1, 1])))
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
    tick(move(state, 'a1', path([13, 13], [12, 13])))

  /**
   * Attacker, hero on the tile, garrison; outcomes of the stages; and what is
   * left of the attacker, the hero, and the garrison.
   */
  const cases: [
    number,
    number | null,
    number,
    CombatResolvedMessage['outcome'][],
    number | null,
    number | null,
    number,
    'captured' | 'held',
  ][] = [
    [5, null, 3, ['win'], 3, null, 0, 'captured'],
    [5, null, 0, [], 5, null, 0, 'captured'],
    [4, null, 4, ['draw'], 2, null, 2, 'held'],
    [1, null, 1, ['draw'], 0, null, 0, 'held'],
    [3, null, 5, ['loss'], null, null, 3, 'held'],
    [0, null, 0, ['draw'], 0, null, 0, 'held'],
    [0, null, 1, ['loss'], null, null, 1, 'held'],
    [10, 5, 3, ['win', 'win'], 4, null, 0, 'captured'],
    [10, 5, 6, ['win', 'draw'], 3, null, 3, 'held'],
    [10, 5, 8, ['win', 'loss'], null, null, 4, 'held'],
    [10, 5, 0, ['win'], 6, null, 0, 'captured'],
    [1, 0, 0, ['win'], 1, null, 0, 'captured'],
    [4, 4, 0, ['draw'], 2, 2, 0, 'held'],
    [4, 4, 1, ['draw'], 2, 2, 1, 'held'],
    [0, 0, 3, ['draw'], 0, 0, 3, 'held'],
    [3, 5, 3, ['loss'], null, 3, 3, 'held'],
  ]

  it.each(cases)(
    '%i against hero %s and garrison %i: %j',
    (attacking, defending, garrison, outcomes, left, heroLeft, held, end) => {
      const update = strike(siege(attacking, defending, garrison))
      const { state } = update
      const place = end === 'captured' ? [13, 13] : [12, 12]
      expect(standing(state, 'a1')).toEqual(
        left === null ? null : [...place, left],
      )
      if (left !== null) {
        expect(state.heroes.a1).toMatchObject({
          movementRemaining: 7,
          activePath: null,
        })
      }
      if (defending !== null) {
        expect(standing(state, 'b1')).toEqual(
          heroLeft === null ? null : [13, 13, heroLeft],
        )
      }
      expect(countUnits(state.towns['town-b']!.garrison)).toBe(held)
      expect(state.phase).toBe(end === 'captured' ? 'ended' : 'active')
      expect(state.result).toEqual(
        end === 'captured' ? { winnerId: 'a', reason: 'town' } : null,
      )
      expect(outcomesOf(messagesTo(update, 'a'))).toEqual(outcomes)
      expect(outcomesOf(messagesTo(update, 'b'))).toEqual(
        outcomes.map((outcome) => opposite[outcome]),
      )
    },
  )

  it('drops the items of both heroes when the garrison wins', () => {
    const start = withHero(
      withHero(siege(10, 5, 8), 'a1', { inventory: ['i1'] }),
      'b1',
      { inventory: ['i2', 'i3'] },
    )
    const { state } = strike(start)
    // The defender falls first, while the attacker still holds 12,12.
    expect(itemsOnMap(state)).toEqual({
      i2: '13,12',
      i3: '12,13',
      i1: '12,12',
    })
  })

  it('gives both stages their own id, shared by both players', () => {
    let ids = 0
    const counting = { ...rules, createId: () => `fight-${++ids}` }
    const start = move(siege(10, 5, 3), 'a1', path([13, 13]))
    const { messages } = tick(start, counting)
    expect(
      messages.flatMap(({ playerId, message }) =>
        message.type === 'combat.resolved'
          ? [[playerId, message.combatId]]
          : [],
      ),
    ).toEqual([
      ['a', 'fight-1'],
      ['b', 'fight-1'],
      ['a', 'fight-2'],
      ['b', 'fight-2'],
    ])
  })

  it('tells the owner nothing about an army that no hero saw', () => {
    const [unseen] = messagesTo(strike(siege(4, null, 4)), 'b')
    expect(unseen).toEqual({
      type: 'combat.resolved',
      combatId: 'created-id',
      outcome: 'draw',
      winnerId: null,
      ownLosses: lost(2),
      continuation: 'stopped',
    })
    const watched = siege(4, null, 4, { b2: [8, 12] })
    expect(messagesTo(strike(watched), 'b')[0]?.enemyLosses).toEqual(lost(2))
    expect(messagesTo(strike(watched), 'a')[0]?.enemyLosses).toEqual(lost(2))
  })

  it('judges the sight of the owner anew after its hero has fallen', () => {
    const lossesSeen = (state: GameState) =>
      messagesTo(strike(state), 'b').map(({ enemyLosses }) => enemyLosses)
    expect(lossesSeen(siege(10, 5, 6))).toEqual([lost(4), undefined])
    const watched = siege(10, 5, 6, { b2: [8, 12] })
    expect(lossesSeen(watched)).toEqual([lost(4), lost(3)])
  })
})

describe('after a defeat', () => {
  const field = drawMatch({
    map: mapWith(),
    heroes: { a1: [5, 5], b1: [6, 6] },
  })
  const defeated = advance(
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
