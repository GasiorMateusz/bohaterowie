import {
  createButton,
  createElement,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import { createNotices, type Notices } from '../match-status/index.js'
import {
  createBattleActionIcon,
  type BattleActionIcon,
} from './battle-action-icons.js'
import {
  createBattleDetails,
  describeUnitDetails,
  type UnitBattleBalanceOf,
} from './battle-details.js'
import { createBattleLog } from './battle-log.js'
import type { BattleModel } from './battle-view-model.js'
import type { AppState, GameControls } from '../../session/index.js'

/** What the battle bars say and which of their buttons work now. */
export interface BattleBar {
  roundText: string
  /** Null when neither side has a hero, which a battle never has today. */
  levelsText: string | null
  hint: string
  /** Shown when a command could not be sent; null when it can. */
  blockedText: string | null
  canConfirm: boolean
  canCancel: boolean
  canWait: boolean
  canDefend: boolean
  canRetreat: boolean
}

export function describeBattleBar(model: BattleModel): BattleBar {
  const sendable = model.command !== null && model.blockedText === null
  return {
    roundText: `Round ${model.round} · Level ${model.level}`,
    levelsText: levelsOf(model),
    hint: hintOf(model),
    blockedText: model.command === null ? null : model.blockedText,
    canConfirm: sendable,
    canCancel: model.draft !== null || model.attackHexes.length > 0,
    canWait: model.selected !== null && model.status === 'active',
    canDefend: model.selected !== null && model.status === 'active',
    canRetreat: model.selected !== null && model.status === 'active',
  }
}

/** A garrison has no hero, so its side is left out. */
function levelsOf({ heroLevels, viewerSide }: BattleModel): string | null {
  const enemySide = viewerSide === 'attacker' ? 'defender' : 'attacker'
  const texts = [
    { label: 'Your hero', level: heroLevels[viewerSide] },
    { label: 'Enemy hero', level: heroLevels[enemySide] },
  ].flatMap(({ label, level }) =>
    level === undefined ? [] : [`${label}: level ${level}`],
  )
  return texts.length === 0 ? null : texts.join(' · ')
}

function hintOf(model: BattleModel): string {
  if (model.status !== 'active') return 'The battle is over.'
  if (model.selected === null) {
    return model.actableStackIds.length === 0
      ? 'Wait for the other player.'
      : 'Tap one of your stacks to choose it.'
  }
  if (model.attackHexes.length > 0) return 'Tap the hex to strike from.'
  const { draft } = model
  if (draft === null) return 'Tap a hex to move, or an enemy to strike.'
  switch (draft.kind) {
    case 'move':
      return `Move ${draft.path.length} ${draft.path.length === 1 ? 'hex' : 'hexes'}. Tap the hex again to confirm.`
    case 'attack':
      return 'Strike the enemy. Tap it again to confirm.'
    case 'shoot':
      return 'Shoot the enemy. Tap it again to confirm.'
    case 'wait':
      return 'Wait until the next level.'
    case 'defend':
      return 'Defend until the next activation.'
    case 'retreat':
      return 'Retreat: the battle ends. Your hero keeps its units and moves back.'
  }
}

/** An icon-only button; its label is the accessible name and the hover tip. */
function createActionButton(
  label: string,
  icon: BattleActionIcon,
  onPress: () => void,
  className = 'button',
): HTMLButtonElement {
  const button = createButton('', onPress, className)
  button.setAttribute('aria-label', label)
  button.title = label
  button.append(createBattleActionIcon(icon))
  return button
}

export interface BattleHudActions {
  confirm(): void
  cancel(): void
  wait(): void
  defend(): void
  retreat(): void
  closeDetails(): void
}

export interface BattleHud {
  element: HTMLElement
  update(model: BattleModel | null, app: AppState): void
}

/** The bars above and below the battlefield. The board is sized to fit between them. */
export function createBattleHud(
  actions: BattleHudActions,
  controls: Pick<GameControls, 'dismissRejection'>,
  balanceOf: UnitBattleBalanceOf,
): BattleHud {
  const round = createElement('p', { className: 'battle-bar__round' })
  const levels = createElement('p', { className: 'battle-bar__levels' })
  const hint = createElement('p', { className: 'battle-bar__hint' })
  const blocked = createElement('p', { className: 'battle-bar__blocked' })
  const notices: Notices = createNotices(controls)
  const log = createBattleLog()
  const details = createBattleDetails(actions.closeDetails)
  const confirm = createActionButton(
    'Confirm',
    'confirm',
    actions.confirm,
    'button button--primary',
  )
  const cancel = createActionButton('Cancel', 'cancel', actions.cancel)
  const wait = createActionButton('Wait', 'wait', actions.wait)
  const defend = createActionButton('Defend', 'defend', actions.defend)
  const retreat = createActionButton('Retreat', 'retreat', actions.retreat)

  const top = createElement(
    'div',
    { className: 'battle-bar battle-bar--top' },
    [round, levels],
  )
  const bottom = createElement(
    'div',
    { className: 'battle-bar battle-bar--bottom' },
    [
      notices.element,
      hint,
      blocked,
      createElement('div', { className: 'battle-bar__actions' }, [
        wait,
        defend,
        retreat,
        cancel,
        confirm,
      ]),
      log.element,
    ],
  )
  const element = createElement('div', { className: 'battle-hud' }, [
    top,
    details.element,
    bottom,
  ])
  element.hidden = true

  return {
    element,
    update(model, app) {
      element.hidden = model === null
      notices.update(app)
      log.update(model?.logLines ?? null)
      if (model === null) return
      const bar = describeBattleBar(model)
      setText(round, bar.roundText)
      setOptionalText(levels, bar.levelsText)
      setText(hint, bar.hint)
      setOptionalText(blocked, bar.blockedText)
      confirm.disabled = !bar.canConfirm
      cancel.disabled = !bar.canCancel
      wait.disabled = !bar.canWait
      defend.disabled = !bar.canDefend
      details.update(
        model.inspected === null
          ? null
          : describeUnitDetails(model.inspected, model.viewerSide, balanceOf),
      )
    },
  }
}
