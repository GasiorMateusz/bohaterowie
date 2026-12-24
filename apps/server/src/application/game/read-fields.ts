/**
 * The own properties of an object from a client; undefined for anything else.
 * The copy has no prototype, so 'constructor' and similar names find nothing.
 */
export function readFields(
  value: unknown,
): Readonly<Record<string, unknown>> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined
  }
  const fields: Record<string, unknown> = Object.create(null)
  return Object.assign(fields, value)
}
