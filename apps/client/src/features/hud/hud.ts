import type { HeroId } from '@heroes/shared'
import {
  createButton,
  createElement,
  createKeyedList,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import type {
  BottomHudModel,
  HeroSlotModel,
  TopHudModel,
} from './hud-view-model.js'

export interface TopHud {
  element: HTMLElement
  update(model: TopHudModel | null): void
}

export function createTopHud(): TopHud {
  const resources = createElement('strong')
  const turn = createElement('span')
  const connection = createElement('span')
  const opponent = createElement('span')
  const element = createElement('header', { className: 'top-hud' }, [
    resources,
    turn,
    connection,
    opponent,
  ])
  return {
    element,
    update(model) {
      element.hidden = model === null
      if (model === null) return
      setText(resources, model.resources)
      setText(turn, model.turn)
      setText(connection, model.connection.text)
      connection.classList.toggle('is-problem', model.connection.isProblem)
      setText(opponent, model.opponent.text)
      opponent.classList.toggle('is-problem', model.opponent.isProblem)
    },
  }
}

export interface BottomHud {
  element: HTMLElement
  update(model: BottomHudModel | null): void
}

export function createBottomHud(actions: {
  pressHeroSlot(heroId: HeroId): void
  pressTownShortcut(): void
  pressReady(): void
  pressSurrender(): void
}): BottomHud {
  const message = createElement('p', { className: 'bottom-hud__message' })
  message.setAttribute('role', 'status')
  const heroes = createElement('div', { className: 'bottom-hud__heroes' })
  const updateHeroes = createKeyedList<HeroSlotModel>(heroes, () =>
    createHeroSlot(actions.pressHeroSlot),
  )
  const town = createButton('Town', actions.pressTownShortcut, 'slot')
  const ready = createButton('', actions.pressReady, 'slot slot--ready')
  const surrender = createButton(
    'Exit / Surrender',
    actions.pressSurrender,
    'slot slot--surrender',
  )
  const element = createElement('footer', { className: 'bottom-hud' }, [
    message,
    createElement('div', { className: 'bottom-hud__bar' }, [
      heroes,
      town,
      ready,
      surrender,
    ]),
  ])
  return {
    element,
    update(model) {
      element.hidden = model === null
      if (model === null) return
      setOptionalText(message, model.message)
      updateHeroes(model.heroes)
      town.setAttribute('aria-pressed', String(model.isTownSelected))
      setText(ready, model.ready.label)
      ready.disabled = !model.ready.isEnabled
      ready.classList.toggle('is-asking', model.ready.isAsking)
      setText(surrender, model.surrender.label)
      surrender.disabled = !model.surrender.isEnabled
      surrender.classList.toggle('is-asking', model.surrender.isAsking)
    },
  }
}

function createHeroSlot(press: (heroId: HeroId) => void) {
  let heroId: HeroId = ''
  const name = createElement('span', { className: 'slot__name' })
  const detail = createElement('span', { className: 'slot__detail' })
  const level = createElement('span', { className: 'slot__detail' })
  const experience = createElement('span', { className: 'slot__detail' })
  const element = createButton('', () => press(heroId), 'slot')
  element.append(name, detail, level, experience)
  return {
    element,
    update(model: HeroSlotModel) {
      heroId = model.key
      setText(name, model.name)
      setText(detail, model.detail)
      setOptionalText(level, model.level)
      setOptionalText(experience, model.experience)
      element.classList.toggle('is-inactive', !model.isActive)
      element.setAttribute('aria-pressed', String(model.isSelected))
    },
  }
}
