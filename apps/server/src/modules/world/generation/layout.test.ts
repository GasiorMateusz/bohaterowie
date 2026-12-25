import { describe, expect, it } from 'vitest'
import { builtInLayout, layoutProblems, type MapLayout } from './layout.js'

describe('builtInLayout', () => {
  it('is a ring of two start zones and two neutral zones', () => {
    expect(builtInLayout.zones.map(({ id, role }) => [id, role])).toEqual([
      ['start-a', 'start'],
      ['neutral-1', 'neutral'],
      ['start-b', 'start'],
      ['neutral-2', 'neutral'],
    ])
  })

  it('connects each zone to its two ring neighbours, never start to start', () => {
    expect(builtInLayout.connections).toEqual([
      { zoneA: 'start-a', zoneB: 'neutral-1' },
      { zoneA: 'neutral-1', zoneB: 'start-b' },
      { zoneA: 'start-b', zoneB: 'neutral-2' },
      { zoneA: 'neutral-2', zoneB: 'start-a' },
    ])
    expect(layoutProblems(builtInLayout)).toEqual([])
  })

  it('names a direct connection between the two start zones', () => {
    const layout: MapLayout = {
      ...builtInLayout,
      connections: [
        ...builtInLayout.connections.slice(0, 3),
        { zoneA: 'start-a', zoneB: 'start-b' },
      ],
    }
    expect(layoutProblems(layout)).toEqual([
      'start zones start-a and start-b must not be connected directly',
    ])
  })

  it('names a zone that has no connection', () => {
    const layout: MapLayout = {
      ...builtInLayout,
      connections: builtInLayout.connections.filter(
        ({ zoneA, zoneB }) => zoneA !== 'neutral-2' && zoneB !== 'neutral-2',
      ),
    }
    expect(layoutProblems(layout)).toEqual(
      expect.arrayContaining([
        'layout must have 4 connections; found 2',
        'zone neutral-2 has no connection',
      ]),
    )
  })

  it('names a layout with the wrong number of start zones', () => {
    const [first, second, third, fourth] = builtInLayout.zones
    if (!first || !second || !third || !fourth) throw new Error('no zones')
    const layout: MapLayout = {
      ...builtInLayout,
      zones: [first, second, { ...third, role: 'neutral' }, fourth],
    }
    expect(layoutProblems(layout)).toContain(
      'layout must have 2 start zones; found 1',
    )
  })
})
