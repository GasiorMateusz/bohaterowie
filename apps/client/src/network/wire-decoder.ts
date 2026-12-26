import type {
  BattleView,
  ClientSynchronizedState,
  MatchResult,
  MatchSettings,
  OwnPlayerView,
  PlayerView,
  PublicRoomState,
  TileView,
  VisibleEnemyView,
  WirePlayerView,
  WireRoomState,
} from '@heroes/shared'

export type WireDecoder = (wire: WireRoomState) => ClientSynchronizedState

/**
 * Maps the live, mutating room state to immutable snapshots. Everything whose
 * JSON did not change keeps its identity, so callers may compare by reference.
 * Use one decoder for each connection. Data that breaks the contract throws.
 */
export function createWireDecoder(): WireDecoder {
  const decodeView = createViewDecoder()
  const settings = createSectionDecoder<MatchSettings>()
  return (wire) => {
    const playerView = decodeView(ownSlot(wire))
    const room: PublicRoomState = {
      ...decodeSeats(wire),
      settings: settings(wire.settings),
      settingsRevision: wire.settingsRevision,
    }
    return playerView === undefined
      ? { public: room }
      : { public: room, playerView }
  }
}

function decodeSeats(
  wire: WireRoomState,
): Pick<PublicRoomState, 'phase' | 'playerCount' | 'seats'> {
  return {
    phase: wire.phase,
    playerCount: wire.playerCount,
    seats: Array.from(wire.seats, ({ seat, connected, ready }) => ({
      seat,
      connected,
      ready,
    })),
  }
}

/** Only the recipient's slot has values; the other one may exist but is empty. */
function ownSlot(wire: WireRoomState): WirePlayerView | undefined {
  const filled = [wire.playerView0, wire.playerView1].filter(
    (slot) => slot?.matchId !== undefined,
  )
  if (filled.length > 1) {
    throw new Error('The room state contains the views of both players')
  }
  return filled[0]
}

function createViewDecoder(): (
  slot: WirePlayerView | undefined,
) => PlayerView | undefined {
  const tiles = createTilesDecoder()
  const ownPlayer = createSectionDecoder<OwnPlayerView>()
  const visibleEnemies = createSectionDecoder<VisibleEnemyView[]>()
  const result = createSectionDecoder<MatchResult>()
  const battle = createSectionDecoder<BattleView>()
  let previous: PlayerView | undefined

  return (slot) => {
    if (slot === undefined) return undefined
    const resultJson = slot.result ?? ''
    const battleJson = slot.battle ?? ''
    const next: PlayerView = {
      matchId: required(slot.matchId, 'matchId'),
      phase: required(slot.phase, 'phase'),
      turn: required(slot.turn, 'turn'),
      week: required(slot.week, 'week'),
      viewVersion: required(slot.viewVersion, 'viewVersion'),
      tiles: tiles(required(slot.tiles, 'tiles')),
      ownPlayer: ownPlayer(required(slot.ownPlayer, 'ownPlayer')),
      visibleEnemies: visibleEnemies(
        required(slot.visibleEnemies, 'visibleEnemies'),
      ),
      ...(resultJson === '' ? {} : { result: result(resultJson) }),
      ...(battleJson === '' ? {} : { battle: battle(battleJson) }),
    }
    if (previous === undefined || !hasSameContent(previous, next)) {
      previous = next
    }
    return previous
  }
}

function hasSameContent(a: PlayerView, b: PlayerView): boolean {
  return (
    a.matchId === b.matchId &&
    a.phase === b.phase &&
    a.turn === b.turn &&
    a.week === b.week &&
    a.viewVersion === b.viewVersion &&
    a.tiles === b.tiles &&
    a.ownPlayer === b.ownPlayer &&
    a.visibleEnemies === b.visibleEnemies &&
    a.result === b.result &&
    a.battle === b.battle
  )
}

function required<T>(value: T | undefined, field: string): T {
  if (value === undefined) {
    throw new Error(`The player view has no '${field}'`)
  }
  return value
}

/** Parses a JSON section again only when its text differs from the last one. */
function createSectionDecoder<T>(): (json: string) => T {
  let last: { json: string; value: T } | undefined
  return (json) => {
    if (last?.json !== json) last = { json, value: JSON.parse(json) }
    return last.value
  }
}

function createTilesDecoder(): (tiles: ArrayLike<string>) => TileView[] {
  let sources: string[] = []
  let decoded: TileView[] = []
  return (wireTiles) => {
    const next = Array.from(wireTiles)
    const isUnchanged =
      next.length === sources.length &&
      next.every((json, index) => json === sources[index])
    if (isUnchanged) return decoded

    decoded = next.map((json, index) => {
      const known = json === sources[index] ? decoded[index] : undefined
      return known ?? JSON.parse(json)
    })
    sources = next
    return decoded
  }
}
