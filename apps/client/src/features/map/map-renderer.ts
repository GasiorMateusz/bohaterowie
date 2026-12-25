import type Phaser from 'phaser'
import { tileCenter, tileSize } from './camera-framing.js'
import {
  markerTextureKeys,
  tileTextureKeys,
  pickTileVariant,
} from './map-assets.js'
import type { OverlayDrawing, RouteDrawing } from './overlay-drawing.js'
import type {
  MapDrawing,
  MarkerDrawing,
  MarkerLook,
  TileDrawing,
  TileLook,
} from './map-drawing.js'

const stepAnimationMs = 200
const tileGap = 1

const tileColors: Record<TileLook, { visible: number; dimmed: number }> = {
  unknown: { visible: 0x000000, dimmed: 0x000000 },
  ground: { visible: 0x8fb866, dimmed: 0x3b4a30 },
  forest: { visible: 0x6a9a4a, dimmed: 0x2e3f25 },
  obstacle: { visible: 0x8d8f94, dimmed: 0x45474b },
}
const peakColors = { visible: 0x5c5e63, dimmed: 0x2f3033 }
const dimmedTileTint = 0x666666

const outline = 0x14181c
const selectionColor = 0xffe14d
/** Above every marker. */
const routesDepth = 1_000
const routeColors: Record<RouteDrawing['kind'], number> = {
  active: 0x7fd4ff,
  preview: 0xffe14d,
}
const ownColor = 0x1f6fd6
const enemyColor = 0xcf2f2f

interface Marker {
  container: Phaser.GameObjects.Container
  drawing: MarkerDrawing
}

/** Draws a MapDrawing with plain shapes; keeps no game knowledge. */
export class MapRenderer {
  readonly #scene: Phaser.Scene
  readonly #ground: Phaser.GameObjects.Graphics
  readonly #tileImages: Phaser.GameObjects.Image[] = []
  /** Below the markers, so that the range does not hide them. */
  readonly #range: Phaser.GameObjects.Graphics
  readonly #routes: Phaser.GameObjects.Graphics
  readonly #markers = new Map<string, Marker>()

  constructor(scene: Phaser.Scene) {
    this.#scene = scene
    this.#ground = scene.add.graphics()
    this.#range = scene.add.graphics()
    this.#routes = scene.add.graphics().setDepth(routesDepth)
  }

  render(drawing: MapDrawing): void {
    this.#drawTiles(drawing.tiles)
    const keys = new Set(drawing.markers.map(({ key }) => key))
    for (const [key, { container }] of this.#markers) {
      if (keys.has(key)) continue
      container.destroy()
      this.#markers.delete(key)
    }
    drawing.markers.forEach((marker, depth) => {
      this.#placeMarker(marker).setDepth(depth + 1)
    })
  }

  renderOverlay({ selected, range, routes }: OverlayDrawing): void {
    const inset = 3
    const side = tileSize - tileGap - 2 * inset
    this.#range.clear().lineStyle(3, 0xffffff, 0.45).fillStyle(0xffffff, 0.16)
    for (const { x, y } of range) {
      const left = x * tileSize + inset
      const top = y * tileSize + inset
      this.#range
        .fillRect(left, top, side, side)
        .strokeRect(left, top, side, side)
    }

    this.#routes.clear()
    for (const route of routes) drawRoute(this.#routes, route)
    if (selected !== null) {
      this.#routes
        .lineStyle(5, selectionColor)
        .strokeRoundedRect(
          selected.x * tileSize + 1,
          selected.y * tileSize + 1,
          tileSize - 3,
          tileSize - 3,
          8,
        )
    }
  }

  clear(): void {
    this.#clearTiles()
    this.#range.clear()
    this.#routes.clear()
    for (const { container } of this.#markers.values()) container.destroy()
    this.#markers.clear()
  }

  #clearTiles(): void {
    this.#ground.clear()
    for (const image of this.#tileImages) image.destroy()
    this.#tileImages.length = 0
  }

  #drawTiles(tiles: TileDrawing[]): void {
    this.#clearTiles()
    const graphics = this.#ground
    for (const { coord, look, isDimmed, mountainShape } of tiles) {
      const shade = isDimmed ? 'dimmed' : 'visible'
      const left = coord.x * tileSize
      const top = coord.y * tileSize
      const side = tileSize - tileGap
      const textureKey = pickTileVariant(
        tileTextureKeys(look, mountainShape).filter((key) =>
          this.#hasTexture(key),
        ),
        coord,
      )
      if (textureKey !== undefined) {
        const image = this.#scene.add
          .image(left, top, textureKey)
          .setOrigin(0)
          .setDisplaySize(side, side)
        if (isDimmed) image.setTint(dimmedTileTint)
        this.#tileImages.push(image)
        continue
      }
      graphics
        .fillStyle(tileColors[look][shade])
        .fillRect(left, top, side, side)
      if (look === 'obstacle') {
        graphics
          .fillStyle(peakColors[shade])
          .fillTriangle(
            left + 8,
            top + 54,
            left + 32,
            top + 10,
            left + 56,
            top + 54,
          )
      }
    }
  }

  #hasTexture(key: string): boolean {
    const { textures } = this.#scene
    return textures.exists(key) && textures.get(key).key !== '__MISSING'
  }

