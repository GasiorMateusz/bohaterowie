import type { ClientCommand } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { parseEnvelope } from './parse-envelope.js'

const limits = { maxPathLength: 400 }
const hero = { kind: 'hero', heroId: 'h1' } as const
const garrison = { kind: 'townGarrison', townId: 't1' } as const

function envelope(command: unknown) {
  return { requestId: 'r1', expectedViewVersion: 3, command }
}

const validCommands: ClientCommand[] = [
  { type: 'lobby.ready', ready: false, settingsRevision: 2 },
  { type: 'lobby.resetSettings' },
  { type: 'turn.ready' },
  { type: 'lobby.configure', changes: { turnLimit: 25, mapSize: 28 } },
  {
    type: 'lobby.configure',
    changes: {
      movementPerTurn: 12,
      visionRadius: 6,
      turnsPerWeek: 3,
      startingResources: { gold: 0 },
      dailyIncome: { gold: 20, wood: 9 },
    },
  },
  { type: 'hero.move', heroId: 'h1', path: [] },
  {
    type: 'hero.move',
    heroId: 'h1',
    path: Array.from({ length: 400 }, () => ({ x: 19, y: 0 })),
  },
  {
    type: 'army.exchange',
    source: hero,
    target: garrison,
    units: [{ unitTypeId: 'militia', count: 2, direction: 'sourceToTarget' }],
    items: [{ itemId: 'i1', direction: 'targetToSource' }],
  },
  { type: 'town.recruit', townId: 't1', unitTypeId: 'archer', count: 1 },
  { type: 'town.build', townId: 't1', buildingId: 'militia' },
  { type: 'hero.buyBack', townId: 't1', heroId: 'h2' },
  { type: 'hero.assignPoints', heroId: 'h1', damage: 2, defense: 0 },
  { type: 'hero.equip', heroId: 'h1', itemId: 'item-1' },
  { type: 'hero.unequip', heroId: 'h1', slot: 'boots' },
  {
    type: 'battle.act',
    battleId: 'b1',
    stackId: 's1',
    action: { kind: 'move', path: [{ x: 1, y: 0 }] },
  },
  {
    type: 'battle.act',
    battleId: 'b1',
    stackId: 's1',
    action: { kind: 'attack', targetStackId: 's2', path: [] },
  },
  {
    type: 'battle.act',
    battleId: 'b1',
    stackId: 's1',
    action: { kind: 'shoot', targetStackId: 's2' },
  },
  {
    type: 'battle.act',
    battleId: 'b1',
    stackId: 's1',
    action: { kind: 'wait' },
  },
  {
    type: 'battle.act',
    battleId: 'b1',
    stackId: 's1',
    action: { kind: 'defend' },
  },
]

function battleAct(action: unknown) {
  return { type: 'battle.act', battleId: 'b1', stackId: 's1', action }
}

const move = { type: 'hero.move', heroId: 'h1', path: [{ x: 1, y: 1 }] }
const exchange = {
  type: 'army.exchange',
  source: hero,
  target: garrison,
  units: [],
  items: [],
}
const recruit = {
  type: 'town.recruit',
  townId: 't1',
  unitTypeId: 'archer',
  count: 1,
}
const build = { type: 'town.build', townId: 't1', buildingId: 'militia' }
const unit = { unitTypeId: 'archer', count: 1, direction: 'sourceToTarget' }

