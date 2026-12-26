import type { BattleEndedMessage } from '@heroes/shared'
import {
  createButton,
  createElement,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import {
  describeExperience,
  describeStacks,
  describeUnitExperience,
} from '../../ui/labels.js'

export interface BattleResultModel {
  title: string
  reason: string | null
  ownLosses: string
  enemyLosses: string
  ownExperience: string | null
  unitExperience: string | null
  enemyExperience: string | null
}

/** Who won, and the losses of both sides, as the battle reported them. */
export function describeBattleResult(
  result: BattleEndedMessage,
): BattleResultModel {
  return {
    title: titleOf(result.winner),
    reason: reasonOf(result.reason),
    ownLosses: describeLosses(result.ownLosses),
    enemyLosses: describeLosses(result.enemyLosses),
    ownExperience: describeExperience(result.ownExperience),
    unitExperience: describeUnitExperience(result.ownUnitExperience),
    enemyExperience: describeExperience(result.enemyExperience),
  }
}

function reasonOf(reason: BattleEndedMessage['reason']): string | null {
  switch (reason) {
    case 'roundLimit':
      return 'The round limit was reached.'
    case 'retreat':
      return 'A hero retreated.'
    case 'annihilation':
      return null
  }
}

function titleOf(winner: BattleEndedMessage['winner']): string {
  switch (winner) {
    case 'attacker':
      return 'The attacker won'
    case 'defender':
      return 'The defender won'
    case null:
      return 'Draw'
  }
}

function describeLosses(losses: BattleEndedMessage['ownLosses']): string {
  return losses.length === 0 ? 'None' : describeStacks(losses)
}

export interface BattleResultModal {
  element: HTMLElement
  update(model: BattleResultModel | null): void
}

/** Covers the battlefield until the player has read the result. */
export function createBattleResultModal(close: () => void): BattleResultModal {
  const title = createElement('h2')
  title.id = 'battle-result-title'
  const reason = createElement('p')
  const ownHeading = createElement('h3', { text: 'Your losses' })
  const ownLosses = createElement('p')
  const enemyHeading = createElement('h3', { text: 'Enemy losses' })
  const enemyLosses = createElement('p')
  const ownExperience = createElement('p')
  const unitExperience = createElement('p')
  const enemyExperience = createElement('p')
  const button = createButton('OK', close, 'button button--primary')
  const element = createElement('div', { className: 'dialog-backdrop' }, [
    createElement('section', { className: 'dialog dialog--battle' }, [
      title,
      reason,
      ownHeading,
      ownLosses,
      ownExperience,
      unitExperience,
      enemyHeading,
      enemyLosses,
      enemyExperience,
      button,
    ]),
  ])
  element.setAttribute('role', 'dialog')
  element.setAttribute('aria-modal', 'true')
  element.setAttribute('aria-labelledby', title.id)
  element.hidden = true

  return {
    element,
    update(model) {
      element.hidden = model === null
      if (model === null) return
      setText(title, model.title)
      setText(reason, model.reason ?? '')
      reason.hidden = model.reason === null
      setText(ownLosses, model.ownLosses)
      setText(enemyLosses, model.enemyLosses)
      setOptionalText(ownExperience, model.ownExperience)
      setOptionalText(unitExperience, model.unitExperience)
      setOptionalText(enemyExperience, model.enemyExperience)
    },
  }
}
