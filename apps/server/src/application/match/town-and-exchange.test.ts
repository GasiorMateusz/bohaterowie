import type {
  ArmyEndpoint,
  GameErrorCode,
  ItemTransfer,
  Town,
  UnitTransfer,
} from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import {
  cellsAround,
  deepFreeze,
  drawMatch,
  path,
  testRules as rules,
  withHero,
} from '../../tests/support/match-fixture.js'
import {
  advance,
  execute,
  move,
  ready,
} from '../../tests/support/play-match.js'
import {
  executeCommand,
  projectPlayer,
  type GameState,
  type MatchCommand,
} from './index.js'

const map = [
  'A.............',
  ...Array<string>(12).fill('..............'),
  '.............B',
]
/** a1 stands on its town, a2 next to it. */
const start = drawMatch({
  map,
  heroes: { a1: [0, 0], a2: [1, 1], b1: [12, 12] },
  reserves: ['b2'],
})
const withReserve = drawMatch({
  map,
  heroes: { a1: [2, 2], b1: [12, 12] },
  reserves: ['a2', 'b2'],
})

function withGold(state: GameState, gold: number, wood = 10): GameState {
  const player = { ...state.players.a!, resources: { gold, wood } }
  return deepFreeze({ ...state, players: { ...state.players, a: player } })
}

function townOf(state: GameState): Town {
  return state.towns['town-a']!
}

const recruit = (
  unitTypeId: string,
  count: number,
  townId = 'town-a',
): MatchCommand => ({ type: 'town.recruit', townId, unitTypeId, count })

const hire = (heroId: string, townId = 'town-a'): MatchCommand => ({
  type: 'hero.buyBack',
  townId,
  heroId,
})

const hero = (heroId: string): ArmyEndpoint => ({ kind: 'hero', heroId })
const garrison = (townId = 'town-a'): ArmyEndpoint => ({
  kind: 'townGarrison',
  townId,
})
const exchange = (
  source: ArmyEndpoint,
  target: ArmyEndpoint,
  units: UnitTransfer[] = [give('militia', 1)],
  items: ItemTransfer[] = [],
): MatchCommand => ({ type: 'army.exchange', source, target, units, items })

function give(unitTypeId: string, count: number): UnitTransfer {
  return { unitTypeId, count, direction: 'sourceToTarget' }
}
function take(unitTypeId: string, count: number): UnitTransfer {
  return { unitTypeId, count, direction: 'targetToSource' }
}
const giveItem = (itemId: string): ItemTransfer => ({
  itemId,
  direction: 'sourceToTarget',
})

describe('recruiting', () => {
  it('pays, empties the pool, and fills the garrison', () => {
    const after = execute(start, 'a', recruit('archer', 3))
    expect(after.players.a?.resources).toEqual({ gold: 8, wood: 7 })
    expect(townOf(after).availableRecruits).toEqual({
      militia: 8,
      archer: 2,
      knight: 2,
    })
    expect(townOf(after).garrison.stacks).toEqual([
      { unitTypeId: 'militia', count: 5 },
      { unitTypeId: 'archer', count: 5 },
    ])
  })

  it('checks the limits again for a second order', () => {
    const emptied = execute(withGold(start, 100), 'a', recruit('militia', 5))
    expect(
      executeCommand(emptied, 'a', recruit('militia', 5), rules),
    ).toMatchObject({ ok: false, violation: { code: 'ILLEGAL_ACTION' } })
    const poorer = execute(start, 'a', recruit('militia', 6))
    expect(
      executeCommand(poorer, 'a', recruit('archer', 3), rules),
    ).toMatchObject({
      ok: false,
      violation: { code: 'INSUFFICIENT_RESOURCES' },
    })
  })

  it('works while a hero is on its way', () => {
    const walking = move(start, 'a1', path([0, 1]))
    expect(executeCommand(walking, 'a', recruit('militia', 1), rules).ok).toBe(
      true,
    )
  })
})

