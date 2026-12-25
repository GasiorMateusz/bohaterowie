import { describe, expect, it } from 'vitest'
import { createRandom } from '../../../kernel/index.js'
import { choosePassages } from './passages.js'
import { coordAt, indexOf } from './grid.js'
import { unclaimed } from './zone-carving.js'

/** Zone indices for a square grid written row by row; '.' is unclaimed. */
function owners(...rows: string[]): { size: number; owner: number[] } {
  const owner = rows.flatMap((row) =>
    [...row].map((symbol) => (symbol === '.' ? unclaimed : Number(symbol))),
  )
  return { size: rows.length, owner }
}

const describeConnection = (index: number) => `connection ${index}`

describe('choosePassages', () => {
  // Zone 0 on the left, zone 1 on the right, a one-tile gap between them.
  const gap = owners('00.11', '00.11', '00.11', '00.11', '00.11')

  it('picks a barrier cell that touches exactly the two zones it joins', () => {
    const { size, owner } = gap
    const result = choosePassages(
      createRandom(4),
      size,
      owner,
      [[0, 1]],
      describeConnection,
    )
    expect(result).toEqual({ ok: true, value: [expect.any(Number)] })
    if (!result.ok) throw new Error('no passage')
    const [cell = -1] = result.value
    expect(coordAt(size, cell).x).toBe(2)
  })

  it('never picks a barrier cell that a third zone also touches', () => {
    // Zone 2 sits under the gap, so the gap cells next to it touch three zones.
    const { size, owner } = owners('00.11', '00.11', '00.11', '00.11', '00222')
    for (let seed = 1; seed <= 20; seed += 1) {
      const result = choosePassages(
        createRandom(seed),
        size,
        owner,
        [[0, 1]],
        describeConnection,
      )
      if (!result.ok) throw new Error('no passage')
      const [cell = -1] = result.value
      expect(cell).not.toBe(indexOf(size, { x: 2, y: 4 }))
      expect([
        indexOf(size, { x: 2, y: 3 }),
        indexOf(size, { x: 2, y: 4 }),
      ]).not.toContain(cell)
    }
  })

  it('fails with the connection named when two zones have no barrier between them', () => {
    const touching = owners('0011', '0011')
    expect(
      choosePassages(
        createRandom(1),
        touching.size,
        touching.owner,
        [[0, 1]],
        describeConnection,
      ),
    ).toEqual({ ok: false, reason: 'no barrier cell separates connection 0' })
  })
})
