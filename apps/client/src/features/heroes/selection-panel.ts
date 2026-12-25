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

/** Starts minimized; each new selection starts minimized again. */
export function createSelectionPanel(actions: {
  run(action: SelectionAction): void
  close(): void
}): SelectionPanel {
  let isExpanded = false
  let shownTitle: string | null = null
  const title = createElement('h2')
  const toggle = createButton(
    '',
    () => {
      isExpanded = !isExpanded
      render()
    },
    'button button--icon',
  )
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
    createElement('div', { className: 'title-row' }, [title, toggle, close]),
    hint,
    lines,
    buttons,
  ])
  let model: SelectionModel | null = null

  function render(): void {
    element.hidden = model === null
    if (model === null) return
    setText(title, model.title)
    toggle.setAttribute('aria-expanded', String(isExpanded))
    toggle.setAttribute(
      'aria-label',
      isExpanded ? 'Minimize details' : 'Expand details',
    )
    setText(toggle, isExpanded ? '▾' : '▴')
    setOptionalText(hint, model.hint)
    lines.hidden = !isExpanded
    updateLines(model.lines)
    updateButtons(model.actions)
    buttons.hidden = !isExpanded || model.actions.length === 0
  }

  return {
    element,
    update(next) {
      model = next
      const nextTitle = next?.title ?? null
      if (nextTitle !== shownTitle) isExpanded = false
      shownTitle = nextTitle
      render()
    },
  }
}
