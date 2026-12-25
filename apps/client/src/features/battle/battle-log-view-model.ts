import type { BattleLogEntry, BattleSide } from '@heroes/shared'
import { unitName } from '../../ui/labels.js'

/** How many of the latest events the fight log shows. */
export const battleLogLength = 5

/** The latest events as lines, oldest first, read from the viewer's side. */
export function describeBattleLog(
  entries: readonly BattleLogEntry[],
  viewerSide: BattleSide,
): string[] {
  return entries
    .slice(-battleLogLength)
    .map((entry) => describeEntry(entry, viewerSide))
}

function describeEntry(entry: BattleLogEntry, viewerSide: BattleSide): string {
  switch (entry.kind) {
    case 'strike': {
      const verb = entry.ranged ? 'shoots' : 'strikes'
      const outcome =
        entry.damage > 0
          ? `${entry.losses} lost, ${entry.damage} damage`
          : 'miss'
      return `${ownerOf(entry.side, viewerSide)} ${unitName(entry.unitTypeId)} ${verb} ${unitName(entry.targetUnitTypeId)}: ${outcome}`
    }
    case 'action': {
      const verb = entry.action === 'wait' ? 'waits' : 'defends'
      return `${ownerOf(entry.side, viewerSide)} ${unitName(entry.unitTypeId)} ${verb}`
    }
    case 'retreat':
      return `${ownerOf(entry.side, viewerSide)} hero retreats`
    case 'round':
      return `Round ${entry.round} begins`
  }
}

function ownerOf(side: BattleSide, viewerSide: BattleSide): string {
  return side === viewerSide ? 'Your' : 'Enemy'
}
