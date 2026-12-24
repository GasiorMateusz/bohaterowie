import type { Coord } from '@heroes/shared'

/** Side of a tile in world units; the camera zoom maps it to the screen. */
export const tileSize = 64

/** On screen, in CSS pixels. The start size is large enough for a finger. */
const tileCssPixels = { minimum: 20, start: 48, maximum: 96 }
/**
 * How far the map edges may be pulled into the screen, in CSS pixels. The HUD
 * covers the top; the bottom bar and the selection panel cover the bottom.
 */
const edgeMargin = { side: 24, top: 130, bottom: 330 }

export interface Size {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

export interface CameraFrame {
  zoom: number
  /** World position in the middle of the screen. */
  center: Point
}

/** What the camera looks through; positions on it are in device pixels. */
export interface Lens {
  viewport: Size
  /** Device pixels for each CSS pixel. */
  pixelRatio: number
  /** In tiles. */
  mapSize: Size
}

export function tileCenter({ x, y }: Coord): Point {
  return { x: (x + 0.5) * tileSize, y: (y + 0.5) * tileSize }
}

/** The view at the start of a match: the focus tile, or the nearest edge. */
export function frameTile(focus: Coord, lens: Lens): CameraFrame {
  const zoom = (tileCssPixels.start * lens.pixelRatio) / tileSize
  return keepOnMap({ zoom, center: tileCenter(focus) }, lens)
}

/** Moves the map along with a finger that moved by (dx, dy). */
export function panFrame(
  { zoom, center }: CameraFrame,
  dx: number,
  dy: number,
  lens: Lens,
): CameraFrame {
  const moved = { x: center.x - dx / zoom, y: center.y - dy / zoom }
  return keepOnMap({ zoom, center: moved }, lens)
}

/** Zooms while the world point under `anchor` stays where it is. */
export function zoomFrame(
  frame: CameraFrame,
  factor: number,
  anchor: Point,
  lens: Lens,
): CameraFrame {
  const scale = lens.pixelRatio / tileSize
  const zoom = clamp(
    frame.zoom * factor,
    tileCssPixels.minimum * scale,
    tileCssPixels.maximum * scale,
  )
  const fixed = toWorld(frame, anchor, lens)
  const center = {
    x: fixed.x - (anchor.x - lens.viewport.width / 2) / zoom,
    y: fixed.y - (anchor.y - lens.viewport.height / 2) / zoom,
  }
  return keepOnMap({ zoom, center }, lens)
}

/** Null beside the map. */
export function tileAtScreen(
  frame: CameraFrame,
  point: Point,
  lens: Lens,
): Coord | null {
  const world = toWorld(frame, point, lens)
  const x = Math.floor(world.x / tileSize)
  const y = Math.floor(world.y / tileSize)
  const isOnMap =
    x >= 0 && y >= 0 && x < lens.mapSize.width && y < lens.mapSize.height
  return isOnMap ? { x, y } : null
}

/** Keeps the map reachable: it cannot be pushed off the screen. */
export function keepOnMap(
  { zoom, center }: CameraFrame,
  { viewport, pixelRatio, mapSize }: Lens,
): CameraFrame {
  const toWorldUnits = (cssPixels: number) => (cssPixels * pixelRatio) / zoom
  const side = toWorldUnits(edgeMargin.side)
  return {
    zoom,
    center: {
      x: clampCenter(center.x, viewport.width / zoom, mapSize.width, {
        before: side,
        after: side,
      }),
      y: clampCenter(center.y, viewport.height / zoom, mapSize.height, {
        before: toWorldUnits(edgeMargin.top),
        after: toWorldUnits(edgeMargin.bottom),
      }),
    },
  }
}

function toWorld(
  { zoom, center }: CameraFrame,
  point: Point,
  { viewport }: Lens,
): Point {
  return {
    x: center.x + (point.x - viewport.width / 2) / zoom,
    y: center.y + (point.y - viewport.height / 2) / zoom,
  }
}

function clampCenter(
  center: number,
  visible: number,
  tiles: number,
  margin: { before: number; after: number },
): number {
  const minimum = visible / 2 - margin.before
  const maximum = tiles * tileSize + margin.after - visible / 2
  return minimum > maximum
    ? (minimum + maximum) / 2
    : clamp(center, minimum, maximum)
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}
