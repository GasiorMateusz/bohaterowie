import type { ArtifactType } from '@heroes/shared'

/** A part of the catalogue, for tests; the game reads the display balance. */
export const artifacts: Readonly<Record<string, ArtifactType>> = {
  'leather-cap': {
    name: 'Leather Cap',
    slot: 'helmet',
    level: 1,
    modifiers: { defense: 1 },
  },
  'horned-helm': {
    name: 'Horned Helm',
    slot: 'helmet',
    level: 2,
    modifiers: { damage: 2, defense: -1 },
  },
  'worn-boots': {
    name: 'Worn Boots',
    slot: 'boots',
    level: 1,
    modifiers: { movement: 1 },
  },
}