const malformedCommands: [string, unknown][] = [
  ['a build without a building', { ...build, buildingId: undefined }],
  ['an empty building id', { ...build, buildingId: '' }],
  ['a numeric town id', { ...build, townId: 1 }],
  ['no command', undefined],
  ['null', null],
  ['an array', [move]],
  ['an unknown type', { type: 'match.win' }],
  ['a type from the prototype', { type: 'constructor' }],
  ['inherited properties only', Object.create({ type: 'turn.ready' })],
  [
    'a readiness that is no boolean',
    { type: 'lobby.ready', ready: 1, settingsRevision: 0 },
  ],
  ['a readiness without a revision', { type: 'lobby.ready', ready: true }],
  [
    'a negative revision',
    { type: 'lobby.ready', ready: true, settingsRevision: -1 },
  ],
  ['no path', { ...move, path: undefined }],
  ['a path that is no array', { ...move, path: { length: 1 } }],
  [
    'a path that is too long',
    { ...move, path: Array(401).fill({ x: 1, y: 1 }) },
  ],
  ['a fractional coordinate', { ...move, path: [{ x: 0.5, y: 1 }] }],
  ['a negative coordinate', { ...move, path: [{ x: 1, y: -1 }] }],
  ['a NaN coordinate', { ...move, path: [{ x: NaN, y: 1 }] }],
  ['a text coordinate', { ...move, path: [{ x: '1', y: 1 }] }],
  ['a null step', { ...move, path: [null] }],
  ['an empty id', { ...move, heroId: '' }],
  ['a huge id', { ...move, heroId: 'h'.repeat(65) }],
  ['a numeric id', { ...move, heroId: 1 }],
  ['an unknown endpoint', { ...exchange, source: { kind: 'camp' } }],
  ['an endpoint without id', { ...exchange, target: { kind: 'hero' } }],
  ['too many units', { ...exchange, units: Array(33).fill(unit) }],
  [
    'an unknown direction',
    { ...exchange, units: [{ ...unit, direction: 'up' }] },
  ],
  ['a negative unit count', { ...exchange, units: [{ ...unit, count: -1 }] }],
  [
    'an item without id',
    { ...exchange, items: [{ direction: 'sourceToTarget' }] },
  ],
  ['no items', { ...exchange, items: undefined }],
  ['an infinite count', { ...recruit, count: Infinity }],
  ['an unsafe count', { ...recruit, count: 2 ** 53 }],
  ['a bigint count', { ...recruit, count: 1n }],
  ['no hero', { type: 'hero.buyBack', townId: 't1' }],
  [
    'negative points',
    { type: 'hero.assignPoints', heroId: 'h1', damage: -1, defense: 2 },
  ],
  [
    'fractional points',
    { type: 'hero.assignPoints', heroId: 'h1', damage: 0.5, defense: 0 },
  ],
  ['missing points', { type: 'hero.assignPoints', heroId: 'h1', damage: 1 }],
  ['equip without an item', { type: 'hero.equip', heroId: 'h1' }],
  ['an unknown slot', { type: 'hero.unequip', heroId: 'h1', slot: 'ring' }],
  [
    'a battle without id',
    { type: 'battle.act', stackId: 's1', action: { kind: 'wait' } },
  ],
  ['an unknown battle action', battleAct({ kind: 'charge' })],
  ['a shot without target', battleAct({ kind: 'shoot' })],
  ['an attack without target', battleAct({ kind: 'attack', path: [] })],
  ['an action without kind', battleAct({})],
  [
    'a battle path with a negative step',
    battleAct({ kind: 'move', path: [{ x: -1, y: 0 }] }),
  ],
  [
    'a battle path above the length limit',
    battleAct({
      kind: 'move',
      path: Array.from({ length: 401 }, () => ({ x: 0, y: 0 })),
    }),
  ],
]

describe('parseEnvelope', () => {
  it.each(validCommands)('accepts $type', (command) => {
    expect(parseEnvelope(envelope(command), limits)).toEqual({
      ok: true,
      envelope: envelope(command),
    })
  })

  it.each(malformedCommands)('rejects %s', (_name, command) => {
    expect(parseEnvelope(envelope(command), limits)).toEqual({
      ok: false,
      requestId: 'r1',
    })
  })

  it.each([undefined, null, 'text', 7, [], {}, { requestId: 5 }])(
    'returns an empty request id for %j',
    (payload) => {
      expect(parseEnvelope(payload, limits)).toEqual({
        ok: false,
        requestId: '',
      })
    },
  )

  it.each(['', 'r'.repeat(65)])('rejects a request id of bad length', (id) => {
    const request = { ...envelope({ type: 'turn.ready' }), requestId: id }
    expect(parseEnvelope(request, limits)).toEqual({ ok: false, requestId: '' })
  })

  it.each([-1, 0.5, '3', undefined])('rejects the view version %s', (value) => {
    const request = {
      ...envelope({ type: 'turn.ready' }),
      expectedViewVersion: value,
    }
    expect(parseEnvelope(request, limits).ok).toBe(false)
  })

  it('serializes equal commands equally, whatever the key order', () => {
    const reordered = {
      count: 1,
      extra: 'x',
      unitTypeId: 'archer',
      townId: 't1',
    }
    const first = parseEnvelope(envelope(recruit), limits)
    const second = parseEnvelope(
      envelope({ ...reordered, type: 'town.recruit' }),
      limits,
    )
    expect(JSON.stringify(second)).toBe(JSON.stringify(first))
  })
})

describe('lobby.configure', () => {
  const parse = (changes: unknown) =>
    parseEnvelope(envelope({ type: 'lobby.configure', changes }), limits)

  it('sends only known fields onward', () => {
    expect(parse({ mapSize: 24, seed: 7 })).toMatchObject({
      ok: true,
      envelope: {
        command: { type: 'lobby.configure', changes: { mapSize: 24 } },
      },
    })
  })

  it('accepts every map setting', () => {
    const changes = {
      artifacts: 0,
      obstaclePercent: 25,
      resourcePiles: 'low',
      guardedObjects: 'high',
      guardStrength: 'strong',
    }
    expect(parse(changes)).toMatchObject({
      ok: true,
      envelope: { command: { type: 'lobby.configure', changes } },
    })
  })

  it.each([
    { artifacts: 5 },
    { obstaclePercent: 24 },
    { resourcePiles: 'weak' },
    { guardStrength: 2 },
    undefined,
    null,
    [],
    {},
    { seed: 7 },
    { turnLimit: '25' },
    { turnLimit: 4 },
    { mapSize: 33 },
    { turnLimit: 25, mapSize: 19 },
    { movementPerTurn: 21 },
    { startingResources: 5 },
    { startingResources: {} },
    { startingResources: { stone: 1 } },
    { startingResources: { gold: 101 } },
    { dailyIncome: { gold: 5, wood: 21 } },
  ])('refuses the changes %j as a whole', (changes) => {
    expect(parse(changes)).toEqual({ ok: false, requestId: 'r1' })
  })
})
