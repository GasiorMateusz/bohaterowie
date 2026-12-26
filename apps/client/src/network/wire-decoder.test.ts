import type { BattleView, PublicRoomState } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { displayMatchSettings } from '../app/display-balance.js'
import { createFixtureView } from '../dev/fixture-view.js'
import { encodeState, encodeView } from '../dev/wire-state.js'
import { createWireDecoder } from './wire-decoder.js'

const lobby: PublicRoomState = {
  phase: 'lobby',
  playerCount: 1,
  seats: [{ seat: 0, connected: true, ready: false }],
  settings: displayMatchSettings.defaults,
  settingsRevision: 2,
}
const active: PublicRoomState = { ...lobby, phase: 'active' }
const view = createFixtureView()

describe('wire decoder', () => {
  it('has no player view before a match', () => {
    const decode = createWireDecoder()

    expect(decode(encodeState(lobby))).toEqual({ public: lobby })
    // The server may already hold both slots, but without any values.
    expect(
      decode({ ...encodeState(lobby), playerView0: {}, playerView1: {} }),
    ).toEqual({ public: lobby })
  })

  it('keeps unchanged settings and reads changed ones', () => {
    const decode = createWireDecoder()
    const first = decode(encodeState(lobby)).public.settings
    expect(decode(encodeState(lobby)).public.settings).toBe(first)

    const settings = { ...lobby.settings, mapSize: 28 }
    expect(decode(encodeState({ ...lobby, settings })).public.settings).toEqual(
      settings,
    )
  })

  it.each([0, 1] as const)('reads the own view from slot %i', (seat) => {
    const decode = createWireDecoder()

    expect(decode(encodeState(active, { seat, view }))).toEqual({
      public: active,
      playerView: view,
    })
  })

  it('reads the result once the match has one', () => {
    const decode = createWireDecoder()
    const result = {
      winnerId: null,
      reason: 'turn_limit',
      scoreByPlayer: { 'player-1': 40, 'player-2': 40 },
    } as const
    const before = decode(encodeState(active, { seat: 0, view }))
    const after = decode(
      encodeState(active, { seat: 0, view: { ...view, result } }),
    )

    expect(before.playerView).not.toHaveProperty('result')
    expect(after.playerView?.result).toEqual(result)
  })

  it('reads the battle while one is running and drops it afterwards', () => {
    const decode = createWireDecoder()
    const battle: BattleView = {
      battleId: 'b1',
      round: 1,
      level: 2,
      status: 'active',
      viewerSide: 'attacker',
      log: [],
      heroLevels: {},
      battlefield: { size: 8, impassable: [] },
      stacks: [],
      canAct: [],
      pendingOpponentStackIds: [],
      legal: {},
    }
    const during = decode(
      encodeState(active, { seat: 0, view: { ...view, battle } }),
    )
    const after = decode(encodeState(active, { seat: 0, view }))

    expect(during.playerView?.battle).toEqual(battle)
    expect(after.playerView).not.toHaveProperty('battle')
  })

  it('returns snapshots that later changes of the live state do not touch', () => {
    const decode = createWireDecoder()
    const seat = { seat: 0 as const, connected: true, ready: false }
    const slot = encodeView(view)
    const live = { ...encodeState(active), seats: [seat], playerView0: slot }
    const first = decode(live)

    seat.ready = true
    slot.viewVersion = 13
    slot.ownPlayer = JSON.stringify({ ...view.ownPlayer, ready: true })
    const second = decode(live)

    expect(first.public.seats[0]?.ready).toBe(false)
    expect(first.playerView).toEqual(view)
    expect(second.public.seats[0]?.ready).toBe(true)
    expect(second.playerView?.viewVersion).toBe(13)
    expect(second.playerView?.ownPlayer.ready).toBe(true)
  })

  it('keeps the identity of everything that did not change', () => {
    const decode = createWireDecoder()
    const state = encodeState(active, { seat: 0, view })
    const first = decode(state).playerView
    expect(decode(state).playerView).toBe(first)

    const changedTile = {
      coord: { x: 0, y: 0 },
      visibility: 'unknown',
    } as const
    const tiles = [changedTile, ...view.tiles.slice(1)]
    const second = decode(
      encodeState(active, { seat: 0, view: { ...view, tiles } }),
    ).playerView

    expect(second?.ownPlayer).toBe(first?.ownPlayer)
    expect(second?.visibleEnemies).toBe(first?.visibleEnemies)
    expect(second?.tiles[0]).toEqual(changedTile)
    expect(second?.tiles[1]).toBe(first?.tiles[1])
  })

  it.each([
    ['broken JSON', { ...encodeView(view), ownPlayer: '{' }],
    ['a missing section', { matchId: 'match-1' }],
  ])('reports %s instead of hiding it', (_, playerView0) => {
    const decode = createWireDecoder()
    expect(() => decode({ ...encodeState(active), playerView0 })).toThrow()
  })

  it('refuses a state that reveals the view of the opponent', () => {
    const decode = createWireDecoder()
    const slot = encodeView(view)
    expect(() =>
      decode({
        ...encodeState(active),
        playerView0: slot,
        playerView1: slot,
      }),
    ).toThrow('both players')
  })
})
