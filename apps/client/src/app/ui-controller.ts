import type {
  ArmyEndpoint,
  ArtifactSlot,
  BuildingId,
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
import {
  battleTapAt,
  chooseBattleAction,
  describeBattle,
  noBattleSelection,
  tapBattle,
  type AttackTypeOf,
  type BattleSelection,
  type BattleTap,
} from '../features/battle/index.js'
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
  town: {
    tab: TownTab
    counts: RecruitCounts
    /** The building that waits for a confirmation. */
    pendingBuild?: BuildingId
  } | null
  exchange: ExchangeForm | null
  /** The hero whose screen is open. */
  hero: HeroId | null
  readyConfirmation: ReadyConfirmation | null
  surrenderConfirmation: number | null
  /** The last turn whose start notice the player dismissed. */
  seenTurn: number | null
  battle: BattleSelection
}

export const initialUiState: UiState = {
  interaction: noInteraction,
  town: null,
  exchange: null,
  hero: null,
  readyConfirmation: null,
  surrenderConfirmation: null,
  seenTurn: null,
  battle: noBattleSelection,
}

/**
 * A battle selection survives only while its stack may still act. The inspected
 * stack survives while it is on the battlefield, whether or not it may act.
 */
function reconcileBattle(
  selection: BattleSelection,
  app: AppState,
): BattleSelection {
  const battle = app.view?.battle
  if (battle === undefined) return noBattleSelection
  const inspectedStackId = battle.stacks.some(
    ({ id }) => id === selection.inspectedStackId,
  )
    ? selection.inspectedStackId
    : null
  const stackId = selection.stackId
  if (stackId !== null && !battle.canAct.includes(stackId)) {
    return { ...noBattleSelection, inspectedStackId }
  }
  return inspectedStackId === selection.inspectedStackId
    ? selection
    : { ...selection, inspectedStackId }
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
    hero: view.ownPlayer.heroes.some(
      ({ id, status }) => id === ui.hero && status === 'active',
    )
      ? ui.hero
      : null,
    readyConfirmation:
      view.ownPlayer.ready || status.kind !== 'match'
        ? null
        : ui.readyConfirmation,
    surrenderConfirmation:
      status.kind === 'match' ? ui.surrenderConfirmation : null,
    battle: reconcileBattle(ui.battle, app),
  }
  const isUnchanged =
    next.interaction === ui.interaction &&
    next.exchange === ui.exchange &&
    next.hero === ui.hero &&
    next.readyConfirmation === ui.readyConfirmation &&
    next.surrenderConfirmation === ui.surrenderConfirmation &&
    next.battle === ui.battle
  return isUnchanged ? ui : next
}

