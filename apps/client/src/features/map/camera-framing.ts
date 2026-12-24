import type { Coord } from '@heroes/shared'

/** Side of a tile in world units; the camera zoom maps it to the screen. */
export const tileSize = 64
/** On screen when a match starts; large enough for a finger. */
const initialTileCssPixels = 48
/** Space beyond the map edges; the HUD covers the top and the bottom. */
const edgeMarginTiles = { horizontal: 0.5, vertical: 2.5 }

export interface Size {
  width: number
  height: number
}

export interface CameraFrame {
  zoom: number
  /** World position in the middle of the screen. */
  center: { x: number; y: number }
}

export function tileCenter({ x, y }: Coord): { x: number; y: number } {
  return { x: (x + 0.5) * tileSize, y: (y + 0.5) * tileSize }
}

/** The view at the start of a match: the focus tile, or the nearest edge. */
export function frameTile(options: {
  focus: Coord
  /** In device pixels. */
  viewport: Size
  pixelRatio: number
  /** In tiles. */
  mapSize: Size
}): CameraFrame {
  const { focus, viewport, pixelRatio, mapSize } = options
  const zoom = (initialTileCssPixels * pixelRatio) / tileSize
  const center = tileCenter(focus)
  return {
    zoom,
    center: {
      x: clampCenter(
        center.x,
        viewport.width / zoom,
        mapSize.width,
        edgeMarginTiles.horizontal,
      ),
      y: clampCenter(
        center.y,
        viewport.height / zoom,
        mapSize.height,
        edgeMarginTiles.vertical,
      ),
    },
  }
}

function clampCenter(
  center: number,
  visible: number,
  tiles: number,
  marginTiles: number,
): number {
  const margin = marginTiles * tileSize
  const minimum = visible / 2 - margin
  const maximum = tiles * tileSize + margin - visible / 2
  if (minimum > maximum) return (tiles * tileSize) / 2
  return Math.min(Math.max(center, minimum), maximum)
}
