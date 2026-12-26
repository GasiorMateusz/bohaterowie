import type { BuildingId, ClientCommand, UnitTypeId } from '@heroes/shared'
import {
  createButton,
  createElement,
  createKeyedList,
  setOptionalText,
  setText,
} from '../../ui/index.js'
import type {
  BuildingRow,
  RecruitRow,
  TownHeroRow,
  TownModel,
  TownTab,
} from './town-view-model.js'

export interface TownScreen {
  element: HTMLElement
  update(model: TownModel | null, tab: TownTab): void
}

const tabs: { tab: TownTab; label: string }[] = [
  { tab: 'garrison', label: 'Garrison' },
  { tab: 'recruitment', label: 'Recruitment' },
  { tab: 'heroes', label: 'Heroes' },
]

interface BuildActions {
  askBuild(buildingId: BuildingId): void
  cancelBuild(): void
  confirmBuild(): void
}

export function createTownScreen(
  actions: {
    showTab(tab: TownTab): void
    close(): void
    setRecruitCount(unitTypeId: UnitTypeId, count: number): void
    send(command: ClientCommand): void
  } & BuildActions,
  /** Messages that must stay visible above this full screen. */
  notices: readonly HTMLElement[],
): TownScreen {
  const resources = createElement('strong', { className: 'town__resources' })
  const block = createElement('p', { className: 'hint' })
  const close = createButton('Close', actions.close)

  const garrisonEmpty = createElement('p', { text: 'The garrison is empty.' })
  const garrisonRows = createElement('div')
  const updateGarrison = createKeyedList<TownModel['garrison'][number]>(
    garrisonRows,
    () => {
      const name = createElement('span')
      const count = createElement('strong')
      return {
        element: createElement('div', { className: 'town-row' }, [name, count]),
        update(row) {
          setText(name, row.name)
          setText(count, row.count)
        },
      }
    },
  )
  const buildNotice = createElement('p', { className: 'hint' })
  const townhall = createBuildingPart(actions)
  const recruitment = createElement('div')
  const updateRecruits = createKeyedList<RecruitRow>(recruitment, () =>
    createRecruitRow(actions),
  )
  const heroes = createElement('div')
  const updateHeroes = createKeyedList<TownHeroRow>(heroes, () =>
    createHeroRow(actions),
  )
  const panels: Record<TownTab, HTMLElement> = {
    garrison: createElement('div', {}, [
      garrisonRows,
      garrisonEmpty,
      createElement('p', {
        className: 'muted',
        text: 'To move units, select a hero that stands on the town.',
      }),
    ]),
    recruitment: createElement('div', {}, [
      buildNotice,
      createElement('section', { className: 'town-card' }, [
        createElement('strong', { text: 'Townhall' }),
        townhall.element,
      ]),
      recruitment,
      createElement('p', {
        className: 'muted',
        text: 'Bought units join the garrison.',
      }),
    ]),
    heroes,
  }

  const tabButtons = tabs.map(({ tab, label }) => {
    const button = createButton(label, () => actions.showTab(tab), 'tab')
    button.setAttribute('role', 'tab')
    panels[tab].setAttribute('role', 'tabpanel')
    panels[tab].setAttribute('aria-label', label)
    return { tab, button }
  })
  const tabList = createElement(
    'div',
    { className: 'tabs' },
    tabButtons.map(({ button }) => button),
  )
  tabList.setAttribute('role', 'tablist')

  const element = createElement('section', { className: 'screen town' }, [
    createElement('div', { className: 'title-row' }, [
      createElement('h2', { text: 'Your town' }),
      close,
    ]),
    resources,
    tabList,
    ...notices,
    block,
    createElement('div', { className: 'town__content' }, Object.values(panels)),
  ])
  element.setAttribute('role', 'dialog')
  element.setAttribute('aria-modal', 'true')
  element.setAttribute('aria-label', 'Your town')

  return {
    element,
    update(model, current) {
      element.hidden = model === null
      if (model === null) return
      setText(resources, model.resources)
      setOptionalText(block, model.block)
      for (const { tab, button } of tabButtons) {
        button.setAttribute('aria-selected', String(tab === current))
        panels[tab].hidden = tab !== current
      }
      updateGarrison(model.garrison)
      garrisonEmpty.hidden = model.garrison.length > 0
      setText(buildNotice, model.buildNotice)
      townhall.update(model.townhall)
      updateRecruits(model.recruits)
      updateHeroes(model.heroes)
    },
  }
}

