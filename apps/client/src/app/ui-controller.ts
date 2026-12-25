import type {
  ArmyEndpoint,
  Coord,
  HeroId,
  ItemId,
  UnitTypeId,
} from '@heroes/shared'
import {
  moveItem,
  moveUnits,
  openExchange,
  reconcileExchange,
  type ExchangeForm,
} from '../features/heroes/index.js'
import {
  pressReady,
  readyConfirmationMs,
  type ReadyConfirmation,
} from '../features/hud/index.js'
import {
  noInteraction,
  reconcileInteraction,
  select,
  tapTile,
  type MapInteraction,
} from '../features/map/index.js'
import type { RecruitCounts, TownTab } from '../features/settlement/index.js'
import {
  createStore,
  type AppState,
  type GameControls,
  type ReadableStore,
} from '../session/index.js'

/** Local choices of the player. None of them is confirmed game state. */
export interface UiState {
  interaction: MapInteraction
  town: { tab: TownTab; counts: RecruitCounts } | null
  exchange: ExchangeForm | null
  readyConfirmation: ReadyConfirmation | null
  surrenderConfirmation: number | null
  /** The last turn whose start notice the player dismissed. */
  seenTurn: number | null
}

export const initialUiState: UiState = {
  interaction: noInteraction,
  town: null,
  exchange: null,
  readyConfirmation: null,
  surrenderConfirmation: null,
  seenTurn: null,
}

/** Drops or adapts every local choice that a newer confirmed state affects. */
export function reconcileUi(ui: UiState, app: AppState): UiState {
  const { view, status } = app
  // While reconnecting, open forms stay; they just cannot be sent.
  if (
    view === null ||
    (status.kind !== 'match' && status.kind !== 'reconnecting')
  ) {
    return ui === initialUiState ? ui : initialUiState
  }
  const next: UiState = {
    ...ui,
    interaction: reconcileInteraction(ui.interaction, app),
    exchange: ui.exchange && reconcileExchange(ui.exchange, view),
    readyConfirmation:
      view.ownPlayer.ready || status.kind !== 'match'
        ? null
        : ui.readyConfirmation,
    surrenderConfirmation:
      status.kind === 'match' ? ui.surrenderConfirmation : null,
  }
  const isUnchanged =
    next.interaction === ui.interaction &&
    next.exchange === ui.exchange &&
    next.readyConfirmation === ui.readyConfirmation &&
    next.surrenderConfirmation === ui.surrenderConfirmation
  return isUnchanged ? ui : next
}

/** Handles what the player does; sends commands but never expects a result. */
export class UiController {
  readonly #app: ReadableStore<AppState>
  readonly #controls: GameControls
  readonly #store = createStore<UiState, UiState>(
    (_, next) => next,
    initialUiState,
  )
  #matchId: string | null = null
  #readyTimer: ReturnType<typeof setTimeout> | undefined
  #surrenderTimer: ReturnType<typeof setTimeout> | undefined

  constructor(app: ReadableStore<AppState>, controls: GameControls) {
    this.#app = app
    this.#controls = controls
    app.subscribe((state) => this.#follow(state))
    this.#follow(app.getState())
  }

  get store(): ReadableStore<UiState> {
    return this.#store
  }

  tapTile(coord: Coord): void {
    const { interaction, command } = tapTile(
      this.#store.getState().interaction,
      this.#app.getState(),
      coord,
    )
    this.#change({ interaction })
    if (command !== null) this.#controls.send(command)
  }

  clearSelection(): void {
    this.#change({ interaction: noInteraction })
  }

  /** An inactive hero cannot be selected; the town shows how to get it. */
  pressHeroSlot(heroId: HeroId): void {
    const hero = this.#app
      .getState()
      .view?.ownPlayer.heroes.find(({ id }) => id === heroId)
    if (hero?.status === 'active') {
      this.#change({
        interaction: select({ kind: 'hero', heroId }).interaction,
      })
    } else {
      this.openTown('heroes')
    }
  }

  /** The first press selects the town, the next one opens it. */
  pressTownShortcut(): void {
    const { selection } = this.#store.getState().interaction
    if (selection?.kind === 'town') this.openTown()
    else this.#change({ interaction: select({ kind: 'town' }).interaction })
  }

  openTown(tab: TownTab = 'garrison'): void {
    this.#change({
      interaction: select({ kind: 'town' }).interaction,
      town: { tab, counts: {} },
    })
  }

  showTownTab(tab: TownTab): void {
    const { town } = this.#store.getState()
    if (town !== null) this.#change({ town: { ...town, tab } })
  }

  closeTown(): void {
    this.#change({ town: null })
  }

  acknowledgeTurn(): void {
    const { view } = this.#app.getState()
    if (view !== null) this.#change({ seenTurn: view.turn })
  }

  /** The caller keeps the count between zero and what is affordable. */
  setRecruitCount(unitTypeId: UnitTypeId, count: number): void {
    const { town } = this.#store.getState()
    if (town === null) return
    const counts = { ...town.counts, [unitTypeId]: count }
    this.#change({ town: { ...town, counts } })
  }

  openExchange(heroId: HeroId, target: ArmyEndpoint): void {
    const { view } = this.#app.getState()
    if (view === null) return
    this.#change({ exchange: openExchange(view, heroId, target) })
  }

  moveUnits(unitTypeId: UnitTypeId, amount: number): void {
    const { exchange } = this.#store.getState()
    const { view } = this.#app.getState()
    if (exchange === null || view === null) return
    this.#change({ exchange: moveUnits(exchange, view, unitTypeId, amount) })
  }

  moveItem(itemId: ItemId): void {
    const { exchange } = this.#store.getState()
    if (exchange !== null)
      this.#change({ exchange: moveItem(exchange, itemId) })
  }

  closeExchange(): void {
    this.#change({ exchange: null })
  }

  pressReady(): void {
    const { confirmation, isConfirmed } = pressReady(
      this.#store.getState().readyConfirmation,
      Date.now(),
    )
    this.#change({ readyConfirmation: confirmation })
    clearTimeout(this.#readyTimer)
    if (isConfirmed) {
      this.#controls.send({ type: 'turn.ready' })
      return
    }
    this.#readyTimer = setTimeout(
      () => this.#change({ readyConfirmation: null }),
      readyConfirmationMs,
    )
  }

  pressSurrender(): void {
    const now = Date.now()
    const since = this.#store.getState().surrenderConfirmation
    if (since === null || now - since >= 4_000) {
      this.#change({ surrenderConfirmation: now })
      clearTimeout(this.#surrenderTimer)
      this.#surrenderTimer = setTimeout(
        () => this.#change({ surrenderConfirmation: null }),
        4_000,
      )
      return
    }
    if (now - since < 400) return
    this.#change({ surrenderConfirmation: null })
    clearTimeout(this.#surrenderTimer)
    this.#controls.send({ type: 'match.surrender' })
  }

  #follow(app: AppState): void {
    const matchId = app.view?.matchId ?? null
    const isNewMatch = matchId !== this.#matchId
    this.#matchId = matchId
    const ui = isNewMatch ? initialUiState : this.#store.getState()
    this.#store.dispatch(reconcileUi(ui, app))
  }

  #change(change: Partial<UiState>): void {
    this.#store.dispatch({ ...this.#store.getState(), ...change })
  }
}
