import type { ClientCommand } from '@heroes/shared'
import {
  createButton,
  createElement,
  createKeyedList,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import type { ExchangeModel, ExchangeRow } from './exchange-form.js'

export interface ExchangeModal {
  element: HTMLElement
  /** `block` tells why nothing can be sent now. */
  update(
    model: ExchangeModel | null,
    block: { text: string; isShown: boolean } | null,
  ): void
}

export function createExchangeModal(actions: {
  /** A positive amount goes from the left side to the right side. */
  moveUnits(unitTypeId: string, amount: number): void
  moveItem(itemId: string): void
  approve(command: ClientCommand): void
  cancel(): void
}): ExchangeModal {
  let command: ClientCommand | null = null

  const title = createElement('h2', { text: 'Exchange' })
  title.id = 'exchange-title'
  const sourceName = createElement('span')
  const targetName = createElement('span')
  const units = createElement('div')
  const updateUnits = createKeyedList<ExchangeRow>(units, () =>
    createRow(actions.moveUnits),
  )
  const items = createElement('div')
  const updateItems = createKeyedList<ExchangeRow>(items, () =>
    createRow((itemId) => actions.moveItem(itemId)),
  )
  const empty = createElement('p', { text: 'There is nothing to exchange.' })
  const notes = ['notice', 'itemsNote', 'problem', 'block'] as const
  const noteElements = {
    notice: createElement('p', { className: 'hint' }),
    itemsNote: createElement('p', { className: 'muted' }),
    problem: createElement('p', { className: 'hint' }),
    block: createElement('p', { className: 'hint' }),
  }
  noteElements.notice.setAttribute('role', 'alert')
  const approve = createButton(
    'Approve',
    () => {
      if (command !== null) actions.approve(command)
    },
    'button button--primary',
  )
  const element = createElement('div', { className: 'dialog-backdrop' }, [
    createElement('section', { className: 'dialog dialog--wide' }, [
      title,
      createElement('div', { className: 'exchange-row exchange-row--head' }, [
        createElement('span'),
        sourceName,
        createElement('span'),
        targetName,
      ]),
      createElement('div', { className: 'dialog__scroll' }, [
        units,
        items,
        empty,
        ...notes.map((note) => noteElements[note]),
      ]),
      createElement('div', { className: 'button-row' }, [
        createButton('Cancel', actions.cancel),
        approve,
      ]),
    ]),
  ])
  element.setAttribute('role', 'dialog')
  element.setAttribute('aria-modal', 'true')
  element.setAttribute('aria-labelledby', title.id)

  return {
    element,
    update(model, block) {
      element.hidden = model === null
      command = model?.command ?? null
      if (model === null) return
      setText(sourceName, model.sourceName)
      setText(targetName, model.targetName)
      updateUnits(model.units)
      updateItems(model.items)
      empty.hidden = model.units.length + model.items.length > 0
      setOptionalText(noteElements.notice, model.notice)
      setOptionalText(noteElements.itemsNote, model.itemsNote)
      setOptionalText(noteElements.problem, model.problem)
      setOptionalText(
        noteElements.block,
        block?.isShown === true ? block.text : null,
      )
      approve.disabled = command === null || block !== null
    },
  }
}

/** The arrows take from or give to the right side. */
function createRow(move: (key: string, amount: number) => void) {
  let key = ''
  const name = createElement('span', { className: 'exchange-row__name' })
  const source = createElement('span', { className: 'exchange-row__count' })
  const target = createElement('span', { className: 'exchange-row__count' })
  const take = createButton('<', () => move(key, -1), 'button button--icon')
  const give = createButton('>', () => move(key, 1), 'button button--icon')
  const element = createElement('div', { className: 'exchange-row' }, [
    name,
    source,
    createElement('span', { className: 'exchange-row__buttons' }, [take, give]),
    target,
  ])
  return {
    element,
    update(row: ExchangeRow) {
      key = row.key
      setText(name, row.name)
      setText(source, row.source)
      setText(target, row.target)
      take.disabled = !row.canTake
      take.setAttribute('aria-label', `Take ${row.name} back to the left`)
      give.disabled = !row.canGive
      give.setAttribute('aria-label', `Give ${row.name} to the right`)
    },
  }
}
