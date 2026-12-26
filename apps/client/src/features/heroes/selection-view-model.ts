import type {
  ArmyEndpoint,
  Coord,
  HeroId,
  MapObject,
  PlayerView,
} from '@heroes/shared'
import { describeActionBlock, type AppState } from '../../session/index.js'
import { describeArmy, describeResources, heroName } from '../../ui/labels.js'
import {
  describeArtifact,
  describeKind,
  movementMaximum,
  type ArtifactCatalogue,
} from '../../ui/artifacts.js'
import type { MapInteraction } from '../map/index.js'
import { findExchangePartners } from './exchange-form.js'

export type SelectionAction =
  | {
      key: string
      label: string
      isEnabled: boolean
      kind: 'exchange'
      heroId: HeroId
      target: ArmyEndpoint
    }
  | { key: string; label: string; isEnabled: boolean; kind: 'openTown' }
  | {
      key: string
      label: string
      isEnabled: boolean
      kind: 'openHero'
      heroId: HeroId
    }
  | {
      key: string
      label: string
      isEnabled: boolean
      kind: 'assignPoints'
      heroId: HeroId
      damage: number
      defense: number
    }

export interface SelectionModel {
  title: string
  lines: string[]
  hint: string | null
  actions: SelectionAction[]
}

/** Describes the selected thing from the current view alone. */
export function describeSelection(
  app: AppState,
  interaction: MapInteraction,
  rules: { movementPerTurn: number; artifacts: ArtifactCatalogue },
): SelectionModel | null {
  const { view } = app
  const { selection, hint } = interaction
  if (view === null || selection === null) return null
  switch (selection.kind) {
    case 'hero':
      return describeHero(app, view, selection.heroId, interaction, rules)
    case 'town':
      return {
        title: 'Your town',
        lines: [`Garrison: ${describeArmy(view.ownPlayer.town.garrison)}`],
        hint,
        actions: [
          {
            key: 'town',
            kind: 'openTown',
            label: 'Open town',
            isEnabled: true,
          },
        ],
      }
    case 'tile': {
      const thing = describeThing(view, selection.coord, rules.artifacts)
      return thing === null ? null : { ...thing, hint, actions: [] }
    }
  }
}

function describeHero(
  app: AppState,
  view: PlayerView,
  heroId: HeroId,
  { preview, planning, hint }: MapInteraction,
  rules: { movementPerTurn: number; artifacts: ArtifactCatalogue },
): SelectionModel | null {
  const index = view.ownPlayer.heroes.findIndex(({ id }) => id === heroId)
  const hero = view.ownPlayer.heroes[index]
  if (hero === undefined) return null

  const items = hero.inventory.length
  const maximum = movementMaximum(hero, view.ownPlayer.artifacts, rules)
  const lines = [
    `Movement: ${hero.movementRemaining} of ${maximum}`,
    `Army: ${describeArmy(hero.army)}`,
    ...(items === 0 ? [] : [`Items: ${items}`]),
    `Level: ${hero.level}`,
    `Experience: ${hero.experience}`,
    ...(hero.statPoints === 0 ? [] : [`Unassigned points: ${hero.statPoints}`]),
  ]
  const { statPoints, damageBonus, defenseBonus } = hero
  if (statPoints + damageBonus + defenseBonus > 0) {
    lines.push(`Bonus: +${damageBonus} damage, +${defenseBonus} defense`)
  }
  if (hero.activePath !== null) {
    lines.push(`On its way: ${count(hero.activePath.length, 'step')} left.`)
  } else if (preview !== null) {
    const { path, totalCost } = preview
    lines.push(
      `Route: ${count(path.length, 'step')}, cost ${totalCost}. Tap the target again to go.`,
    )
  } else if (planning !== null) {
    lines.push('Asking the server for a route…')
  }
  const block = describeActionBlock(app)
  const isEnabled = block === null
  // Points are not an action of the turn: they stay open after Ready.
  const canAssign = isEnabled || block.kind === 'turnEnded'
  const assignments =
    statPoints === 0 || hero.status !== 'active'
      ? []
      : [
          { label: '+1 Damage', damage: 1, defense: 0 },
          { label: '+1 Defense', damage: 0, defense: 1 },
        ]
  return {
    title: heroName(index),
    lines,
    hint,
    actions: [
      ...assignments.map((assignment): SelectionAction => ({
        ...assignment,
        key: `assign:${assignment.label}`,
        kind: 'assignPoints',
        isEnabled: canAssign,
        heroId,
      })),
      ...findExchangePartners(view, heroId).map(
        ({ target, name }): SelectionAction => ({
          key: `exchange:${name}`,
          kind: 'exchange',
          label: `Exchange with ${name}`,
          isEnabled,
          heroId,
          target,
        }),
      ),
      // Looking is always possible; the screen disables what cannot be sent.
      { key: 'hero', kind: 'openHero', label: 'Hero', isEnabled: true, heroId },
    ],
  }
}

function describeThing(
  view: PlayerView,
  coord: Coord,
  artifacts: ArtifactCatalogue,
): { title: string; lines: string[] } | null {
  const isHere = ({ position }: { position: Coord }) =>
    position.x === coord.x && position.y === coord.y
  for (const { heroes, town } of view.visibleEnemies) {
    const hero = heroes.find(isHere)
    if (hero !== undefined) {
      return {
        title: 'Enemy hero',
        lines: [`Army: ${describeArmy(hero.army)}`],
      }
    }
    if (town !== undefined && isHere(town)) {
      return {
        title: 'Enemy town',
        lines: [`Garrison: ${describeArmy(town.garrison)}`],
      }
    }
  }

  const object = view.tiles.find(
    (tile) => tile.coord.x === coord.x && tile.coord.y === coord.y,
  )?.visibleObject
  switch (object?.kind) {
    case undefined:
      return null
    case 'resource':
      return {
        title: object.resource === 'gold' ? 'Gold' : 'Wood',
        lines: [
          `Contains ${describeResources({ [object.resource]: object.amount })}.`,
        ],
      }
    case 'camp':
      return {
        title: 'Camp',
        lines: [
          `Guard: ${describeArmy(object.guard)}`,
          `Reward: ${describeCampReward(object, artifacts)}`,
        ],
      }
    case 'neutral':
      return {
        title: 'Neutral group',
        lines: [
          `Army: ${describeArmy(object.army)}`,
          `Reward: ${describeResources(object.reward)}`,
        ],
      }
    case 'item': {
      const type = artifacts[object.artifactType ?? '']
      return {
        title: type?.name ?? 'Artifact',
        lines: [
          ...(type === undefined ? [] : [describeKind(type)]),
          'A hero can pick it up.',
        ],
      }
    }
    case 'town':
      return { title: 'Enemy town', lines: [] }
  }
}

function describeCampReward(
  camp: Extract<MapObject, { kind: 'camp' }>,
  artifacts: ArtifactCatalogue,
): string {
  const type = artifacts[camp.artifactType ?? '']
  return type === undefined ? describeArmy(camp.reward) : describeArtifact(type)
}

function count(amount: number, noun: string): string {
  return `${amount} ${noun}${amount === 1 ? '' : 's'}`
}
