import type { BattleStackView } from '@heroes/shared'
import { createButton, createElement, setText } from '../../ui/index.js'
import { unitName } from '../../ui/labels.js'

/** The battle stats of a unit type, as the display balance lists them. */
export type UnitBattleBalance = {
  health: number
  damageStrength: number
  defense: number
  speed: number
  initiative: number
} & ({ attackType: 'melee' } | { attackType: 'ranged'; range: number })

export interface UnitDetailRow {
  label: string
  value: string
}

export interface UnitDetails {
  title: string
  /** Whose stack it is, as the viewer sees it. */
  owner: 'Your' | 'Enemy'
  rows: UnitDetailRow[]
}

/** The battle values of a unit type; the client reads them from the display balance. */
export type UnitBattleBalanceOf = (
  unitTypeId: string,
) => UnitBattleBalance | undefined

/**
 * The stats of a stack and the health it has left. Stats come from the balance
 * the client shows; the health is the stack's total, as the server reports it.
 */
export function describeUnitDetails(
  stack: BattleStackView,
  viewerSide: BattleStackView['side'],
  balanceOf: UnitBattleBalanceOf,
): UnitDetails {
  const balance = balanceOf(stack.unitTypeId)
  const rows: UnitDetailRow[] = [
    { label: 'Units', value: String(stack.count) },
    { label: 'Health left', value: String(stack.health) },
  ]
  if (balance !== undefined) {
    rows.push(
      { label: 'Level', value: String(stack.level) },
      // From the server: the hero's and level changes are not in the balance.
      { label: 'Health per unit', value: String(stack.unitHealth) },
      { label: 'Damage', value: String(stack.damage) },
      { label: 'Defense', value: String(stack.defense) },
      { label: 'Speed', value: String(stack.speed) },
      { label: 'Initiative', value: String(stack.initiative) },
      { label: 'Attack', value: describeAttack(balance) },
    )
  }
  rows.push({ label: 'Status', value: describeStatus(stack) })
  return {
    title: unitName(stack.unitTypeId),
    owner: stack.side === viewerSide ? 'Your' : 'Enemy',
    rows,
  }
}

function describeAttack(balance: UnitBattleBalance): string {
  return balance.attackType === 'ranged'
    ? `Ranged, range ${balance.range}`
    : 'Melee'
}

function describeStatus(stack: BattleStackView): string {
  if (stack.isDefending) return 'Defending'
  return stack.hasActed ? 'Has acted this level' : 'Ready'
}

export interface BattleDetails {
  element: HTMLElement
  update(details: UnitDetails | null): void
}

/** A card over the board that shows the inspected stack until the player closes it. */
export function createBattleDetails(close: () => void): BattleDetails {
  const title = createElement('h2', { className: 'battle-details__title' })
  const owner = createElement('p', { className: 'battle-details__owner' })
  const list = createElement('dl', { className: 'battle-details__stats' })
  const closeButton = createButton('Close', close, 'button')
  closeButton.setAttribute('aria-label', 'Close unit details')
  const element = createElement('section', { className: 'battle-details' }, [
    createElement('div', { className: 'battle-details__header' }, [
      title,
      closeButton,
    ]),
    owner,
    list,
  ])
  element.setAttribute('aria-label', 'Unit details')
  element.hidden = true

  return {
    element,
    update(details) {
      element.hidden = details === null
      if (details === null) return
      setText(title, details.title)
      setText(owner, `${details.owner} unit`)
      list.replaceChildren(
        ...details.rows.flatMap(({ label, value }) => [
          createElement('dt', { text: label }),
          createElement('dd', { text: value }),
        ]),
      )
    },
  }
}
