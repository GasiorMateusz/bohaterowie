import type { UnitTypeId } from '@heroes/shared'
import {
  createBattleHud,
  createBattleResultModal,
  createCombatModal,
  describeBattle,
  describeBattleResult,
  describeCombat,
} from '../features/battle/index.js'
import {
  createExchangeModal,
  createHeroScreen,
  createSelectionPanel,
  describeExchange,
  describeHeroScreen,
  describeSelection,
} from '../features/heroes/index.js'
import {
  createBottomHud,
  createTopHud,
  createTurnNotice,
  describeBottomHud,
  describeTopHud,
  describeTurnNotice,
} from '../features/hud/index.js'
import { createLobbyScreen } from '../features/lobby/index.js'
import {
  createNotices,
  createStatusDialog,
} from '../features/match-status/index.js'
import { createTownScreen, describeTown } from '../features/settlement/index.js'
import {
  describeActionBlock,
  type AppState,
  type GameControls,
  type ReadableStore,
} from '../session/index.js'
import { createElement } from '../ui/index.js'
import {
  displayBalance,
  displayMatchSettings,
  matchDisplayBalance,
  unitBattleOf,
} from './display-balance.js'
import type { UiController, UiState } from './ui-controller.js'

const unitTypeIds: UnitTypeId[] = Object.keys(displayBalance.units)

/** Builds the HTML layers above the map and keeps them up to date. */
export function mountOverlay(
  parent: HTMLElement,
  store: ReadableStore<AppState>,
  controls: GameControls,
  ui: UiController,
): void {
  const lobby = createLobbyScreen(
    controls,
    window.location.origin + window.location.pathname,
    displayMatchSettings,
  )
  const topHud = createTopHud()
  const mapNotices = createNotices(controls)
  const selection = createSelectionPanel({
    run(action) {
      switch (action.kind) {
        case 'openTown':
          ui.openTown()
          break
        case 'openHero':
          ui.openHero(action.heroId)
          break
        case 'exchange':
          ui.openExchange(action.heroId, action.target)
          break
        case 'assignPoints': {
          const { heroId, damage, defense } = action
          controls.send({
            type: 'hero.assignPoints',
            heroId,
            damage,
            defense,
          })
          break
        }
      }
    },
    close: () => ui.clearSelection(),
  })
  const bottomHud = createBottomHud({
    pressHeroSlot: (heroId) => ui.pressHeroSlot(heroId),
    pressTownShortcut: () => ui.pressTownShortcut(),
    pressReady: () => ui.pressReady(),
    pressSurrender: () => ui.pressSurrender(),
  })
  const townNotices = createNotices(controls)
  const town = createTownScreen(
    {
      showTab: (tab) => ui.showTownTab(tab),
      close: () => ui.closeTown(),
      setRecruitCount: (id, count) => ui.setRecruitCount(id, count),
      send: (command) => void controls.send(command),
      askBuild: (buildingId) => ui.askBuild(buildingId),
      cancelBuild: () => ui.cancelBuild(),
      confirmBuild: () => ui.confirmBuild(),
    },
    [townNotices.element],
  )
  const exchange = createExchangeModal({
    moveUnits: (id, amount) => ui.moveUnits(id, amount),
    moveItem: (id) => ui.moveItem(id),
    approve(command) {
      if (controls.send(command) === 'sent') ui.closeExchange()
    },
    cancel: () => ui.closeExchange(),
  })
  const hero = createHeroScreen({
    equip: (itemId) => ui.equip(itemId),
    unequip: (slot) => ui.unequip(slot),
    close: () => ui.closeHero(),
  })
  const combat = createCombatModal(() => controls.dismissCombat())
  const turnNotice = createTurnNotice(() => ui.acknowledgeTurn())
  const statusDialog = createStatusDialog(controls)
  const battleHud = createBattleHud(
    {
      confirm: () => ui.confirmBattleAction(),
      cancel: () => ui.cancelBattleAction(),
      wait: () => ui.chooseBattleAction('wait'),
      defend: () => ui.chooseBattleAction('defend'),
      retreat: () => ui.chooseBattleAction('retreat'),
      closeDetails: () => ui.closeBattleDetails(),
    },
    controls,
    unitBattleOf,
  )
  const battleResult = createBattleResultModal(() =>
    controls.dismissBattleResult(),
  )

  const screen = createElement('div', { className: 'game-screen' }, [
    createElement('div', { className: 'game-screen__top' }, [
      topHud.element,
      mapNotices.element,
    ]),
    createElement('div', { className: 'game-screen__bottom' }, [
      selection.element,
      bottomHud.element,
    ]),
  ])
  // The world layers give way to the battle while one is shown.
  for (const layer of [
    screen,
    town.element,
    exchange.element,
    hero.element,
    combat.element,
    turnNotice.element,
    lobby.element,
  ]) {
    layer.classList.add('world-layer')
  }

  // Later layers cover earlier ones.
  parent.append(
    screen,
    town.element,
    exchange.element,
    hero.element,
    combat.element,
    turnNotice.element,
    battleHud.element,
    battleResult.element,
    statusDialog.element,
    lobby.element,
  )

  const update = (app: AppState, local: UiState) => {
    const { view } = app
    const block = describeActionBlock(app)
    const matchBalance = matchDisplayBalance(app.room)
    lobby.update(app)
    topHud.update(describeTopHud(app, matchBalance))
    mapNotices.update(app)
    townNotices.update(app)
    selection.update(describeSelection(app, local.interaction, matchBalance))
    bottomHud.update(
      describeBottomHud(
        app,
        local.interaction.selection,
        local.readyConfirmation,
        local.surrenderConfirmation,
        matchBalance,
      ),
    )
    town.update(
      local.town &&
        describeTown(
          app,
          local.town.counts,
          matchBalance,
          local.town.pendingBuild,
        ),
      local.town?.tab ?? 'garrison',
    )
    exchange.update(
      local.exchange &&
        view &&
        describeExchange(local.exchange, view, {
          unitTypeIds,
          inventoryLimit: displayBalance.inventoryLimit,
          artifacts: displayBalance.artifacts,
        }),
      block && { text: block.text, isShown: block.kind !== 'pending' },
    )
    hero.update(
      local.hero === null
        ? null
        : describeHeroScreen(app, local.hero, displayBalance),
    )
    combat.update(describeCombat(app))
    turnNotice.update(describeTurnNotice(app, local.seenTurn, matchBalance))
    const battle = describeBattle(app, local.battle)
    parent.classList.toggle('is-battle', battle !== null)
    battleHud.update(battle, app)
    const [result] = app.battleResults
    battleResult.update(
      result === undefined ? null : describeBattleResult(result),
    )
    statusDialog.update(app)
  }
  const updateAll = () => update(store.getState(), ui.store.getState())
  store.subscribe(updateAll)
  ui.store.subscribe(updateAll)
  updateAll()
}
