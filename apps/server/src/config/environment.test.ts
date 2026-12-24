import { describe, expect, it } from 'vitest'
import { loadEnvironment } from './environment.js'

describe('loadEnvironment', () => {
  it('uses the LAN-friendly defaults', () => {
    expect(loadEnvironment({})).toEqual({ host: '0.0.0.0', port: 3000 })
  })

  it('rejects an invalid port instead of silently falling back', () => {
    expect(() => loadEnvironment({ PORT: '70000' })).toThrow(
      /PORT must be an integer/,
    )
  })
})
