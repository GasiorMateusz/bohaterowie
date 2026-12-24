import { setTimeout as delay } from 'node:timers/promises'

/** Polls until the condition holds; fails with the given description. */
export async function eventually(
  description: string,
  condition: () => boolean | Promise<boolean>,
  timeoutMs = 2000,
): Promise<void> {
  const deadline = performance.now() + timeoutMs
  while (!(await condition())) {
    if (performance.now() > deadline) {
      throw new Error(`Timed out waiting until ${description}`)
    }
    await delay(5)
  }
}
