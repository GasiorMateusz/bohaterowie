import Phaser from 'phaser'
import type { AppState, ReadableStore } from '../session/index.js'
import { listenForGestures } from './map-input.js'
import { BattleScene } from './scenes/battle-scene.js'
import { MapScene } from './scenes/map-scene.js'
import type { UiController } from './ui-controller.js'

/** More device pixels cost battery without looking sharper on a phone. */
const maxPixelRatio = 3

/**
 * The canvas has one pixel per device pixel and is scaled down by CSS, because
 * Phaser's own RESIZE mode is blurry on high-density screens. Sizes and
 * positions inside Phaser are therefore in device pixels.
 */
export function startMapGame(
  parent: HTMLElement,
  store: ReadableStore<AppState>,
  ui: UiController,
): void {
  const measure = () => {
    const pixelRatio = Math.min(window.devicePixelRatio, maxPixelRatio)
    return {
      width: Math.max(1, Math.round(parent.clientWidth * pixelRatio)),
      height: Math.max(1, Math.round(parent.clientHeight * pixelRatio)),
      zoom: 1 / pixelRatio,
    }
  }

  const scene = new MapScene(store, ui)
  const battleScene = new BattleScene(store, ui)
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#17202a',
    scale: { mode: Phaser.Scale.NONE, ...measure() },
    // Phaser assumes pixel art whenever the canvas zoom is not 1.
    render: { pixelArt: false, antialias: true },
    // Gestures come from the DOM, where the HUD keeps its touches to itself.
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    banner: false,
    audio: { noAudio: true },
    scene: [scene, battleScene],
  })
  // Each scene draws only what the view asks for, so one of them is always idle.
  listenForGestures(parent, (gesture) => {
    if (store.getState().view?.battle === undefined) {
      scene.handleGesture(gesture)
    } else {
      battleScene.handleGesture(gesture)
    }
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
