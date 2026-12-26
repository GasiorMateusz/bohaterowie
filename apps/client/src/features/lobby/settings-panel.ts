import type { GameControls } from '../../session/index.js'
import {
  createButton,
  createElement,
  createKeyedList,
  setText,
} from '../../ui/index.js'
import {
  canReset,
  settingChange,
  type SettingRow,
} from './settings-view-model.js'

export interface SettingsPanel {
  element: HTMLElement
  update(rows: readonly SettingRow[]): void
}

export function createSettingsPanel(
  controls: Pick<GameControls, 'send'>,
): SettingsPanel {
  const list = createElement('div', { className: 'settings__list' })
  const updateRows = createKeyedList<SettingRow>(list, () =>
    createRow(controls),
  )
  const reset = createButton(
    'Reset to defaults',
    () => controls.send({ type: 'lobby.resetSettings' }),
    'button',
  )
  return {
    element: createElement('div', { className: 'settings' }, [list, reset]),
    update(rows) {
      updateRows(rows)
      reset.disabled = !canReset(rows)
    },
  }
}

function createRow(controls: Pick<GameControls, 'send'>) {
  let row: SettingRow | null = null
  const heading = createElement('h2', { className: 'setting__heading' })
  const label = createElement('span', { className: 'setting__label' })
  const select = createElement('select', { className: 'setting__select' })
  const hint = createElement('small', { className: 'setting__hint' })
  select.addEventListener('change', () => {
    if (row === null) return
    // The options keep the type of the setting; the DOM holds only text.
    const value = row.options[select.selectedIndex]?.value
    // The confirmed value stays on screen until the server shows the new one.
    select.value = String(row.value)
    if (value === undefined) return
    controls.send({
      type: 'lobby.configure',
      changes: settingChange(row.key, value),
    })
  })
  // Outside the label, so that a tap on the heading does not open the select.
  const field = createElement('label', { className: 'setting' }, [
    label,
    select,
    hint,
  ])
  const element = createElement('div', {}, [heading, field])
  return {
    element,
    update(next: SettingRow) {
      // The limits are fixed for a build, so the options are made only once.
      if (row === null) {
        select.append(
          ...next.options.map(
            (option) => new Option(option.label, String(option.value)),
          ),
        )
      }
      row = next
      heading.hidden = next.heading === null
      setText(heading, next.heading ?? '')
      setText(label, next.label)
      setText(hint, next.hint)
      if (select.value !== String(next.value)) {
        select.value = String(next.value)
      }
      select.disabled = !next.isEnabled
      field.classList.toggle('setting--changed', next.isChanged)
    },
  }
}
