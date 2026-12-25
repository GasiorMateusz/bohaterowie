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
import { isOnMap } from './pathfinding.js'

export type Selection =
  | { kind: 'hero'; heroId: HeroId }
  | { kind: 'town' }
  /** Something on the map that is not ours; kept only while it is in sight. */
  | { kind: 'tile'; coord: Coord }

/** A route as the server priced it; the client shows it and does not price it. */
export interface RoutePreview {
  heroId: HeroId
  target: Coord
  /** The steps in order; the first one is the first tile entered. */
  path: Coord[]
  totalCost: number
  basis: ViewBasis
}

/** A route that the server has been asked for and has not answered yet. */
export interface PlanningRoute {
  requestId: string
  heroId: HeroId
  target: Coord
}

/** Local choices on the map. Nothing here is authoritative. */
export interface MapInteraction {
  selection: Selection | null
  preview: RoutePreview | null
  planning: PlanningRoute | null
  /** Why the last tap had no effect. */
  hint: string | null
}

export const noInteraction: MapInteraction = {
  selection: null,
  preview: null,
  planning: null,
  hint: null,
}

export interface TapResult {
  interaction: MapInteraction
  /** Set when the tap confirmed a route. */
  command: ClientCommand | null
  /** Set when the tap asks the server for a route to this target. */
  plan: { heroId: HeroId; target: Coord } | null
}

/**
 * With a hero selected, a tap means "go there": the first one asks the server
 * for the route, and a second one on the same tile confirms the route on
 * screen. Exceptions:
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
  if (view === null) return idle(noInteraction)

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
  return askForRoute(view, selected.id, coord)
}

export function select(selection: Selection | null): TapResult {
  return idle({ ...noInteraction, selection })
}

function idle(interaction: MapInteraction): TapResult {
  return { interaction, command: null, plan: null }
}

/**
 * Adapts the choices to a newer view and to the server's answers. A route is
 * kept only while the view it was priced on is still the current one; after
 * that the next tap asks again.
 */
export function reconcileInteraction(
  interaction: MapInteraction,
  app: AppState,
): MapInteraction {
  const { selection } = interaction
  const { view } = app
  if (selection === null) return interaction
  if (view === null || !stillExists(view, selection)) return noInteraction

  const next = settlePlanning(interaction, app, view)
  const { preview } = next
  if (preview === null) return next

  const hero = findActiveHero(view, preview.heroId)
  const block = describeActionBlock(app)
  if (hero === null || (block !== null && block.kind !== 'pending')) {
    return { ...next, preview: null }
  }
  return isStale(preview.basis, view) ? { ...next, preview: null } : next
}

/** Takes the server's answer to the pending request, if it has come. */
function settlePlanning(
  interaction: MapInteraction,
  app: AppState,
  view: PlayerView,
): MapInteraction {
  const { planning } = interaction
  if (planning === null) return interaction
  const answer = app.routePreview
  if (answer?.requestId === planning.requestId) {
    if (answer.path.length === 0) {
      return {
        ...interaction,
        planning: null,
        preview: null,
        hint: 'A neutral group is next to the hero; no step can be taken.',
      }
    }
    return {
      ...interaction,
      planning: null,
      preview: {
        heroId: planning.heroId,
        target: planning.target,
        path: answer.path,
        totalCost: answer.totalCost,
        basis: basisOf(view),
      },
      hint: null,
    }
  }
  // A refusal is shown by the rejection notice; here the plan is simply over.
  if (app.rejection?.requestId === planning.requestId) {
    return { ...interaction, planning: null, preview: null }
  }
  return interaction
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

/**
 * Only the obstacle check is local: it reads a flag, not a cost. Everything
 * else is for the server to decide.
 */
function askForRoute(
  view: PlayerView,
  heroId: HeroId,
  target: Coord,
): TapResult {
  // The server refuses a coordinate outside the board as malformed; not asked.
  if (!isOnMap(view, target)) {
    return withHint(heroId, null, 'That tile is outside the map.')
  }
  if (tileAt(view, target)?.blocked === true) {
    return withHint(heroId, null, 'An obstacle blocks this tile.')
  }
  return {
    interaction: {
      selection: { kind: 'hero', heroId },
      preview: null,
      planning: null,
      hint: null,
    },
    command: null,
    plan: { heroId, target },
  }
}

function withHint(
  heroId: HeroId,
  preview: RoutePreview | null,
  hint: string,
): TapResult {
  return idle({
    selection: { kind: 'hero', heroId },
    preview,
    planning: null,
    hint,
  })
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
