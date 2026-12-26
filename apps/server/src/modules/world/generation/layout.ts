import type { ObjectLevel } from '@heroes/shared'
import type { ZoneId } from '../model.js'
import type { MapRules } from './map-rules.js'

export type ZoneRole = 'start' | 'neutral'

/** Object counts per zone. Passage guards are not part of a zone's contents. */
export interface ZoneContents {
  gold: number
  wood: number
  camps: number
  neutralGroups: number
  items: number
}

export interface LayoutZone {
  id: ZoneId
  role: ZoneRole
  contents: ZoneContents
}

export interface LayoutConnection {
  zoneA: ZoneId
  zoneB: ZoneId
}

export interface MapLayout {
  /**
   * In ring order: each zone borders the zones on either side of it. Index 0
   * and index 2 are the start zones, so the start zones are opposite each other.
   */
  zones: readonly LayoutZone[]
  connections: readonly LayoutConnection[]
}

const startContents: ZoneContents = {
  gold: 1,
  wood: 1,
  camps: 1,
  neutralGroups: 1,
  items: 0,
}

const neutralContents: ZoneContents = {
  gold: 2,
  wood: 1,
  camps: 1,
  neutralGroups: 2,
  // Replaced by the artifact count of the map rules.
  items: 0,
}

/** The fixed ring: start A, neutral 1, start B, neutral 2. Fixed in code (FR-013). */
export const builtInLayout: MapLayout = {
  zones: [
    { id: 'start-a', role: 'start', contents: startContents },
    { id: 'neutral-1', role: 'neutral', contents: neutralContents },
    { id: 'start-b', role: 'start', contents: startContents },
    { id: 'neutral-2', role: 'neutral', contents: neutralContents },
  ],
  connections: [
    { zoneA: 'start-a', zoneB: 'neutral-1' },
    { zoneA: 'neutral-1', zoneB: 'start-b' },
    { zoneA: 'start-b', zoneB: 'neutral-2' },
    { zoneA: 'neutral-2', zoneB: 'start-a' },
  ],
}

/**
 * What a zone holds on one map: the layout's counts at the chosen levels, and
 * in a neutral zone its half of the artifacts.
 */
export function zoneContents(
  { role, contents }: LayoutZone,
  { objectLevels, artifacts }: Pick<MapRules, 'objectLevels' | 'artifacts'>,
): ZoneContents {
  const { resourcePiles, guardedObjects } = objectLevels
  return {
    gold: atLevel(contents.gold, resourcePiles),
    wood: atLevel(contents.wood, resourcePiles),
    camps: atLevel(contents.camps, guardedObjects),
    neutralGroups: atLevel(contents.neutralGroups, guardedObjects),
    items: role === 'neutral' ? artifacts / 2 : contents.items,
  }
}

function atLevel(count: number, level: ObjectLevel): number {
  if (level === 'low') return Math.min(count, 1)
  return level === 'high' ? count * 2 : count
}

/**
 * Problems with a layout's shape, as sentences for a startup error. Empty when
 * the layout is usable. The built-in layout always passes; the check guards
 * against an edit to the layout table.
 */
export function layoutProblems(layout: MapLayout): string[] {
  const problems: string[] = []
  if (layout.zones.length !== 4) {
    problems.push(`layout must have 4 zones; found ${layout.zones.length}`)
  }
  if (layout.connections.length !== 4) {
    problems.push(
      `layout must have 4 connections; found ${layout.connections.length}`,
    )
  }
  const roles = layout.zones.filter(({ role }) => role === 'start')
  if (roles.length !== 2) {
    problems.push(`layout must have 2 start zones; found ${roles.length}`)
  }
  const startIds = new Set(roles.map(({ id }) => id))
  for (const { zoneA, zoneB } of layout.connections) {
    if (startIds.has(zoneA) && startIds.has(zoneB)) {
      problems.push(
        `start zones ${zoneA} and ${zoneB} must not be connected directly`,
      )
    }
  }
  for (const zone of roles) {
    // Start zones are drawn once and used twice; items have ids, so they cannot be copied.
    if (zone.contents.items > 0) {
      problems.push(`start zone ${zone.id} must not hold items`)
    }
  }
  for (const zone of layout.zones) {
    const connected = layout.connections.some(
      ({ zoneA, zoneB }) => zoneA === zone.id || zoneB === zone.id,
    )
    if (!connected) {
      problems.push(`zone ${zone.id} has no connection`)
    }
  }
  return problems
}
