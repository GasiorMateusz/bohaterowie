import type { AppState, GameControls } from '../../session/index.js'
import {
  createButton,
  createElement,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import {
  describeConnectionBanner,
  describeRejection,
} from './match-status-view-model.js'

export interface Notices {
  element: HTMLElement
  update(state: AppState): void
}

/** The connection banner and the last rejection; neither blocks the map. */
export function createNotices(
  controls: Pick<GameControls, 'dismissRejection'>,
): Notices {
  const banner = createElement('p', { className: 'connection-banner' })
  banner.setAttribute('role', 'status')
  const text = createElement('span')
  const code = createElement('code')
  const dismiss = createButton(
    '×',
    () => controls.dismissRejection(),
    'button button--icon',
  )
  dismiss.setAttribute('aria-label', 'Dismiss message')
  const rejection = createElement('div', { className: 'rejection' }, [
    createElement('p', {}, [text, code]),
    dismiss,
  ])
  rejection.setAttribute('role', 'alert')
  const element = createElement('div', { className: 'notices' }, [
    banner,
    rejection,
  ])
  return {
    element,
    update(state) {
      setOptionalText(banner, describeConnectionBanner(state))
      const model = describeRejection(state)
      rejection.hidden = model === null
      if (model === null) return
      setText(text, `${model.text} `)
      setText(code, model.code)
    },
  }
}
