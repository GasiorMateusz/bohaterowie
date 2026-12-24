/**
 * `crypto.randomUUID` exists only in secure contexts, and the game is served
 * over plain HTTP on the LAN.
 */
export function createRequestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  )
}
