import Phaser from 'phaser'
import {
  describeBattle,
  drawBattle,
  fitHexLayout,
  type BattleDrawing,
  type HexMark,
  type HexLayout,
  type StackDrawing,
} from '../../features/battle/index.js'
import type { Gesture } from '../../features/map/index.js'
import type { AppState, ReadableStore } from '../../session/index.js'
import type { UiController } from '../ui-controller.js'

/**
 * CSS pixels that the battle HUD covers above and below the board. They match
 * the battle bars in style.css, so that the board never lies under them.
 */
const topInsetCss = 84
const bottomInsetCss = 200

const hexFill: Record<HexMark, number> = {
  impassable: 0x2b2f36,
  selected: 0xf2c14e,
  attackHex: 0x9b6b2b,
  path: 0x7aa2d6,
  reachable: 0x4d7c5f,
  open: 0x3a4a5c,
}
const sideFill = { attacker: 0x3f8fd2, defender: 0xc4553c } as const
const hexEdge = 0x17202a
const actableEdge = 0xffffff
const targetEdge = 0xff5c5c
const selectedEdge = 0xf2c14e
const defendingEdge = 0x9fe3c4

/**
 * Draws the battlefield of the viewer's battle and turns taps into hex taps.
 * It paints what `drawBattle` describes and decides nothing about the rules.
 */
export class BattleScene extends Phaser.Scene {
  readonly #store: ReadableStore<AppState>
  readonly #ui: UiController
  #graphics: Phaser.GameObjects.Graphics | null = null
  #labels: Phaser.GameObjects.Text[] = []
  /** The layout of the last drawing, in device pixels. */
  #layout: { hex: HexLayout; size: number; offsetY: number } | null = null

  constructor(store: ReadableStore<AppState>, ui: UiController) {
    super({ key: 'battle', active: true })
    this.#store = store
    this.#ui = ui
  }

  create(): void {
    this.#graphics = this.add.graphics()
    const update = () => this.#update()
    const unsubscribeApp = this.#store.subscribe(update)
    const unsubscribeUi = this.#ui.store.subscribe(update)
    this.scale.on(Phaser.Scale.Events.RESIZE, update)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribeApp()
      unsubscribeUi()
      this.scale.off(Phaser.Scale.Events.RESIZE, update)
    })
    this.#update()
  }

  /** Positions of the gesture are in CSS pixels. */
  handleGesture(gesture: Gesture): void {
    if (gesture.kind !== 'tap' || this.#layout === null) return
    const ratio = 1 / this.scale.zoom
    const { hex, size, offsetY } = this.#layout
    const point = {
      x: gesture.at.x * ratio,
      y: gesture.at.y * ratio - offsetY,
    }
    const coord = hex.toHex(point, size)
    if (coord !== null) this.#ui.tapBattleHex(coord)
  }

  #update(): void {
    const app = this.#store.getState()
    const battle = app.view?.battle
    const model =
      battle === undefined
        ? null
        : describeBattle(app, this.#ui.store.getState().battle)
    if (battle === undefined || model === null) {
      this.#clear()
      return
    }
    const ratio = 1 / this.scale.zoom
    const top = topInsetCss * ratio
    const bottom = bottomInsetCss * ratio
    const width = this.cameras.main.width
    const height = this.cameras.main.height - top - bottom
    const hex = fitHexLayout(battle.battlefield.size, { width, height })
    this.#layout = { hex, size: battle.battlefield.size, offsetY: top }
    this.#paint(drawBattle(battle, model), hex, top)
  }

  #paint(drawing: BattleDrawing, hex: HexLayout, offsetY: number): void {
    const graphics = this.#graphics
    if (graphics === null) return
    graphics.clear()
    this.#clearLabels()

    const place = (coord: { x: number; y: number }) => {
      const center = hex.toPixel(coord)
      return { x: center.x, y: center.y + offsetY }
    }
    for (const cell of drawing.hexes) {
      const corners = hex.corners(cell.coord).map(({ x, y }) => ({
        x,
        y: y + offsetY,
      }))
      graphics.fillStyle(hexFill[cell.mark], 1)
      graphics.lineStyle(Math.max(1, hex.radius * 0.06), hexEdge, 1)
      graphics.beginPath()
      corners.forEach(({ x, y }, index) =>
        index === 0 ? graphics.moveTo(x, y) : graphics.lineTo(x, y),
      )
      graphics.closePath()
      graphics.fillPath()
      graphics.strokePath()
    }
    for (const stack of drawing.stacks) {
      this.#paintStack(graphics, stack, place(stack.position), hex.radius)
    }
  }

  #paintStack(
    graphics: Phaser.GameObjects.Graphics,
    stack: StackDrawing,
    center: { x: number; y: number },
    radius: number,
  ): void {
    const unit = radius * 0.62
    const alpha = stack.hasActed ? 0.45 : 1
    graphics.fillStyle(sideFill[stack.side], alpha)
    graphics.fillCircle(center.x, center.y, unit)
    if (stack.actable) {
      graphics.lineStyle(Math.max(2, radius * 0.1), actableEdge, 1)
      graphics.strokeCircle(center.x, center.y, unit + radius * 0.1)
    }
    if (stack.targetable) {
      graphics.lineStyle(Math.max(2, radius * 0.1), targetEdge, 1)
      graphics.strokeCircle(center.x, center.y, unit + radius * 0.2)
    }
    if (stack.selected) {
      graphics.lineStyle(Math.max(2, radius * 0.12), selectedEdge, 1)
      graphics.strokeCircle(center.x, center.y, unit + radius * 0.3)
    }
    if (stack.isDefending) {
      graphics.lineStyle(Math.max(2, radius * 0.1), defendingEdge, 1)
      graphics.strokeRect(
        center.x - unit * 1.1,
        center.y - unit * 1.1,
        unit * 2.2,
        unit * 2.2,
      )
    }
    const label = this.add
      .text(center.x, center.y, String(stack.count), {
        fontFamily: 'system-ui, sans-serif',
        fontSize: `${Math.round(radius * 0.6)}px`,
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
    this.#labels.push(label)
  }

  #clear(): void {
    this.#layout = null
    this.#graphics?.clear()
    this.#clearLabels()
  }

  #clearLabels(): void {
    for (const label of this.#labels) label.destroy()
    this.#labels = []
  }
}
