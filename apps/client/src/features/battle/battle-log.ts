import { createElement, createTextList } from '../../ui/index.js'

export interface BattleLog {
  element: HTMLElement
  update(lines: readonly string[] | null): void
}

/**
 * A collapsed fight log at the bottom of the battle. Opened, it floats above
 * its summary, so the board keeps its size.
 */
export function createBattleLog(): BattleLog {
  const entries = createElement('ol', { className: 'battle-log__entries' })
  const updateEntries = createTextList(entries, 'li')
  const element = createElement('details', { className: 'battle-log' }, [
    createElement('summary', { text: 'Fight log' }),
    entries,
  ])
  return {
    element,
    update(lines) {
      element.hidden = lines === null
      if (lines === null) return
      updateEntries(lines)
    },
  }
}
