import type { ResourceType } from '@heroes/shared'
import { notImplemented, type Result } from '../../kernel/index.js'

export type Resources = Record<ResourceType, number>

/** Adds income or a reward; a missing resource counts as zero. */
export const gain: (
  balance: Resources,
  amount: Partial<Resources>,
) => Resources = () => notImplemented('economy.gain')

/** INSUFFICIENT_RESOURCES when any single resource is too low. */
export const spend: (
  balance: Resources,
  cost: Resources,
) => Result<Resources> = () => notImplemented('economy.spend')

export const multiplyCost: (
  unitCost: Resources,
  count: number,
) => Resources = () => notImplemented('economy.multiplyCost')

/** Gold + Wood, as counted in the turn-limit score. */
export const totalResources: (balance: Resources) => number = () =>
  notImplemented('economy.totalResources')
