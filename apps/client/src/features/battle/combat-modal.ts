import {
  createButton,
  createElement,
  createTextList,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import type { CombatModel } from './combat-view-model.js'

export interface CombatModal {
  element: HTMLElement
  update(model: CombatModel | null): void
}

/** Blocks everything below it until the player closes it. */
export function createCombatModal(close: () => void): CombatModal {
  const title = createElement('h2')
  title.id = 'combat-title'
  const text = createElement('p')
  const ownLosses = createElement('ul')
  const updateOwnLosses = createTextList(ownLosses, 'li')
  const enemyLosses = createElement('ul')
  const updateEnemyLosses = createTextList(enemyLosses, 'li')
  const ownExperience = createElement('p')
  const unitExperience = createElement('p')
  const enemyExperience = createElement('p')
  const enemy = createElement('div', {}, [
    createElement('h3', { text: 'Enemy losses' }),
    enemyLosses,
    enemyExperience,
  ])
  const button = createButton('', close, 'button button--primary')
  const element = createElement(
    'div',
    { className: 'dialog-backdrop dialog-backdrop--combat' },
    [
      createElement('section', { className: 'dialog' }, [
        title,
        text,
        createElement('div', { className: 'losses' }, [
          createElement('div', {}, [
            createElement('h3', { text: 'Your losses' }),
            ownLosses,
            ownExperience,
            unitExperience,
          ]),
          enemy,
        ]),
        button,
      ]),
    ],
  )
  element.setAttribute('role', 'alertdialog')
  element.setAttribute('aria-modal', 'true')
  element.setAttribute('aria-labelledby', title.id)
  return {
    element,
    update(model) {
      element.hidden = model === null
      if (model === null) return
      setText(title, model.title)
      setText(text, model.text)
      updateOwnLosses(model.ownLosses)
      enemy.hidden = model.enemyLosses === null
      updateEnemyLosses(model.enemyLosses ?? [])
      setOptionalText(ownExperience, model.ownExperience)
      setOptionalText(unitExperience, model.unitExperience)
      setOptionalText(enemyExperience, model.enemyExperience)
      setText(button, model.button)
    },
  }
}
