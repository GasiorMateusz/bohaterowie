import { Encoder, schema, t, type SchemaType } from '@colyseus/schema'

/** Holds the views of both players; a smaller buffer grows with a warning. */
Encoder.BUFFER_SIZE = 256 * 1024

/*
 * The runtime counterpart of WireRoomState in @heroes/shared, which explains
 * why a private view has a fixed shape. Do not add nested Schema objects that
 * are created during a match: their ref ids would reveal hidden changes.
 */

export const SeatSchema = schema(
  { seat: t.uint8(), connected: t.boolean(), ready: t.boolean() },
  'SeatSchema',
)
export type SeatSchema = SchemaType<typeof SeatSchema>

export const PlayerViewSchema = schema(
  {
    matchId: t.string(),
    phase: t.string(),
    turn: t.uint16(),
    week: t.uint16(),
    viewVersion: t.uint32(),
    tiles: t.array('string'),
    ownPlayer: t.string(),
    visibleEnemies: t.string(),
    result: t.string(),
    battle: t.string(),
  },
  'PlayerViewSchema',
)
export type PlayerViewSchema = SchemaType<typeof PlayerViewSchema>

export const RoomStateSchema = schema(
  {
    phase: t.string(),
    playerCount: t.uint8(),
    seats: t.array(SeatSchema),
    settings: t.string(),
    settingsRevision: t.uint32(),
    /** Sent only to a client whose StateView contains the instance. */
    playerView0: t.ref(PlayerViewSchema).view(),
    playerView1: t.ref(PlayerViewSchema).view(),
  },
  'RoomStateSchema',
)
export type RoomStateSchema = SchemaType<typeof RoomStateSchema>
