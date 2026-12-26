import type { MatchSettings } from '@heroes/shared'

/**
 * The settings chosen for the next match. One store serves every room, so that
 * they last from match to match, until the server stops.
 */
export interface SettingsStore {
  read(): MatchSettings
  write(settings: MatchSettings): void
}

export function createSettingsStore(defaults: MatchSettings): SettingsStore {
  let current = defaults
  return {
    read: () => current,
    write: (settings) => {
      current = settings
    },
  }
}
