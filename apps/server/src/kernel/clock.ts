export interface Clock {
  /** Milliseconds; only differences between two readings are meaningful. */
  now(): number
}

/** Monotonic, so changing the laptop's system time cannot expire a session. */
export const systemClock: Clock = { now: () => performance.now() }

export class ManualClock implements Clock {
  constructor(private current = 0) {}

  now(): number {
    return this.current
  }

  advance(milliseconds: number): void {
    this.current += milliseconds
  }
}
