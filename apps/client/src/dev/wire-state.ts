import type {
  PlayerView,
  PublicRoomState,
  SeatIndex,
  WirePlayerView,
  WireRoomState,
} from '@heroes/shared'

/** Encodes a view the way the server does; see WireRoomState. */
export function encodeView(view: PlayerView): WirePlayerView {
  return {
    matchId: view.matchId,
    phase: view.phase,
    turn: view.turn,
    week: view.week,
    viewVersion: view.viewVersion,
    tiles: view.tiles.map((tile) => JSON.stringify(tile)),
    ownPlayer: JSON.stringify(view.ownPlayer),
    visibleEnemies: JSON.stringify(view.visibleEnemies),
    result: view.result === undefined ? '' : JSON.stringify(view.result),
    battle: view.battle === undefined ? '' : JSON.stringify(view.battle),
  }
}

export function encodeState(
  room: PublicRoomState,
  own?: { seat: SeatIndex; view: PlayerView },
): WireRoomState {
  const wire = { ...room, settings: JSON.stringify(room.settings) }
  if (own === undefined) return wire
  const views = [{}, {}]
  views[own.seat] = encodeView(own.view)
  const [playerView0 = {}, playerView1 = {}] = views
  return { ...wire, playerView0, playerView1 }
}
