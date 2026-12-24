export interface ListItem<Model> {
  element: HTMLElement
  update(model: Model): void
}

/**
 * Keeps one element for each key. Confirmed state can change several times a
 * second; replacing a button between finger down and finger up would lose the
 * tap, so existing elements are updated in place.
 */
export function createKeyedList<Model extends { key: string }>(
  parent: HTMLElement,
  createItem: () => ListItem<Model>,
): (models: readonly Model[]) => void {
  const items = new Map<string, ListItem<Model>>()
  return (models) => {
    const keys = new Set(models.map(({ key }) => key))
    for (const [key, { element }] of items) {
      if (keys.has(key)) continue
      element.remove()
      items.delete(key)
    }
    models.forEach((model, index) => {
      const item = items.get(model.key) ?? createItem()
      items.set(model.key, item)
      item.update(model)
      if (parent.children[index] !== item.element) {
        parent.insertBefore(item.element, parent.children[index] ?? null)
      }
    })
  }
}

/** A list of plain texts. */
export function createTextList(
  parent: HTMLElement,
  tag: 'li' | 'p',
): (texts: readonly string[]) => void {
  const update = createKeyedList<{ key: string; text: string }>(parent, () => {
    const element = document.createElement(tag)
    return {
      element,
      update: ({ text }) => {
        if (element.textContent !== text) element.textContent = text
      },
    }
  })
  return (texts) =>
    update(texts.map((text, index) => ({ key: String(index), text })))
}
