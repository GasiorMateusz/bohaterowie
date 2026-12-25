import type { BattleStackView } from '@heroes/shared'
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

/** Unit types that have pixel art; any other type is drawn as a plain disc. */
const unitTypeFiles = ['militia', 'archer', 'knight'] as const

const sideFiles: Record<BattleStackView['side'], string> = {
  attacker: 'attacker',
  defender: 'defender',
}

/** Texture key of a unit's sprite on one side, or null when it has no art. */
export function unitTextureKey(
  unitTypeId: string,
  side: BattleStackView['side'],
): string | null {
  return unitTypeFiles.some((type) => type === unitTypeId)
    ? `battle-unit-${unitTypeId}-${sideFiles[side]}`
    : null
}

/** Loads the battle hex tiles, which are separate from the world map's tiles. */
export function preloadBattleAssets(scene: Phaser.Scene): void {
  for (const [mark, file] of hexFiles) {
    scene.load.image(hexTextureKeys[mark], `/assets/battle/hexes/${file}.png`)
  }
  for (const type of unitTypeFiles) {
    for (const side of Object.keys(sideFiles) as BattleStackView['side'][]) {
      scene.load.image(
        `battle-unit-${type}-${side}`,
        `/assets/battle/units/${type}-${side}.png`,
      )
    }
  }
}
