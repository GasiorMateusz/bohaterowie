import type { MatchEngine } from '../../../application/game/index.js'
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

export interface TestServer<
  Engine extends MatchEngine = FakeEngine,
> extends GameServer {
  clock: ManualClock
  engine: Engine
  log: RecordingLog
}

/** A real server on a free port, with a fake match and a manual clock. */
export function startTestServer(): Promise<TestServer> {
  return startServerWith(createFakeEngine())
}

export async function startServerWith<Engine extends MatchEngine>(
  engine: Engine,
): Promise<TestServer<Engine>> {
  quietRefusals()
  const clock = new ManualClock()
  const log = createRecordingLog()
  const server = await startGameServer({
    host: '127.0.0.1',
    port: 0,
    handleSignals: false,
    overrides: { clock, createEngine: () => engine, log },
  })
  return { ...server, clock, engine, log }
}
