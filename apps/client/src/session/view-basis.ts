import type { MatchId, PlayerView } from '@heroes/shared'

/**
 * Local choices such as a selected hero, a route preview, or an open form are
 * made on one confirmed view, and a newer view may invalidate them. UI code
 * keeps the basis next to such a choice. Whenever the store changes and the
 * choice is stale, it must check the choice against the new view, then keep it
 * with a new basis or drop it. The choice never blocks the newer view.
 */
export interface ViewBasis {
  matchId: MatchId
  viewVersion: number
}

export function basisOf(view: PlayerView): ViewBasis {
  return { matchId: view.matchId, viewVersion: view.viewVersion }
}

export function isStale(basis: ViewBasis, view: PlayerView | null): boolean {
  return (
    view === null ||
    view.matchId !== basis.matchId ||
    view.viewVersion !== basis.viewVersion
  )
}