/**
 * Build turns into Cancel and Confirm. Cancel takes the place of Build, so a
 * double tap cancels instead of buying.
 */
function createBuildingPart(actions: BuildActions) {
  let row: BuildingRow | null = null
  const status = createElement('p', { className: 'muted' })
  const offer = createElement('p', { className: 'muted' })
  const reason = createElement('p', { className: 'hint' })
  const build = createButton('', () => {
    if (row !== null) actions.askBuild(row.key)
  })
  const cancel = createButton('Cancel', () => actions.cancelBuild())
  const confirm = createButton(
    'Confirm',
    () => actions.confirmBuild(),
    'button button--primary',
  )
  return {
    element: createElement('div', { className: 'building' }, [
      status,
      offer,
      reason,
      createElement('div', { className: 'building__buttons' }, [
        build,
        cancel,
        confirm,
      ]),
    ]),
    update(model: BuildingRow) {
      row = model
      setText(status, model.status)
      setText(offer, model.offer)
      setOptionalText(reason, model.reason)
      build.hidden = model.label === null || model.isAsking
      build.disabled = model.command === null
      setText(build, model.label ?? '')
      cancel.hidden = !model.isAsking
      confirm.hidden = !model.isAsking
      confirm.disabled = model.command === null
    },
  }
}

function createRecruitRow(
  actions: BuildActions & {
    setRecruitCount(unitTypeId: UnitTypeId, count: number): void
    send(command: ClientCommand): void
  },
) {
  let row: RecruitRow | null = null
  const change = (next: (row: RecruitRow) => number) => () => {
    if (row !== null) actions.setRecruitCount(row.key, next(row))
  }
  const name = createElement('strong')
  const details = createElement('p', { className: 'muted' })
  const less = createButton(
    '<',
    change(({ count }) => count - 1),
    'button button--icon',
  )
  const count = createElement('output', { className: 'recruit__count' })
  const more = createButton(
    '>',
    change((current) => current.count + 1),
    'button button--icon',
  )
  const all = createButton(
    'Max',
    change(({ maximum }) => maximum),
  )
  const buy = createButton(
    'Recruit',
    () => {
      if (row === null || row.command === null) return
      actions.send(row.command)
      actions.setRecruitCount(row.key, 0)
    },
    'button button--primary',
  )
  const total = createElement('p', { className: 'recruit__total' })
  const building = createBuildingPart(actions)
  return {
    element: createElement('section', { className: 'town-card' }, [
      name,
      details,
      createElement('div', { className: 'button-row' }, [
        less,
        count,
        more,
        all,
        buy,
      ]),
      total,
      building.element,
    ]),
    update(model: RecruitRow) {
      row = model
      setText(name, model.name)
      setText(details, model.details)
      setText(count, String(model.count))
      less.disabled = model.count === 0
      less.setAttribute('aria-label', `Fewer ${model.name}`)
      more.disabled = model.count >= model.maximum
      more.setAttribute('aria-label', `More ${model.name}`)
      all.disabled = model.count >= model.maximum
      buy.disabled = model.command === null
      setText(total, model.total === '' ? '' : `Total: ${model.total}`)
      building.update(model.building)
    },
  }
}

function createHeroRow(actions: { send(command: ClientCommand): void }) {
  let command: ClientCommand | null = null
  const name = createElement('strong')
  const status = createElement('p', { className: 'muted' })
  const reason = createElement('p', { className: 'hint' })
  const button = createButton(
    '',
    () => {
      if (command !== null) actions.send(command)
    },
    'button button--primary',
  )
  return {
    element: createElement('section', { className: 'town-card' }, [
      name,
      status,
      reason,
      button,
    ]),
    update(row: TownHeroRow) {
      setText(name, row.name)
      setText(status, row.status)
      setOptionalText(reason, row.reason)
      command = row.button?.command ?? null
      button.hidden = row.button === null
      button.disabled = command === null
      setText(button, row.button?.label ?? '')
    },
  }
}
