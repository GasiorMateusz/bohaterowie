import type { AppState, GameControls } from '../../session/index.js'
import { createButton, createElement, setText } from '../../ui/index.js'
import { createJoinQr } from './join-qr.js'
import { describeLobby, type SeatRow } from './lobby-view-model.js'

export interface LobbyScreen {
  element: HTMLElement
  update(state: AppState): void
}

export function createLobbyScreen(
  controls: Pick<GameControls, 'send' | 'tryAgain'>,
  joinUrl: string,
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
  const error = createElement('p', { className: 'lobby__error' })
  error.setAttribute('role', 'alert')
  const button = createButton('', () => pressButton(), 'button button--primary')
  const element = createElement('section', { className: 'screen lobby' }, [
    createElement('h1', { text: 'Bohaterowie' }),
    message,
    joinCode,
    seats,
    error,
    button,
  ])

  return {
    element,
    update(state) {
      const model = describeLobby(state)
      element.hidden = model === null
      if (model === null) return

      setText(message, model.message)
      message.classList.toggle('is-busy', model.isBusy)
      joinCode.hidden = !model.showJoinCode
      seats.hidden = model.seats.length === 0
      seats.replaceChildren(...model.seats.map(createSeatRow))
      error.hidden = model.error === null
      setText(error, model.error ?? '')

      const action = model.button
      button.hidden = action === null
      if (action === null) return
      setText(button, action.label)
      button.disabled = !action.isEnabled
      pressButton = () => {
        if (action.action === 'tryAgain') controls.tryAgain()
        else controls.send({ type: 'lobby.ready', ready: action.ready })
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
