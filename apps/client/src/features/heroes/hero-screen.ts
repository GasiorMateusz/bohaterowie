import type { ArtifactSlot, ItemId } from '@heroes/shared'
import {
  createButton,
  createElement,
  createKeyedList,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import type { HeroScreenModel } from './hero-view-model.js'

export interface HeroScreen {
  element: HTMLElement
  update(model: HeroScreenModel | null): void
}

type CarriedRow = HeroScreenModel['carried'][number]

export function createHeroScreen(actions: {
  equip(itemId: ItemId): void
  unequip(slot: ArtifactSlot): void
  close(): void
}): HeroScreen {
  const title = createElement('h2')
  title.id = 'hero-screen-title'
  const total = createElement('p')
  const note = createElement('p', { className: 'hint' })
  note.setAttribute('role', 'status')

  const slotCards = new Map<ArtifactSlot, ReturnType<typeof createSlot>>()
  const body = createElement('div', { className: 'hero-body' }, [
    createSilhouette(),
  ])
  const carried = createElement('div')
  const updateCarried = createKeyedList<CarriedRow>(carried, () =>
    createCarriedRow(actions.equip),
  )
  const empty = createElement('p', {
    className: 'muted',
    text: 'Nothing is carried.',
  })
  const element = createElement('div', { className: 'dialog-backdrop' }, [
    createElement('section', { className: 'dialog dialog--wide' }, [
      title,
      createElement('div', { className: 'dialog__scroll' }, [
        body,
        total,
        note,
        createElement('h3', { text: 'Inventory' }),
        carried,
        empty,
      ]),
      createElement('div', { className: 'button-row' }, [
        createButton('Close', actions.close),
      ]),
    ]),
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
      for (const view of model.slots) {
        let card = slotCards.get(view.slot)
        if (card === undefined) {
          card = createSlot(view.slot, actions.unequip)
          slotCards.set(view.slot, card)
          body.append(card.element)
        }
        card.update(view)
      }
      setText(total, `Total: ${model.total}`)
      setOptionalText(note, model.note)
      updateCarried(model.carried)
      empty.hidden = model.carried.length > 0
    },
  }
}

function createSlot(slot: ArtifactSlot, unequip: (slot: ArtifactSlot) => void) {
  const label = createElement('span', { className: 'muted' })
  const name = createElement('strong')
  const detail = createElement('span')
  const button = createButton('Take off', () => unequip(slot))
  const element = createElement(
    'div',
    { className: `hero-slot hero-slot--${slot}` },
    [label, name, detail, button],
  )
  return {
    element,
    update(view: HeroScreenModel['slots'][number]) {
      setText(label, view.name)
      setText(name, view.artifact?.name ?? 'Empty')
      setOptionalText(detail, view.artifact?.detail ?? null)
      button.hidden = view.artifact === null
      button.disabled = !view.canUnequip
      button.setAttribute('aria-label', `Take off ${view.artifact?.name}`)
    },
  }
}

function createCarriedRow(equip: (itemId: ItemId) => void) {
  let key = ''
  const name = createElement('strong')
  const detail = createElement('span')
  const button = createButton('Equip', () => equip(key))
  const element = createElement('div', { className: 'hero-carried' }, [
    createElement('div', {}, [name, detail]),
    button,
  ])
  return {
    element,
    update(row: CarriedRow) {
      key = row.key
      setText(name, row.name)
      setText(detail, row.detail)
      button.disabled = !row.canEquip
      button.setAttribute('aria-label', `Equip ${row.name}`)
    },
  }
}

/** A plain figure behind the six slots. */
function createSilhouette(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 100 200')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'hero-body__figure')
  const figure = document.createElementNS(svg.namespaceURI, 'path')
  figure.setAttribute(
    'd',
    'M50 8a18 18 0 1 1 0 36 18 18 0 0 1 0-36Z M28 50h44l20 64-12 4-14-42v46l6 72H55l-5-60-5 60H28l6-72V76l-14 42-12-4Z',
  )
  svg.append(figure)
  return svg
}
