import { describe, expect, it } from 'vitest'
import {
  createEnemyHero,
  createFixtureView,
  fixtureTownPosition,
} from '../../dev/fixture-view.js'
import { drawMap, type MapDrawing } from './map-drawing.js'

const markersOf = (drawing: MapDrawing, look: string) =>
  drawing.markers.filter((marker) => marker.look === look)

const tileAt = (drawing: MapDrawing, x: number, y: number) =>
  drawing.tiles.find(({ coord }) => coord.x === x && coord.y === y)

describe('drawMap', () => {
  it('distinguishes unknown, explored, and visible tiles', () => {
    const drawing = drawMap(createFixtureView())

    expect(drawing.size).toEqual({ width: 20, height: 20 })
    expect(drawing.tiles).toHaveLength(400)
    expect(tileAt(drawing, 19, 0)).toMatchObject({
      look: 'unknown',
      isDimmed: false,
    })
    expect(tileAt(drawing, 12, 8)?.isDimmed).toBe(true)
    expect(tileAt(drawing, 5, 13)?.isDimmed).toBe(false)
  })

  it('shows an obstacle on explored tiles, too', () => {
    const view = createFixtureView()
    const obstacle = view.tiles.find(
      ({ visibility, blocked }) => visibility === 'explored' && blocked,
    )
    if (obstacle === undefined) throw new Error('The fixture has no obstacle')
    expect(
      tileAt(drawMap(view), obstacle.coord.x, obstacle.coord.y),
    ).toMatchObject({ look: 'obstacle', isDimmed: true })
  })

  it('draws every kind of object with its own look', () => {
    const drawing = drawMap(createFixtureView())

    expect(markersOf(drawing, 'gold')).toMatchObject([
      { coord: { x: 3, y: 13 }, label: '7' },
    ])
    expect(markersOf(drawing, 'wood')).toMatchObject([{ label: '4' }])
    expect(markersOf(drawing, 'camp')).toMatchObject([{ label: '8' }])
    expect(markersOf(drawing, 'neutral')).toMatchObject([{ label: '3' }])
    expect(markersOf(drawing, 'item')).toHaveLength(1)
  })

  it('draws the own town even when it is out of sight', () => {
    const view = createFixtureView()
    const [first] = view.ownPlayer.heroes
    if (first === undefined) throw new Error('The fixture has no hero')
    const { x, y } = fixtureTownPosition
    const drawing = drawMap({
      ...view,
      tiles: view.tiles.map((tile) =>
        tile.coord.x === x && tile.coord.y === y
          ? { coord: tile.coord, visibility: 'explored' }
          : tile,
      ),
      ownPlayer: { ...view.ownPlayer, heroes: [first] },
    })
    expect(markersOf(drawing, 'ownTown')).toMatchObject([
      { coord: fixtureTownPosition },
    ])
  })

  it('draws each town once, although a tile may contain it as an object', () => {
    const view = createFixtureView({ firstHeroAt: { x: 14, y: 3 } })
    const { town } = view.ownPlayer
    const drawing = drawMap({
      ...view,
      tiles: view.tiles.map((tile) =>
        tile.coord.x === town.position.x && tile.coord.y === town.position.y
          ? { ...tile, visibleObject: { kind: 'town', townId: town.id } }
          : tile,
      ),
      visibleEnemies: [
        {
          playerId: 'player-2',
          heroes: [],
          town: { ...town, id: 'town-2', position: { x: 17, y: 2 } },
        },
      ],
    })
    expect(markersOf(drawing, 'ownTown')).toHaveLength(1)
    expect(markersOf(drawing, 'enemyTown')).toMatchObject([
      { coord: { x: 17, y: 2 } },
    ])
  })

  it('numbers the own heroes and leaves room for the town below', () => {
    const drawing = drawMap(createFixtureView())
    expect(markersOf(drawing, 'ownHero')).toMatchObject([
      { key: 'hero:hero-1', label: '1', isOnTown: false },
      { key: 'hero:hero-2', label: '2', isOnTown: true },
    ])
  })

  it('keeps the number of a hero whose companion is not on the map', () => {
    const view = createFixtureView()
    const [first, second] = view.ownPlayer.heroes
    if (first === undefined || second === undefined) throw new Error('Heroes')
    const heroes = [
      { ...first, status: 'defeated' as const, position: null },
      second,
    ]
    const drawing = drawMap({
      ...view,
      ownPlayer: { ...view.ownPlayer, heroes },
    })
    expect(markersOf(drawing, 'ownHero')).toMatchObject([{ label: '2' }])
  })

  it('shows an enemy hero only while the view contains it', () => {
    const enemy = createEnemyHero('hero-3', { x: 8, y: 13 })
    const inSight = createFixtureView({
      visibleEnemies: [{ playerId: 'player-2', heroes: [enemy] }],
    })
    const outOfSight = createFixtureView({ visibleEnemies: [] })

    expect(markersOf(drawMap(inSight), 'enemyHero')).toMatchObject([
      { key: 'hero:hero-3', coord: { x: 8, y: 13 } },
    ])
    expect(markersOf(drawMap(outOfSight), 'enemyHero')).toEqual([])
  })

  it('joins touching mountains into one range', () => {
    const view = createFixtureView()
    const withMountains = (coords: { x: number; y: number }[]) => ({
      ...view,
      tiles: view.tiles.map((tile) =>
        coords.some(({ x, y }) => tile.coord.x === x && tile.coord.y === y)
          ? { ...tile, blocked: true, visibility: 'visible' as const }
          : tile,
      ),
    })
    const drawing = drawMap(
      withMountains([
        { x: 5, y: 5 },
        { x: 6, y: 5 },
        { x: 5, y: 6 },
      ]),
    )

    // Shape bits: n=1, ne=2, e=4, se=8, s=16, sw=32, w=64, nw=128
    expect(tileAt(drawing, 5, 5)).toMatchObject({ mountainShape: 4 | 16 })
    // w=64, and sw=32 because (5,6) is a mountain too
    expect(tileAt(drawing, 6, 5)).toMatchObject({ mountainShape: 64 | 32 })
    // n=1, and ne=2 because (6,5) is a mountain too
    expect(tileAt(drawing, 5, 6)).toMatchObject({ mountainShape: 1 | 2 })
  })

  it('joins mountains that only touch diagonally', () => {
    const view = createFixtureView()
    const drawing = drawMap({
      ...view,
      tiles: view.tiles.map((tile) =>
        (tile.coord.x === 5 && tile.coord.y === 5) ||
        (tile.coord.x === 6 && tile.coord.y === 6)
          ? { ...tile, blocked: true, visibility: 'visible' as const }
          : tile.coord.x === 5 && tile.coord.y === 6
            ? { ...tile, blocked: false, visibility: 'visible' as const }
            : tile,
      ),
    })

    // Shape bits: se=8 is the diagonal neighbour of (5,5)
    expect(tileAt(drawing, 5, 5)).toMatchObject({ mountainShape: 8 })
    expect(tileAt(drawing, 6, 6)).toMatchObject({ mountainShape: 128 })
  })

  it('does not join a mountain the player has not seen', () => {
    const view = createFixtureView()
    const drawing = drawMap({
      ...view,
      tiles: view.tiles.map((tile) =>
        tile.coord.x === 6 && tile.coord.y === 5
          ? { ...tile, blocked: true, visibility: 'unknown' as const }
          : tile.coord.x === 5 && tile.coord.y === 5
            ? { ...tile, blocked: true, visibility: 'visible' as const }
            : tile.coord.x === 5 && tile.coord.y === 6
              ? { ...tile, blocked: false, visibility: 'visible' as const }
              : tile,
      ),
    })

    expect(tileAt(drawing, 5, 5)).toMatchObject({ mountainShape: 0 })
  })
})
