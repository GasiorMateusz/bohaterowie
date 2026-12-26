import type {
  BattleView,
  Coord,
  Hero,
  MapObject,
  OwnPlayerView,
  PlayerView,
  TileView,
  VisibleEnemyView,
} from '@heroes/shared'

const mapSize = 20
const visionRadius = 4
export const fixtureTownPosition: Coord = { x: 2, y: 17 }

const objects: { coord: Coord; object: MapObject }[] = [
  {
    coord: { x: 3, y: 13 },
    object: { kind: 'resource', resource: 'gold', amount: 7, collected: false },
  },
  {
    coord: { x: 7, y: 15 },
    object: { kind: 'resource', resource: 'wood', amount: 4, collected: false },
  },
  {
    coord: { x: 7, y: 11 },
    object: {
      kind: 'camp',
      guard: { stacks: [{ unitTypeId: 'militia', count: 8 }] },
      reward: { stacks: [{ unitTypeId: 'archer', count: 3 }] },
      cleared: false,
    },
  },
  {
    coord: { x: 3, y: 10 },
    object: {
      kind: 'neutral',
      army: { stacks: [{ unitTypeId: 'knight', count: 3 }] },
      reward: { gold: 8, wood: 4 },
      defeated: false,
    },
  },
  {
    coord: { x: 6, y: 17 },
    object: { kind: 'item', itemId: 'item-1' },
  },
  { coord: { x: 17, y: 2 }, object: { kind: 'town', townId: 'town-2' } },
]

/** A plausible view in the middle of a match, for tests and visual checks. */
export function createFixtureView(
  options: {
    viewVersion?: number
    firstHeroAt?: Coord
    ownPlayer?: Partial<OwnPlayerView>
    turn?: number
    visibleEnemies?: VisibleEnemyView[]
    explored?: (coord: Coord) => boolean
  } = {},
): PlayerView {
  const firstHeroAt = options.firstHeroAt ?? { x: 5, y: 13 }
  const heroes = options.ownPlayer?.heroes ?? [
    createHero('hero-1', firstHeroAt, 5),
    createHero('hero-2', fixtureTownPosition, 8),
  ]
  const isVisible = (coord: Coord) =>
    heroes.some(
      ({ position }) =>
        position !== null && distance(coord, position) <= visionRadius,
    )
  const isExplored =
    options.explored ?? (({ x, y }: Coord) => x <= 13 && y >= 5)

  return {
    matchId: 'match-1',
    phase: 'active',
    turn: options.turn ?? 3,
    week: 1,
    viewVersion: options.viewVersion ?? 12,
    tiles: Array.from({ length: mapSize * mapSize }, (_, index) =>
      createTile(
        { x: index % mapSize, y: Math.floor(index / mapSize) },
        { isVisible, isExplored },
      ),
    ),
    ownPlayer: {
      id: 'player-1',
      ready: false,
      resources: { gold: 23, wood: 11 },
      heroes,
      town: {
        id: 'town-1',
        ownerId: 'player-1',
        position: fixtureTownPosition,
        garrison: {
          stacks: [
            { unitTypeId: 'militia', count: 5 },
            { unitTypeId: 'archer', count: 2 },
          ],
        },
        buildings: { townhall: 0, militia: 1, archer: 1, knight: 1 },
        weeklyGrowth: { militia: 8, archer: 5, knight: 2 },
        availableRecruits: { militia: 8, archer: 5, knight: 2 },
        builtToday: false,
      },
      artifacts: {},
      ...options.ownPlayer,
    },
    visibleEnemies: options.visibleEnemies ?? [
      {
        playerId: 'player-2',
        heroes: [createEnemyHero('hero-3', { x: 8, y: 13 })],
      },
    ],
  }
}

export function createEnemyHero(id: string, position: Coord) {
  return {
    id,
    position,
    army: { stacks: [{ unitTypeId: 'militia', count: 10 }] },
  }
}

