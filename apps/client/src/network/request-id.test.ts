import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRequestId } from './request-id.js'

describe('createRequestId', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('works without crypto.randomUUID, which plain HTTP does not offer', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: crypto.getRandomValues.bind(crypto),
    })

    const ids = new Set(Array.from({ length: 50 }, createRequestId))

    expect(ids.size).toBe(50)
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{32}$/)
  })
})
