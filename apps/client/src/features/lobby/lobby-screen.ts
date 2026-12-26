import type { AppState, GameControls } from '../../session/index.js'
import { createButton, createElement, setText } from '../../ui/index.js'
import { createJoinQr } from './join-qr.js'
import { describeLobby, type SeatRow } from './lobby-view-model.js'
import { createSettingsPanel } from './settings-panel.js'
import { describeSettings, type SettingsConfig } from './settings-view-model.js'

export interface LobbyScreen {
  element: HTMLElement
  update(state: AppState): void
}

export function createLobbyScreen(
  controls: Pick<GameControls, 'send' | 'tryAgain'>,
  joinUrl: string,
  settingsConfig: SettingsConfig,
): LobbyScreen {
  let pressButton = () => {}

  const message = createElement('p', { className: 'lobby__message' })
  message.setAttribute('role', 'status')
  const joinCode = createElement('figure', { className: 'lobby__join' }, [
    createJoinQr(joinUrl),
    createElement('figcaption', {
      text: 'Scan to join from another device',
    }),
  ])
  const seats = createElement('ul', { className: 'lobby__seats' })
  // Outside the panels, so that it is seen on either tab.
  const notice = createElement('p', { className: 'lobby__notice' })
  notice.setAttribute('role', 'status')
  const error = createElement('p', { className: 'lobby__error' })
  error.setAttribute('role', 'alert')
  const button = createButton('', () => pressButton(), 'button button--primary')

  // Which tab is open is local: switching changes nothing on the server.
  const players = createElement('div', { className: 'lobby__panel' }, [
    message,
    joinCode,
    seats,
  ])
  const settings = createSettingsPanel(controls)
  const tabs = [
    { label: 'Players', panel: players },
    { label: 'Settings', panel: settings.element },
  ].map(({ label, panel }) => {
    panel.setAttribute('role', 'tabpanel')
    panel.setAttribute('aria-label', label)
    const tab = createButton(label, () => show(panel), 'tab')
    tab.setAttribute('role', 'tab')
    return { tab, panel }
  })
  const tabList = createElement(
    'div',
    { className: 'tabs' },
    tabs.map(({ tab }) => tab),
  )
  tabList.setAttribute('role', 'tablist')
  let selected: HTMLElement = players
  const show = (next: HTMLElement) => {
    selected = next
    for (const { tab, panel } of tabs) {
      tab.setAttribute('aria-selected', String(panel === selected))
      panel.hidden = panel !== selected
    }
  }
  show(players)

  const element = createElement('section', { className: 'screen lobby' }, [
    createElement('h1', { text: 'Bohaterowie' }),
    tabList,
    players,
    settings.element,
    notice,
    error,
    button,
  ])

  return {
    element,
    update(state) {
      const rows = describeSettings(state, settingsConfig)
      const model = describeLobby(state, rows)
      element.hidden = model === null
      if (model === null) return

      settings.update(rows)
      tabList.hidden = rows.length === 0
      // Without settings, such as after a lost connection, only the status counts.
      if (rows.length === 0 && selected !== players) show(players)

      setText(message, model.message)
      message.classList.toggle('is-busy', model.isBusy)
      joinCode.hidden = !model.showJoinCode
      seats.hidden = model.seats.length === 0
      seats.replaceChildren(...model.seats.map(createSeatRow))
      notice.hidden = model.notice === null
      setText(notice, model.notice ?? '')
      error.hidden = model.error === null
      setText(error, model.error ?? '')

      const action = model.button
      button.hidden = action === null
      if (action === null) return
      setText(button, action.label)
      button.disabled = !action.isEnabled
      pressButton = () => {
        if (action.action === 'tryAgain') controls.tryAgain()
        else {
          const { ready, settingsRevision } = action
          controls.send({ type: 'lobby.ready', ready, settingsRevision })
        }
      }
    },
  }
}

function createSeatRow({ title, status, tone }: SeatRow): HTMLElement {
  return createElement('li', { className: `seat seat--${tone}` }, [
    createElement('span', { className: 'seat__title', text: title }),
    createElement('span', { className: 'seat__status', text: status }),
  ])
}
