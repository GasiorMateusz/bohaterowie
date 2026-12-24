import { networkInterfaces } from 'node:os'

export function getLanAddresses(): string[] {
  const addresses = Object.values(networkInterfaces())
    .flatMap((interfaces) => interfaces ?? [])
    .filter((address) => address.family === 'IPv4' && !address.internal)
    .map((address) => address.address)

  return [...new Set(addresses)].sort()
}
