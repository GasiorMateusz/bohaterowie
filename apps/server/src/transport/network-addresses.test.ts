import { describe, expect, it } from 'vitest'
import { getLanAddresses } from './network-addresses.js'

describe('getLanAddresses', () => {
  it('returns a list of IPv4 addresses without duplicates', () => {
    const addresses = getLanAddresses()

    expect(new Set(addresses).size).toBe(addresses.length)
    expect(
      addresses.every((address) => /^\d{1,3}(\.\d{1,3}){3}$/.test(address)),
    ).toBe(true)
  })
})
