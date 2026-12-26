import type { UnitStack } from '@heroes/shared'
import type { AppState } from '../../session/index.js'
import {
  describeExperience,
  describeUnitExperience,
  unitName,
} from '../../ui/labels.js'

export interface CombatModel {
  title: string
  text: string
  ownLosses: string[]
  /** Null when we could not see the other army. */
  enemyLosses: string[] | null
  ownExperience: string | null
  unitExperience: string | null
  enemyExperience: string | null
  button: string
}

/** The oldest battle that the player has not closed yet. */
export function describeCombat({
  status,
  combatResults,
}: AppState): CombatModel | null {
  const [combat] = combatResults
  if (combat === undefined || status.kind === 'replaced') return null
  const { outcome, winnerId, ownLosses, enemyLosses } = combat
  return {
    title: { win: 'Battle won', loss: 'Battle lost', draw: 'Battle drawn' }[
      outcome
    ],
    text: {
      win: 'Your army won the battle.',
      loss:
        winnerId === null
          ? 'Neutral units won the battle.'
          : 'Your opponent won the battle.',
      draw: 'Neither side won. Both stay where they are.',
    }[outcome],
    ownLosses: describeLosses(ownLosses),
    enemyLosses: enemyLosses === undefined ? null : describeLosses(enemyLosses),
    ownExperience: describeExperience(combat.ownExperience),
    unitExperience: describeUnitExperience(combat.ownUnitExperience),
    enemyExperience: describeExperience(combat.enemyExperience),
    button:
      combatResults.length === 1
        ? 'Close'
        : `Next battle (${combatResults.length - 1} more)`,
  }
}

function describeLosses(losses: readonly UnitStack[]): string[] {
  return losses.length === 0
    ? ['None']
    : losses.map(({ unitTypeId, count }) => `${count} ${unitName(unitTypeId)}`)
}
