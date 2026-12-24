import type { PlayerView } from '@heroes/shared'
import Phaser from 'phaser'
import { drawMap, frameTile, MapRenderer } from '../../features/map/index.js'
import type { AppState, ReadableStore } from '../../session/index.js'

/** Connects the confirmed view to the map renderer and owns the camera. */
export class MapScene extends Phaser.Scene {
  readonly #store: ReadableStore<AppState>
  #renderer: MapRenderer | null = null
  #shownView: PlayerView | null = null
  #framedMatchId: string | null = null

  constructor(store: ReadableStore<AppState>) {
    super('map')
    this.#store = store
  }

  create(): void {
    this.#renderer = new MapRenderer(this)
    const unsubscribe = this.#store.subscribe(({ view }) => this.#show(view))
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe)
    this.#keepCenterOnResize()
    this.#show(this.#store.getState().view)
  }

  #show(view: PlayerView | null): void {
    if (view === this.#shownView) return
    this.#shownView = view
    if (view === null) {
      this.#renderer?.clear()
      return
    }
    const drawing = drawMap(view)
    this.#renderer?.render(drawing)

    // Only the start of a match moves the camera; after that, the player does.
    if (view.matchId === this.#framedMatchId) return
    this.#framedMatchId = view.matchId
    const camera = this.cameras.main
    const { zoom, center } = frameTile({
      focus: view.ownPlayer.town.position,
      viewport: { width: camera.width, height: camera.height },
      pixelRatio: 1 / this.scale.zoom,
      mapSize: drawing.size,
    })
    camera.setZoom(zoom).centerOn(center.x, center.y)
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
    }
    this.scale.on(Phaser.Scale.Events.RESIZE, keepCenter)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, keepCenter)
    })
  }
}
