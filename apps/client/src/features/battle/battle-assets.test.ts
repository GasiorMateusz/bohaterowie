import { describe, expect, it } from 'vitest'
import { unitTextureKey } from './battle-assets.js'

describe('unitTextureKey', () => {
  it('names the sprite of each unit type for each side', () => {
    expect(unitTextureKey('militia', 'attacker')).toBe(
      'battle-unit-militia-attacker',
    )
    expect(unitTextureKey('knight', 'defender')).toBe(
      'battle-unit-knight-defender',
    )
  })

  it('has no sprite for a unit type without art, so it is drawn as a disc', () => {
    expect(unitTextureKey('dragon', 'attacker')).toBeNull()
  })
})
