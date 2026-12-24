import { ManualClock } from '../../../kernel/index.js'
import {
  startGameServer,
  type GameServer,
} from '../../../transport/colyseus/game-server.js'
import { createFakeEngine, type FakeEngine } from '../../support/fake-engine.js'
import {
  createRecordingLog,
  type RecordingLog,
} from '../../support/recording-log.js'
import { quietRefusals } from './quiet-refusals.js'

export interface TestServer extends GameServer {
  clock: ManualClock
  engine: FakeEngine
  log: RecordingLog
}

/** A real server on a free port, with a fake match and a manual clock. */
export async function startTestServer(): Promise<TestServer> {
  quietRefusals()
  const clock = new ManualClock()
  const engine = createFakeEngine()
  const log = createRecordingLog()
  const server = await startGameServer({
    host: '127.0.0.1',
    port: 0,
    handleSignals: false,
    overrides: { clock, engine, log },
  })
  return { ...server, clock, engine, log }
}
