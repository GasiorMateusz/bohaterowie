/** Marks a committed signature whose work package is not finished yet. */
export function notImplemented(name: string): never {
  throw new Error(`${name} is not implemented`)
}