/** Longest gap between two taps on one hex that still counts as a double tap. */
const doubleTapMs = 400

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
  #lastBattleTap: { x: number; y: number; at: number } | null = null
  readonly #attackTypeOf: AttackTypeOf

  constructor(
    app: ReadableStore<AppState>,
    controls: GameControls,
    attackTypeOf: AttackTypeOf,
  ) {
    this.#app = app
    this.#controls = controls
    this.#attackTypeOf = attackTypeOf
    app.subscribe((state) => this.#follow(state))
    this.#follow(app.getState())
  }

  get store(): ReadableStore<UiState> {
    return this.#store
  }

  tapTile(coord: Coord): void {
    const { interaction, command, plan } = tapTile(
      this.#store.getState().interaction,
      this.#app.getState(),
      coord,
    )
    this.#change({ interaction })
    if (command !== null) this.#controls.send(command)
    if (plan !== null) this.#askForRoute(plan.heroId, plan.target)
  }

  /** The route on screen only ever comes from the server's answer. */
  #askForRoute(heroId: HeroId, target: Coord): void {
    const requestId = this.#controls.requestPreview({
      type: 'hero.previewRoute',
      heroId,
      target,
    })
    const { interaction } = this.#store.getState()
    this.#change({
      interaction:
        requestId === null
          ? { ...interaction, hint: 'The server cannot be reached right now.' }
          : { ...interaction, planning: { requestId, heroId, target } },
    })
    // The answer may already be in the app state, as in a local fake server.
    this.#follow(this.#app.getState())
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
    if (town !== null) {
      this.#change({ town: { tab, counts: town.counts } })
    }
  }

  askBuild(buildingId: BuildingId): void {
    const { town } = this.#store.getState()
    if (town !== null) {
      this.#change({ town: { ...town, pendingBuild: buildingId } })
    }
  }

  cancelBuild(): void {
    const { town } = this.#store.getState()
    if (town !== null) {
      this.#change({ town: { tab: town.tab, counts: town.counts } })
    }
  }

  /** The question stays while the send is refused. */
  confirmBuild(): void {
    const { town } = this.#store.getState()
    const townId = this.#app.getState().view?.ownPlayer.town.id
    if (town?.pendingBuild === undefined || townId === undefined) return
    const buildingId = town.pendingBuild
    const command = { type: 'town.build', townId, buildingId } as const
    if (this.#controls.send(command) !== 'sent') return
    this.cancelBuild()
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

  openHero(heroId: HeroId): void {
    this.#change({ hero: heroId })
  }

  closeHero(): void {
    this.#change({ hero: null })
  }

  equip(itemId: ItemId): void {
    const { hero } = this.#store.getState()
    if (hero !== null) {
      this.#controls.send({ type: 'hero.equip', heroId: hero, itemId })
    }
  }

  unequip(slot: ArtifactSlot): void {
    const { hero } = this.#store.getState()
    if (hero !== null) {
      this.#controls.send({ type: 'hero.unequip', heroId: hero, slot })
    }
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

  /** A tap on the battlefield selects, previews or picks; nothing is sent. */
  tapBattleStack(stackId: string): void {
    this.#tapBattle({ kind: 'stack', stackId })
  }

  /**
   * A second tap on the same hex, soon after the first, confirms the pending
   * action, as a double tap does on the map. Confirm stays available too.
   */
  tapBattleHex(coord: Coord): void {
    const battle = this.#app.getState().view?.battle
    if (battle === undefined) return
    const now = Date.now()
    const previous = this.#lastBattleTap
    this.#lastBattleTap = { x: coord.x, y: coord.y, at: now }
    const isDoubleTap =
      previous !== null &&
      previous.x === coord.x &&
      previous.y === coord.y &&
      now - previous.at <= doubleTapMs
    if (isDoubleTap && this.#store.getState().battle.draft !== null) {
      this.#lastBattleTap = null
      this.confirmBattleAction()
      return
    }
    this.#tapBattle(battleTapAt(battle, coord))
  }

  closeBattleDetails(): void {
    const { battle } = this.#store.getState()
    this.#change({ battle: { ...battle, inspectedStackId: null } })
  }

  chooseBattleAction(kind: 'wait' | 'defend' | 'retreat'): void {
    const { battle } = this.#store.getState()
    this.#change({ battle: chooseBattleAction(battle, kind) })
  }

  cancelBattleAction(): void {
    const { battle } = this.#store.getState()
    this.#change({ battle: { ...battle, draft: null, attackChoice: null } })
  }

  /**
   * Sends the chosen action. The draft stays while the send is refused, so the
   * player can try again; it is cleared once the command is on its way.
   */
  confirmBattleAction(): void {
    const { battle } = this.#store.getState()
    const model = describeBattle(this.#app.getState(), battle)
    if (model === null || model.command === null) return
    if (this.#controls.send(model.command) !== 'sent') return
    this.#change({ battle: { ...battle, draft: null, attackChoice: null } })
  }

  #tapBattle(tap: BattleTap): void {
    const battle = this.#app.getState().view?.battle
    if (battle === undefined) return
    const next = tapBattle(
      battle,
      this.#store.getState().battle,
      tap,
      this.#attackTypeOf,
    )
    this.#change({ battle: next })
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