  #placeMarker(drawing: MarkerDrawing): Phaser.GameObjects.Container {
    const target = markerPosition(drawing)
    const existing = this.#markers.get(drawing.key)
    if (existing === undefined || !looksAlike(existing.drawing, drawing)) {
      const start = existing?.container ?? target
      const container = this.#createMarker(drawing).setPosition(
        start.x,
        start.y,
      )
      existing?.container.destroy()
      this.#markers.set(drawing.key, { container, drawing })
      this.#moveMarker(container, target)
      return container
    }
    const { container, drawing: previous } = existing
    existing.drawing = drawing
    const isMoved =
      previous.coord.x !== drawing.coord.x ||
      previous.coord.y !== drawing.coord.y
    if (isMoved) this.#moveMarker(container, target)
    return container
  }

  /** Slides from wherever the marker is now to its confirmed tile. */
  #moveMarker(
    container: Phaser.GameObjects.Container,
    target: { x: number; y: number },
  ): void {
    this.#scene.tweens.killTweensOf(container)
    if (container.x === target.x && container.y === target.y) return
    this.#scene.tweens.add({
      targets: container,
      x: target.x,
      y: target.y,
      duration: stepAnimationMs,
    })
  }

  #createMarker(drawing: MarkerDrawing): Phaser.GameObjects.Container {
    const textureKey = markerTextureKeys[drawing.look]
    let visual: Phaser.GameObjects.GameObject
    if (this.#hasTexture(textureKey)) {
      visual = this.#scene.add
        .image(0, 0, textureKey)
        .setDisplaySize(tileSize, tileSize)
    } else {
      const graphics = this.#scene.add.graphics()
      markerShapes[drawing.look](graphics)
      visual = graphics
    }
    const container = this.#scene.add.container(0, 0, [visual])
    if (drawing.label !== '') {
      const label = this.#scene.add
        .text(0, labelOffsets[drawing.look], drawing.label, {
          color: '#ffffff',
          stroke: '#14181c',
          strokeThickness: 5,
          fontFamily: 'sans-serif',
          fontStyle: 'bold',
          fontSize: '24px',
          resolution: 3,
        })
        .setOrigin(0.5)
      container.add(label)
    }
    return container.setScale(drawing.isOnTown ? 0.62 : 1)
  }
}

function markerPosition({ coord, isOnTown }: MarkerDrawing): {
  x: number
  y: number
} {
  const center = tileCenter(coord)
  return isOnTown ? { x: center.x + 15, y: center.y + 15 } : center
}

function looksAlike(a: MarkerDrawing, b: MarkerDrawing): boolean {
  return a.look === b.look && a.label === b.label && a.isOnTown === b.isOnTown
}

const labelOffsets: Record<MarkerLook, number> = {
  gold: 0,
  wood: 0,
  camp: 10,
  neutral: 0,
  item: 0,
  ownTown: 0,
  enemyTown: 0,
  ownHero: 0,
  enemyHero: 0,
}

type DrawShape = (graphics: Phaser.GameObjects.Graphics) => void

