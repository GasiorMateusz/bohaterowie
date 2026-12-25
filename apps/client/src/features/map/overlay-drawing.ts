import type { Coord } from '@heroes/shared'
import type { AppState } from '../../session/index.js'
import { describeMoveBlock, type MapInteraction } from './map-interaction.js'
import { findRange } from './pathfinding.js'

export interface RouteDrawing {
  /** A confirmed route is `active`; a local plan is a `preview`. */
  kind: 'active' | 'preview'
  from: Coord
  path: Coord[]
  /** Steps that this turn's movement covers; the rest looks different. */
  reachable: number
}

export interface OverlayDrawing {
  selected: Coord | null
  range: Coord[]
  routes: RouteDrawing[]
}

/** What the map shows on top of the tiles because of choices and routes. */
export function drawOverlay(
  app: AppState,
  { selection, preview }: MapInteraction,
): OverlayDrawing {
  const { view } = app
  if (view === null) return { selected: null, range: [], routes: [] }
  const { heroes, town } = view.ownPlayer

  const routes = heroes.flatMap(
    ({ position, activePath, movementRemaining }): RouteDrawing[] =>
      position === null || activePath === null
        ? []
        : [
            {
              kind: 'active',
              from: position,
              path: activePath,
              reachable: Math.min(movementRemaining, activePath.length),
            },
          ],
  )
  const hero =
    selection?.kind === 'hero'
      ? heroes.find(({ id }) => id === selection.heroId)
      : undefined
  if (preview !== null && hero?.position) {
    // The server prices the route as a whole, so no part of it is marked as this turn's.
    routes.push({
      kind: 'preview',
      from: hero.position,
      path: preview.path,
      reachable: preview.path.length,
    })
  }

  const selected = {
    hero: hero?.position ?? null,
    town: town.position,
    tile: selection?.kind === 'tile' ? selection.coord : null,
  }
  return {
    selected: selection === null ? null : selected[selection.kind],
    range:
      // Without the pending marker, or the range would flicker.
      hero !== undefined &&
      describeMoveBlock({ ...app, pending: null }, hero) === null
        ? findRange(view, hero.id)
        : [],
    routes,
  }
}
