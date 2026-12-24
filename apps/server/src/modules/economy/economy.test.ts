import { describe, expect, it } from 'vitest'
import { gain, multiplyCost, spend, totalResources } from './index.js'

const balance = Object.freeze({ gold: 10, wood: 4 })

describe('gain', () => {
  it('adds both resources', () => {
    expect(gain(balance, { gold: 5, wood: 2 })).toEqual({ gold: 15, wood: 6 })
  })

  it('counts a missing resource as zero', () => {
    expect(gain(balance, { gold: 5 })).toEqual({ gold: 15, wood: 4 })
    expect(gain(balance, { wood: 3 })).toEqual({ gold: 10, wood: 7 })
    expect(gain(balance, {})).toEqual({ gold: 10, wood: 4 })
  })
})

describe('spend', () => {
  it('subtracts the cost', () => {
    expect(spend(balance, { gold: 3, wood: 1 })).toEqual({
      ok: true,
      value: { gold: 7, wood: 3 },
    })
  })

  it('accepts exactly enough resources', () => {
    expect(spend(balance, { gold: 10, wood: 4 })).toEqual({
      ok: true,
      value: { gold: 0, wood: 0 },
    })
  })

  it.each([
    ['wood', { gold: 10, wood: 5 }],
    ['gold', { gold: 11, wood: 4 }],
  ])('rejects a cost when only %s is too low', (_resource, cost) => {
    expect(spend(balance, cost)).toMatchObject({
      ok: false,
      violation: { code: 'INSUFFICIENT_RESOURCES' },
    })
    expect(balance).toEqual({ gold: 10, wood: 4 })
  })
})

describe('multiplyCost', () => {
  it('multiplies each resource by the count', () => {
    expect(multiplyCost({ gold: 4, wood: 1 }, 3)).toEqual({ gold: 12, wood: 3 })
  })
})

describe('totalResources', () => {
  it('adds Gold and Wood', () => {
    expect(totalResources(balance)).toBe(14)
  })
})
