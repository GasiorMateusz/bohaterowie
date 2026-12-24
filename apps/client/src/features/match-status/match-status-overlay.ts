import type { AppState, GameControls } from '../../session/index.js'
import { createButton, createElement, setText } from '../../ui/index.js'
import {
  describeConnectionBanner,
  describeMatchStatusDialog,
} from './match-status-view-model.js'

export interface MatchStatusOverlay {
  banner: HTMLElement
  dialog: HTMLElement
  update(state: AppState): void
}

export function createMatchStatusOverlay(
  controls: Pick<GameControls, 'returnToLobby' | 'takeSeatBack'>,
): MatchStatusOverlay {
  const banner = createElement('div', { className: 'connection-banner' })
  banner.setAttribute('role', 'status')

  let pressButton = () => {}
  const title = createElement('h2')
  title.id = 'match-status-title'
  const text = createElement('p')
  const button = createButton('', () => pressButton(), 'button button--primary')
  const dialog = createElement('div', { className: 'dialog-backdrop' }, [
    createElement('section', { className: 'dialog' }, [title, text, button]),
  ])
  dialog.setAttribute('role', 'dialog')
  dialog.setAttribute('aria-modal', 'true')
  dialog.setAttribute('aria-labelledby', title.id)

  return {
    banner,
    dialog,
    update(state) {
      const bannerText = describeConnectionBanner(state)
      banner.hidden = bannerText === null
      setText(banner, bannerText ?? '')

      const model = describeMatchStatusDialog(state)
      dialog.hidden = model === null
      if (model === null) return
      setText(title, model.title)
      setText(text, model.text)
      setText(button, model.button.label)
      pressButton = () => controls[model.button.action]()
    },
  }
}