describe('hiring', () => {
  it('puts the hero on the town tile, where it sees and explores', () => {
    const away = advance(
      move(withReserve, 'a1', path([3, 3], [4, 4], [5, 5])),
      3,
    )
    const tile = (state: GameState) =>
      projectPlayer(state, 'a', rules).tiles[0]?.visibility
    expect(tile(away)).toBe('explored')
    const after = execute(away, 'a', hire('a2'))
    expect(after.heroes.a2).toEqual({
      id: 'a2',
      ownerId: 'a',
      status: 'active',
      position: { x: 0, y: 0 },
      movementRemaining: 8,
      army: { stacks: [] },
      inventory: [],
      equipment: {},
      activePath: null,
      experience: 0,
      level: 1,
      statPoints: 0,
      damageBonus: 0,
      defenseBonus: 0,
    })
    expect(after.players.a?.resources).toEqual({ gold: 5, wood: 10 })
    expect(tile(after)).toBe('visible')
  })

  it('explores tiles around the town that were unknown', () => {
    const far = drawMatch({
      map,
      heroes: { a1: [9, 4], b1: [12, 12] },
      reserves: ['a2'],
    })
    expect(far.players.a?.explored).toEqual(cellsAround(14, 4, [9, 4]))
    const after = execute(far, 'a', hire('a2'))
    expect(after.players.a?.explored).toEqual(
      cellsAround(14, 4, [9, 4], [0, 0]),
    )
  })

  it('buys back a defeated hero while another one is walking', () => {
    const lost = withHero(withReserve, 'a2', { status: 'defeated' })
    const walking = move(lost, 'a1', path([3, 3]))
    const after = execute(walking, 'a', hire('a2'))
    expect(after.heroes.a2?.status).toBe('active')
    expect(after.routeOrder).toEqual(['a1'])
  })
})

describe('an exchange', () => {
  it.each([
    ['hero to garrison', hero('a1'), garrison(), give('militia', 4)],
    ['garrison to hero', garrison(), hero('a1'), take('militia', 4)],
  ])('moves units from %s', (_name, source, target, transfer) => {
    const after = execute(start, 'a', exchange(source, target, [transfer]))
    expect(after.heroes.a1).toMatchObject({
      movementRemaining: 8,
      army: { stacks: [{ count: 6 }, { count: 3 }] },
    })
    expect(townOf(after).garrison.stacks).toMatchObject([
      { count: 9 },
      { count: 2 },
    ])
  })

  it('moves units and items between heroes on adjacent tiles', () => {
    const equipped = withHero(start, 'a1', { inventory: ['ring', 'horn'] })
    const after = execute(
      equipped,
      'a',
      exchange(
        hero('a1'),
        hero('a2'),
        [give('militia', 10), take('archer', 3)],
        [giveItem('horn')],
      ),
    )
    expect(after.heroes.a1).toMatchObject({
      army: { stacks: [{ unitTypeId: 'archer', count: 6 }] },
      inventory: ['ring'],
    })
    expect(after.heroes.a2).toMatchObject({
      army: { stacks: [{ unitTypeId: 'militia', count: 20 }] },
      inventory: ['horn'],
    })
  })

  it('checks the units again for a second exchange', () => {
    const order = exchange(hero('a1'), garrison(), [give('militia', 6)])
    const once = execute(start, 'a', order)
    expect(executeCommand(once, 'a', order, rules)).toMatchObject({
      ok: false,
      violation: { code: 'ILLEGAL_ACTION' },
    })
  })
})

