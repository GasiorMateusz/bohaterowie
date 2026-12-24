export interface ReadableStore<State> {
  getState(): State
  /** Calls the listener after every change; returns the unsubscribe function. */
  subscribe(listener: (state: State) => void): () => void
}

export interface Store<State, Event> extends ReadableStore<State> {
  dispatch(event: Event): void
}

export function createStore<State, Event>(
  reduce: (state: State, event: Event) => State,
  initial: State,
): Store<State, Event> {
  let state = initial
  const listeners = new Set<(state: State) => void>()
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispatch(event) {
      const next = reduce(state, event)
      if (next === state) return
      state = next
      for (const listener of [...listeners]) listener(state)
    },
  }
}
