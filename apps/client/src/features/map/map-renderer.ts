import type Phaser from 'phaser'
import { tileCenter, tileSize } from './camera-framing.js'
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

const outline = 0x14181c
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
  readonly #markers = new Map<string, Marker>()

  constructor(scene: Phaser.Scene) {
    this.#scene = scene
    this.#ground = scene.add.graphics()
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

  clear(): void {
    this.#ground.clear()
    for (const { container } of this.#markers.values()) container.destroy()
    this.#markers.clear()
  }

  #drawTiles(tiles: TileDrawing[]): void {
    const graphics = this.#ground.clear()
    for (const { coord, look, isDimmed } of tiles) {
      const shade = isDimmed ? 'dimmed' : 'visible'
      const left = coord.x * tileSize
      const top = coord.y * tileSize
      const side = tileSize - tileGap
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
    const graphics = this.#scene.add.graphics()
    markerShapes[drawing.look](graphics)
    const container = this.#scene.add.container(0, 0, [graphics])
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
