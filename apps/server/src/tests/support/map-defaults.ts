import type { UnitTypeId } from '@heroes/shared'
import { defaultBalance } from '../../config/balance.js'
import {
  artifactTypesByLevel,
  type ArtifactTypeIds,
  type MapRules,
} from '../../modules/world/index.js'

/**
 * The default balance values for map generation tests. Kept outside the world
 * module, which must not depend on configuration.
 */
export const defaultMapRules: MapRules = defaultBalance.map

export const defaultArtifactTypes: ArtifactTypeIds = artifactTypesByLevel(
  defaultBalance.artifacts,
)

export const defaultUnitStrength: Readonly<Record<UnitTypeId, number>> =
  Object.fromEntries(
    Object.entries(defaultBalance.units).map(([id, unit]) => [
      id,
      unit.strength,
    ]),
  )
