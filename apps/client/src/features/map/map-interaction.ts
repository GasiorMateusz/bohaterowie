import type {
  ClientCommand,
  Coord,
  Hero,
  HeroId,
  PlayerView,
} from '@heroes/shared'
import {
  basisOf,
  describeActionBlock,
  isStale,
  type AppState,
  type ViewBasis,
} from '../../session/index.js'
import { findRoute, type Route } from './pathfinding.js'

export type Selection =
  | { kind: 'hero'; heroId: HeroId }
  | { kind: 'town' }
  /** Something on the map that is not ours; kept only while it is in sight. */
  | { kind: 'tile'; coord: Coord }

export interface RoutePreview extends Route {
  heroId: HeroId
  target: Coord
  basis: ViewBasis
}

/** Local choices on the map. Nothing here is authoritative. */
export interface MapInteraction {
  selection: Selection | null
  preview: RoutePreview | null
  /** Why the last tap had no effect. */
  hint: string | null
}

export const noInteraction: MapInteraction = {
  selection: null,
  preview: null,
  hint: null,
}

export interface TapResult {
  interaction: MapInteraction
  /** Set when the tap confirmed a route. */
  command: ClientCommand | null
}

/**
 * With a hero selected, a tap means "go there": the first one shows the route,
 * and a second one on the same tile confirms it. Exceptions:
 * - Another own hero gets selected, because it would only block the route.
 * - The own town is a target like any other, so that a hero can return to it.
 *   When the selected hero already stands there, the tap selects the town.
 *   The bottom bar selects the town in every case.
 * Without a selected hero, a tap selects whatever is on the tile.
 */
export function tapTile(
  { selection, preview }: MapInteraction,
  app: AppState,
  coord: Coord,
): TapResult {
  const { view } = app
  if (view === null) return { interaction: noInteraction, command: null }

  const selected =
    selection?.kind === 'hero' ? findActiveHero(view, selection.heroId) : null
  if (selected === null) return select(selectionAt(view, coord))

  if (isSame(selected.position, coord)) {
    return isTownAt(view, coord)
      ? select({ kind: 'town' })
      : select({ kind: 'hero', heroId: selected.id })
  }
  const other = heroAt(view, coord)
  if (other !== undefined) return select({ kind: 'hero', heroId: other.id })

  const block = describeMoveBlock(app, selected)
  if (block !== null) {
    // A pending command is over in a moment; the plan can wait for it.
    const plan = app.pending === null ? null : preview
    return withHint(selected.id, plan, block)
  }

  if (preview !== null && isSame(preview.target, coord)) {
    return {
      ...select({ kind: 'hero', heroId: selected.id }),
      command: { type: 'hero.move', heroId: selected.id, path: preview.path },
    }
  }
  return planRoute(view, selected.id, coord)
}

export function select(selection: Selection | null): TapResult {
  return { interaction: { ...noInteraction, selection }, command: null }
}

/**
 * Adapts the choices to a newer view: drops what no longer exists and plans the
 * route again from where the hero is now. A route that is still possible is
 * thus always the one on screen.
 */
export function reconcileInteraction(
  interaction: MapInteraction,
  app: AppState,
): MapInteraction {
  const { selection, preview } = interaction
  const { view } = app
  if (selection === null) return interaction
  if (view === null || !stillExists(view, selection)) return noInteraction
  if (preview === null) return interaction

  const hero = findActiveHero(view, preview.heroId)
  const block = describeActionBlock(app)
  if (hero === null || (block !== null && block.kind !== 'pending')) {
    return { ...interaction, preview: null }
  }
  if (!isStale(preview.basis, view)) return interaction
  // Something may have appeared on the target, such as an own hero.
  if (describeHeroBlock(hero) !== null || heroAt(view, preview.target)) {
    return { ...interaction, preview: null }
  }
  return planRoute(view, hero.id, preview.target).interaction
}

/** Why the hero cannot get a route now; null when it can. */
export function describeMoveBlock(app: AppState, hero: Hero): string | null {
  const block = describeActionBlock(app)
  // The reasons of the hero itself last longer than a pending command.
  if (block !== null && block.kind !== 'pending') return block.text
  return describeHeroBlock(hero) ?? block?.text ?? null
}

function describeHeroBlock(hero: Hero): string | null {
  if (hero.activePath !== null) return 'This hero is already on its way.'
  return hero.movementRemaining > 0
    ? null
    : 'This hero has no movement left this turn.'
}

function planRoute(view: PlayerView, heroId: HeroId, target: Coord): TapResult {
  const route = findRoute(view, heroId, target)
  if (route === null) {
    return withHint(
      heroId,
      null,
      tileAt(view, target)?.blocked === true
        ? 'An obstacle blocks this tile.'
        : 'There is no known way to this tile.',
    )
  }
  return {
    interaction: {
      selection: { kind: 'hero', heroId },
      preview: { ...route, heroId, target, basis: basisOf(view) },
      hint: null,
    },
    command: null,
  }
}

function withHint(
  heroId: HeroId,
  preview: RoutePreview | null,
  hint: string,
): TapResult {
  return {
    interaction: { selection: { kind: 'hero', heroId }, preview, hint },
    command: null,
  }
}

function selectionAt(view: PlayerView, coord: Coord): Selection | null {
  const hero = heroAt(view, coord)
  if (hero !== undefined) return { kind: 'hero', heroId: hero.id }
  if (isTownAt(view, coord)) return { kind: 'town' }
  return hasForeignThing(view, coord) ? { kind: 'tile', coord } : null
}

function stillExists(view: PlayerView, selection: Selection): boolean {
  switch (selection.kind) {
    case 'hero':
      return findActiveHero(view, selection.heroId) !== null
    case 'town':
      return true
    case 'tile':
      return hasForeignThing(view, selection.coord)
  }
}

function hasForeignThing(view: PlayerView, coord: Coord): boolean {
  return (
    tileAt(view, coord)?.visibleObject !== undefined ||
    view.visibleEnemies.some(({ heroes, town }) =>
      [...heroes, ...(town ? [town] : [])].some(({ position }) =>
        isSame(position, coord),
      ),
    )
  )
}

function findActiveHero(
  view: PlayerView,
  heroId: HeroId,
): (Hero & { position: Coord }) | null {
  const hero = view.ownPlayer.heroes.find(({ id }) => id === heroId)
  return hero?.status === 'active' && hero.position !== null
    ? { ...hero, position: hero.position }
    : null
}

function heroAt(view: PlayerView, coord: Coord): Hero | undefined {
  return view.ownPlayer.heroes.find(
    ({ position }) => position !== null && isSame(position, coord),
  )
}

function isTownAt(view: PlayerView, coord: Coord): boolean {
  return isSame(view.ownPlayer.town.position, coord)
}

function tileAt(view: PlayerView, { x, y }: Coord) {
  return view.tiles.find(({ coord }) => coord.x === x && coord.y === y)
}

function isSame(a: Coord, b: Coord): boolean {
  return a.x === b.x && a.y === b.y
}
