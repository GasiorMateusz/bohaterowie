import type Phaser from 'phaser'
import type { Coord } from '@heroes/shared'
import type { MarkerLook, TileLook } from './map-drawing.js'
import { mountainShapes } from './mountain-shape.js'

interface MapAsset {
  key: string
  url: string
}

/**
 * PNG files per terrain look, in variant order. A look may have several
 * variants (ground, ground_1, ground_2); each tile picks one of them.
 */
const tileFiles: Record<TileLook, string[]> = {
  unknown: ['unknown'],
  ground: ['ground', 'ground_1', 'ground_2'],
  forest: ['forest'],
  obstacle: ['obstacle'],
}

export const markerTextureKeys: Record<MarkerLook, string> = {
  gold: 'marker-gold',
  wood: 'marker-wood',
  camp: 'marker-camp',
  neutral: 'marker-neutral',
  item: 'marker-item',
  ownTown: 'marker-own-town',
  enemyTown: 'marker-enemy-town',
  ownHero: 'marker-own-hero',
  enemyHero: 'marker-enemy-hero',
}

/**
 * Mountain tiles by their shape (see mountain-shape.ts). Shape 0 is the lone
 * mountain, kept as obstacle.png; every other shape is obstacle_<shape>.png.
 */
function mountainFile(shape: number): string {
  return shape === 0 ? 'obstacle' : `obstacle_${shape}`
}

export function mountainTextureKey(shape: number): string {
  return `tile-${mountainFile(shape)}`
}

/** Texture keys of every variant of a terrain look, in variant order. */
export function tileTextureKeys(look: TileLook, mountainShape = 0): string[] {
  if (look === 'obstacle') return [mountainTextureKey(mountainShape)]
  return tileFiles[look].map((file) => `tile-${file}`)
}

/**
 * Picks a variant for a tile from its position, so the same tile always shows
 * the same variant and the map does not change when it is redrawn.
 */
export function tileVariantIndex(coord: Coord, variantCount: number): number {
  const hash =
    (Math.imul(coord.x, 73856093) ^ Math.imul(coord.y, 19349663)) >>> 0
  return hash % variantCount
}

/** The variant a tile shows among the given loaded keys; undefined if none. */
export function pickTileVariant(
  keys: string[],
  coord: Coord,
): string | undefined {
  return keys.length === 0
    ? undefined
    : keys[tileVariantIndex(coord, keys.length)]
}

const mapAssets: MapAsset[] = [
  ...Object.values(tileFiles).flatMap((files) =>
    files.map((file) => ({
      key: `tile-${file}`,
      url: `/assets/tiles/${file}.png`,
    })),
  ),
  ...mountainShapes().map((shape) => ({
    key: mountainTextureKey(shape),
    url: `/assets/tiles/${mountainFile(shape)}.png`,
  })),
  { key: markerTextureKeys.gold, url: '/assets/markers/gold.png' },
  { key: markerTextureKeys.wood, url: '/assets/markers/wood.png' },
  { key: markerTextureKeys.camp, url: '/assets/markers/camp.png' },
  { key: markerTextureKeys.neutral, url: '/assets/markers/neutral.png' },
  { key: markerTextureKeys.item, url: '/assets/markers/item.png' },
  { key: markerTextureKeys.ownTown, url: '/assets/markers/own-town.png' },
  { key: markerTextureKeys.enemyTown, url: '/assets/markers/enemy-town.png' },
  { key: markerTextureKeys.ownHero, url: '/assets/markers/own-hero.png' },
  { key: markerTextureKeys.enemyHero, url: '/assets/markers/enemy-hero.png' },
]

/** Loads optional PNG overrides; missing files fall back to plain shapes. */
export function preloadMapAssets(scene: Phaser.Scene): void {
  for (const { key, url } of mapAssets) {
    scene.load.image(key, url)
  }
}
