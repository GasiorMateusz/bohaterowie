import { attackTypeOf, displayBalance } from './app/display-balance.js'
import { startMapGame } from './app/map-game.js'
import { mountOverlay } from './app/overlay.js'
import { reportUnexpectedErrors } from './app/report-errors.js'
import { UiController } from './app/ui-controller.js'
import {
  createColyseusGateway,
  createLocalSessionStore,
} from './network/index.js'
import { GameClient } from './session/index.js'
import './style.css'

async function start(): Promise<void> {
  const overlay = requireElement('overlay')
  reportUnexpectedErrors(overlay)

  const client = (await createFixtureClient()) ?? createLiveClient()
  const ui = new UiController(client.store, client, attackTypeOf)
  mountOverlay(overlay, client.store, client, ui)
  startMapGame(requireElement('game-container'), client.store, ui)
}

function createLiveClient(): GameClient {
  const client = new GameClient({
    gateway: createColyseusGateway(window.location.origin),
    sessions: createLocalSessionStore(window.localStorage),
    reconnectWindowMs: displayBalance.reconnectWindowMs,
  })
  window.addEventListener('online', () => client.checkConnection())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') client.checkConnection()
  })
  client.start()
  return client
}

/** `?fixture=<name>` shows a prepared state without a server. */
async function createFixtureClient(): Promise<GameClient | null> {
  if (!import.meta.env.DEV) return null
  const name = new URLSearchParams(window.location.search).get('fixture')
  if (name === null) return null
  const { startFixture } = await import('./dev/fixtures.js')
  return startFixture(name)
}

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (element === null) throw new Error(`The page has no element '${id}'`)
  return element
}

void start()
