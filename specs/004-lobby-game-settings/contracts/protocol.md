# Protocol Changes

## Client to server

| Command               | Payload                                              | Rejections                                           |
| --------------------- | ---------------------------------------------------- | ---------------------------------------------------- |
| `lobby.configure`     | `changes: MatchSettingChanges` (at least one field)  | `INVALID_REQUEST`, `INVALID_PHASE`, `ILLEGAL_ACTION` |
| `lobby.resetSettings` | none                                                 | `INVALID_PHASE`, `ILLEGAL_ACTION`                    |
| `lobby.ready`         | `ready: boolean`, **new** `settingsRevision: number` | as today, plus `STALE_STATE`                         |

- Only changed fields are sent, so two players editing different settings do not overwrite each other. This includes `startingResources` and `dailyIncome`: each may name `gold`, `wood` or both (at least one).
- An unknown value type, a value outside its limits or an odd `artifacts` value makes the whole command `INVALID_REQUEST`; nothing changes.

## Server to client

| Where             | Addition                                                       |
| ----------------- | -------------------------------------------------------------- |
| `PublicRoomState` | `settings: MatchSettings`, `settingsRevision: number`          |
| `WireRoomState`   | `settings: string` (JSON), `settingsRevision: number`          |
| `ServerMessage`   | `{ type: 'match.startFailed' }`, sent to both players in lobby |

Settings are public to both players and hold no map or opponent data. The map seed is still never sent.

## Client behaviour

- A new `settingsRevision` clears the local "I am ready" flag and shows that settings changed.
- A pending `lobby.configure` or `lobby.resetSettings` is confirmed by a higher revision.
- `match.startFailed` clears the pending Ready and shows: "No map could be made with these settings. Change them and try again."
