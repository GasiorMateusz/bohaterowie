import type { RandomSource } from '../../../kernel/index.js'

export function pickOne<T>(random: RandomSource, values: readonly T[]): T {
  const value = values[random.integer(0, values.length - 1)]
  if (value === undefined) {
    throw new Error('Cannot pick from these values')
  }
  return value
}

export function shuffled<T>(random: RandomSource, values: readonly T[]): T[] {
  const remaining = [...values]
  const result: T[] = []
  while (remaining.length > 0) {
    result.push(...remaining.splice(random.integer(0, remaining.length - 1), 1))
  }
  return result
}
