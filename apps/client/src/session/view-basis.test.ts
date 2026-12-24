import { describe, expect, it } from 'vitest'
import { createFixtureView } from '../dev/fixture-view.js'
import { basisOf, isStale } from './view-basis.js'

describe('view basis', () => {
  const view = createFixtureView({ viewVersion: 12 })
  const basis = basisOf(view)

  it('holds while the same view is shown', () => {
    expect(isStale(basis, view)).toBe(false)
  })

  it('becomes stale with a newer view, another match, or no view', () => {
    expect(isStale(basis, { ...view, viewVersion: 13 })).toBe(true)
    expect(isStale(basis, { ...view, matchId: 'match-2' })).toBe(true)
    expect(isStale(basis, null)).toBe(true)
  })
})
