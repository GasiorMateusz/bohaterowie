import type { LocalSession } from '@heroes/shared'

const storageKey = 'heroes.session'

export interface LocalSessionStore {
  load(): LocalSession | null
  save(session: LocalSession): void
  clear(): void
}

export function createLocalSessionStore(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): LocalSessionStore {
  return {
    load() {
      const text = storage.getItem(storageKey)
      if (text === null) return null
      const session = parseSession(text)
      if (session === null) storage.removeItem(storageKey)
      return session
    },
    save(session) {
      storage.setItem(storageKey, JSON.stringify(session))
    },
    clear() {
      storage.removeItem(storageKey)
    },
  }
}

function parseSession(text: string): LocalSession | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    // Damaged data is worth no more than no data: the player joins afresh.
    return null
  }
  if (
    typeof value !== 'object' ||
    value === null ||
    !('sessionId' in value && isNonEmptyString(value.sessionId)) ||
    !('roomId' in value && isNonEmptyString(value.roomId)) ||
    !('resumeToken' in value && isNonEmptyString(value.resumeToken))
  ) {
    return null
  }
  const { sessionId, roomId, resumeToken } = value
  return { sessionId, roomId, resumeToken }
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value !== ''
}
