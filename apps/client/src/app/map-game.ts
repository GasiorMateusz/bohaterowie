import Phaser from 'phaser'
import type { AppState, ReadableStore } from '../session/index.js'
import { MapScene } from './scenes/map-scene.js'

/** More device pixels cost battery without looking sharper on a phone. */
const maxPixelRatio = 3

/**
 * The canvas has one pixel per device pixel and is scaled down by CSS, because
 * Phaser's own RESIZE mode is blurry on high-density screens. Sizes and pointer
 * positions inside Phaser are therefore in device pixels.
 */
export function startMapGame(
  parent: HTMLElement,
  store: ReadableStore<AppState>,
): void {
  const measure = () => {
    const pixelRatio = Math.min(window.devicePixelRatio, maxPixelRatio)
    return {
      width: Math.max(1, Math.round(parent.clientWidth * pixelRatio)),
      height: Math.max(1, Math.round(parent.clientHeight * pixelRatio)),
      zoom: 1 / pixelRatio,
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#17202a',
    scale: { mode: Phaser.Scale.NONE, ...measure() },
    // Phaser assumes pixel art whenever the canvas zoom is not 1.
    render: { pixelArt: false, antialias: true },
    banner: false,
    audio: { noAudio: true },
    scene: [new MapScene(store)],
  })
  new ResizeObserver(() => {
    if (!game.isBooted) return
    const { width, height, zoom } = measure()
    if (zoom !== game.scale.zoom) game.scale.setZoom(zoom)
    if (width !== game.scale.width || height !== game.scale.height) {
      game.scale.resize(width, height)
    }
  }).observe(parent)
}
