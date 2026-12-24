import { beforeEach, describe, expect, it } from 'vitest'
import { createLocalSessionStore } from './local-session-store.js'

const key = 'heroes.session'
const session = { sessionId: 's', roomId: 'r', resumeToken: 't' }

describe('local session store', () => {
  let items: Map<string, string>
  let store: ReturnType<typeof createLocalSessionStore>

  beforeEach(() => {
    items = new Map()
    store = createLocalSessionStore({
      getItem: (name) => items.get(name) ?? null,
      setItem: (name, value) => void items.set(name, value),
      removeItem: (name) => void items.delete(name),
    })
  })

  it('returns what was saved until it is cleared', () => {
    expect(store.load()).toBeNull()
    store.save(session)
    expect(store.load()).toEqual(session)
    store.clear()
    expect(store.load()).toBeNull()
  })

  it.each([
    ['invalid JSON', '{"sessionId":'],
    ['null', 'null'],
    ['a string', '"token"'],
    ['a missing field', '{"sessionId":"s","roomId":"r"}'],
    ['a wrong type', '{"sessionId":"s","roomId":"r","resumeToken":5}'],
    ['an empty token', '{"sessionId":"s","roomId":"r","resumeToken":""}'],
  ])('discards %s', (_, text) => {
    items.set(key, text)
    expect(store.load()).toBeNull()
    expect(items.has(key)).toBe(false)
  })
})
