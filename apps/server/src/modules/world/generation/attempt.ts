/**
 * The outcome of one generation step for one seed. A failure names the rule
 * that the seed broke; it is not an error in the configuration.
 */
export type Attempt<T> = { ok: true; value: T } | { ok: false; reason: string }
