import type { Hero, PlayerView } from '@heroes/shared'
import { describe, expect, it } from 'vitest'
import { inMatch } from '../../dev/app-state.js'
import { createFixtureView, createHero } from '../../dev/fixture-view.js'
import { artifacts } from '../../dev/artifact-fixture.js'
import type { AppState } from '../../session/index.js'
import { describeHeroScreen } from './hero-view-model.js'

const rules = { artifacts, inventoryLimit: 2 }
const ids = {
  cap: 'leather-cap',
  helm: 'horned-helm',
  boots: 'worn-boots',
}

function viewWith(change: Partial<Hero>): PlayerView {
  const hero = { ...createHero('hero-1', { x: 3, y: 16 }, 8), ...change }
  return createFixtureView({
    ownPlayer: { heroes: [hero], artifacts: ids },
  })
}

function screenOf(
  change: Partial<Hero>,
  state?: (view: PlayerView) => AppState,
) {
  const view = viewWith(change)
  const model = describeHeroScreen((state ?? inMatch)(view), 'hero-1', rules)
  if (model === null) throw new Error('No hero screen')
  return model
}

describe('describeHeroScreen', () => {
  it('shows all six slots, empty ones included', () => {
    const model = screenOf({ equipment: { helmet: 'helm' } })
    expect(model.title).toBe('Hero 1')
    expect(model.slots.map(({ name }) => name)).toEqual([
      'Helmet',
      'Chestplate',
      'Trousers',
      'Boots',
      'Left arm',
      'Right arm',
    ])
    expect(model.slots[0]?.artifact).toEqual({
      name: 'Horned Helm',
      detail: 'Helmet, level 2: +2 damage, -1 defense',
    })
    expect(model.slots[1]?.artifact).toBeNull()
  })

  it('lists the carried artifacts with all their changes', () => {
    expect(screenOf({ inventory: ['cap', 'boots'] }).carried).toEqual([
      {
        key: 'cap',
        name: 'Leather Cap',
        detail: 'Helmet, level 1: +1 defense',
        canEquip: true,
      },
      {
        key: 'boots',
        name: 'Worn Boots',
        detail: 'Boots, level 1: +1 movement',
        canEquip: true,
      },
    ])
  })

  it('sums the worn artifacts and the level points', () => {
    const model = screenOf({
      equipment: { helmet: 'helm', boots: 'boots' },
      inventory: ['cap'],
      damageBonus: 1,
      defenseBonus: 1,
    })
    expect(model.total).toBe('+3 damage, +1 movement')
    expect(screenOf({}).total).toBe('No changes')
  })

  it('does not take off into a full inventory, and says why', () => {
    const model = screenOf({
      equipment: { helmet: 'helm' },
      inventory: ['cap', 'boots'],
    })
    expect(model.slots[0]?.canUnequip).toBe(false)
    expect(model.note).toContain('carries 2 of 2')
  })

  it('stays usable after the turn has ended, but not offline', () => {
    const worn = { equipment: { helmet: 'helm' }, inventory: ['cap'] }
    const ended = screenOf(worn, (view) =>
      inMatch({ ...view, ownPlayer: { ...view.ownPlayer, ready: true } }),
    )
    expect(ended.slots[0]?.canUnequip).toBe(true)
    const offline = screenOf(worn, (view) =>
      inMatch(view, { status: { kind: 'reconnecting' } }),
    )
    expect(offline.slots[0]?.canUnequip).toBe(false)
    expect(offline.carried[0]?.canEquip).toBe(false)
  })

  it('has nothing to show for a hero that is off the board', () => {
    const view = viewWith({ status: 'defeated', position: null })
    expect(describeHeroScreen(inMatch(view), 'hero-1', rules)).toBeNull()
  })
})
