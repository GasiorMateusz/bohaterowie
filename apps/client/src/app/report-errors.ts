import { createButton, createElement } from '../ui/index.js'

/**
 * An unexpected error, such as state that breaks the contract, may leave the
 * screen out of date. The player is told instead of seeing a frozen game.
 */
export function reportUnexpectedErrors(parent: HTMLElement): void {
  const show = (error: unknown) => {
    const detail = error instanceof Error ? error.message : String(error)
    const notice = createElement('div', { className: 'fatal-error' }, [
      createElement('p', { text: `Unexpected error: ${detail}` }),
      createButton('Reload', () => window.location.reload()),
    ])
    notice.setAttribute('role', 'alert')
    parent.querySelector('.fatal-error')?.remove()
    parent.append(notice)
  }
  window.addEventListener('error', (event) => show(event.error))
  window.addEventListener('unhandledrejection', (event) => show(event.reason))
}