export function createHero(
  id: string,
  position: Coord,
  movementRemaining: number,
  inventory: string[] = [],
): Hero {
  return {
    id,
    ownerId: 'player-1',
    status: 'active',
    position,
    movementRemaining,
    army: {
      stacks: [
        { unitTypeId: 'militia', count: 10 },
        { unitTypeId: 'archer', count: 3 },
      ],
    },
    inventory,
    equipment: {},
    activePath: null,
    experience: 0,
    level: 1,
    statPoints: 0,
    damageBonus: 0,
    defenseBonus: 0,
  }
}

function createTile(
  coord: Coord,
  known: {
    isVisible: (coord: Coord) => boolean
    isExplored: (coord: Coord) => boolean
  },
): TileView {
  const isVisible = known.isVisible(coord)
  if (!isVisible && !known.isExplored(coord)) {
    return { coord, visibility: 'unknown' }
  }
  const object = objects.find(({ coord: at }) => distance(at, coord) === 0)
  const pattern = (coord.x * 7 + coord.y * 13 + coord.x * coord.y) % 11
  const isBlocked =
    pattern === 0 &&
    object === undefined &&
    distance(coord, fixtureTownPosition) > 1
  const terrain = {
    terrain: isBlocked ? 'mountain' : pattern < 4 ? 'forest' : 'grass',
    blocked: isBlocked,
  }
  if (!isVisible) return { coord, visibility: 'explored', ...terrain }
  return {
    coord,
    visibility: 'visible',
    ...terrain,
    ...(object === undefined ? {} : { visibleObject: object.object }),
  }
}

function distance(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
}

/**
 * A battle on an 8 by 8 field with a few impassable hexes. Our militia and
 * archer may act; the enemy archer waits and the enemy militia has acted.
 */
export function createFixtureBattle(): BattleView {
  return {
    battleId: 'fixture-battle',
    round: 2,
    level: 3,
    status: 'active',
    viewerSide: 'attacker',
    log: [],
    battlefield: {
      size: 8,
      impassable: [
        { x: 3, y: 3 },
        { x: 3, y: 4 },
        { x: 4, y: 4 },
        { x: 5, y: 2 },
      ],
    },
    stacks: [
      {
        id: 'a-militia',
        side: 'attacker',
        unitTypeId: 'militia',
        level: 0,
        damage: 2,
        defense: 1,
        unitHealth: 10,
        speed: 3,
        initiative: 1,
        count: 12,
        health: 10,
        position: { x: 0, y: 4 },
        hasActed: false,
        isDefending: false,
      },
      {
        id: 'a-archer',
        side: 'attacker',
        unitTypeId: 'archer',
        level: 0,
        damage: 3,
        defense: 1,
        unitHealth: 8,
        speed: 2,
        initiative: 2,
        count: 6,
        health: 8,
        position: { x: 2, y: 5 },
        hasActed: false,
        isDefending: false,
      },
      {
        id: 'd-militia',
        side: 'defender',
        unitTypeId: 'militia',
        level: 0,
        damage: 2,
        defense: 1,
        unitHealth: 10,
        speed: 3,
        initiative: 1,
        count: 9,
        health: 10,
        position: { x: 7, y: 2 },
        hasActed: true,
        isDefending: false,
      },
      {
        id: 'd-archer',
        side: 'defender',
        unitTypeId: 'archer',
        level: 0,
        damage: 3,
        defense: 1,
        unitHealth: 8,
        speed: 2,
        initiative: 2,
        count: 4,
        health: 8,
        position: { x: 4, y: 5 },
        hasActed: false,
        isDefending: true,
      },
    ],
    heroLevels: { attacker: 3, defender: 2 },
    canAct: ['a-militia', 'a-archer'],
    pendingOpponentStackIds: ['d-archer'],
    legal: {
      'a-militia': {
        moves: [
          { x: 1, y: 4 },
          { x: 1, y: 3 },
          { x: 0, y: 3 },
          { x: 0, y: 5 },
        ],
        targets: [],
      },
      'a-archer': {
        moves: [
          { x: 1, y: 5 },
          { x: 2, y: 4 },
        ],
        targets: ['d-archer'],
      },
    },
  }
}
