import type { ServerLog } from '../application/game/index.js'

/** One JSON line per command: client input cannot forge or break a line. */
export const consoleLog: ServerLog = {
  command(entry) {
    const time = new Date().toISOString()
    console.log(JSON.stringify({ time, ...entry }))
  },
  failure(activity, error) {
    console.error(
      `${new Date().toISOString()} Failure while ${activity}`,
      error,
    )
  },
}
