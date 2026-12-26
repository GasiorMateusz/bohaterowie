import type { HeroId } from '@heroes/shared'
import { describeActionBlock, type AppState } from '../../session/index.js'
import { movementMaximum, type ArtifactCatalogue } from '../../ui/artifacts.js'
import { heroName } from '../../ui/labels.js'
import type { Selection } from '../map/index.js'

export interface TopHudModel {
  resources: string
  turn: string
  connection: { text: string; isProblem: boolean }
  opponent: { text: string; isProblem: boolean }
}

export function describeTopHud(
  app: AppState,
  rules: { turnLimit: number },
): TopHudModel | null {
  const { view, status } = app
  if (view === null) return null
  const isOnline = status.kind === 'match'
  return {
    resources: `Gold ${view.ownPlayer.resources.gold} · Wood ${view.ownPlayer.resources.wood}`,
    turn: `Turn ${view.turn}/${rules.turnLimit} · Week ${view.week}`,
    connection: isOnline
      ? { text: 'Connected', isProblem: false }
      : { text: 'Not connected', isProblem: true },
    opponent: isOnline
      ? describeOpponent(app)
      : { text: 'Opponent: unknown', isProblem: false },
  }
}

export interface TurnNotice {
  title: string
  text: string
}

/** Announces a turn once: `seenTurn` is the last turn the player dismissed. */
export function describeTurnNotice(
  { view, status }: AppState,
  seenTurn: number | null,
  rules: { turnLimit: number },
): TurnNotice | null {
  if (view === null || status.kind !== 'match' || view.turn === seenTurn) {
    return null
  }
  return {
    title: `Turn ${view.turn} of ${rules.turnLimit}`,
    text: `Week ${view.week}. Plan your moves, then press Ready.`,
  }
}

/** Only valid while connected: our own seat then counts as connected, too. */
function describeOpponent({ room, view }: AppState): TopHudModel['opponent'] {
  const seats = room?.seats ?? []
  if (seats.filter(({ connected }) => connected).length < 2) {
    return { text: 'Opponent: disconnected', isProblem: true }
  }
  return isOpponentReady(seats, view?.ownPlayer.ready === true)
    ? { text: 'Opponent: ready', isProblem: false }
    : { text: 'Opponent: playing', isProblem: false }
}

/** The seats do not say which one is ours, but our own readiness is known. */
function isOpponentReady(
  seats: readonly { ready: boolean }[],
  isOwnReady: boolean,
): boolean {
  return seats.filter(({ ready }) => ready).length > (isOwnReady ? 1 : 0)
}

/** The player pressed Ready once and has not confirmed it yet. */
export interface ReadyConfirmation {
  since: number
}

export const readyConfirmationMs = 4_000
/** The second tap of an accidental double tap comes sooner than this. */
const doubleTapMs = 400

/** Ready is final for the turn, so it takes two deliberate presses. */
export function pressReady(
  confirmation: ReadyConfirmation | null,
  now: number,
): { confirmation: ReadyConfirmation | null; isConfirmed: boolean } {
  if (confirmation === null || now - confirmation.since > readyConfirmationMs) {
    return { confirmation: { since: now }, isConfirmed: false }
  }
  return now - confirmation.since < doubleTapMs
    ? { confirmation, isConfirmed: false }
    : { confirmation: null, isConfirmed: true }
}

export interface HeroSlotModel {
  key: HeroId
  name: string
  detail: string
  /** Both are null for a hero that is off the board. */
  level: string | null
  experience: string | null
  isActive: boolean
  isSelected: boolean
}

export interface BottomHudModel {
  heroes: HeroSlotModel[]
  isTownSelected: boolean
  ready: { label: string; isEnabled: boolean; isAsking: boolean }
  surrender: { label: string; isEnabled: boolean; isAsking: boolean }
  message: string | null
}

export function describeBottomHud(
  app: AppState,
  selection: Selection | null,
  confirmation: ReadyConfirmation | null,
  surrenderConfirmation: number | null,
  rules: { movementPerTurn: number; artifacts: ArtifactCatalogue },
): BottomHudModel | null {
  const { view } = app
  if (view === null) return null
  const { heroes, ready } = view.ownPlayer
  const isAsking = confirmation !== null && !ready
  return {
    heroes: heroes.map((hero, index) => ({
      key: hero.id,
      name: heroName(index),
      detail: {
        active:
          hero.activePath === null
            ? `${hero.movementRemaining}/${movementMaximum(hero, view.ownPlayer.artifacts, rules)} moves`
            : 'Moving…',
        available: 'For hire',
        defeated: 'Defeated',
      }[hero.status],
      level: hero.status === 'active' ? `Level ${hero.level}` : null,
      experience: hero.status === 'active' ? `${hero.experience} XP` : null,
      isActive: hero.status === 'active',
      isSelected: selection?.kind === 'hero' && selection.heroId === hero.id,
    })),
    isTownSelected: selection?.kind === 'town',
    ready: {
      label: ready ? 'Turn ended' : isAsking ? 'End turn?' : 'Ready',
      isEnabled: describeActionBlock(app) === null,
      isAsking,
    },
    surrender: {
      label:
        surrenderConfirmation === null
          ? 'Exit / Surrender'
          : 'Confirm surrender?',
      isEnabled: describeActionBlock(app) === null,
      isAsking: surrenderConfirmation !== null,
    },
    message: describeReadyMessage(app, isAsking),
  }
}

function describeReadyMessage(
  { view, room, status }: AppState,
  isAsking: boolean,
): string | null {
  if (view === null || status.kind !== 'match') return null
  const { heroes, ready } = view.ownPlayer
  const hasRoute = heroes.some(({ activePath }) => activePath !== null)
  if (!ready) {
    if (!isAsking) return null
    return hasRoute
      ? 'Press again to end your turn. Your hero will finish its route.'
      : 'Press again to end your turn. You cannot take this back.'
  }
  if (hasRoute) return 'You are ready. Your hero is still finishing its route.'
  return isOpponentReady(room?.seats ?? [], true)
    ? 'Both players are ready. The last routes are finishing.'
    : 'You are ready. Waiting for the opponent.'
}
