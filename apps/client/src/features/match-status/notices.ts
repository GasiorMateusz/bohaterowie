import type { AppState, GameControls } from '../../session/index.js'
import {
  createButton,
  createElement,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import {
  describeBattleDrop,
  describeConnectionBanner,
  describeRejection,
} from './match-status-view-model.js'

export interface Notices {
  element: HTMLElement
  update(state: AppState): void
}

/** The connection banner, a dropped attack and the last rejection; none blocks the map. */
export function createNotices(
  controls: Pick<GameControls, 'dismissRejection'>,
): Notices {
  const banner = createElement('p', { className: 'connection-banner' })
  banner.setAttribute('role', 'status')
  const drop = createElement('p', { className: 'battle-drop' })
  drop.setAttribute('role', 'status')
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
    drop,
    rejection,
  ])
  return {
    element,
    update(state) {
      setOptionalText(banner, describeConnectionBanner(state))
      setOptionalText(drop, describeBattleDrop(state))
      const model = describeRejection(state)
      rejection.hidden = model === null
      if (model === null) return
      setText(text, `${model.text} `)
      setText(code, model.code)
    },
  }
}
