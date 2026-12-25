export interface RandomSource {
  /** Uniform integer; both bounds are inclusive. */
  integer(minimum: number, maximum: number): number
  /** Generator state after the values drawn so far. */
  state(): string
}

/** Reads a state string written by `RandomSource.state()` back into a seed. */
export function parseRandomState(state: string): number {
  const seed = Number.parseInt(state, 16)
  if (!Number.isInteger(seed)) {
    throw new Error(`Not a random state: ${state}`)
  }
  return seed
}

/** Mulberry32: small, fast, and reproducible from a 32-bit seed. */
export function createRandom(seed: number): RandomSource {
  let state = seed >>> 0

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }

  return {
    integer(minimum, maximum) {
      if (
        !Number.isInteger(minimum) ||
        !Number.isInteger(maximum) ||
        minimum > maximum
      ) {
        throw new RangeError(`Invalid integer range ${minimum}..${maximum}`)
      }
      return minimum + Math.floor(next() * (maximum - minimum + 1))
    },
    state: () => state.toString(16).padStart(8, '0'),
  }
}
