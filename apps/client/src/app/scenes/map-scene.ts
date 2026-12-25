import type { PlayerView } from '@heroes/shared'
import Phaser from 'phaser'
import {
  drawMap,
  drawOverlay,
  frameTile,
  keepOnMap,
  MapRenderer,
  panFrame,
  preloadMapAssets,
  tileAtScreen,
  zoomFrame,
  type CameraFrame,
  type Gesture,
  type Lens,
} from '../../features/map/index.js'
import type { AppState, ReadableStore } from '../../session/index.js'
import type { UiController } from '../ui-controller.js'

/** Connects the confirmed view and local choices to the map and its camera. */
export class MapScene extends Phaser.Scene {
  readonly #store: ReadableStore<AppState>
  readonly #ui: UiController
  #renderer: MapRenderer | null = null
  #shownView: PlayerView | null = null
  #framedMatchId: string | null = null
  #mapSize = { width: 0, height: 0 }

  constructor(store: ReadableStore<AppState>, ui: UiController) {
    super('map')
    this.#store = store
    this.#ui = ui
  }

  preload(): void {
    preloadMapAssets(this)
  }

  create(): void {
    this.#renderer = new MapRenderer(this)
    const update = () => this.#update()
    const unsubscribeApp = this.#store.subscribe(update)
    const unsubscribeUi = this.#ui.store.subscribe(update)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribeApp()
      unsubscribeUi()
    })
    this.#keepCenterOnResize()
    this.#update()
  }

  /** Positions of the gesture are in CSS pixels. */
  handleGesture(gesture: Gesture): void {
    if (this.#shownView === null) return
    const lens = this.#lens()
    const frame = this.#readFrame()
    const scale = lens.pixelRatio
    const toDevice = ({ x, y }: { x: number; y: number }) => ({
      x: x * scale,
      y: y * scale,
    })
    switch (gesture.kind) {
      case 'tap': {
        const coord = tileAtScreen(frame, toDevice(gesture.at), lens)
        if (coord === null) this.#ui.clearSelection()
        else this.#ui.tapTile(coord)
        return
      }
      case 'pan':
        this.#applyFrame(
          panFrame(frame, gesture.dx * scale, gesture.dy * scale, lens),
        )
        return
      case 'pinch': {
        const { factor, at, dx, dy } = gesture
        const moved = panFrame(frame, dx * scale, dy * scale, lens)
        this.#applyFrame(zoomFrame(moved, factor, toDevice(at), lens))
      }
    }
  }

  #update(): void {
    const app = this.#store.getState()
    const { view } = app
    // The battle scene takes over the screen while a battle is shown.
    if (view === null || view.battle !== undefined) {
      this.#shownView = null
      this.#renderer?.clear()
      return
    }
    if (view !== this.#shownView) this.#showView(view)
    this.#renderer?.renderOverlay(
      drawOverlay(app, this.#ui.store.getState().interaction),
    )
  }

  #showView(view: PlayerView): void {
    this.#shownView = view
    const drawing = drawMap(view)
    this.#mapSize = drawing.size
    this.#renderer?.render(drawing)

    // Only the start of a match moves the camera; after that, the player does.
    if (view.matchId === this.#framedMatchId) return
    this.#framedMatchId = view.matchId
    this.#applyFrame(frameTile(view.ownPlayer.town.position, this.#lens()))
  }

  #lens(): Lens {
    const { width, height } = this.cameras.main
    return {
      viewport: { width, height },
      pixelRatio: 1 / this.scale.zoom,
      mapSize: this.#mapSize,
    }
  }

  #readFrame(): CameraFrame {
    const { zoom, scrollX, scrollY, width, height } = this.cameras.main
    return {
      zoom,
      center: { x: scrollX + width / 2, y: scrollY + height / 2 },
    }
  }

  #applyFrame({ zoom, center }: CameraFrame): void {
    this.cameras.main.setZoom(zoom).centerOn(center.x, center.y)
  }

  /** Phaser keeps the top left corner, which would shift the visible part. */
  #keepCenterOnResize(): void {
    const camera = this.cameras.main
    const keepCenter = (
      { width, height }: Phaser.Structs.Size,
      _baseSize: Phaser.Structs.Size,
      _displaySize: Phaser.Structs.Size,
      previousWidth: number,
      previousHeight: number,
    ) => {
      camera.scrollX += (previousWidth - width) / 2
      camera.scrollY += (previousHeight - height) / 2
      if (this.#shownView !== null) {
        this.#applyFrame(keepOnMap(this.#readFrame(), this.#lens()))
      }
    }
    this.scale.on(Phaser.Scale.Events.RESIZE, keepCenter)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, keepCenter)
    })
  }
}
