/** Text is always set through textContent, so it is never parsed as HTML. */
export function createElement<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  options: { className?: string; text?: string } = {},
  children: readonly Node[] = [],
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag)
  if (options.className !== undefined) element.className = options.className
  if (options.text !== undefined) element.textContent = options.text
  element.append(...children)
  return element
}

export function createButton(
  text: string,
  onPress: () => void,
  className = 'button',
): HTMLButtonElement {
  const button = createElement('button', { className, text })
  button.type = 'button'
  button.addEventListener('click', onPress)
  return button
}

/** Leaves unchanged text alone, so that screen readers do not repeat it. */
export function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text
}

/** Shows the text, or hides the element when there is none. */
export function setOptionalText(
  element: HTMLElement,
  text: string | null,
): void {
  element.hidden = text === null
  setText(element, text ?? '')
}
