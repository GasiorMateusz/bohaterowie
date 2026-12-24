import type {
  CommandLogEntry,
  ServerLog,
} from '../../application/game/index.js'

export interface RecordingLog extends ServerLog {
  commands: CommandLogEntry[]
  failures: string[]
}

export function createRecordingLog(): RecordingLog {
  const commands: CommandLogEntry[] = []
  const failures: string[] = []
  return {
    commands,
    failures,
    command: (entry) => commands.push(entry),
    failure: (activity) => failures.push(activity),
  }
}