describe('a rejected command', () => {
  const finished = ready(start, 'a')
  const away = drawMatch({
    map,
    heroes: { a1: [1, 0], a2: [3, 0], b1: [12, 12] },
  })
  const loaded = withHero(
    withHero(start, 'a1', { inventory: ['i1', 'i2'] }),
    'a2',
    { inventory: ['i3', 'i4', 'i5', 'i6', 'i7'] },
  )
  const occupied = drawMatch({
    map,
    heroes: { a1: [0, 0], b1: [12, 12] },
    reserves: ['a2'],
  })
  const bothWays = [hero('a1'), hero('a2')] as const

  const cases: [string, GameState, MatchCommand, GameErrorCode][] = [
    [
      'recruit: unknown town',
      start,
      recruit('archer', 1, 'x'),
      'ILLEGAL_ACTION',
    ],
    [
      'recruit: enemy town',
      start,
      recruit('archer', 1, 'town-b'),
      'ILLEGAL_ACTION',
    ],
    ['recruit: ready', finished, recruit('archer', 1), 'PLAYER_READY'],
    [
      'recruit: unknown unit',
      start,
      recruit('constructor', 1),
      'ILLEGAL_ACTION',
    ],
    ['recruit: nothing', start, recruit('archer', 0), 'ILLEGAL_ACTION'],
    [
      'recruit: above the pool',
      withGold(start, 999, 999),
      recruit('knight', 3),
      'ILLEGAL_ACTION',
    ],
    [
      'recruit: too little Gold',
      withGold(start, 3),
      recruit('archer', 1),
      'INSUFFICIENT_RESOURCES',
    ],
    [
      'recruit: too little Wood',
      withGold(start, 99, 0),
      recruit('archer', 1),
      'INSUFFICIENT_RESOURCES',
    ],

    ['hire: unknown town', withReserve, hire('a2', 'x'), 'ILLEGAL_ACTION'],
    ['hire: enemy town', withReserve, hire('a2', 'town-b'), 'ILLEGAL_ACTION'],
    ['hire: unknown hero', withReserve, hire('x'), 'ILLEGAL_ACTION'],
    ['hire: enemy hero', withReserve, hire('b2'), 'ILLEGAL_ACTION'],
    ['hire: ready', ready(withReserve, 'a'), hire('a2'), 'PLAYER_READY'],
    ['hire: two active heroes', start, hire('a2'), 'HERO_LIMIT'],
    ['hire: active hero', withReserve, hire('a1'), 'ILLEGAL_ACTION'],
    ['hire: town occupied', occupied, hire('a2'), 'TOWN_OCCUPIED'],
    [
      'hire: hero about to leave the town',
      move(occupied, 'a1', path([1, 0])),
      hire('a2'),
      'TOWN_OCCUPIED',
    ],
    [
      'hire: too little Gold',
      withGold(withReserve, 14),
      hire('a2'),
      'INSUFFICIENT_RESOURCES',
    ],

    [
      'exchange: unknown source',
      start,
      exchange(hero('x'), hero('a2')),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: enemy target',
      start,
      exchange(hero('a1'), hero('b1')),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: enemy garrison',
      start,
      exchange(hero('a1'), garrison('town-b')),
      'ILLEGAL_ACTION',
    ],
    ['exchange: ready', finished, exchange(...bothWays), 'PLAYER_READY'],
    [
      'exchange: two garrisons',
      start,
      exchange(garrison(), garrison()),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: hero with itself',
      start,
      exchange(hero('a1'), hero('a1')),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: hero off the map',
      withReserve,
      exchange(...bothWays),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: heroes too far apart',
      away,
      exchange(...bothWays),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: hero beside its town',
      away,
      exchange(hero('a1'), garrison()),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: garrison with a hero beside',
      away,
      exchange(garrison(), hero('a1')),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: source on its way',
      move(start, 'a1', path([1, 0])),
      exchange(...bothWays),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: target on its way',
      move(start, 'a2', path([1, 0])),
      exchange(...bothWays),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: garrison with a leaving hero',
      move(start, 'a1', path([1, 0])),
      exchange(garrison(), hero('a1')),
      'ILLEGAL_ACTION',
    ],
    ['exchange: nothing', start, exchange(...bothWays, []), 'ILLEGAL_ACTION'],
    [
      'exchange: no effect',
      start,
      exchange(...bothWays, [give('archer', 1), take('archer', 1)]),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: zero units',
      start,
      exchange(...bothWays, [give('archer', 0)]),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: unknown unit',
      start,
      exchange(...bothWays, [give('toString', 1)]),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: too many units in two entries',
      start,
      exchange(...bothWays, [give('militia', 6), give('militia', 6)]),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: last unit entry fails',
      start,
      exchange(...bothWays, [give('militia', 1), give('archer', 4)]),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: last item entry fails',
      loaded,
      exchange(
        ...bothWays,
        [give('militia', 1)],
        [giveItem('i1'), giveItem('i3')],
      ),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: item for a garrison',
      loaded,
      exchange(hero('a1'), garrison(), [], [giveItem('i1')]),
      'ILLEGAL_ACTION',
    ],
    [
      'exchange: inventory too small',
      loaded,
      exchange(...bothWays, [], [giveItem('i1'), giveItem('i2')]),
      'INVENTORY_FULL',
    ],
  ]

  it.each(cases)('changes nothing — %s', (_name, state, command, code) => {
    const before = structuredClone(state)
    expect(executeCommand(state, 'a', command, rules)).toMatchObject({
      ok: false,
      violation: { code },
    })
    expect(state).toEqual(before)
  })

  /** Each pair differs only in an unknown id and one of the opponent. */
  const probes: [string, MatchCommand, MatchCommand][] = [
    [
      'move',
      { type: 'hero.move', heroId: 'x', path: [] },
      { type: 'hero.move', heroId: 'b1', path: [] },
    ],
    ['recruit', recruit('x', 0, 'x'), recruit('x', 0, 'town-b')],
    ['hire: town', hire('a2', 'x'), hire('a2', 'town-b')],
    ['hire: hero', hire('x'), hire('b2')],
    ['hire: active enemy', hire('x'), hire('b1')],
    [
      'exchange: source',
      exchange(hero('x'), hero('a2'), []),
      exchange(hero('b1'), hero('a2'), []),
    ],
    [
      'exchange: target',
      exchange(hero('a1'), hero('x')),
      exchange(hero('a1'), hero('b2')),
    ],
    [
      'exchange: garrison',
      exchange(garrison('x'), hero('a1')),
      exchange(garrison('town-b'), hero('a1')),
    ],
    [
      'exchange: both',
      exchange(hero('x'), hero('x')),
      exchange(hero('b1'), hero('b1')),
    ],
  ]

  it.each(probes)('does not reveal which ids exist — %s', (_name, a, b) => {
    for (const state of [start, finished, withReserve, away]) {
      const answers = [a, b].map((command) =>
        executeCommand(state, 'a', command, rules),
      )
      expect(answers[0]).toMatchObject({ ok: false })
      expect(answers[1]).toEqual(answers[0])
    }
  })
})

