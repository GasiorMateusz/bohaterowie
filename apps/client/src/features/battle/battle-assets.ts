import type Phaser from 'phaser'
import type { HexMark } from './battle-drawing.js'

/** Texture key of the battle hex tile for each mark. */
export const hexTextureKeys: Record<HexMark, string> = {
  impassable: 'battle-hex-impassable',
  selected: 'battle-hex-selected',
  attackHex: 'battle-hex-attack-hex',
  path: 'battle-hex-path',
  reachable: 'battle-hex-reachable',
  open: 'battle-hex-open',
}

/** Pixel size of one hex tile; the hex fills its width and most of its height. */
export const hexTextureSize = { width: 64, height: 56 }

const hexFiles: ReadonlyArray<readonly [HexMark, string]> = [
  ['impassable', 'impassable'],
  ['selected', 'selected'],
  ['attackHex', 'attack-hex'],
  ['path', 'path'],
  ['reachable', 'reachable'],
  ['open', 'open'],
]

/** Loads the battle hex tiles, which are separate from the world map's tiles. */
export function preloadBattleAssets(scene: Phaser.Scene): void {
  for (const [mark, file] of hexFiles) {
    scene.load.image(hexTextureKeys[mark], `/assets/battle/hexes/${file}.png`)
  }
}
