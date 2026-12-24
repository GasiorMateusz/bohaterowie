import { createLobbyScreen } from '../features/lobby/index.js'
import { createMatchStatusOverlay } from '../features/match-status/index.js'
import type { AppState, GameControls, ReadableStore } from '../session/index.js'

/** Builds the HTML layers above the map and keeps them up to date. */
export function mountOverlay(
  parent: HTMLElement,
  store: ReadableStore<AppState>,
  controls: GameControls,
): void {
  const lobby = createLobbyScreen(controls)
  const matchStatus = createMatchStatusOverlay(controls)
  parent.append(matchStatus.banner, matchStatus.dialog, lobby.element)

  const update = (state: AppState) => {
    lobby.update(state)
    matchStatus.update(state)
  }
  store.subscribe(update)
  update(store.getState())
}