it('hides everything that happens in a distant town', () => {
  const opponentView = (state: GameState) =>
    JSON.stringify(projectPlayer(state, 'b', rules))
  const commands: [GameState, MatchCommand][] = [
    [start, recruit('militia', 2)],
    [start, exchange(hero('a1'), garrison())],
    [start, exchange(hero('a1'), hero('a2'))],
    [withReserve, hire('a2')],
  ]
  for (const [state, command] of commands) {
    const after = execute(state, 'a', command)
    expect(opponentView(after)).toBe(opponentView(state))
    expect(projectPlayer(after, 'a', rules)).not.toEqual(
      projectPlayer(state, 'a', rules),
    )
  }
})

describe('building', () => {
  const build = (buildingId: string, townId = 'town-a'): MatchCommand => ({
    type: 'town.build',
    townId,
    buildingId,
  })
  /** As at the start of a match: no unit building yet. */
  const bare = deepFreeze({
    ...start,
    towns: {
      ...start.towns,
      'town-a': {
        ...start.towns['town-a']!,
        buildings: { townhall: 0, militia: 0, archer: 0, knight: 0 },
        weeklyGrowth: {},
        availableRecruits: {},
      },
    },
  })

  it('pays and offers half a week of recruits', () => {
    const after = execute(bare, 'a', build('militia'))
    expect(after.players.a?.resources).toEqual({ gold: 14, wood: 7 })
    expect(townOf(after).availableRecruits).toEqual({ militia: 4 })
  })

  it.each<[string, MatchCommand, GameState, GameErrorCode, string]>([
    [
      'an enemy town before anything else',
      build('dragon', 'town-b'),
      ready(bare, 'a'),
      'ILLEGAL_ACTION',
      'You have no such hero or town',
    ],
    [
      'an unknown town like an enemy one',
      build('militia', 'town-x'),
      bare,
      'ILLEGAL_ACTION',
      'You have no such hero or town',
    ],
    [
      'a finished turn before the building',
      build('dragon'),
      ready(bare, 'a'),
      'PLAYER_READY',
      'You have already ended this turn',
    ],
    [
      'an unknown building',
      build('constructor'),
      bare,
      'ILLEGAL_ACTION',
      'The town has no such building',
    ],
    [
      'a price that the player cannot pay',
      build('knight'),
      withGold(bare, 13),
      'INSUFFICIENT_RESOURCES',
      'Not enough resources',
    ],
  ])('rejects %s', (_case, command, state, code, message) => {
    expect(executeCommand(state, 'a', command, rules)).toEqual({
      ok: false,
      violation: { code, message },
    })
  })
})

describe('exchanging artifacts', () => {
  const wearing = withHero(start, 'a1', {
    inventory: ['i1'],
    equipment: { helmet: 'i2' },
  })

  it('refuses a worn artifact', () => {
    const order = exchange(hero('a1'), hero('a2'), [], [giveItem('i2')])
    expect(executeCommand(wearing, 'a', order, rules)).toMatchObject({
      ok: false,
      violation: { code: 'ILLEGAL_ACTION' },
    })
  })

  it('lets a hero that wears artifacts still carry 6', () => {
    const full = withHero(wearing, 'a2', {
      inventory: ['i3', 'i4', 'i5', 'i6', 'i7'],
      equipment: { helmet: 'i8' },
    })
    const order = exchange(hero('a1'), hero('a2'), [], [giveItem('i1')])
    const after = execute(full, 'a', order)
    expect(after.heroes.a2?.inventory).toHaveLength(6)
    expect(after.heroes.a1?.equipment).toEqual({ helmet: 'i2' })
  })
})
