import { createButton, createElement, setText } from '../../ui/index.js'
import type { TurnNotice } from './hud-view-model.js'

export interface TurnNoticeDialog {
  element: HTMLElement
  update(model: TurnNotice | null): void
}

/** Covers the map until the player acknowledges the new turn. */
export function createTurnNotice(acknowledge: () => void): TurnNoticeDialog {
  const title = createElement('h2')
  title.id = 'turn-notice-title'
  const text = createElement('p')
  const ok = createButton('OK', acknowledge, 'button button--primary')
  const element = createElement('div', { className: 'dialog-backdrop' }, [
    createElement('section', { className: 'dialog' }, [title, text, ok]),
  ])
  element.setAttribute('role', 'dialog')
  element.setAttribute('aria-modal', 'true')
  element.setAttribute('aria-labelledby', title.id)

  return {
    element,
    update(model) {
      element.hidden = model === null
      if (model === null) return
      setText(title, model.title)
      setText(text, model.text)
    },
  }
}
