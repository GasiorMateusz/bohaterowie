import { expect, it } from 'vitest'
import type { SerializedPlayerView } from '../../application/game/index.js'
import { defaultBalance } from '../../config/balance.js'
import { defaultMatchSettings } from '../../config/match-settings.js'
import { PlayerViewSchema, RoomStateSchema } from './room-state.js'
import { writePlayerView, writePublicState } from './write-room-state.js'

it('writes every field of a private view, also over an earlier one', () => {
  const earlier: SerializedPlayerView = {
    matchId: 'match',
    phase: 'active',
    turn: 5,
    week: 1,
    viewVersion: 7,
    tiles: ['tile 0', 'tile 1'],
    ownPlayer: 'own',
    visibleEnemies: 'enemies',
    result: '',
    battle: '',
  }
  const later: SerializedPlayerView = {
    matchId: 'other match',
    phase: 'ended',
    turn: 6,
    week: 2,
    viewVersion: 8,
    tiles: ['tile 0', 'changed tile 1'],
    ownPlayer: 'changed own',
    visibleEnemies: 'changed enemies',
    result: 'result',
    battle: '{"battleId":"b1"}',
  }
  const target = new PlayerViewSchema()
  for (const view of [earlier, later]) {
    writePlayerView(target, view)
    expect(target.toJSON()).toEqual(view)
  }
})

it('writes the match settings as JSON, with their revision', () => {
  const settings = defaultMatchSettings(defaultBalance)
  const target = new RoomStateSchema()
  writePublicState(target, {
    phase: 'lobby',
    playerCount: 0,
    seats: [],
    settings,
    settingsRevision: 3,
  })
  expect(target.settingsRevision).toBe(3)
  expect(JSON.parse(target.settings)).toEqual(settings)
})
