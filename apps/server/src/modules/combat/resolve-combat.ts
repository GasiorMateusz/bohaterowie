import type { Army, UnitStack, UnitTypeId } from '@heroes/shared'

export interface CombatRules {
  unitStrength: Readonly<Record<UnitTypeId, number>>
  winnerLossPercent: number
  drawLossPercent: number
}

export interface CombatSideResult {
  /** Surviving units, without empty stacks. */
  army: Army
  /** Units lost, without empty stacks. */
  losses: UnitStack[]
}

export interface CombatResult {
  winner: 'attacker' | 'defender' | 'draw'
  attacker: CombatSideResult
  defender: CombatSideResult
}

export function armyStrength(
  army: Army,
  unitStrength: CombatRules['unitStrength'],
): number {
  return army.stacks.reduce((total, { unitTypeId, count }) => {
    const strength = Object.hasOwn(unitStrength, unitTypeId)
      ? unitStrength[unitTypeId]
      : undefined
    if (strength === undefined) {
      throw new Error(`Unknown unit type "${unitTypeId}" in an army`)
    }
    return total + count * strength
  }, 0)
}

/** The combat formula from section 1.2 of the execution plan. */
export function resolveCombat(
  attacker: Army,
  defender: Army,
  rules: CombatRules,
  /** Multiplies the strength of each side; only the ratio matters. */
  scale: { attacker: number; defender: number } = { attacker: 1, defender: 1 },
  /** Multiplies the strength of each stack, from its unit level. */
  stackPercent: (stack: UnitStack) => number = () => 100,
): CombatResult {
  const weighted = (army: Army) =>
    army.stacks.reduce(
      (total, stack) =>
        total +
        stackPercent(stack) *
          armyStrength({ stacks: [stack] }, rules.unitStrength),
      0,
    )
  const attackerStrength = scale.attacker * weighted(attacker)
  const defenderStrength = scale.defender * weighted(defender)

  if (attackerStrength === defenderStrength) {
    const drawLoss = (count: number) =>
      Math.ceil((count * rules.drawLossPercent) / 100)
    return {
      winner: 'draw',
      attacker: applyLosses(attacker, drawLoss),
      defender: applyLosses(defender, drawLoss),
    }
  }

  const stronger = Math.max(attackerStrength, defenderStrength)
  const weaker = Math.min(attackerStrength, defenderStrength)
  // Multiply integers first and divide once: rounding a fraction on the way
  // could move an exact whole number to the wrong side of the floor.
  const winnerLoss = (count: number) =>
    Math.floor((count * rules.winnerLossPercent * weaker) / (100 * stronger))
  const loserLoss = (count: number) => count

  const attackerWins = attackerStrength > defenderStrength
  return {
    winner: attackerWins ? 'attacker' : 'defender',
    attacker: applyLosses(attacker, attackerWins ? winnerLoss : loserLoss),
    defender: applyLosses(defender, attackerWins ? loserLoss : winnerLoss),
  }
}

function applyLosses(
  army: Army,
  lossOf: (count: number) => number,
): CombatSideResult {
  const survivors: UnitStack[] = []
  const losses: UnitStack[] = []
  for (const { unitTypeId, count } of army.stacks) {
    const lost = lossOf(count)
    if (lost > 0) losses.push({ unitTypeId, count: lost })
    if (count > lost) survivors.push({ unitTypeId, count: count - lost })
  }
  return { army: { stacks: survivors }, losses }
}
