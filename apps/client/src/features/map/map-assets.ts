import type Phaser from 'phaser'
import type { MarkerLook, TileLook } from './map-drawing.js'

interface MapAsset {
  key: string
  url: string
}

export const tileTextureKeys: Record<TileLook, string> = {
  unknown: 'tile-unknown',
  ground: 'tile-ground',
  forest: 'tile-forest',
  obstacle: 'tile-obstacle',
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

const mapAssets: MapAsset[] = [
  { key: tileTextureKeys.unknown, url: '/assets/tiles/unknown.png' },
  { key: tileTextureKeys.ground, url: '/assets/tiles/ground.png' },
  { key: tileTextureKeys.forest, url: '/assets/tiles/forest.png' },
  { key: tileTextureKeys.obstacle, url: '/assets/tiles/obstacle.png' },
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