/** Shapes are centred on (0, 0) and fit into one tile. */
const markerShapes: Record<MarkerLook, DrawShape> = {
  gold: (graphics) =>
    graphics
      .lineStyle(3, outline)
      .fillStyle(0xf5c518)
      .fillCircle(0, 0, 21)
      .strokeCircle(0, 0, 21),
  wood: (graphics) => {
    for (const top of [-20, -6, 8]) {
      graphics
        .lineStyle(3, outline)
        .fillStyle(0x9a5b25)
        .fillRoundedRect(-24, top, 48, 13, 6)
        .strokeRoundedRect(-24, top, 48, 13, 6)
    }
  },
  camp: (graphics) =>
    graphics
      .lineStyle(3, outline)
      .fillStyle(0xe8dcc0)
      .fillTriangle(-27, 22, 0, -25, 27, 22)
      .strokeTriangle(-27, 22, 0, -25, 27, 22)
      .fillStyle(outline)
      .fillTriangle(-9, 22, 0, 0, 9, 22),
  neutral: (graphics) => {
    const corners = [
      { x: 0, y: -27 },
      { x: 27, y: 0 },
      { x: 0, y: 27 },
      { x: -27, y: 0 },
    ]
    graphics
      .lineStyle(3, outline)
      .fillStyle(0x8e44ad)
      .fillPoints(corners, true)
      .strokePoints(corners, true, true)
  },
  item: (graphics) =>
    graphics
      .lineStyle(3, outline)
      .fillStyle(0x1cc8c8)
      .fillRoundedRect(-20, -15, 40, 32, 5)
      .strokeRoundedRect(-20, -15, 40, 32, 5)
      .lineBetween(-20, -3, 20, -3)
      .fillStyle(0xffffff)
      .fillRect(-4, -7, 8, 10),
  ownTown: (graphics) => drawTown(graphics, ownColor),
  enemyTown: (graphics) => drawTown(graphics, enemyColor),
  ownHero: (graphics) => drawHero(graphics, ownColor),
  enemyHero: (graphics) => drawHero(graphics, enemyColor),
}

function drawTown(graphics: Phaser.GameObjects.Graphics, color: number): void {
  graphics
    .lineStyle(3, outline)
    .fillStyle(0xf0ead8)
    .fillRect(-24, -8, 48, 34)
    .strokeRect(-24, -8, 48, 34)
    .fillStyle(color)
    .fillTriangle(-30, -8, 0, -30, 30, -8)
    .strokeTriangle(-30, -8, 0, -30, 30, -8)
    .fillRect(-8, 8, 16, 18)
}

function drawHero(graphics: Phaser.GameObjects.Graphics, color: number): void {
  graphics
    .fillStyle(outline)
    .fillCircle(0, 0, 27)
    .fillStyle(0xffffff)
    .fillCircle(0, 0, 25)
    .fillStyle(color)
    .fillCircle(0, 0, 20)
}

/** Solid dots for this turn, hollow ones for later, and a cross at the end. */
function drawRoute(
  graphics: Phaser.GameObjects.Graphics,
  { kind, from, path, reachable }: RouteDrawing,
): void {
  const color = routeColors[kind]
  const points = [from, ...path].map(tileCenter)
  points.slice(1).forEach((point, index) => {
    const start = points[index] ?? point
    const isReachable = index < reachable
    graphics
      .lineStyle(12, outline, isReachable ? 0.7 : 0.35)
      .lineBetween(start.x, start.y, point.x, point.y)
      .lineStyle(6, color, isReachable ? 1 : 0.5)
      .lineBetween(start.x, start.y, point.x, point.y)
  })
  points.slice(1, -1).forEach((point, index) => {
    const isReachable = index < reachable
    graphics
      .fillStyle(outline)
      .fillCircle(point.x, point.y, 11)
      .fillStyle(isReachable ? color : 0x6b7683)
      .fillCircle(point.x, point.y, 8)
  })
  const end = points.at(-1)
  if (end === undefined) return
  const endColor = reachable >= path.length ? color : 0xb3c0cc
  for (const [width, shade] of [
    [14, outline],
    [7, endColor],
  ] as const) {
    graphics
      .lineStyle(width, shade)
      .lineBetween(end.x - 13, end.y - 13, end.x + 13, end.y + 13)
      .lineBetween(end.x - 13, end.y + 13, end.x + 13, end.y - 13)
  }
}
