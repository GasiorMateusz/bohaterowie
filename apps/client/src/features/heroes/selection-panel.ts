import {
  createButton,
  createElement,
  createKeyedList,
  createTextList,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import type { SelectionAction, SelectionModel } from './selection-view-model.js'

export interface SelectionPanel {
  element: HTMLElement
  update(model: SelectionModel | null): void
}

export function createSelectionPanel(actions: {
  run(action: SelectionAction): void
  close(): void
}): SelectionPanel {
  const title = createElement('h2')
  const close = createButton('×', actions.close, 'button button--icon')
  close.setAttribute('aria-label', 'Close details')
  const hint = createElement('p', { className: 'hint' })
  hint.setAttribute('role', 'status')
  const lines = createElement('div', { className: 'selection-panel__lines' })
  const updateLines = createTextList(lines, 'p')
  const buttons = createElement('div', { className: 'button-row' })
  const updateButtons = createKeyedList<SelectionAction>(buttons, () => {
    let current: SelectionAction | null = null
    const element = createButton('', () => {
      if (current !== null) actions.run(current)
    })
    return {
      element,
      update(action) {
        current = action
        setText(element, action.label)
        element.disabled = !action.isEnabled
      },
    }
  })
  const element = createElement('section', { className: 'selection-panel' }, [
    createElement('div', { className: 'title-row' }, [title, close]),
    hint,
    lines,
    buttons,
  ])
  return {
    element,
    update(model) {
      element.hidden = model === null
      if (model === null) return
      setText(title, model.title)
      setOptionalText(hint, model.hint)
      updateLines(model.lines)
      updateButtons(model.actions)
      buttons.hidden = model.actions.length === 0
    },
  }
}
