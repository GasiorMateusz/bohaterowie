import { vi } from 'vitest'

const expectedWarning = /^(ServerError 525: |Room connection was closed unexp)/
const warn = console.warn

/** Colyseus and its SDK warn about every refused join; tests cause many. */
export function quietRefusals(): void {
  vi.spyOn(console, 'warn').mockImplementation((...values: unknown[]) => {
    if (!expectedWarning.test(String(values[0]))) warn(...values)
  })
}
