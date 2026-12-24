import type { AppState, GameControls } from '../../session/index.js'
import {
  createButton,
  createElement,
  createKeyedList,
  setText,
} from '../../ui/index.js'
import { describeMatchStatusDialog } from './match-status-view-model.js'

export interface StatusDialog {
  element: HTMLElement
  update(state: AppState): void
}

export function createStatusDialog(
  controls: Pick<GameControls, 'returnToLobby' | 'takeSeatBack'>,
): StatusDialog {
  let pressButton = () => {}
  const title = createElement('h2')
  title.id = 'match-status-title'
  const text = createElement('p')
  const scores = createElement('dl', { className: 'scores' })
  const updateScores = createKeyedList<{
    key: string
    name: string
    score: string
  }>(scores, () => {
    const name = createElement('dt')
    const score = createElement('dd')
    return {
      element: createElement('div', {}, [name, score]),
      update(row) {
        setText(name, row.name)
        setText(score, row.score)
      },
    }
  })
  const button = createButton('', () => pressButton(), 'button button--primary')
  const element = createElement(
    'div',
    { className: 'dialog-backdrop dialog-backdrop--status' },
    [
      createElement('section', { className: 'dialog' }, [
        title,
        text,
        scores,
        button,
      ]),
    ],
  )
  element.setAttribute('role', 'dialog')
  element.setAttribute('aria-modal', 'true')
  element.setAttribute('aria-labelledby', title.id)

  return {
    element,
    update(state) {
      const model = describeMatchStatusDialog(state)
      element.hidden = model === null
      if (model === null) return
      setText(title, model.title)
      setText(text, model.text)
      scores.hidden = model.scores.length === 0
      updateScores(model.scores.map((row) => ({ key: row.name, ...row })))
      setText(button, model.button.label)
      pressButton = () => controls[model.button.action]()
    },
  }
}
